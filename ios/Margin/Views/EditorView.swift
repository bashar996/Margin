import SwiftUI

/// The writing page for one entry. Its controls live in the rail; details, history and export are in the Entry sheet.
struct EditorView: View {
    let entryID: String
    @Environment(Store.self) private var store
    @Environment(Nav.self) private var nav
    @Environment(\.palette) private var palette
    @State private var focusBody = 0

    var body: some View {
        MarkdownEditor(
            text: Binding(
                get: { store.entry(entryID)?.body ?? "" },
                set: { v in store.update(entryID) { $0.body = v } }
            ),
            palette: palette,
            fontChoice: store.settings.font,
            focusBody: focusBody,
            onOpenEntry: { id in if store.entry(id) != nil { nav.open(id, in: store, wide: true) } },
            bridge: nav.editor,
            header: AnyView(
                EditorHeader(
                    entryID: entryID,
                    onReturn: { focusBody += 1 },
                    onDetails: { nav.toggle(.details) }
                )
                .environment(store)
                .environment(\.palette, palette)
            )
        )
        .ignoresSafeArea(.container, edges: .bottom)
        .background(palette.paper.color.ignoresSafeArea())
    }
}

/// Above the body: cover, icon, the date and kind line (which opens the Entry sheet), and the title.
struct EditorHeader: View {
    let entryID: String
    var onReturn: () -> Void
    var onDetails: () -> Void
    @Environment(Store.self) private var store
    @Environment(\.palette) private var palette
    @FocusState private var titleFocused: Bool

    /// The page's own margins (`EditorContainer`), which the cover reaches past to touch the edges.
    private let side: CGFloat = 22
    private let top: CGFloat = 18

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let e = store.entry(entryID) {
                let cover = e.cover ?? ""
                let icon = e.icon ?? ""
                if !cover.isEmpty {
                    Button(action: onDetails) {
                        CoverView(cover: cover)
                            .frame(height: 150)
                            .frame(maxWidth: .infinity)
                            .clipped()
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .padding(.horizontal, -side)
                    .padding(.top, -top)
                    .padding(.bottom, icon.isEmpty ? 18 : 0)
                    .accessibilityLabel("Change cover")
                }
                if !icon.isEmpty {
                    Button(action: onDetails) {
                        Text(icon + Content.textGlyph)
                            .font(.margin(Fonts.display, 44))
                            .foregroundStyle(palette.accent.color)
                            .frame(width: 68, height: 68)
                            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(palette.paper.color))
                    }
                    .buttonStyle(.plain)
                    .padding(.leading, -8)
                    .padding(.top, cover.isEmpty ? 0 : -34)
                    .padding(.bottom, 6)
                    .accessibilityLabel("Change icon")
                }
                meta(e)
                TextField("", text: titleBinding, prompt: Text("Untitled").foregroundColor(palette.ink2.color), axis: .vertical)
                    .font(.margin(Fonts.display, 38))
                    .foregroundStyle(palette.ink.color)
                    .tint(palette.accent.color)
                    .focused($titleFocused)
                    .lineLimit(1...6)
                    .padding(.bottom, 10)
                    .accessibilityLabel("Title")
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .onAppear {
            // A brand-new entry starts with the title ready to type.
            if let e = store.entry(entryID), e.title.isEmpty, e.body.isEmpty { titleFocused = true }
        }
    }

    private func meta(_ e: Entry) -> some View {
        let k = Content.kind(e.kind)
        let kindLine = e.kind == "aspiration" ? k.label + " · " + (e.horizon ?? "This year") : k.label
        let progress = e.kind == "aspiration" ? MarkdownText.progress(e.body) : nil
        return Button(action: onDetails) {
            Flow(spacing: 12) {
                Text(Content.longDateLabel(e.created))
                HStack(spacing: 8) {
                    Circle().fill(Palette.kindColor(e.kind).color).frame(width: 7, height: 7)
                    Text(kindLine)
                }
                if let progress, progress.total > 0 {
                    HStack(spacing: 8) {
                        ZStack(alignment: .leading) {
                            Capsule().fill(palette.line.color).frame(width: 48, height: 3)
                            Capsule().fill(palette.accent.color)
                                .frame(width: 48 * CGFloat(progress.done) / CGFloat(progress.total), height: 3)
                                .animation(.easeOut(duration: 0.4), value: progress.done)
                        }
                        Text("\(progress.done) of \(progress.total) steps")
                    }
                }
            }
            .marginLabel(palette)
            .padding(.horizontal, 6)
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle(radius: 9))
        .padding(.leading, -6)
        .padding(.bottom, 6)
        .accessibilityLabel("Entry details: \(Content.longDateLabel(e.created)), \(kindLine)")
    }

    /// Return in the title moves to the body instead of adding a line.
    private var titleBinding: Binding<String> {
        Binding(
            get: { store.entry(entryID)?.title ?? "" },
            set: { v in
                if v.contains("\n") {
                    store.update(entryID) { $0.title = v.replacingOccurrences(of: "\n", with: "") }
                    titleFocused = false
                    onReturn()
                } else {
                    store.update(entryID) { $0.title = v }
                }
            }
        )
    }
}
