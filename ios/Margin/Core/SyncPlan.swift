import Foundation

/// A document from `users/{uid}/entries`, decrypted. `entry` is nil for a deletion marker,
/// and for an entry this device's key can't read.
struct RemoteDoc: Equatable {
    var updated: Double
    var deleted: Bool
    var entry: Entry?
}

/// A deleted entry: its id and when it was deleted.
struct Tombstone: Equatable, Hashable {
    var id: String
    var updated: Double
}

/// When an entry last changed. Entries written before sync existed fall back to `created`.
func updatedAt(_ e: Entry) -> Double { e.updated ?? e.created }

/// An untouched sample entry. Samples carry time 0, so anything a person did to one is always newer.
func isSample(_ e: Entry) -> Bool { e.updated == 0 }

/// What to do with each entry given local entries, local deletion markers and remote docs.
/// Same rules as the desktop app's `plan()` in src/syncCore.js: the most recent change wins,
/// and a local version that loses is returned in `overwritten` so it can be kept in version history.
/// A remote doc this key can't read is left alone unless the local version is newer.
struct SyncPlan: Equatable {
    var upserts: [Entry] = []
    var deletes: [Tombstone] = []
    var pushEntries: [Entry] = []
    var pushTombstones: [Tombstone] = []
    var overwritten: [Entry] = []
    /// Untouched samples the account doesn't have. They are removed here, without a marker, and not pushed:
    /// they may have been deleted elsewhere before deletion markers existed.
    var drops: [String] = []

    /// With `full`, local entries and markers missing from `remote` are pushed too (the first sync
    /// after signing in); otherwise only the ids in `remote` are considered (live updates).
    static func make(local localEntries: [Entry], tombstones: [String: Double], remote: [String: RemoteDoc], full: Bool) -> SyncPlan {
        var local: [String: Entry] = [:]
        for e in localEntries { local[e.id] = e }
        var ids = Set(remote.keys)
        if full { ids.formUnion(local.keys); ids.formUnion(tombstones.keys) }

        var out = SyncPlan()
        for id in ids.sorted() {
            let l = local[id], t = tombstones[id], r = remote[id]
            let localTime = l.map(updatedAt) ?? t ?? -Double.infinity
            guard let r else {
                if let l, isSample(l), !remote.isEmpty { out.drops.append(id) }
                else if let l { out.pushEntries.append(l) } else if let t { out.pushTombstones.append(Tombstone(id: id, updated: t)) }
                continue
            }
            if r.updated > localTime {
                if r.deleted {
                    if l != nil { out.deletes.append(Tombstone(id: id, updated: r.updated)) }
                } else if let re = r.entry {
                    out.upserts.append(re)
                    if let l, content(l) != content(re) { out.overwritten.append(l) }
                }
            } else if r.updated < localTime {
                if let l { out.pushEntries.append(l) } else if let t, !r.deleted { out.pushTombstones.append(Tombstone(id: id, updated: t)) }
            }
        }
        return out
    }

    private static func content(_ e: Entry) -> [String] {
        [e.title, e.body, e.kind, e.horizon ?? "", e.icon ?? "", e.cover ?? "", "\(e.isPinned)", "\(e.isArchived)"]
    }
}
