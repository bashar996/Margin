import SwiftUI

/// The Look back tab: how often you have written, what you wrote on this day, your tags and the archive.
struct LookBackView: View {
    let wide: Bool
    @Environment(Store.self) private var store
    @Environment(Nav.self) private var nav
    @Environment(\.palette) private var palette

    private static let since: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_GB")
        f.dateFormat = "d MMMM y"
        return f
    }()

    var body: some View {
        let data = Streak.data(days: store.writtenDays, entries: store.entries)
        let otd = store.settings.otd ? Content.onThisDay(store.entries) : nil
        let tags = tagCounts
        let archived = store.entries.filter(\.isArchived).count

        VStack(alignment: .leading, spacing: 30) {
            stats(data)
            calendar(data)
            if let otd { onThisDay(otd) }
            if !tags.isEmpty { tagList(tags) }
            if archived > 0 {
                ActionRow(label: "Archive", hint: archived == 1 ? "1 entry" : "\(archived) entries") {
                    nav.showArchived = true
                    nav.tag = nil
                    nav.filter = "all"
                    nav.tab = .entries
                }
                .overlay(alignment: .top) { Rectangle().fill(palette.line.color).frame(height: 1) }
            }
        }
        .padding(EdgeInsets(top: 14, leading: 22, bottom: 36, trailing: 22))
    }

    private struct TagCount: Identifiable {
        let tag: String
        let count: Int
        var id: String { tag }
    }

    /// Every tag with how many entries carry it, most used first.
    private var tagCounts: [TagCount] {
        var counts: [String: Int] = [:]
        for e in store.entries where !e.isArchived {
            for t in MarkdownText.tags(e.body) { counts[t, default: 0] += 1 }
        }
        return counts
            .map { TagCount(tag: $0.key, count: $0.value) }
            .sorted { $0.count != $1.count ? $0.count > $1.count : $0.tag < $1.tag }
    }

    private func stats(_ data: StreakData) -> some View {
        let words = store.entries.reduce(0) { $0 + MarkdownText.wordCount($1.body) }
        let wordsLabel = words.formatted(.number.locale(Locale(identifier: "en_GB")))
        return HStack(alignment: .top, spacing: 14) {
            stat("\(data.streak)", data.streak == 1 ? "day in a row" : "days in a row")
            stat("\(data.written)", "days written in 18 weeks")
            stat(wordsLabel, "words in Margin")
        }
    }

    private func stat(_ value: String, _ label: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(value)
                .font(.margin(Fonts.display, 38))
                .foregroundStyle(palette.ink.color)
                .lineLimit(1)
                .minimumScaleFactor(0.5)
            Text(label)
                .font(.margin(Fonts.ui, 12.5))
                .foregroundStyle(palette.ink2.color)
                .lineSpacing(2)
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }

    private func calendar(_ data: StreakData) -> some View {
        let weeks = data.months.count
        let first = store.entries.map(\.created).min() ?? nowMillis()
        return VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 5) {
                ForEach(0..<weeks, id: \.self) { w in
                    Color.clear
                        .frame(height: 15)
                        .frame(maxWidth: .infinity)
                        .overlay(alignment: .leading) {
                            Text(data.months[w])
                                .font(.margin(Fonts.ui, 12))
                                .foregroundStyle(palette.ink2.color)
                                .fixedSize()
                        }
                }
            }
            .accessibilityHidden(true)

            HStack(alignment: .top, spacing: 5) {
                ForEach(0..<weeks, id: \.self) { w in
                    VStack(spacing: 5) {
                        ForEach(0..<7, id: \.self) { d in
                            cell(data.cells[w * 7 + d])
                        }
                    }
                    .frame(maxWidth: .infinity)
                }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Writing calendar, last \(weeks) weeks: \(data.written) days written")

            Text("Writing here since \(Self.since.string(from: Date(timeIntervalSince1970: first / 1000))).")
                .font(.margin(Fonts.text, 16, italic: true))
                .foregroundStyle(palette.ink2.color)
                .padding(.top, 6)
        }
    }

    private func cell(_ c: StreakData.Cell) -> some View {
        let fill: Color = c.future ? .clear : c.wrote ? palette.accent.color : palette.active.color
        return Circle()
            .fill(fill)
            .aspectRatio(1, contentMode: .fit)
            .overlay {
                if c.isToday { Circle().strokeBorder(palette.ink3.color, lineWidth: 1.5).padding(-3) }
            }
    }

    private func onThisDay(_ otd: Content.OnThisDay) -> some View {
        Button { nav.open(otd.entry.id, in: store, wide: wide) } label: {
            VStack(alignment: .leading, spacing: 6) {
                Text(otd.label).marginLabel(palette)
                Text(otd.entry.title.isEmpty ? "Untitled" : otd.entry.title)
                    .font(.margin(Fonts.text, 18))
                    .foregroundStyle(palette.ink.color)
                    .multilineTextAlignment(.leading)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(EdgeInsets(top: 15, leading: 16, bottom: 16, trailing: 16))
            .overlay(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .strokeBorder(palette.ink3.color, style: StrokeStyle(lineWidth: 1, dash: [4, 3]))
            )
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle(radius: 14))
    }

    private func tagList(_ tags: [TagCount]) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("Tags").marginLabel(palette)
            Flow(spacing: 6) {
                ForEach(tags) { t in
                    Button {
                        nav.tag = t.tag
                        nav.filter = "all"
                        nav.showArchived = false
                        nav.tab = .entries
                    } label: {
                        HStack(alignment: .firstTextBaseline, spacing: 6) {
                            Text("#" + t.tag).font(.margin(Fonts.ui, 15.5)).foregroundStyle(palette.accentInk.color)
                            Text("\(t.count)").font(.margin(Fonts.ui, 12.5)).foregroundStyle(palette.ink2.color)
                        }
                        .padding(.horizontal, 8)
                        .frame(height: 44)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Tag \(t.tag), \(t.count) \(t.count == 1 ? "entry" : "entries")")
                }
            }
            .padding(.horizontal, -8)
        }
    }
}
