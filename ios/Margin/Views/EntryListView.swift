import SwiftUI

/// The sidebar: brand, kind filters, tags, today's prompt, on-this-day and the entries.
struct EntryListView: View {
    @Environment(Store.self) private var store
    @Environment(SyncService.self) private var sync
    @Environment(\.palette) private var palette
    @State private var query = ""
    @State private var filter = "all"
    @State private var tag: String?
    @State private var showArchived = false
    @State private var settingsOpen = false
    @State private var pendingDelete: Entry?

    var body: some View {
        @Bindable var store = store
        let visible = Content.visible(store.entries, filter: filter, tag: tag, query: query, archived: showArchived)
        let archivedCount = store.entries.filter(\.isArchived).count

        List(selection: $store.selectedID) {
            header
                .listRowInsets(EdgeInsets(top: 4, leading: 20, bottom: 10, trailing: 20))
                .listRowSeparator(.hidden)
                .listRowBackground(Color.clear)

            ForEach(visible) { e in
                EntryRow(entry: e)
                    .listRowInsets(EdgeInsets(top: 11, leading: 22, bottom: 11, trailing: 22))
                    .listRowSeparator(.hidden)
                    .listRowBackground(
                        RoundedRectangle(cornerRadius: 10)
                            .fill(store.selectedID == e.id ? Color(uiColor: palette.active) : .clear)
                            .padding(.horizontal, 8)
                    )
                    .swipeActions(edge: .leading) {
                        Button { store.update(e.id) { $0.pinned = !e.isPinned } } label: {
                            Label(e.isPinned ? "Unpin" : "Pin", systemImage: e.isPinned ? "pin.slash" : "pin")
                        }
                        .tint(Color(uiColor: palette.accent))
                    }
                    .swipeActions(edge: .trailing) {
                        Button { pendingDelete = e } label: { Label("Delete", systemImage: "trash") }
                            .tint(.red)
                        Button { store.update(e.id) { $0.archived = !e.isArchived } } label: {
                            Label(e.isArchived ? "Restore" : "Archive", systemImage: "archivebox")
                        }
                        .tint(Color(uiColor: palette.ink3))
                    }
            }

            if visible.isEmpty {
                Text("Nothing here yet.")
                    .font(.margin(Fonts.text, 16, italic: true))
                    .foregroundStyle(Color(uiColor: palette.ink3))
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 36)
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
            }

            if archivedCount > 0 || showArchived {
                Button(showArchived ? "← Back to entries" : "Archive · \(archivedCount)") { showArchived.toggle() }
                    .buttonStyle(.plain)
                    .font(.margin(Fonts.ui, 13))
                    .foregroundStyle(Color(uiColor: palette.ink3))
                    .listRowInsets(EdgeInsets(top: 12, leading: 22, bottom: 24, trailing: 22))
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
            }
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .background(Color(uiColor: palette.paper2).ignoresSafeArea())
        .searchable(text: $query, prompt: "Search your thoughts")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarLeading) {
                Button { settingsOpen = true } label: { Image(systemName: "slider.horizontal.3") }
                    .accessibilityLabel("Settings")
            }
            ToolbarItem(placement: .topBarTrailing) {
                Button { store.newEntry(kind: filter == "all" ? "reflection" : filter) } label: { Image(systemName: "square.and.pencil") }
                    .accessibilityLabel("New entry")
            }
        }
        .sheet(isPresented: $settingsOpen) {
            SettingsView().environment(store).environment(sync).environment(\.palette, palette)
        }
        .confirmationDialog(
            "Delete “\(pendingDelete.map { $0.title.isEmpty ? "Untitled" : $0.title } ?? "")”?",
            isPresented: Binding(get: { pendingDelete != nil }, set: { if !$0 { pendingDelete = nil } }),
            titleVisibility: .visible,
            presenting: pendingDelete
        ) { e in
            Button("Delete", role: .destructive) { store.delete(e.id) }
        } message: { _ in
            Text("This can’t be undone.")
        }
    }

    // MARK: Header

    private var header: some View {
        let ink = Color(uiColor: palette.ink), ink3 = Color(uiColor: palette.ink3)
        let filters = ["all"] + Content.kinds.map(\.id)
        let tags = Content.topTags(store.entries)
        let prompt = Content.prompt()
        let otd = store.settings.otd && !showArchived ? Content.onThisDay(store.entries) : nil

        return VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .firstTextBaseline) {
                Text("Margin").font(.margin(Fonts.display, 36)).foregroundStyle(ink)
                Spacer()
                Text(store.entries.count == 1 ? "1 entry" : "\(store.entries.count) entries")
                    .font(.margin(Fonts.ui, 12.5)).foregroundStyle(ink3)
            }

            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 18) {
                    ForEach(filters, id: \.self) { f in
                        Button { filter = f } label: {
                            Text(f == "all" ? "All" : Content.kind(f).plural)
                                .font(.margin(Fonts.ui, 14.5))
                                .foregroundStyle(filter == f ? ink : ink3)
                                .padding(.bottom, 4)
                                .overlay(alignment: .bottom) {
                                    Rectangle().fill(filter == f ? ink : .clear).frame(height: 1)
                                }
                        }
                        .buttonStyle(.plain)
                    }
                }
            }

            if !tags.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 14) {
                        ForEach(tags, id: \.self) { t in
                            Button { tag = tag == t ? nil : t } label: {
                                Text("#" + t)
                                    .font(.margin(Fonts.ui, 13))
                                    .foregroundStyle(tag == t ? Color(uiColor: palette.accent) : ink3)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }

            if store.settings.prompt && !showArchived {
                Button { store.newEntry(title: prompt, kind: "reflection") } label: {
                    card(label: "Today’s prompt", text: prompt, italic: true, dashed: false)
                }
                .buttonStyle(.plain)
            }

            if let otd {
                Button { store.selectedID = otd.entry.id } label: {
                    card(label: otd.label, text: otd.entry.title.isEmpty ? "Untitled" : otd.entry.title, italic: false, dashed: true)
                }
                .buttonStyle(.plain)
            }
        }
    }

    private func card(label: String, text: String, italic: Bool, dashed: Bool) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label.uppercased())
                .font(.margin(Fonts.ui, 11)).tracking(0.9)
                .foregroundStyle(Color(uiColor: palette.ink3))
            Text(text)
                .font(.margin(Fonts.text, 17, italic: italic))
                .foregroundStyle(Color(uiColor: palette.ink))
                .multilineTextAlignment(.leading)
                .lineLimit(dashed ? 1 : 3)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 15)
        .padding(.vertical, 13)
        .background(RoundedRectangle(cornerRadius: 11).fill(dashed ? Color.clear : Color(uiColor: palette.paper)))
        .overlay(
            RoundedRectangle(cornerRadius: 11)
                .strokeBorder(Color(uiColor: dashed ? palette.ink3.withAlphaComponent(0.4) : palette.line),
                              style: StrokeStyle(lineWidth: 1, dash: dashed ? [4, 3] : []))
        )
        .contentShape(Rectangle())
    }
}

/// One entry in the list.
struct EntryRow: View {
    let entry: Entry
    @Environment(\.palette) private var palette

    var body: some View {
        let k = Content.kind(entry.kind)
        let kindColor = Color(uiColor: UIColor(hex: k.hex))
        let progress = entry.kind == "aspiration" ? MarkdownText.progress(entry.body) : nil
        let excerpt = MarkdownText.excerpt(entry.body)
        var meta = entry.isArchived ? "Archived · " : ""
        meta += entry.kind == "aspiration" ? k.label + " · " + (entry.horizon ?? "This year") : k.label

        return VStack(alignment: .leading, spacing: 5) {
            HStack(spacing: 7) {
                Circle().fill(kindColor).frame(width: 6, height: 6)
                Text(meta)
                Spacer(minLength: 8)
                if entry.isPinned { Image(systemName: "pin.fill").font(.system(size: 9)) }
                Text(Content.dateLabel(entry.created))
            }
            .font(.margin(Fonts.ui, 12))
            .foregroundStyle(Color(uiColor: palette.ink3))

            titleText
                .font(.margin(Fonts.text, 17.5, weight: .medium))
                .lineLimit(2)

            Text(excerpt.isEmpty ? "Empty page" : excerpt)
                .font(.margin(Fonts.ui, 13.5))
                .foregroundStyle(Color(uiColor: palette.ink2))
                .lineLimit(2)
                .lineSpacing(2)

            if let progress {
                GeometryReader { g in
                    ZStack(alignment: .leading) {
                        Capsule().fill(Color(uiColor: palette.line))
                        Capsule().fill(kindColor).frame(width: g.size.width * CGFloat(progress.done) / CGFloat(progress.total))
                    }
                }
                .frame(height: 2)
                .padding(.top, 4)
            }
        }
    }

    private var titleText: Text {
        let title = Text(entry.title.isEmpty ? "Untitled" : entry.title).foregroundColor(Color(uiColor: palette.ink))
        guard let icon = entry.icon, !icon.isEmpty else { return title }
        return Text(icon + Content.textGlyph + "  ").foregroundColor(Color(uiColor: palette.accent)) + title
    }
}
