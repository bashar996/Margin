import SwiftUI

struct SettingsView: View {
    @Environment(Store.self) private var store
    @Environment(\.palette) private var palette
    @Environment(\.dismiss) private var dismiss

    private let shortcuts = [
        ("#", "Heading"), ("##", "Subheading"), (">", "Quote"), ("-", "List"),
        ("1.", "Numbered list"), ("[]", "Checklist"), ("---", "Divider"),
    ]

    var body: some View {
        @Bindable var store = store
        let ink = Color(uiColor: palette.ink), ink3 = Color(uiColor: palette.ink3)

        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 30) {
                    section("Theme") {
                        HStack(alignment: .top, spacing: 12) {
                            themeCard("Paper", sub: "Warm daylight", left: .paperTheme, right: .paperTheme)
                            themeCard("Night", sub: "Late hours", left: .nightTheme, right: .nightTheme)
                            themeCard("System", sub: "Follow iPhone", left: .paperTheme, right: .nightTheme)
                        }
                    }

                    section("Writing font") {
                        HStack(spacing: 2) {
                            fontOption("Serif", family: Fonts.text, label: "Newsreader")
                            fontOption("Sans", family: Fonts.ui, label: "Instrument Sans")
                        }
                        .padding(3)
                        .background(RoundedRectangle(cornerRadius: 10).fill(Color(uiColor: palette.hover)))
                    }

                    VStack(spacing: 18) {
                        toggle("Daily prompt", sub: "A new question each morning, above your entries", isOn: $store.settings.prompt)
                        toggle("On this day", sub: "Resurface what you wrote a month or a year ago", isOn: $store.settings.otd)
                    }

                    SyncSettingsView()

                    VStack(alignment: .leading, spacing: 14) {
                        Text("WRITING SHORTCUTS").font(.margin(Fonts.ui, 11)).tracking(0.9).foregroundStyle(ink3)
                        Text("Type at the start of a line, then a space.")
                            .font(.margin(Fonts.ui, 13)).foregroundStyle(ink3)
                        LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], alignment: .leading, spacing: 10) {
                            ForEach(shortcuts.indices, id: \.self) { i in
                                let s = shortcuts[i]
                                HStack(spacing: 12) {
                                    Text(s.0).font(.system(size: 13, design: .monospaced)).foregroundStyle(Color(uiColor: palette.ink2))
                                        .frame(width: 36, alignment: .leading)
                                    Text(s.1).font(.margin(Fonts.ui, 14)).foregroundStyle(ink)
                                }
                            }
                        }
                        Text("Bold, italic, highlights and links are in the bar above the keyboard.")
                            .font(.margin(Fonts.ui, 13)).foregroundStyle(ink3)
                    }
                    .padding(.top, 22)
                    .overlay(alignment: .top) { Rectangle().fill(Color(uiColor: palette.line)).frame(height: 1) }
                }
                .padding(22)
            }
            .background(Color(uiColor: palette.paper).ignoresSafeArea())
            .navigationTitle("Settings")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } }
            }
        }
        .tint(Color(uiColor: palette.accent))
    }

    private func section<C: View>(_ title: String, @ViewBuilder _ content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(title.uppercased()).font(.margin(Fonts.ui, 11)).tracking(0.9).foregroundStyle(Color(uiColor: palette.ink3))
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
                .frame(height: 78)
                .clipShape(RoundedRectangle(cornerRadius: 10))
                .overlay(RoundedRectangle(cornerRadius: 10).strokeBorder(Color(uiColor: on ? palette.accent : palette.line), lineWidth: on ? 2 : 1))
                VStack(alignment: .leading, spacing: 2) {
                    Text(id).font(.margin(Fonts.ui, 14, weight: .medium)).foregroundStyle(Color(uiColor: palette.ink))
                    Text(sub).font(.margin(Fonts.ui, 12)).foregroundStyle(Color(uiColor: palette.ink3))
                }
                .padding(.leading, 2)
            }
        }
        .buttonStyle(.plain)
        .frame(maxWidth: .infinity)
    }

    private func miniPage(_ p: Palette) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Aa").font(.margin(Fonts.display, 17)).foregroundStyle(Color(uiColor: p.ink))
            ForEach([0.9, 0.75, 0.82], id: \.self) { w in
                GeometryReader { g in Capsule().fill(Color(uiColor: p.ink3).opacity(0.35)).frame(width: g.size.width * w, height: 3) }
                    .frame(height: 3)
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(Color(uiColor: p.paper))
    }

    private func fontOption(_ id: String, family: String, label: String) -> some View {
        let on = store.settings.font == id
        return Button { store.settings.font = id } label: {
            HStack(spacing: 10) {
                Text("Aa").font(.margin(family, 20))
                Text(label).font(.margin(Fonts.ui, 13.5))
            }
            .foregroundStyle(Color(uiColor: on ? palette.ink : palette.ink2))
            .frame(maxWidth: .infinity, minHeight: 44)
            .background(RoundedRectangle(cornerRadius: 7).fill(on ? Color(uiColor: palette.raised) : Color.clear)
                .shadow(color: .black.opacity(on ? 0.08 : 0), radius: 1, y: 1))
        }
        .buttonStyle(.plain)
    }

    private func toggle(_ label: String, sub: String, isOn: Binding<Bool>) -> some View {
        Toggle(isOn: isOn) {
            VStack(alignment: .leading, spacing: 3) {
                Text(label).font(.margin(Fonts.ui, 15, weight: .medium)).foregroundStyle(Color(uiColor: palette.ink))
                Text(sub).font(.margin(Fonts.ui, 12.5)).foregroundStyle(Color(uiColor: palette.ink3))
            }
        }
        .tint(Color(uiColor: palette.accent))
    }
}
