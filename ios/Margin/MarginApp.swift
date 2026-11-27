import SwiftUI

@main
struct MarginApp: App {
    @State private var store = Store()

    init() {
        Fonts.register()
    }

    var body: some Scene {
        WindowGroup {
            RootView().environment(store)
        }
    }
}

struct RootView: View {
    @Environment(Store.self) private var store
    @Environment(\.colorScheme) private var scheme
    @Environment(\.scenePhase) private var phase

    var body: some View {
        let palette = Palette.forTheme(store.settings.theme, scheme: scheme)

        NavigationSplitView {
            EntryListView()
        } detail: {
            if let id = store.selectedID, store.entry(id) != nil {
                EditorView(entryID: id).id(id)
            } else {
                EditorView(entryID: "")
            }
        }
        .environment(\.palette, palette)
        .tint(Color(uiColor: palette.accent))
        .preferredColorScheme(store.settings.theme == "Night" ? .dark : store.settings.theme == "Paper" ? .light : nil)
        .onChange(of: phase) { _, newPhase in
            if newPhase != .active { store.saveNow() }
        }
    }
}
