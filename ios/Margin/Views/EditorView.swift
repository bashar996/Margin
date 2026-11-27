import SwiftUI

/// The writing page for one entry.
struct EditorView: View {
    let entryID: String
    @Environment(Store.self) private var store
    @Environment(\.palette) private var palette
    @State private var share: ShareItem?
    @State private var confirmDelete = false
    @State private var focusBody = 0
    @State private var exportError: String?

    var body: some View {
        if let entry = store.entry(entryID) {
            MarkdownEditor(
                text: Binding(
                    get: { store.entry(entryID)?.body ?? "" },
                    set: { v in store.update(entryID) { $0.body = v } }
                ),
                palette: palette,
                fontChoice: store.settings.font,
                focusBody: focusBody,
                onOpenEntry: { id in if store.entry(id) != nil { store.selectedID = id } },
                header: AnyView(
                    EditorHeader(entryID: entryID, onReturn: { focusBody += 1 })
                        .environment(store)
                        .environment(\.palette, palette)
                )
            )
            .ignoresSafeArea(.container, edges: .bottom)
            .background(Color(uiColor: palette.paper).ignoresSafeArea())
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .principal) { kindMenu(entry) }
                ToolbarItem(placement: .topBarTrailing) { moreMenu(entry) }
            }
            .sheet(item: $share) { item in ShareSheet(items: [item.url]) }
            .confirmationDialog("Delete this entry?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Delete", role: .destructive) { store.delete(entryID) }
            } message: {
                Text("This can’t be undone.")
            }
            .alert("Couldn’t export", isPresented: Binding(get: { exportError != nil }, set: { if !$0 { exportError = nil } })) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(exportError ?? "")
            }
        } else {
            Text("Choose an entry, or start a new one.")
                .font(.margin(Fonts.text, 17, italic: true))
                .foregroundStyle(Color(uiColor: palette.ink3))
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Color(uiColor: palette.paper).ignoresSafeArea())
        }
    }

    private func kindMenu(_ entry: Entry) -> some View {
        let k = Content.kind(entry.kind)
        return Menu {
            ForEach(Content.kinds) { kind in
                Button { store.update(entryID) { $0.kind = kind.id } } label: {
                    if kind.id == entry.kind { Label(kind.label, systemImage: "checkmark") } else { Text(kind.label) }
                }
            }
        } label: {
            HStack(spacing: 7) {
                Circle().fill(Color(uiColor: UIColor(hex: k.hex))).frame(width: 7, height: 7)
                Text(k.label).font(.margin(Fonts.ui, 15, weight: .medium))
                Image(systemName: "chevron.down").font(.system(size: 10, weight: .semibold))
            }
            .foregroundStyle(Color(uiColor: palette.ink))
        }
    }

    private func moreMenu(_ entry: Entry) -> some View {
        let words = MarkdownText.wordCount(entry.body)
        return Menu {
            Section("\(words) \(words == 1 ? "word" : "words") · \(max(1, Int((Double(words) / 220).rounded()))) min read") {
                Button { store.update(entryID) { $0.pinned = !entry.isPinned } } label: {
                    Label(entry.isPinned ? "Unpin" : "Pin to top", systemImage: entry.isPinned ? "pin.slash" : "pin")
                }
                Button { store.update(entryID) { $0.archived = !entry.isArchived } } label: {
                    Label(entry.isArchived ? "Restore from archive" : "Archive", systemImage: "archivebox")
                }
            }
            Section {
                Button { export { try Exporter.markdown(entry) } } label: { Label("Export as Markdown", systemImage: "doc.text") }
                Button { export { try Exporter.pdf(entry, family: Fonts.writingFamily(store.settings.font)) } } label: {
                    Label("Export as PDF", systemImage: "doc.richtext")
                }
            }
            Section {
                Button(role: .destructive) { confirmDelete = true } label: { Label("Delete entry", systemImage: "trash") }
            }
        } label: {
            Image(systemName: "ellipsis.circle")
        }
        .accessibilityLabel("More")
    }

    private func export(_ make: () throws -> URL) {
        do { share = ShareItem(url: try make()) } catch { exportError = error.localizedDescription }
    }
}

/// Date, horizon and progress line, and the title, above the body.
struct EditorHeader: View {
    let entryID: String
    var onReturn: () -> Void
    @Environment(Store.self) private var store
    @Environment(\.palette) private var palette
    @FocusState private var titleFocused: Bool

    var body: some View {
        let ink3 = Color(uiColor: palette.ink3), accent = Color(uiColor: palette.accent)
        VStack(alignment: .leading, spacing: 10) {
            if let e = store.entry(entryID) {
                Text(Content.longDateLabel(e.created).uppercased())
                    .font(.margin(Fonts.ui, 11.5)).tracking(1)
                    .foregroundStyle(ink3)

                if e.kind == "aspiration" {
                    HStack(spacing: 14) {
                        ForEach(Content.horizons, id: \.self) { h in
                            Button { store.update(entryID) { $0.horizon = h } } label: {
                                Text(h.uppercased())
                                    .font(.margin(Fonts.ui, 11.5)).tracking(1)
                                    .foregroundStyle((e.horizon ?? "This year") == h ? accent : ink3)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    if let p = MarkdownText.progress(e.body) {
                        HStack(spacing: 8) {
                            ZStack(alignment: .leading) {
                                Capsule().fill(Color(uiColor: palette.line)).frame(width: 56, height: 3)
                                Capsule().fill(accent).frame(width: 56 * CGFloat(p.done) / CGFloat(p.total), height: 3)
                                    .animation(.easeOut(duration: 0.4), value: p.done)
                            }
                            Text("\(p.done) of \(p.total) steps".uppercased())
                                .font(.margin(Fonts.ui, 11.5)).tracking(1)
                                .foregroundStyle(ink3)
                        }
                    }
                }

                TextField("", text: titleBinding, prompt: Text("Untitled").foregroundColor(ink3), axis: .vertical)
                    .font(.margin(Fonts.display, 38))
                    .foregroundStyle(Color(uiColor: palette.ink))
                    .tint(accent)
                    .focused($titleFocused)
                    .lineLimit(1...6)
                    .padding(.top, 6)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .onAppear {
            // A brand-new entry starts with the title ready to type.
            if let e = store.entry(entryID), e.title.isEmpty, e.body.isEmpty { titleFocused = true }
        }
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
