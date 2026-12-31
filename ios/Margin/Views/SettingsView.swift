import SwiftUI

/// The contents of the Settings sheet. `SheetView` supplies the title and the scrolling.
struct SettingsView: View {
    @Environment(Store.self) private var store
    @Environment(\.palette) private var palette

    private let shortcuts = [
        ("#", "Heading"), ("##", "Subheading"), (">", "Quote"), ("-", "List"),
        ("1.", "Numbered list"), ("[]", "Checklist"), ("---", "Divider"),
    ]

    var body: some View {
        @Bindable var store = store

        VStack(alignment: .leading, spacing: 26) {
            section("Appearance") {
                HStack(alignment: .top, spacing: 8) {
                    themeCard("Paper", sub: "Warm daylight", left: .paperTheme, right: .paperTheme)
                    themeCard("Night", sub: "Late hours", left: .nightTheme, right: .nightTheme)
                    themeCard("System", sub: "Follows device", left: .paperTheme, right: .nightTheme)
                }
            }

            section("Writing font") {
                Segments(ids: ["Serif", "Sans"], selection: store.settings.font, name: "Writing font", onSelect: { id in
                    store.settings.font = id
                }) { id in
                    Text(id == "Sans" ? "Instrument Sans" : "Newsreader")
                        .font(.margin(id == "Sans" ? Fonts.ui : Fonts.text, 16))
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                }
            }

            section("Text size") {
                Segments(ids: Fonts.sizes.map { $0.id }, selection: store.settings.textSize, name: "Text size", onSelect: { id in
                    store.settings.textSize = id
                }) { id in
                    HStack(alignment: .firstTextBaseline, spacing: 7) {
                        // Each "Aa" is drawn at its own size, whatever the current setting.
                        Text("Aa").font(.exact(Fonts.display, 19 * Fonts.scale(for: id)))
                        Text(id).font(.margin(Fonts.ui, 13.5)).lineLimit(1).minimumScaleFactor(0.8)
                    }
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(id)
                }
            }

            VStack(spacing: 0) {
                toggle("Daily prompt", sub: "A new question each morning, above your entries", isOn: $store.settings.prompt)
                toggle("On this day", sub: "Resurface what you wrote a month or a year ago", isOn: $store.settings.otd)
            }
            .overlay(alignment: .top) { Rectangle().fill(palette.line.color).frame(height: 1) }

            SyncSettingsView()

            VStack(alignment: .leading, spacing: 14) {
                Text("Writing shortcuts").marginLabel(palette)
                Text("Type at the start of a line, then a space.")
                    .font(.margin(Fonts.ui, 13.5)).foregroundStyle(palette.ink2.color)
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], alignment: .leading, spacing: 10) {
                    ForEach(shortcuts.indices, id: \.self) { i in
                        let s = shortcuts[i]
                        HStack(spacing: 12) {
                            Text(s.0).font(.system(size: 13, design: .monospaced)).foregroundStyle(palette.ink2.color)
                                .frame(width: 36, alignment: .leading)
                            Text(s.1).font(.margin(Fonts.ui, 14)).foregroundStyle(palette.ink.color)
                        }
                    }
                }
                Text("Bold, italic, highlights, links and more are under Aa in the rail.")
                    .font(.margin(Fonts.ui, 13.5)).foregroundStyle(palette.ink2.color)
            }
        }
        .padding(EdgeInsets(top: 10, leading: 22, bottom: 44, trailing: 22))
        .frame(maxWidth: .infinity, alignment: .leading)
        .tint(palette.accent.color)
    }

    private func section<C: View>(_ title: String, @ViewBuilder _ content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title).marginLabel(palette)
            content()
        }
    }

    private func themeCard(_ id: String, sub: String, left: Palette, right: Palette) -> some View {
        let on = store.settings.theme == id
        return Button { store.settings.theme = id } label: {
            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 0) {
                    miniPage(left)
                    if left.isDark != right.isDark { miniPage(right) }
                }
                .frame(height: 64)
                .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).strokeBorder(Color.gray.opacity(0.25), lineWidth: 1))
                VStack(alignment: .leading, spacing: 2) {
                    Text(id).font(.margin(Fonts.ui, 15)).foregroundStyle(palette.ink.color)
                    Text(sub).font(.margin(Fonts.ui, 12.5)).foregroundStyle(palette.ink2.color)
                        .lineLimit(2).fixedSize(horizontal: false, vertical: true)
                }
                .padding(.horizontal, 2)
            }
            .padding(6)
            .frame(maxWidth: .infinity, alignment: .leading)
            .overlay(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .strokeBorder((on ? palette.ink : palette.line).color, lineWidth: on ? 2 : 1)
            )
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(id), \(sub)")
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    private func miniPage(_ p: Palette) -> some View {
        // The bars shrink with the card, so three cards fit a 320 pt column.
        VStack(alignment: .leading, spacing: 6) {
            Capsule().fill(p.ink.color).frame(maxWidth: 30).frame(height: 5)
            Capsule().fill(p.ink3.color.opacity(0.45)).frame(maxWidth: 44).frame(height: 3)
            Capsule().fill(p.ink3.color.opacity(0.45)).frame(maxWidth: 36).frame(height: 3)
        }
        .padding(8)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(p.paper.color)
        .clipped()
    }

    private func toggle(_ label: String, sub: String, isOn: Binding<Bool>) -> some View {
        Toggle(isOn: isOn) {
            VStack(alignment: .leading, spacing: 3) {
                Text(label).font(.margin(Fonts.ui, 15.5)).foregroundStyle(palette.ink.color)
                Text(sub).font(.margin(Fonts.ui, 13.5)).foregroundStyle(palette.ink2.color).lineSpacing(2)
            }
        }
        .tint(palette.ink.color)
        .padding(.vertical, 12)
        .overlay(alignment: .bottom) { Rectangle().fill(palette.line.color).frame(height: 1) }
    }
}
