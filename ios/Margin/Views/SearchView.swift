import SwiftUI

/// The Search tab: every entry by title and text, archived ones included, and a way to start a new one from what was typed.
struct SearchView: View {
    let wide: Bool
    @Environment(Store.self) private var store
    @Environment(Nav.self) private var nav
    @Environment(\.palette) private var palette
    @FocusState private var focused: Bool

    var body: some View {
        @Bindable var nav = nav
        let raw = nav.query.trimmingCharacters(in: .whitespaces)
        let found = results(raw)

        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                Image(systemName: "magnifyingglass")
                    .font(.system(size: 17))
                    .foregroundStyle(palette.ink2.color)
                    .accessibilityHidden(true)
                TextField("", text: $nav.query, prompt: Text("Titles and text").foregroundColor(palette.ink2.color))
                    .font(.margin(Fonts.ui, 16))
                    .foregroundStyle(palette.ink.color)
                    .focused($focused)
                    .submitLabel(.search)
                    .autocorrectionDisabled()
                    .onSubmit { if let first = found.first { nav.open(first.id, in: store, wide: wide) } else if !raw.isEmpty { create(raw) } }
                    .accessibilityLabel("Search entries")
                if !nav.query.isEmpty {
                    Button { nav.query = ""; focused = true } label: {
                        Image(systemName: "xmark.circle.fill")
                            .font(.system(size: 16))
                            .foregroundStyle(palette.ink2.color)
                            .frame(width: 44, height: 44)
                    }
                    .buttonStyle(.plain)
                    .padding(.trailing, -12)
                    .accessibilityLabel("Clear search")
                }
            }
            .padding(.horizontal, 14)
            .frame(height: 46)
            .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(palette.hover.color))

            VStack(alignment: .leading, spacing: 0) {
                ForEach(found) { e in resultRow(e) }
                if !raw.isEmpty {
                    Button { create(raw) } label: {
                        rowLabel(glyph: "+", glyphColor: palette.ink2.color, title: "New entry “\(raw)”", meta: "")
                    }
                    .buttonStyle(PressStyle(radius: 10))
                }
                if found.isEmpty && raw.isEmpty {
                    Text("No entries yet.")
                        .font(.margin(Fonts.text, 17, italic: true))
                        .foregroundStyle(palette.ink2.color)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 36)
                }
            }
            .padding(.top, 6)
        }
        .padding(EdgeInsets(top: 8, leading: 16, bottom: 36, trailing: 16))
        .onAppear { focused = true }
    }

    private func results(_ raw: String) -> [Entry] {
        let q = raw.lowercased()
        let all = store.entries.filter { e in
            q.isEmpty
                || (e.title.isEmpty ? "untitled" : e.title.lowercased()).contains(q)
                || MarkdownText.plain(e.body).lowercased().contains(q)
        }
        return Array(all.prefix(30))
    }

    private func create(_ title: String) {
        nav.compose(in: store, title: title)
    }

    private func resultRow(_ e: Entry) -> some View {
        let hasIcon = !(e.icon ?? "").isEmpty
        return Button { nav.open(e.id, in: store, wide: wide) } label: {
            rowLabel(
                glyph: hasIcon ? (e.icon ?? "") + Content.textGlyph : "•",
                glyphColor: hasIcon ? palette.accent.color : Palette.kindColor(e.kind).color,
                title: e.title.isEmpty ? "Untitled" : e.title,
                meta: (e.isArchived ? "Archived · " : "") + Content.dateLabel(e.created))
        }
        .buttonStyle(PressStyle(radius: 10))
    }

    private func rowLabel(glyph: String, glyphColor: Color, title: String, meta: String) -> some View {
        HStack(spacing: 12) {
            Text(glyph)
                .font(.margin(Fonts.display, 20))
                .foregroundStyle(glyphColor)
                .frame(width: 22)
                .accessibilityHidden(true)
            Text(title)
                .font(.margin(Fonts.text, 17))
                .foregroundStyle(palette.ink.color)
                .lineLimit(1)
                .frame(maxWidth: .infinity, alignment: .leading)
            if !meta.isEmpty {
                Text(meta).font(.margin(Fonts.ui, 12.5)).foregroundStyle(palette.ink2.color)
            }
        }
        .padding(.horizontal, 8)
        .frame(minHeight: 52)
        .contentShape(Rectangle())
    }
}
