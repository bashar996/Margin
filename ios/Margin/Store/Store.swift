import Foundation
import Observation

/// All of the app's data. Saved as JSON files in Application Support/Margin, in the same
/// format as the desktop app (`entries.json`, `settings.json`, `days.json`, `meta.json`).
@MainActor
@Observable
final class Store {
    var entries: [Entry] = []
    var settings = Settings() { didSet { if settings != oldValue { write("settings", settings) } } }
    /// The entry open in the editor.
    var selectedID: String?

    @ObservationIgnored private var meta = Meta()
    @ObservationIgnored private var history: [String: [Snapshot]] = [:]
    /// Called after entries are saved, so sync can push what changed.
    @ObservationIgnored var onSaved: (() -> Void)?
    @ObservationIgnored private var days: Set<String> = []
    @ObservationIgnored private var saveTask: Task<Void, Never>?
    @ObservationIgnored private var dirty = false
    let directory: URL

    nonisolated static var defaultDirectory: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Margin", isDirectory: true)
    }

    init(directory: URL = Store.defaultDirectory, now: Date = Date()) {
        self.directory = directory
        load(now: now)
    }

    // MARK: Loading and saving

    private func url(_ name: String) -> URL { directory.appendingPathComponent(name + ".json") }

    private func read<T: Decodable>(_ type: T.Type, _ name: String) -> T? {
        guard let data = try? Data(contentsOf: url(name)) else { return nil }
        return try? JSONDecoder().decode(T.self, from: data)
    }

    private func write<T: Encodable>(_ name: String, _ value: T) {
        do {
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            let enc = JSONEncoder(); enc.outputFormatting = [.prettyPrinted, .sortedKeys]
            try enc.encode(value).write(to: url(name), options: .atomic)
        } catch {
            print("Margin: could not save \(name): \(error)")
        }
    }

    private func load(now: Date) {
        settings = read(Settings.self, "settings") ?? Settings()
        meta = read(Meta.self, "meta") ?? Meta()
        days = Set(read([String].self, "days") ?? [])
        history = read([String: [Snapshot]].self, "history") ?? [:]
        var list = read([Entry].self, "entries") ?? []
        var seeded = false
        // Samples deleted here stay deleted, and a journal emptied on purpose stays empty.
        let gone = tombstones
        if list.isEmpty, meta.seedV2 != true || gone.isEmpty {
            list = Content.seed(now: now).filter { gone[$0.id] == nil }; seeded = true
        }
        list = Content.settleSamples(list)
        if meta.seedV2 != true {
            for x in Content.extraSeed(now: now) where gone[x.id] == nil && !list.contains(where: { $0.id == x.id }) { list.append(x) }
            meta.seedV2 = true; seeded = true
        }
        entries = list.sorted { $0.created > $1.created }
        if seeded { write("entries", entries); write("meta", meta) }
    }

    /// Saves entries now if there are unsaved changes (e.g. when the app goes to the background).
    func saveNow() {
        saveTask?.cancel(); saveTask = nil
        guard dirty else { return }
        dirty = false
        write("entries", entries)
        onSaved?()
    }

    private func scheduleSave() {
        dirty = true
        saveTask?.cancel()
        saveTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 600_000_000)
            guard !Task.isCancelled else { return }
            self?.saveNow()
        }
    }

    // MARK: Entries

    func entry(_ id: String?) -> Entry? {
        guard let id else { return nil }
        return entries.first { $0.id == id }
    }

    /// Changes one entry. Stamps `updated` and records today as a writing day when the text changed.
    func update(_ id: String, _ change: (inout Entry) -> Void) {
        guard let i = entries.firstIndex(where: { $0.id == id }) else { return }
        var e = entries[i]
        let before = e
        change(&e)
        guard e != before else { return }
        if e.title != before.title || e.body != before.body {
            logDay()
            // Like the desktop app: while writing, keep a version every few minutes.
            let last = history[id]?.last?.t ?? 0
            if nowMillis() - last >= Store.keepEvery { keepVersion(before) }
        }
        e.updated = nowMillis()
        entries[i] = e
        scheduleSave()
    }

    @discardableResult
    func newEntry(title: String = "", kind: String = "reflection") -> String {
        let now = nowMillis()
        let e = Entry(id: "e\(Int(now))", kind: kind, horizon: "This year", created: now, title: title, body: "", updated: now)
        entries.insert(e, at: 0)
        selectedID = e.id
        scheduleSave()
        return e.id
    }

    func delete(_ id: String) {
        entries.removeAll { $0.id == id }
        var t = tombstones
        t[id] = nowMillis()
        meta.tombstones = t
        write("meta", meta)
        if selectedID == id { selectedID = nil }
        scheduleSave()
    }

    // MARK: Sync

    var tombstones: [String: Double] { meta.tombstones ?? [:] }

    /// Saved versions of an entry, oldest first.
    func versions(_ id: String) -> [Snapshot] { history[id] ?? [] }

    /// How often a version is kept while writing, in milliseconds.
    static let keepEvery: Double = 3 * 60 * 1000

    /// Puts an entry back to a saved version. What it held before is kept as a version first.
    func restore(_ id: String, to v: Snapshot) {
        guard let e = entry(id) else { return }
        keepVersion(e)
        update(id) { $0.title = v.title; $0.body = v.body }
    }

    /// The day keys (`Content.dayKey`) on which something was written.
    var writtenDays: Set<String> { days }

    /// Keeps a copy of an entry in its version history (at most 40 per entry).
    func keepVersion(_ e: Entry) {
        guard !e.body.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || !e.title.isEmpty else { return }
        var list = history[e.id] ?? []
        if let last = list.last, last.title == e.title, last.body == e.body { return }
        list.append(Snapshot(t: nowMillis(), title: e.title, body: e.body))
        if list.count > 40 { list.removeFirst(list.count - 40) }
        history[e.id] = list
        write("history", history)
    }

    /// Applies changes from another device. A local version that lost to a newer one goes to version history.
    func applyRemote(_ p: SyncPlan) {
        for old in p.overwritten { keepVersion(old) }
        var byId: [String: Entry] = [:]
        for e in entries { byId[e.id] = e }
        var t = tombstones
        for r in p.upserts {
            var next = r
            if next.coverNotSynced == true { next.coverNotSynced = nil; next.cover = byId[r.id]?.cover }
            byId[r.id] = next
            t[r.id] = nil
        }
        for d in p.deletes { byId[d.id] = nil; t[d.id] = d.updated }
        for id in p.drops { byId[id] = nil }
        meta.tombstones = t
        write("meta", meta)
        entries = byId.values.sorted { $0.created > $1.created }
        if let s = selectedID, byId[s] == nil { selectedID = nil }
        dirty = true
        saveTask?.cancel()
        saveNow()
    }

    private func logDay() {
        let k = Content.dayKey(Date())
        guard !days.contains(k) else { return }
        days.insert(k)
        write("days", days.sorted())
    }
}
