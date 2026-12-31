import Foundation

/// The figures behind the Look back tab: the current streak and an 18-week calendar. Same rules as the desktop app.
struct StreakData: Equatable {
    struct Cell: Equatable, Identifiable {
        let id: Int
        let wrote: Bool
        let future: Bool
        let isToday: Bool
        let label: String
    }

    var streak = 0
    var written = 0
    /// Column-major: seven cells (Monday to Sunday) for each week, oldest week first.
    var cells: [Cell] = []
    /// One label per week; empty unless the week starts a new month.
    var months: [String] = []
}

enum Streak {
    private static let gb = Locale(identifier: "en_GB")
    private static func formatter(_ format: String) -> DateFormatter {
        let f = DateFormatter(); f.locale = gb; f.dateFormat = format; return f
    }
    private static let month = formatter("MMM")
    private static let dayMonth = formatter("d MMM")

    /// `days` are the day keys on which something was written (`days.json`); entry creation days count too.
    static func data(days stored: Set<String>, entries: [Entry], now: Date = Date(), weeks: Int = 18) -> StreakData {
        let cal = Calendar.current
        var days = stored
        for e in entries { days.insert(Content.dayKey(e.createdDate)) }

        let today = cal.startOfDay(for: now)
        func shift(_ d: Date, _ n: Int) -> Date { cal.date(byAdding: .day, value: n, to: d) ?? d }

        // The streak may end yesterday: today only breaks it once it is over.
        var d = today
        if !days.contains(Content.dayKey(d)) { d = shift(d, -1) }
        var out = StreakData()
        while days.contains(Content.dayKey(d)), out.streak < 10_000 { out.streak += 1; d = shift(d, -1) }

        // Weeks run Monday to Sunday; the last column is the current week.
        let mondayOffset = (cal.component(.weekday, from: today) + 5) % 7
        let start = shift(today, -mondayOffset - (weeks - 1) * 7)
        var previousMonth = -1
        for i in 0..<(weeks * 7) {
            let x = shift(start, i)
            if i % 7 == 0 {
                let m = cal.component(.month, from: x)
                out.months.append(m != previousMonth ? month.string(from: x) : "")
                previousMonth = m
            }
            let future = x > today
            let wrote = !future && days.contains(Content.dayKey(x))
            if wrote { out.written += 1 }
            out.cells.append(.init(id: i, wrote: wrote, future: future, isToday: x == today, label: dayMonth.string(from: x) + (wrote ? ", wrote" : "")))
        }
        return out
    }
}
