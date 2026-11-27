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
        var list = read([Entry].self, "entries") ?? []
        var seeded = false
        if list.isEmpty { list = Content.seed(now: now); seeded = true }
        if meta.seedV2 != true {
            for x in Content.extraSeed(now: now) where !list.contains(where: { $0.id == x.id }) { list.append(x) }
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
        if e.title != before.title || e.body != before.body { logDay() }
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
        if selectedID == id { selectedID = nil }
        scheduleSave()
    }

    private func logDay() {
        let k = Content.dayKey(Date())
        guard !days.contains(k) else { return }
        days.insert(k)
        write("days", days.sorted())
    }
}
