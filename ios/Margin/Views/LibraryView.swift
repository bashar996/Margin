import SwiftUI

/// The left pane: Entries, Look back or Search, whichever tab is chosen in the rail.
struct LibraryView: View {
    let wide: Bool
    @Environment(Store.self) private var store
    @Environment(Nav.self) private var nav
    @Environment(\.palette) private var palette
    @State private var pendingDelete: Entry?

    private static let today: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_GB")
        f.setLocalizedDateFormatFromTemplate("EEE d MMM")
        return f
    }()

    var body: some View {
        Group {
            switch nav.tab {
            case .entries:
                entries
            case .lookBack:
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        LibraryHeader(title: "Look back", wide: wide)
                        LookBackView(wide: wide)
                    }
                }
            case .search:
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        LibraryHeader(title: "Search", wide: wide)
                        SearchView(wide: wide)
                    }
                }
                .scrollDismissesKeyboard(.interactively)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(palette.paper.color.ignoresSafeArea())
    }

    // MARK: Entries

    private var entries: some View {
        let visible = Content.visible(store.entries, filter: nav.filter, tag: nav.tag, query: "", archived: nav.showArchived)
        let showPrompt = store.settings.prompt && !nav.showArchived && nav.tag == nil

        return List {
            Group {
                LibraryHeader(
                    title: nav.showArchived ? "Archive" : "Margin",
                    trailing: Self.today.string(from: Date()),
                    wide: wide)
                if showPrompt { promptCard }
                filterRow
                if let tag = nav.tag { tagRow(tag) }
                if nav.showArchived { backRow }
            }
            .listRowInsets(EdgeInsets())
            .listRowSeparator(.hidden)
            .listRowBackground(Color.clear)

            ForEach(visible) { e in row(e) }

            if visible.isEmpty {
                Text("Nothing here yet.")
                    .font(.margin(Fonts.text, 17, italic: true))
                    .foregroundStyle(palette.ink2.color)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 44)
                    .listRowInsets(EdgeInsets())
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
            }

            Color.clear.frame(height: 24)
                .listRowInsets(EdgeInsets())
                .listRowSeparator(.hidden)
                .listRowBackground(Color.clear)
                .accessibilityHidden(true)
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .environment(\.defaultMinListRowHeight, 0)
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

    private var promptCard: some View {
        let prompt = Content.prompt()
        return Button { nav.compose(in: store, title: prompt, kind: "reflection") } label: {
            VStack(alignment: .leading, spacing: 7) {
                Text("Today’s prompt").marginLabel(palette)
                Text(prompt)
                    .font(.margin(Fonts.text, 18, italic: true))
                    .foregroundStyle(palette.ink.color)
                    .lineSpacing(3)
                    .multilineTextAlignment(.leading)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(EdgeInsets(top: 15, leading: 16, bottom: 16, trailing: 16))
            .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(palette.raised.color))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(palette.line.color, lineWidth: 1))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .padding(EdgeInsets(top: 8, leading: 16, bottom: 4, trailing: 16))
        .accessibilityHint("Starts a new entry with this prompt as its title")
    }

    private var filterRow: some View {
        let filters = ["all"] + Content.kinds.map(\.id)
        return ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 4) {
                ForEach(filters, id: \.self) { f in
                    let on = nav.filter == f
                    Button { nav.filter = f } label: {
                        Text(f == "all" ? "All" : Content.kind(f).plural)
                            .font(.margin(Fonts.ui, 15))
                            .foregroundStyle((on ? palette.ink : palette.ink2).color)
                            .padding(.bottom, 4)
                            .overlay(alignment: .bottom) {
                                Rectangle().fill(on ? palette.ink.color : Color.clear).frame(height: 1.5)
                            }
                            .padding(.horizontal, 8)
                            .frame(height: 44)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(on ? .isSelected : [])
                }
            }
            .padding(.horizontal, 12)
        }
        .padding(.top, 4)
    }

    private func tagRow(_ tag: String) -> some View {
        HStack(spacing: 8) {
            Text("Tagged").font(.margin(Fonts.ui, 14)).foregroundStyle(palette.ink2.color)
            Button { nav.tag = nil } label: {
                HStack(spacing: 8) {
                    Text("#" + tag)
                        .font(.margin(Fonts.ui, 14))
                        .padding(.horizontal, 9).padding(.vertical, 3)
                        .background(RoundedRectangle(cornerRadius: 7, style: .continuous).fill(palette.hover.color))
                    Image(systemName: "xmark").font(.system(size: 10, weight: .semibold))
                }
                .foregroundStyle(palette.accentInk.color)
                .padding(.horizontal, 4)
                .frame(height: 44)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Clear tag filter, \(tag)")
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 22)
    }

    private var backRow: some View {
        Button { nav.showArchived = false } label: {
            HStack(spacing: 6) {
                Image(systemName: "arrow.left").font(.system(size: 12, weight: .medium))
                Text("Back to entries").font(.margin(Fonts.ui, 14))
            }
            .foregroundStyle(palette.ink2.color)
            .padding(.horizontal, 10)
            .frame(height: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .padding(.horizontal, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func row(_ e: Entry) -> some View {
        let selected = wide && store.selectedID == e.id
        return Button { nav.open(e.id, in: store, wide: wide) } label: {
            EntryRow(entry: e)
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .listRowInsets(EdgeInsets(top: 14, leading: 22, bottom: 15, trailing: 22))
        .listRowSeparator(.hidden)
        .listRowBackground(
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .fill(selected ? palette.active.color : Color.clear)
                .padding(.horizontal, 8)
                .padding(.vertical, 1)
        )
        .swipeActions(edge: .leading) {
            Button { store.update(e.id) { $0.pinned = !e.isPinned } } label: {
                Label(e.isPinned ? "Unpin" : "Pin", systemImage: e.isPinned ? "pin.slash" : "pin")
            }
            .tint(palette.accent.color)
        }
        .swipeActions(edge: .trailing) {
            Button { pendingDelete = e } label: { Label("Delete", systemImage: "trash") }
                .tint(.red)
            Button { store.update(e.id) { $0.archived = !e.isArchived } } label: {
                Label(e.isArchived ? "Restore" : "Archive", systemImage: "archivebox")
            }
            .tint(palette.ink2.color)
        }
        .contextMenu {
            Button { store.update(e.id) { $0.pinned = !e.isPinned } } label: {
                Label(e.isPinned ? "Unpin" : "Pin to top", systemImage: e.isPinned ? "pin.slash" : "pin")
            }
            Button { store.update(e.id) { $0.archived = !e.isArchived } } label: {
                Label(e.isArchived ? "Restore from archive" : "Archive", systemImage: "archivebox")
            }
            Button(role: .destructive) { pendingDelete = e } label: { Label("Delete entry", systemImage: "trash") }
        }
    }
}

/// The large title at the top of the left pane. On a wide screen Settings sits here; on a narrow one it is in the rail.
struct LibraryHeader: View {
    let title: String
    var trailing: String = ""
    let wide: Bool
    @Environment(Nav.self) private var nav
    @Environment(\.palette) private var palette

    var body: some View {
        HStack(alignment: .bottom, spacing: 10) {
            Text(title)
                .font(.margin(Fonts.display, 38))
                .foregroundStyle(palette.ink.color)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .accessibilityAddTraits(.isHeader)
            Spacer(minLength: 8)
            if !trailing.isEmpty {
                Text(trailing)
                    .font(.margin(Fonts.ui, 13))
                    .foregroundStyle(palette.ink2.color)
                    .padding(.bottom, 7)
            }
            if wide {
                Button { nav.toggle(.settings) } label: {
                    Image(systemName: "slider.horizontal.3")
                        .font(.system(size: 18, weight: .regular))
                        .foregroundStyle(palette.ink2.color)
                        .frame(width: 44, height: 44)
                }
                .buttonStyle(PressStyle())
                .padding(.bottom, -6)
                .accessibilityLabel("Settings")
            }
        }
        .padding(EdgeInsets(top: 28, leading: 22, bottom: 12, trailing: wide ? 12 : 22))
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
        let kindLine = entry.kind == "aspiration" ? k.label + " · " + (entry.horizon ?? "This year") : k.label
        let meta = (entry.isArchived ? "Archived · " : "") + kindLine

        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                Circle().fill(kindColor).frame(width: 7, height: 7)
                Text(meta)
                Spacer(minLength: 8)
                if entry.isPinned {
                    Image(systemName: "pin.fill").font(.system(size: 9)).accessibilityLabel("Pinned")
                }
                Text(Content.dateLabel(entry.created))
            }
            .font(.margin(Fonts.ui, 12.5))
            .foregroundStyle(palette.ink2.color)

            titleText
                .font(.margin(Fonts.text, 18, weight: .medium))
                .lineSpacing(1)
                .lineLimit(2)
                .multilineTextAlignment(.leading)

            Text(excerpt.isEmpty ? "Empty page" : excerpt)
                .font(.margin(Fonts.ui, 14))
                .foregroundStyle(palette.ink2.color)
                .lineLimit(2)
                .lineSpacing(3)
                .multilineTextAlignment(.leading)

            if let progress, progress.total > 0 {
                GeometryReader { g in
                    ZStack(alignment: .leading) {
                        Capsule().fill(palette.line.color)
                        Capsule().fill(kindColor).frame(width: g.size.width * CGFloat(progress.done) / CGFloat(progress.total))
                    }
                }
                .frame(height: 2)
                .padding(.top, 4)
                .accessibilityLabel("\(progress.done) of \(progress.total) steps")
            }
        }
    }

    private var titleText: Text {
        let title = Text(entry.title.isEmpty ? "Untitled" : entry.title).foregroundColor(palette.ink.color)
        guard let icon = entry.icon, !icon.isEmpty else { return title }
        return Text(icon + Content.textGlyph + "  ").foregroundColor(palette.accent.color) + title
    }
}
