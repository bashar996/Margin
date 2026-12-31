import Observation
import SwiftUI
import UIKit

/// The three top-level places. They sit at the bottom of the rail.
enum AppTab: String, CaseIterable, Identifiable {
    case entries, lookBack, search

    var id: String { rawValue }
    var label: String {
        switch self {
        case .entries: return "Entries"
        case .lookBack: return "Look back"
        case .search: return "Search"
        }
    }
    var symbol: String {
        switch self {
        case .entries: return "doc.plaintext"
        case .lookBack: return "clock.arrow.circlepath"
        case .search: return "magnifyingglass"
        }
    }
}

/// What can cover the list: a sheet on a narrow screen, the left column on a wide one.
enum AppSheet: String, Identifiable {
    case details, settings, history

    var id: String { rawValue }
    var title: String {
        switch self {
        case .details: return "Entry"
        case .settings: return "Settings"
        case .history: return "History"
        }
    }
}

/// Where the person is in the app. One instance, shared by every screen.
@MainActor
@Observable
final class Nav {
    var tab: AppTab = .entries
    /// Narrow screens show one pane at a time: the list, or the entry over it.
    var showingEntry = false
    var sheet: AppSheet?
    /// Wide screens only: the list is tucked away so the entry has the whole display.
    var listHidden = false
    var filter = "all"
    var tag: String?
    var showArchived = false
    var query = ""
    var keyboardUp = false
    let editor = EditorBridge()

    func open(_ id: String, in store: Store, wide: Bool) {
        if store.selectedID != id { endEditing() }
        store.selectedID = id
        showingEntry = true
        if !wide { sheet = nil }
    }

    func compose(in store: Store, title: String = "", kind: String? = nil) {
        endEditing()
        store.newEntry(title: title, kind: kind ?? (filter == "all" ? "reflection" : filter))
        tab = .entries
        showingEntry = true
        sheet = nil
        showArchived = false
        tag = nil
        query = ""
    }

    func toggle(_ s: AppSheet) {
        endEditing()
        sheet = sheet == s ? nil : s
        if sheet != nil { listHidden = false }
    }

    func go(_ t: AppTab) {
        tab = t
        showingEntry = false
        listHidden = false
        sheet = nil
        if t != .search { query = "" }
    }

    /// Puts the keyboard (or the format panel) away, whichever field has it.
    func endEditing() {
        UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
    }
}

/// The line between the writing surface (UIKit) and the rail and format panel (SwiftUI).
/// The editor fills in the actions when it appears and keeps `block` and `panelOpen` current.
@MainActor
@Observable
final class EditorBridge {
    /// The kind of block the caret is in.
    var block: BlockKind = .paragraph
    /// The caret is inside a code block, or inside a callout.
    var inCode = false
    var inCallout = false
    /// The format panel is standing in for the keyboard.
    var panelOpen = false
    /// How far the entry pane is from the screen's left and right edges. The format panel is as wide as the
    /// keyboard it replaces; it uses these to sit under the entry, as in the design.
    var entryLeading: CGFloat = 0
    var entryTrailing: CGFloat = 0

    @ObservationIgnored var perform: (FormatAction) -> Void = { _ in }
    @ObservationIgnored var undo: () -> Void = {}
    @ObservationIgnored var redo: () -> Void = {}
    @ObservationIgnored var setPanel: (Bool) -> Void = { _ in }
}

/// The whole app: list and entry side by side or one at a time, and a rail of controls on the right edge.
///
/// The layout follows the space it is given, never the device or its orientation:
/// under 700 pt wide it shows one pane at a time, from 700 pt it shows the list beside the entry.
/// Both panes stay in the hierarchy and are only moved, so folding or unfolding keeps the entry,
/// the caret and the undo history.
struct AppShell: View {
    @Environment(Store.self) private var store
    @Environment(\.palette) private var palette
    @State private var nav = Nav()

    static let railWidth: CGFloat = 60
    static let listWidth: CGFloat = 320
    static let wideFrom: CGFloat = 700
    /// Some displays (the unfolded iPhone Duo) keep the clock and status in a strip down the trailing edge
    /// instead of along the top. From this width of strip, the rail moves into it and sits under the status,
    /// so there is one column of chrome on that edge, not two.
    static let statusStripFrom: CGFloat = 44
    /// How far down that strip the status reaches.
    static let statusClearance: CGFloat = 104

    /// Where everything goes for the space at hand.
    private struct Frame: Equatable {
        var wide = false
        var contentW: CGFloat = 0
        var listW: CGFloat = 0
        var entryX: CGFloat = 0
        var entryW: CGFloat = 0
        var railW: CGFloat = 0
        /// The width the panes and rail take together, from the leading edge.
        var usedW: CGFloat = 0
        var sharesStatusStrip = false
        /// How far down the rail starts, below the camera and status when they are on that edge.
        var clearance: CGFloat = 0
        /// The entry pane's distance from the screen's left and right edges.
        var entryLeading: CGFloat = 0
        var entryTrailing: CGFloat = 0
    }

    /// The folded iPhone Duo has its camera and status in the top trailing corner and reports no inset for them,
    /// only a region that is taken. Returns how far down that region reaches in the column that starts at `x`.
    private func occlusion(_ geo: GeometryProxy, from x: CGFloat) -> CGFloat {
        guard #available(iOS 27.1, *) else { return 0 }
        return geo.reservedRegions(kind: .occlusion)
            .filter { $0.frame.maxX > x && $0.frame.minY < geo.size.height / 3 }
            .map { max(0, $0.frame.maxY + $0.margins.bottom) }
            .max() ?? 0
    }

    private func measure(_ geo: GeometryProxy) -> Frame {
        var f = Frame()
        let strip = geo.safeAreaInsets.trailing
        f.sharesStatusStrip = strip >= Self.statusStripFrom
        f.railW = f.sharesStatusStrip ? max(strip, Self.railWidth) : Self.railWidth
        f.usedW = geo.size.width - (f.sharesStatusStrip ? 0 : strip)
        f.clearance = max(f.sharesStatusStrip ? Self.statusClearance : 0, occlusion(geo, from: f.usedW - f.railW))
        f.contentW = max(0, f.usedW - f.railW)
        f.wide = f.contentW + Self.railWidth >= Self.wideFrom
        f.listW = f.wide ? min(Self.listWidth, f.contentW * 0.45) : f.contentW
        let listShown = f.wide && !nav.listHidden
        f.entryX = f.wide ? (listShown ? f.listW : 0) : (nav.showingEntry ? 0 : f.contentW)
        f.entryW = f.wide ? f.contentW - (listShown ? f.listW : 0) : f.contentW
        f.entryLeading = geo.safeAreaInsets.leading + (f.wide ? f.entryX : 0)
        f.entryTrailing = f.railW + (f.sharesStatusStrip ? 0 : strip)
        return f
    }

    var body: some View {
        GeometryReader { geo in
            let f = measure(geo)
            HStack(spacing: 0) {
                panes(f)
                // Above the panes: a pane that is off to the side slides under the rail.
                RailView(wide: f.wide, height: geo.size.height, width: f.railW, statusClearance: f.clearance)
                    .zIndex(1)
            }
            .frame(width: f.usedW, alignment: .leading)
            .onChange(of: f.wide, initial: true) { _, isWide in settle(wide: isWide) }
            .onChange(of: store.selectedID) { _, _ in settle(wide: f.wide) }
            .onChange(of: f, initial: true) { _, now in
                // The format panel is as wide as the screen: tell it where the entry is.
                nav.editor.entryLeading = now.entryLeading
                nav.editor.entryTrailing = now.entryTrailing
            }
        }
        .ignoresSafeArea(.container, edges: .trailing)
        .background(palette.paper.color.ignoresSafeArea())
        .background { shortcuts }
        .environment(nav)
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in nav.keyboardUp = true }
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in nav.keyboardUp = false }
    }

    /// Keeps the selection sensible: a wide screen always shows an entry, and a narrow one
    /// goes back to the list when its entry is gone.
    private func settle(wide: Bool) {
        if store.entry(store.selectedID) == nil {
            if wide, let first = store.entries.first(where: { !$0.isArchived }) ?? store.entries.first {
                store.selectedID = first.id
            } else {
                nav.showingEntry = false
                if nav.sheet != .settings { nav.sheet = nil }
            }
        }
    }

    /// Keyboard shortcuts for a hardware keyboard: ⌘N new entry, ⌘, settings.
    private var shortcuts: some View {
        ZStack {
            Button("New entry") { nav.compose(in: store) }.keyboardShortcut("n", modifiers: .command)
            Button("Settings") { nav.toggle(.settings) }.keyboardShortcut(",", modifiers: .command)
        }
        .opacity(0)
        .accessibilityHidden(true)
    }

    private func panes(_ f: Frame) -> some View {
        let wide = f.wide, contentW = f.contentW, listW = f.listW, entryX = f.entryX, entryW = f.entryW
        let listShown = wide ? !nav.listHidden : !nav.showingEntry
        let entryShown = wide || nav.showingEntry
        let listX: CGFloat = listShown ? 0 : (wide ? -listW : -contentW * 0.24)

        return ZStack(alignment: .topLeading) {
            leftColumn(wide: wide)
                .frame(width: listW)
                .frame(maxHeight: .infinity)
                .overlay(alignment: .trailing) {
                    if wide { Rectangle().fill(palette.line.color).frame(width: 1).ignoresSafeArea() }
                }
                .offset(x: listX)
                .opacity(listShown ? 1 : 0)
                .allowsHitTesting(listShown)
                .accessibilityHidden(!listShown)

            entryPane
                .frame(width: entryW)
                .frame(maxHeight: .infinity)
                .background(palette.paper.color.ignoresSafeArea())
                .offset(x: entryX)
                .allowsHitTesting(entryShown)
                .accessibilityHidden(!entryShown)

            if !wide, let sheet = nav.sheet {
                palette.scrim.color
                    .ignoresSafeArea()
                    .onTapGesture { nav.sheet = nil }
                    .accessibilityHidden(true)
                    .transition(.opacity)
                    .zIndex(1)
                SheetView(sheet: sheet, wide: false)
                    .clipShape(UnevenRoundedRectangle(topLeadingRadius: 22, topTrailingRadius: 22, style: .continuous))
                    .shadow(color: .black.opacity(0.18), radius: 22, y: -8)
                    .padding(.top, 30)
                    .frame(width: contentW)
                    .ignoresSafeArea(.container, edges: .bottom)
                    .transition(.move(edge: .bottom))
                    .zIndex(2)
            }
        }
        .frame(width: contentW, alignment: .topLeading)
        .frame(maxHeight: .infinity)
        .animation(.easeInOut(duration: 0.38), value: nav.showingEntry)
        .animation(.easeInOut(duration: 0.38), value: nav.listHidden)
        .animation(.easeInOut(duration: 0.32), value: nav.sheet)
        .animation(.easeInOut(duration: 0.45), value: wide)
    }

    @ViewBuilder
    private var entryPane: some View {
        if let id = store.selectedID, store.entry(id) != nil {
            EditorView(entryID: id).id(id)
        } else {
            Text("Choose an entry, or start a new one.")
                .font(.margin(Fonts.text, 17, italic: true))
                .foregroundStyle(palette.ink2.color)
                .multilineTextAlignment(.center)
                .padding(24)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }

    /// The list, or on a wide screen whichever sheet is open in its place.
    private func leftColumn(wide: Bool) -> some View {
        ZStack {
            LibraryView(wide: wide)
            if wide, let sheet = nav.sheet {
                SheetView(sheet: sheet, wide: true)
                    .transition(.move(edge: .leading))
                    .zIndex(1)
            }
        }
        .background(palette.paper.color.ignoresSafeArea())
    }
}
