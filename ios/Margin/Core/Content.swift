import Foundation

struct Kind: Identifiable, Equatable {
    let id: String
    let label: String
    let plural: String
    let hex: UInt32
}

enum Content {
    static let kinds = [
        Kind(id: "reflection", label: "Reflection", plural: "Reflections", hex: 0x628CA5),
        Kind(id: "idea", label: "Idea", plural: "Ideas", hex: 0xD2A249),
        Kind(id: "aspiration", label: "Aspiration", plural: "Aspirations", hex: 0xC76749),
    ]
    static let horizons = ["This season", "This year", "Someday"]
    static let prompts = [
        "What would you attempt if you knew it couldn’t fail?",
        "What do you want more of this season?",
        "Which small thing made today feel full?",
        "What are you ready to let go of?",
        "Who do you want to be in five years?",
        "What idea keeps returning to you?",
        "Where did you feel most like yourself this week?",
    ]
    static let day: Double = 86_400_000
    /// Show symbol glyphs as text, never as colour emoji.
    static let textGlyph = "\u{FE0E}"

    static func kind(_ id: String) -> Kind { kinds.first { $0.id == id } ?? kinds[0] }

    /// The prompt of the day; the same rotation as the desktop app.
    static func prompt(now: Date = Date()) -> String {
        let days = Int((now.timeIntervalSince1970 * 1000 / day).rounded(.down))
        return prompts[days % prompts.count]
    }

    // MARK: Sample entries

    /// Every sample has `updated: 0`: sync then never lets one replace or bring back an entry someone edited or deleted.
    private static func untouched(_ e: Entry) -> Entry { var e = e; e.updated = 0; return e }

    /// Samples added by earlier versions have no `updated`, so they counted as changed on the day they were
    /// added. The ones still exactly as they came get time 0; a sample someone changed is left as it is.
    static func settleSamples(_ entries: [Entry]) -> [Entry] {
        var known: [String: Entry] = [:]
        for s in seed() { known[s.id] = s }
        return entries.map { e in
            guard let s = known[e.id], e.updated == nil, !e.isPinned, !e.isArchived,
                  e.kind == s.kind, e.horizon == s.horizon, e.icon == s.icon, e.cover == s.cover,
                  e.title == s.title, e.body == s.body else { return e }
            return untouched(e)
        }
    }

    static func seed(now: Date = Date()) -> [Entry] {
        let n = (now.timeIntervalSince1970 * 1000).rounded()
        let h: Double = 3_600_000
        return [
            Entry(id: "s1", kind: "aspiration", horizon: "Someday", created: n - 2 * h, title: "A small studio by the sea", body: "One room, north light, a long table. Mornings for **making**, afternoons for walking the shoreline.\n\nNot an escape — a place to do the work I keep postponing.\n\n## First steps\n\n- [x] Open a savings pot for it\n- [ ] Visit the coast in winter, when it’s honest\n- [ ] Sketch the room I want", icon: "✦", cover: "oklch(0.74 0.05 230)"),
            Entry(id: "s2", kind: "idea", horizon: "This year", created: n - day - 5 * h, title: "A library of borrowed tools", body: "Every street owns twelve drills and uses each one twice a year. A shared shelf at the corner café — sign out, return, leave a note about what you built. #community"),
            Entry(id: "s3", kind: "reflection", horizon: "This year", created: n - 3 * day, title: "What the long walk taught me", body: "Four hours with no destination. The first hour I planned; the second I worried; somewhere in the third I *simply looked*.\n\n> I mistake motion for progress.\n\nThe walk was slow, and I came home ==clearer than any productive day this month==. #walking", icon: "❦"),
            Entry(id: "s4", kind: "aspiration", horizon: "This season", created: n - 6 * day, title: "Run the coastal half", body: "Twelve weeks. Three runs a week, one of them long and slow. The goal is to finish smiling, not fast."),
            Entry(id: "s5", kind: "idea", horizon: "This year", created: n - 9 * day, title: "Letters to open in ten years", body: "Write one letter each birthday, seal it, and date it a decade ahead. A conversation with myself across time."),
            Entry(id: "s6", kind: "reflection", horizon: "This year", created: n - 14 * day, title: "On saying no more often", body: "Every yes I give out of guilt is a no to something I actually care about. Practice: wait a day before agreeing to anything new."),
        ].map(untouched) + extraSeed(now: now)
    }

    /// Added once to existing libraries too, so on-this-day, links and tags have something to show.
    static func extraSeed(now: Date = Date()) -> [Entry] {
        let cal = Calendar.current
        var c = cal.dateComponents([.year, .month, .day], from: now)
        c.hour = 8; c.minute = 40; c.year = (c.year ?? 2000) - 1
        let yearAgo = cal.date(from: c) ?? now
        c = cal.dateComponents([.year, .month, .day], from: now)
        c.hour = 21; c.minute = 15; c.month = (c.month ?? 1) - 1
        let monthAgo = cal.date(from: c) ?? now
        let ms = { (d: Date) in (d.timeIntervalSince1970 * 1000).rounded() }
        return [
            Entry(id: "s7", kind: "reflection", horizon: "This year", created: ms(yearAgo), title: "The first cold morning", body: "Radiator ticking, coffee too hot to drink. I wrote down what I want from the year ahead and then, predictably, forgot most of it.\n\nThe one that stays: [A small studio by the sea](#entry:s1). If you are reading this a year on — did you start? #studio", icon: "☾"),
            Entry(id: "s8", kind: "idea", horizon: "This year", created: ms(monthAgo), title: "A map of every street I’ve walked", body: "Colour in each street once I’ve walked it end to end. Slow cartography — the blank patches become invitations. #walking"),
        ].map(untouched)
    }

    // MARK: Dates

    private static let gb = Locale(identifier: "en_GB")
    private static func formatter(_ format: String) -> DateFormatter {
        let f = DateFormatter(); f.locale = gb; f.setLocalizedDateFormatFromTemplate(format); return f
    }
    private static let shortDate = formatter("d MMM")
    private static let longDate = formatter("EEEE d MMMM")
    private static let fullDate = formatter("EEEE d MMMM y")

    /// "Today", "Yesterday" or "12 Oct".
    static func dateLabel(_ created: Double, now: Date = Date()) -> String {
        let start = Calendar.current.startOfDay(for: now).timeIntervalSince1970 * 1000
        if created >= start { return "Today" }
        if created >= start - day { return "Yesterday" }
        return shortDate.string(from: Date(timeIntervalSince1970: created / 1000))
    }
    /// "Wednesday 28 October".
    static func longDateLabel(_ created: Double) -> String { longDate.string(from: Date(timeIntervalSince1970: created / 1000)) }
    /// "Wednesday 28 October 2026".
    static func fullDateLabel(_ created: Double) -> String { fullDate.string(from: Date(timeIntervalSince1970: created / 1000)) }

    /// `Y-M-D`, not zero-padded, like the desktop app's `dayKey`.
    static func dayKey(_ date: Date) -> String {
        let c = Calendar.current.dateComponents([.year, .month, .day], from: date)
        return "\(c.year ?? 0)-\(c.month ?? 0)-\(c.day ?? 0)"
    }

    // MARK: On this day

    struct OnThisDay: Equatable { let entry: Entry; let label: String }

    /// Non-archived entries written on today's day of the month, at least a month ago.
    /// Whole-year anniversaries first, then the most recent.
    static func onThisDay(_ entries: [Entry], now: Date = Date()) -> OnThisDay? {
        let cal = Calendar.current
        let today = cal.dateComponents([.year, .month, .day], from: now)
        var found: [(Entry, Int)] = []
        for e in entries where !e.isArchived {
            let d = cal.dateComponents([.year, .month, .day], from: e.createdDate)
            guard d.day == today.day else { continue }
            let months = ((today.year ?? 0) - (d.year ?? 0)) * 12 + (today.month ?? 0) - (d.month ?? 0)
            if months >= 1 { found.append((e, months)) }
        }
        found.sort { a, b in
            let ya = a.1 % 12 == 0 ? 0 : 1, yb = b.1 % 12 == 0 ? 0 : 1
            return ya != yb ? ya < yb : a.1 < b.1
        }
        guard let (e, m) = found.first else { return nil }
        let label: String
        if m % 12 == 0 { label = m == 12 ? "A year ago today" : "\(m / 12) years ago today" }
        else { label = m == 1 ? "A month ago today" : "\(m) months ago today" }
        return OnThisDay(entry: e, label: label)
    }

    // MARK: Lists

    /// The sidebar list: archive view or not, kind filter, tag filter and search; pinned first, then newest.
    static func visible(_ entries: [Entry], filter: String, tag: String?, query: String, archived: Bool) -> [Entry] {
        let q = query.trimmingCharacters(in: .whitespaces).lowercased()
        return entries
            .filter { $0.isArchived == archived }
            .filter { filter == "all" || $0.kind == filter }
            .filter { tag == nil || MarkdownText.tags($0.body).contains(tag!) }
            .filter { q.isEmpty || ($0.title + " " + MarkdownText.plain($0.body)).lowercased().contains(q) }
            .sorted { a, b in a.isPinned != b.isPinned ? a.isPinned : a.created > b.created }
    }

    /// Up to ten tags, most used first, counted over non-archived entries.
    static func topTags(_ entries: [Entry]) -> [String] {
        var counts: [String: Int] = [:]
        for e in entries where !e.isArchived { for t in MarkdownText.tags(e.body) { counts[t, default: 0] += 1 } }
        return counts.keys.sorted { counts[$0]! != counts[$1]! ? counts[$0]! > counts[$1]! : $0 < $1 }.prefix(10).map { $0 }
    }

    /// A file-name-safe version of a title.
    static func slug(_ title: String) -> String {
        let lowered = (title.isEmpty ? "entry" : title).lowercased()
        var out = "", dash = false
        for ch in lowered {
            if ch.isLetter || ch.isNumber { out.append(ch); dash = false }
            else if !dash && !out.isEmpty { out.append("-"); dash = true }
        }
        while out.hasSuffix("-") { out.removeLast() }
        return out.isEmpty ? "entry" : out
    }
}
