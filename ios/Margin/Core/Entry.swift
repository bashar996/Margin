import Foundation

/// One journal entry. Field names and types match the desktop app's `entries.json`,
/// so the two apps can read each other's data.
struct Entry: Codable, Identifiable, Equatable {
    var id: String
    var kind: String
    var horizon: String?
    /// Milliseconds since 1970, like JavaScript's `Date.now()`.
    var created: Double
    var title: String
    var body: String
    var icon: String?
    var cover: String?
    var pinned: Bool?
    var archived: Bool?
    /// Milliseconds since 1970 of the last change; used by sync.
    var updated: Double?
    /// Set on a synced copy that left out a cover image too large to sync; the local cover is kept.
    var coverNotSynced: Bool?

    var isPinned: Bool { pinned ?? false }
    var isArchived: Bool { archived ?? false }
    var createdDate: Date { Date(timeIntervalSince1970: created / 1000) }
}

/// App settings, stored as `settings.json`. The desktop-only keys are kept so the file round-trips.
struct Settings: Codable, Equatable {
    /// "Paper", "Night" or "System" (iPhone only: follow the phone's appearance).
    var theme = "System"
    /// "Serif" (Newsreader) or "Sans" (Instrument Sans).
    var font = "Serif"
    /// "Small", "Default" or "Large": the size of all text in the app. Same key as the desktop app.
    var textSize = "Default"
    var prompt = true
    var otd = true
    var wide: Bool?
    var typewriter: Bool?
    var dim: Bool?
    var volume: Double?

    init() {}

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        theme = try c.decodeIfPresent(String.self, forKey: .theme) ?? "System"
        font = try c.decodeIfPresent(String.self, forKey: .font) ?? "Serif"
        textSize = try c.decodeIfPresent(String.self, forKey: .textSize) ?? "Default"
        prompt = try c.decodeIfPresent(Bool.self, forKey: .prompt) ?? true
        otd = try c.decodeIfPresent(Bool.self, forKey: .otd) ?? true
        wide = try c.decodeIfPresent(Bool.self, forKey: .wide)
        typewriter = try c.decodeIfPresent(Bool.self, forKey: .typewriter)
        dim = try c.decodeIfPresent(Bool.self, forKey: .dim)
        volume = try c.decodeIfPresent(Double.self, forKey: .volume)
    }
}

/// One-off flags, stored as `meta.json`.
struct Meta: Codable, Equatable {
    /// Set once the sample entries for on-this-day, links and tags have been added.
    var seedV2: Bool?
    /// Deleted entry ids and when they were deleted, so sync removes them everywhere.
    var tombstones: [String: Double]?
}

/// One saved version of an entry, as in the desktop app's `history.json`.
struct Snapshot: Codable, Equatable {
    var t: Double
    var title: String
    var body: String
}

func nowMillis() -> Double { (Date().timeIntervalSince1970 * 1000).rounded() }
