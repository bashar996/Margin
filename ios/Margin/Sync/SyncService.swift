import CryptoKit
import FirebaseAuth
import FirebaseCore
import FirebaseFirestore
import GoogleSignIn
import UIKit

/// Firebase sync: Google sign-in, passphrase encryption and two-way merging of entries.
/// Same layout and rules as the desktop app (src/sync.js). The Store stays the source of truth
/// and works offline; sync reconciles with Firestore whenever it can.
@MainActor
@Observable
final class SyncService {
    enum State: Equatable { case unavailable, signedOut, signingIn, needsPassphrase, locked, syncing, ready, failed }

    var state: State = .unavailable
    var email: String?
    var error: String?
    var lastSync: Date?

    @ObservationIgnored private weak var store: Store?
    @ObservationIgnored private var uid: String?
    @ObservationIgnored private var key: SymmetricKey?
    @ObservationIgnored private var cryptoMeta: [String: Any]?
    @ObservationIgnored private var listener: ListenerRegistration?
    @ObservationIgnored private var authHandle: AuthStateDidChangeListenerHandle?
    /// id -> `updated` the server has.
    @ObservationIgnored private var synced: [String: Double] = [:]

    /// Firestore documents must stay under 1 MB; an entry with a large uploaded cover syncs without it.
    private static let maxData = 900_000

    /// True when GoogleService-Info.plist was added to the app (it's kept out of git).
    nonisolated static var isConfigured: Bool { Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil }

    init(store: Store) {
        self.store = store
        guard Self.isConfigured else { return }
        if FirebaseApp.app() == nil { FirebaseApp.configure() }
        if let clientID = FirebaseApp.app()?.options.clientID {
            GIDSignIn.sharedInstance.configuration = GIDConfiguration(clientID: clientID)
        }
        state = .signedOut
        store.onSaved = { [weak self] in self?.pushLocal() }
        authHandle = Auth.auth().addStateDidChangeListener { [weak self] _, user in
            Task { @MainActor in await self?.userChanged(user) }
        }
    }

    private func entries(_ uid: String) -> CollectionReference {
        Firestore.firestore().collection("users").document(uid).collection("entries")
    }
    private func cryptoDoc(_ uid: String) -> DocumentReference {
        Firestore.firestore().collection("users").document(uid).collection("meta").document("crypto")
    }

    // MARK: Account

    func signIn() async {
        guard let root = Self.topViewController() else { return }
        state = .signingIn
        error = nil
        do {
            let result = try await GIDSignIn.sharedInstance.signIn(withPresenting: root)
            guard let idToken = result.user.idToken?.tokenString else {
                throw NSError(domain: "Margin", code: 1, userInfo: [NSLocalizedDescriptionKey: "Google didn’t return a sign-in token."])
            }
            let credential = GoogleAuthProvider.credential(withIDToken: idToken, accessToken: result.user.accessToken.tokenString)
            _ = try await Auth.auth().signIn(with: credential)
        } catch {
            state = .signedOut
            if let g = error as? GIDSignInError, g.code == .canceled { return }
            self.error = error.localizedDescription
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
        key = nil
        synced = [:]
        uid = user?.uid
        email = user?.email
        guard let user else { state = .signedOut; lastSync = nil; return }
        state = .syncing
        error = nil
        do {
            let snap = try await cryptoDoc(user.uid).getDocument()
            cryptoMeta = snap.exists ? snap.data() : nil
            if let check = cryptoMeta?["check"] as? String, let stored = Keychain.get(user.uid) {
                let k = SymmetricKey(data: stored)
                if SyncCrypto.verify(k, check: check) { key = k; await start(); return }
            }
            state = cryptoMeta == nil ? .needsPassphrase : .locked
        } catch {
            fail(error)
        }
    }

    /// First device on this account: choose the passphrase.
    func createPassphrase(_ passphrase: String) async throws {
        guard let uid else { return }
        let latest = try await cryptoDoc(uid).getDocument()
        if latest.exists {
            cryptoMeta = latest.data()
            state = .locked
            throw NSError(domain: "Margin", code: 2, userInfo: [NSLocalizedDescriptionKey: "A passphrase was just set on another device. Enter that one."])
        }
        let salt = SyncCrypto.randomBytes(16)
        let raw = try await Task.detached { try SyncCrypto.deriveKey(passphrase, salt: salt) }.value
        let k = SymmetricKey(data: raw)
        let meta: [String: Any] = [
            "v": 1, "salt": salt.base64EncodedString(), "iterations": SyncCrypto.iterations,
            "check": try SyncCrypto.seal(SyncCrypto.checkText, key: k),
        ]
        try await cryptoDoc(uid).setData(meta)
        cryptoMeta = meta
        Keychain.set(raw, account: uid)
        key = k
        await start()
    }

    /// Another device already set the passphrase: enter it here.
    func unlock(_ passphrase: String) async throws {
        guard let uid, let meta = cryptoMeta, let saltB64 = meta["salt"] as? String, let salt = Data(base64Encoded: saltB64),
              let check = meta["check"] as? String else { return }
        let iterations = (meta["iterations"] as? NSNumber)?.intValue ?? SyncCrypto.iterations
        let raw = try await Task.detached { try SyncCrypto.deriveKey(passphrase, salt: salt, iterations: iterations) }.value
        let k = SymmetricKey(data: raw)
        guard SyncCrypto.verify(k, check: check) else {
            throw NSError(domain: "Margin", code: 3, userInfo: [NSLocalizedDescriptionKey: "That passphrase doesn’t match the one used on your other devices."])
        }
        Keychain.set(raw, account: uid)
        key = k
        await start()
    }

    // MARK: Syncing

    private func start() async {
        guard let uid else { return }
        state = .syncing
        do {
            let snap = try await entries(uid).getDocuments()
            try await reconcile(decode(snap.documents), full: true)
            listener = entries(uid).addSnapshotListener { [weak self] snap, err in
                Task { @MainActor in
                    guard let self else { return }
                    if let err { self.fail(err); return }
                    guard let snap else { return }
                    let docs = snap.documentChanges
                        .filter { $0.type != .removed && !$0.document.metadata.hasPendingWrites }
                        .map(\.document)
                    guard !docs.isEmpty else { return }
                    do { try await self.reconcile(self.decode(docs), full: false) } catch { self.error = error.localizedDescription }
                }
            }
            state = .ready
            lastSync = Date()
        } catch {
            fail(error)
        }
    }

    private func stop() {
        listener?.remove()
        listener = nil
    }

    private func fail(_ e: Error) {
        error = e.localizedDescription
        state = .failed
    }

    private func decode(_ docs: [QueryDocumentSnapshot]) -> [String: RemoteDoc] {
        var out: [String: RemoteDoc] = [:]
        for d in docs {
            let x = d.data()
            let updated = (x["updated"] as? NSNumber)?.doubleValue ?? 0
            let deleted = x["deleted"] as? Bool ?? false
            var entry: Entry?
            if !deleted, let blob = x["data"] as? String {
                // Skip anything this key can't read.
                guard let key, let json = try? SyncCrypto.open(blob, key: key),
                      let e = try? JSONDecoder().decode(Entry.self, from: Data(json.utf8)) else { continue }
                entry = e
            }
            out[d.documentID] = RemoteDoc(updated: updated, deleted: deleted, entry: entry)
        }
        return out
    }

    private func reconcile(_ remote: [String: RemoteDoc], full: Bool) async throws {
        guard let store else { return }
        let p = SyncPlan.make(local: store.entries, tombstones: store.tombstones, remote: remote, full: full)
        for (id, r) in remote { synced[id] = r.updated }
        if !p.upserts.isEmpty || !p.deletes.isEmpty { store.applyRemote(p) }
        try await write(p.pushEntries, p.pushTombstones)
        lastSync = Date()
    }

    /// Pushes entries and deletions changed here since they were last synced. Called after each save.
    func pushLocal() {
        guard state == .ready, key != nil, let store else { return }
        let es = store.entries.filter { updatedAt($0) > (synced[$0.id] ?? -Double.infinity) }
        let ts = store.tombstones.filter { $0.value > (synced[$0.key] ?? -Double.infinity) }.map { Tombstone(id: $0.key, updated: $0.value) }
        guard !es.isEmpty || !ts.isEmpty else { return }
        Task {
            do { try await write(es, ts); lastSync = Date() } catch { self.error = error.localizedDescription }
        }
    }

    private func write(_ list: [Entry], _ tombs: [Tombstone]) async throws {
        guard let uid, let key, !(list.isEmpty && tombs.isEmpty) else { return }
        let encoder = JSONEncoder()
        var docs: [(id: String, updated: Double, data: [String: Any])] = []
        for e in list {
            var blob = try SyncCrypto.seal(String(decoding: try encoder.encode(e), as: UTF8.self), key: key)
            if blob.utf8.count > Self.maxData, e.cover != nil {
                var lite = e
                lite.cover = nil
                lite.coverNotSynced = true
                blob = try SyncCrypto.seal(String(decoding: try encoder.encode(lite), as: UTF8.self), key: key)
            }
            docs.append((e.id, updatedAt(e), ["updated": Int64(updatedAt(e)), "deleted": false, "data": blob]))
        }
        for t in tombs { docs.append((t.id, t.updated, ["updated": Int64(t.updated), "deleted": true, "data": NSNull()])) }
        for d in docs { synced[d.id] = d.updated }
        // Writes queue while offline and go out when the connection returns.
        let col = entries(uid)
        for start in stride(from: 0, to: docs.count, by: 400) {
            let batch = Firestore.firestore().batch()
            for d in docs[start..<min(start + 400, docs.count)] { batch.setData(d.data, forDocument: col.document(d.id)) }
            try await batch.commit()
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
