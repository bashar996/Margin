import CryptoKit
import FirebaseAuth
import FirebaseCore
import FirebaseFirestore
import GoogleSignIn
import Network
import UIKit

/// Firebase sync: Google sign-in, passphrase encryption and two-way merging of entries.
/// Same layout and rules as the desktop app (src/sync.js). The Store stays the source of truth
/// and works offline; sync reconciles with Firestore whenever it can.
///
/// Every write happens in a transaction that first checks the account's check value, so a phone that
/// still has an old key can never write with it. Transactions also never queue offline: what didn't go
/// out is sent from the Store once the connection is back.
@MainActor
@Observable
final class SyncService {
    enum State: Equatable { case unavailable, signedOut, signingIn, needsPassphrase, locked, syncing, ready, failed }

    var state: State = .unavailable
    var email: String?
    var error: String?
    var lastSync: Date?
    /// Synced entries this phone's key can't read. They are left alone.
    var unreadable = 0
    /// Set right after the passphrase was typed: how many entries the account has here now.
    var arrived: Int?

    @ObservationIgnored private weak var store: Store?
    @ObservationIgnored private var uid: String?
    @ObservationIgnored private var key: SymmetricKey?
    @ObservationIgnored private var cryptoMeta: [String: Any]?
    @ObservationIgnored private var listeners: [ListenerRegistration] = []
    @ObservationIgnored private var authHandle: AuthStateDidChangeListenerHandle?
    /// id -> `updated` the server has.
    @ObservationIgnored private var synced: [String: Double] = [:]
    /// Writes and merges run one after the other.
    @ObservationIgnored private var queue: Task<Void, Never>?
    /// Goes up whenever syncing stops, so late answers from before are ignored.
    @ObservationIgnored private var run = 0
    @ObservationIgnored private var retryTask: Task<Void, Never>?
    @ObservationIgnored private let network = NWPathMonitor()

    /// Firestore documents must stay under 1 MB; an entry with a large uploaded cover syncs without it.
    private static let maxData = 900_000
    /// Bytes in one commit; Firestore allows 10 MiB in a transaction.
    private static let maxCommit = 9 * 1024 * 1024

    private struct PassphraseChanged: Error {}

    /// True when GoogleService-Info.plist was added to the app (it's kept out of git).
    nonisolated static var isConfigured: Bool { Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil }

    /// Debug builds only: "127.0.0.1" syncs made-up data with the Firebase emulator on this computer.
    nonisolated static var emulatorHost: String? {
        #if DEBUG
        return ProcessInfo.processInfo.environment["MARGIN_EMULATOR"]
        #else
        return nil
        #endif
    }

    init(store: Store) {
        self.store = store
        if let host = Self.emulatorHost {
            let o = FirebaseOptions(googleAppID: "1:1234567890:ios:abcdef1234567890", gcmSenderID: "1234567890")
            o.projectID = "demo-margin"
            o.apiKey = "AIza" + String(repeating: "x", count: 35)
            if FirebaseApp.app() == nil { FirebaseApp.configure(options: o) }
            Auth.auth().useEmulator(withHost: host, port: 9199)
        } else {
            guard Self.isConfigured else { return }
            if FirebaseApp.app() == nil { FirebaseApp.configure() }
        }
        // Memory only: the Store has the entries. A cache on disk could hold writes made with an old key.
        let settings = FirestoreSettings()
        settings.cacheSettings = MemoryCacheSettings()
        if let host = Self.emulatorHost { settings.host = host + ":8180"; settings.isSSLEnabled = false }
        Firestore.firestore().settings = settings
        if let clientID = FirebaseApp.app()?.options.clientID {
            GIDSignIn.sharedInstance.configuration = GIDConfiguration(clientID: clientID)
        }
        state = .signedOut
        store.onSaved = { [weak self] in self?.pushLocal() }
        authHandle = Auth.auth().addStateDidChangeListener { [weak self] _, user in
            Task { @MainActor in await self?.userChanged(user) }
        }
        network.pathUpdateHandler = { [weak self] path in
            guard path.status == .satisfied else { return }
            Task { @MainActor in await self?.wake() }
        }
        network.start(queue: .main)
    }

    private func entries(_ uid: String) -> CollectionReference {
        Firestore.firestore().collection("users").document(uid).collection("entries")
    }
    private func cryptoDoc(_ uid: String) -> DocumentReference {
        Firestore.firestore().collection("users").document(uid).collection("meta").document("crypto")
    }

    // MARK: Account

    func signIn() async {
        state = .signingIn
        error = nil
        do {
            let credential: AuthCredential
            if Self.emulatorHost != nil {
                credential = GoogleAuthProvider.credential(
                    withIDToken: #"{"sub":"made-up","email":"you@example.com","email_verified":true}"#, accessToken: "")
            } else {
                guard let root = Self.topViewController() else { state = .signedOut; return }
                let result = try await GIDSignIn.sharedInstance.signIn(withPresenting: root)
                guard let idToken = result.user.idToken?.tokenString else {
                    throw Self.problem("Google didn’t return a sign-in token.")
                }
                credential = GoogleAuthProvider.credential(withIDToken: idToken, accessToken: result.user.accessToken.tokenString)
            }
            _ = try await Auth.auth().signIn(with: credential)
        } catch {
            state = .signedOut
            if let g = error as? GIDSignInError, g.code == .canceled { return }
            self.error = Self.message(error)
        }
    }

    func signOut() {
        stop()
        if let uid { Keychain.delete(uid) }
        GIDSignIn.sharedInstance.signOut()
        try? Auth.auth().signOut()
    }

    func retry() async {
        await userChanged(Auth.auth().currentUser)
    }

    private func userChanged(_ user: User?) async {
        stop()
        let run = self.run
        key = nil
        synced = [:]
        uid = user?.uid
        email = user?.email
        arrived = nil
        unreadable = 0
        guard let user else { state = .signedOut; lastSync = nil; return }
        state = .syncing
        error = nil
        do {
            let snap = try await cryptoDoc(user.uid).getDocument(source: .server)
            guard run == self.run else { return }
            cryptoMeta = snap.exists ? snap.data() : nil
            if let check = cryptoMeta?["check"] as? String, let stored = Keychain.get(user.uid) {
                let k = SymmetricKey(data: stored)
                if SyncCrypto.verify(k, check: check) { key = k; await start(); return }
            }
            state = cryptoMeta == nil ? .needsPassphrase : .locked
        } catch {
            if run == self.run { fail(error) }
        }
    }

    /// First device on this account: choose the passphrase.
    func createPassphrase(_ passphrase: String) async throws {
        guard let uid else { return }
        let salt = SyncCrypto.randomBytes(16)
        let raw = try await Task.detached { try SyncCrypto.deriveKey(passphrase, salt: salt) }.value
        let k = SymmetricKey(data: raw)
        let check = try SyncCrypto.seal(SyncCrypto.checkText, key: k)
        let meta: [String: Any] = ["v": 1, "salt": salt.base64EncodedString(), "iterations": SyncCrypto.iterations, "check": check]
        let ref = cryptoDoc(uid)
        let taken: [String: Any]?
        do {
            taken = try await transaction { tx in
                let latest = try tx.getDocument(ref)
                if latest.exists { return latest.data() }
                tx.setData(meta, forDocument: ref)
                return nil
            } as? [String: Any]
        } catch { throw Self.problem(Self.message(error)) }
        if let taken, taken["check"] as? String != check {
            cryptoMeta = taken
            state = .locked
            throw Self.problem("A passphrase was just set on another device. Enter that one.")
        }
        cryptoMeta = meta
        Keychain.set(raw, account: uid)
        key = k
        await start()
    }

    /// Another device already set the passphrase: enter it here.
    func unlock(_ passphrase: String) async throws {
        guard let uid else { return }
        // It may have changed again since this phone last looked.
        let snap: DocumentSnapshot
        do { snap = try await cryptoDoc(uid).getDocument(source: .server) } catch { throw Self.problem(Self.message(error)) }
        cryptoMeta = snap.exists ? snap.data() : nil
        guard let meta = cryptoMeta else { state = .needsPassphrase; return }
        guard let saltB64 = meta["salt"] as? String, let salt = Data(base64Encoded: saltB64),
              let check = meta["check"] as? String else { return }
        let iterations = (meta["iterations"] as? NSNumber)?.intValue ?? SyncCrypto.iterations
        let raw = try await Task.detached { try SyncCrypto.deriveKey(passphrase, salt: salt, iterations: iterations) }.value
        let k = SymmetricKey(data: raw)
        guard SyncCrypto.verify(k, check: check) else {
            throw Self.problem("That passphrase doesn’t match the one used on your other devices.")
        }
        Keychain.set(raw, account: uid)
        key = k
        await start(afterUnlock: true)
    }

    /// The passphrase was changed on another device: drop the old key and ask for the new one.
    private func lock() {
        stop()
        key = nil
        if let uid { Keychain.delete(uid) }
        error = nil
        arrived = nil
        state = .locked
    }

    // MARK: Syncing

    private func start(afterUnlock: Bool = false) async {
        guard let uid else { return }
        stop()
        let run = self.run
        state = .syncing
        error = nil
        do {
            let snap = try await entries(uid).getDocuments(source: .server)
            guard run == self.run else { return }
            let remote = decode(snap.documents)
            try await enqueue { [weak self] in
                guard let self, run == self.run else { return }
                try await self.reconcile(remote, full: true)
            }
            guard run == self.run else { return }
            listeners.append(entries(uid).addSnapshotListener { [weak self] snap, err in
                Task { @MainActor in
                    guard let self, run == self.run else { return }
                    if let err { self.fail(err); return }
                    guard let snap else { return }
                    let docs = snap.documentChanges
                        .filter { $0.type != .removed && !$0.document.metadata.hasPendingWrites }
                        .map(\.document)
                    guard !docs.isEmpty else { return }
                    do {
                        try await self.enqueue {
                            guard run == self.run else { return }
                            try await self.reconcile(self.decode(docs), full: false)
                        }
                    } catch { if run == self.run { self.didNotSend(error) } }
                }
            })
            listeners.append(cryptoDoc(uid).addSnapshotListener { [weak self] snap, err in
                Task { @MainActor in
                    guard let self, run == self.run else { return }
                    if let err { self.fail(err); return }
                    guard let snap, !snap.metadata.isFromCache else { return }
                    if !snap.exists { await self.retry() }
                    else if snap.data()?["check"] as? String != self.cryptoMeta?["check"] as? String { self.lock() }
                }
            })
            let live = remote.values.filter { !$0.deleted }
            unreadable = live.filter { $0.entry == nil }.count
            if afterUnlock { arrived = live.count - unreadable }
            state = .ready
            lastSync = Date()
        } catch {
            if run == self.run { fail(error) }
        }
    }

    private func stop() {
        run += 1
        listeners.forEach { $0.remove() }
        listeners = []
    }

    /// Runs `job` after the ones before it.
    private func enqueue(_ job: @escaping @MainActor () async throws -> Void) async throws {
        let before = queue
        let task = Task { @MainActor in
            await before?.value
            try await job()
        }
        queue = Task { _ = try? await task.value }
        try await task.value
    }

    private func fail(_ e: Error) {
        if e is PassphraseChanged { return lock() }
        error = Self.message(e)
        state = .failed
        if Self.isOffline(e) { wakeLater() }
    }

    /// Something didn't go out. It is still in the Store, and goes out with the next push.
    private func didNotSend(_ e: Error) {
        if e is PassphraseChanged { return lock() }
        error = Self.message(e)
        if Self.isOffline(e) { wakeLater() }
    }

    /// The connection may be back: pick up whatever is unfinished.
    private func wake() async {
        retryTask?.cancel()
        if state == .failed { await retry() } else { pushLocal() }
    }

    private func wakeLater() {
        retryTask?.cancel()
        retryTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 30_000_000_000)
            guard !Task.isCancelled else { return }
            Task { @MainActor in await self?.wake() }
        }
    }

    private static func problem(_ text: String) -> NSError {
        NSError(domain: "Margin", code: 1, userInfo: [NSLocalizedDescriptionKey: text])
    }

    private static func isOffline(_ e: Error) -> Bool {
        let e = e as NSError
        return (e.domain == FirestoreErrorDomain && [FirestoreErrorCode.unavailable.rawValue, FirestoreErrorCode.deadlineExceeded.rawValue].contains(e.code))
            || (e.domain == AuthErrorDomain && e.code == AuthErrorCode.networkError.rawValue)
    }

    private static func message(_ e: Error) -> String {
        isOffline(e) ? "No connection. Margin tries again when you’re online." : e.localizedDescription
    }

    private func decode(_ docs: [QueryDocumentSnapshot]) -> [String: RemoteDoc] {
        var out: [String: RemoteDoc] = [:]
        for d in docs {
            let x = d.data()
            let updated = (x["updated"] as? NSNumber)?.doubleValue ?? 0
            let deleted = x["deleted"] as? Bool ?? false
            var entry: Entry?
            if !deleted, let blob = x["data"] as? String, let key, let json = try? SyncCrypto.open(blob, key: key) {
                entry = try? JSONDecoder().decode(Entry.self, from: Data(json.utf8))
            }
            out[d.documentID] = RemoteDoc(updated: updated, deleted: deleted, entry: entry)
        }
        return out
    }

    private func reconcile(_ remote: [String: RemoteDoc], full: Bool) async throws {
        guard let store else { return }
        let p = SyncPlan.make(local: store.entries, tombstones: store.tombstones, remote: remote, full: full)
        for (id, r) in remote { synced[id] = r.updated }
        if !p.upserts.isEmpty || !p.deletes.isEmpty || !p.drops.isEmpty { store.applyRemote(p) }
        try await write(p.pushEntries, p.pushTombstones)
        lastSync = Date()
    }

    /// Pushes entries and deletions changed here since they were last synced. Called after each save.
    func pushLocal() {
        guard state == .ready, key != nil else { return }
        let run = self.run
        Task {
            do {
                try await enqueue { [weak self] in
                    guard let self, run == self.run, let store = self.store else { return }
                    let es = store.entries.filter { updatedAt($0) > (self.synced[$0.id] ?? -Double.infinity) }
                    let ts = store.tombstones.filter { $0.value > (self.synced[$0.key] ?? -Double.infinity) }
                        .map { Tombstone(id: $0.key, updated: $0.value) }
                    guard !es.isEmpty || !ts.isEmpty else { return }
                    try await self.write(es, ts)
                    if run == self.run { self.lastSync = Date(); self.error = nil }
                }
            } catch { if run == self.run { didNotSend(error) } }
        }
    }

    private func write(_ list: [Entry], _ tombs: [Tombstone]) async throws {
        guard let uid, let key, let check = cryptoMeta?["check"] as? String, !(list.isEmpty && tombs.isEmpty) else { return }
        let encoder = JSONEncoder()
        var docs: [(id: String, updated: Double, size: Int, data: [String: Any])] = []
        for e in list {
            var blob = try SyncCrypto.seal(String(decoding: try encoder.encode(e), as: UTF8.self), key: key)
            if blob.utf8.count > Self.maxData, e.cover != nil {
                var lite = e
                lite.cover = nil
                lite.coverNotSynced = true
                blob = try SyncCrypto.seal(String(decoding: try encoder.encode(lite), as: UTF8.self), key: key)
            }
            docs.append((e.id, updatedAt(e), blob.utf8.count + 4096, ["updated": Int64(updatedAt(e)), "deleted": false, "data": blob]))
        }
        for t in tombs { docs.append((t.id, t.updated, 4096, ["updated": Int64(t.updated), "deleted": true, "data": NSNull()])) }
        let col = entries(uid), crypto = cryptoDoc(uid)
        var next = 0
        while next < docs.count {
            var part = [docs[next]], size = docs[next].size
            next += 1
            while next < docs.count, part.count < 400, size + docs[next].size <= Self.maxCommit {
                size += docs[next].size
                part.append(docs[next])
                next += 1
            }
            let ok = try await transaction { tx in
                guard try tx.getDocument(crypto).data()?["check"] as? String == check else { return false }
                for d in part { tx.setData(d.data, forDocument: col.document(d.id)) }
                return true
            } as? Bool
            guard ok == true else { throw PassphraseChanged() }
            for d in part { synced[d.id] = d.updated }
        }
    }

    private func transaction(_ body: @escaping (Transaction) throws -> Any?) async throws -> Any? {
        try await Firestore.firestore().runTransaction { tx, failure in
            do { return try body(tx) } catch { failure?.pointee = error as NSError; return nil }
        }
    }

    private static func topViewController() -> UIViewController? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let window = scenes.flatMap(\.windows).first { $0.isKeyWindow } ?? scenes.first?.windows.first
        var top = window?.rootViewController
        while let p = top?.presentedViewController { top = p }
        return top
    }
}
