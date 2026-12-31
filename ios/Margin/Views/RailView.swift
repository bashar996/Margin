import SwiftUI

/// The rail: every control along the right edge, where the thumb already is.
/// Navigation at the top, writing tools in the middle, new entry and the three tabs at the bottom.
/// It is the same on a narrow and a wide screen; only what is relevant shows.
struct RailView: View {
    let wide: Bool
    /// The height the rail has, which shrinks when the keyboard is up.
    let height: CGFloat
    /// 60 pt, or the width of the system's status strip when the rail shares it.
    var width: CGFloat = AppShell.railWidth
    /// Room to leave at the top for the clock and status when they sit in the same strip.
    var statusClearance: CGFloat = 0
    @Environment(Store.self) private var store
    @Environment(Nav.self) private var nav
    @Environment(\.palette) private var palette

    var body: some View {
        let hasEntry = store.entry(store.selectedID) != nil
        let compactSheet = !wide && nav.sheet != nil
        let entryShown = hasEntry && (wide || nav.showingEntry) && !compactSheet

        // With the keyboard up there is less rail. What you need while writing stays (Undo, Redo, Aa, Hide keyboard,
        // and Back on a narrow screen); the tabs and then the top controls go if they don't fit.
        // Each control is 44 pt plus 2 pt of spacing; the tabs and their rule need about 152 pt.
        let room = height - 18 - statusClearance
        let writing: CGFloat = (entryShown ? 4 : 1) * 46
        let topGroup: CGFloat = (wide ? (entryShown ? 2 : 1) : 1) * 46
        let showTop = !nav.keyboardUp || !wide || room >= writing + topGroup
        let tabs = !nav.keyboardUp || room >= writing + topGroup + 152

        column(entryShown: entryShown, compactSheet: compactSheet, top: showTop, tabs: tabs)
            .frame(maxHeight: .infinity)
            .background(palette.paper2.color.ignoresSafeArea())
            .overlay(alignment: .leading) {
                Rectangle().fill(palette.line.color).frame(width: 1).ignoresSafeArea()
            }
            .accessibilityElement(children: .contain)
            .accessibilityLabel("Controls")
    }

    private func column(entryShown: Bool, compactSheet: Bool, top showTop: Bool, tabs: Bool) -> some View {
        VStack(spacing: 2) {
            if showTop { top(entryShown: entryShown, compactSheet: compactSheet) }
            Spacer(minLength: 0)
            if entryShown { tools }
            if nav.keyboardUp {
                button("keyboard.chevron.compact.down", "Hide keyboard") { nav.endEditing() }
            } else {
                newEntry
            }
            if tabs {
                Rectangle().fill(palette.line.color).frame(width: 28, height: 1).padding(.vertical, 6)
                ForEach(AppTab.allCases) { tab in tabButton(tab) }
            }
        }
        .padding(.top, 8 + statusClearance)
        .padding(.bottom, 10)
        .frame(width: width)
    }

    @ViewBuilder
    private func top(entryShown: Bool, compactSheet: Bool) -> some View {
        if compactSheet {
            button("xmark", "Close") { nav.sheet = nil }
        } else if !wide && nav.showingEntry {
            button("chevron.left", "Back to \(nav.tab.label)") {
                nav.endEditing()
                nav.showingEntry = false
            }
        }
        if wide {
            button("sidebar.left", nav.listHidden ? "Show the list" : "Hide the list", on: nav.listHidden) {
                nav.listHidden.toggle()
                if nav.listHidden { nav.sheet = nil }
            }
        }
        if entryShown {
            button("ellipsis.circle", "Entry details", on: wide && nav.sheet == .details) { nav.toggle(.details) }
        }
        if !wide && !nav.showingEntry && !compactSheet {
            button("slider.horizontal.3", "Settings") { nav.toggle(.settings) }
        }
    }

    /// Undo, redo and the format panel. They act on the entry without taking the caret from it.
    private var tools: some View {
        VStack(spacing: 2) {
            button("arrow.uturn.backward", "Undo") { nav.editor.undo() }
            button("arrow.uturn.forward", "Redo") { nav.editor.redo() }
            Button { nav.editor.setPanel(!nav.editor.panelOpen) } label: {
                Text("Aa")
                    .font(.margin(Fonts.display, 23))
                    .foregroundStyle(palette.ink.color)
                    .frame(width: 44, height: 44)
                    .background(
                        RoundedRectangle(cornerRadius: 12, style: .continuous)
                            .fill(nav.editor.panelOpen ? palette.active.color : Color.clear)
                    )
            }
            .buttonStyle(PressStyle())
            .accessibilityLabel("Formatting")
            .accessibilityAddTraits(nav.editor.panelOpen ? .isSelected : [])
        }
    }

    private var newEntry: some View {
        Button { nav.compose(in: store) } label: {
            Image(systemName: "plus")
                .font(.system(size: 17, weight: .medium))
                .foregroundStyle(palette.paper.color)
                .frame(width: 44, height: 44)
                .background(Circle().fill(palette.ink.color))
                .shadow(color: .black.opacity(0.22), radius: 5, y: 3)
        }
        .buttonStyle(.plain)
        .padding(.top, 6)
        .padding(.bottom, 2)
        .accessibilityLabel("New entry")
    }

    private func tabButton(_ tab: AppTab) -> some View {
        let on = nav.tab == tab
        return Button { nav.go(tab) } label: {
            Image(systemName: tab.symbol)
                .font(.system(size: 18, weight: .regular))
                .foregroundStyle((on ? palette.ink : palette.ink2).color)
                .frame(width: 44, height: 44)
                .background(
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .fill(on ? palette.active.color : Color.clear)
                )
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel(tab.label)
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    private func button(_ symbol: String, _ name: String, on: Bool = false, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 18, weight: .regular))
                .foregroundStyle((on ? palette.ink : palette.ink2).color)
                .frame(width: 44, height: 44)
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel(name)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}
