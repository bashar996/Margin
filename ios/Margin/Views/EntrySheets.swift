import PhotosUI
import SwiftUI

/// Entry details, Settings or History. On a narrow screen it rises over the page as a sheet and the rail's
/// Close puts it away; on a wide screen it takes the list's place beside the entry, with Done in its header.
struct SheetView: View {
    let sheet: AppSheet
    let wide: Bool
    @Environment(Store.self) private var store
    @Environment(Nav.self) private var nav
    @Environment(\.palette) private var palette

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                header
                switch sheet {
                case .details:
                    if let id = store.selectedID, store.entry(id) != nil { DetailsView(entryID: id, wide: wide) }
                case .history:
                    if let id = store.selectedID, store.entry(id) != nil { HistoryView(entryID: id).id(id) }
                case .settings:
                    SettingsView()
                }
            }
            // Content never grows wider than the sheet: anything that can't shrink is cut on the trailing side, not both.
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .scrollDismissesKeyboard(.interactively)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(palette.paper.color)
        .accessibilityAddTraits(.isModal)
    }

    private var header: some View {
        HStack(spacing: 12) {
            if sheet == .history {
                Button { nav.sheet = .details } label: {
                    Image(systemName: "chevron.left")
                        .font(.system(size: 17, weight: .medium))
                        .foregroundStyle(palette.ink2.color)
                        .frame(width: 44, height: 44)
                }
                .buttonStyle(PressStyle())
                .padding(.leading, -14)
                .padding(.trailing, -12)
                .accessibilityLabel("Back to entry details")
            }
            Text(sheet.title)
                .font(.margin(Fonts.display, 30))
                .foregroundStyle(palette.ink.color)
                .accessibilityAddTraits(.isHeader)
            Spacer(minLength: 8)
            if wide {
                Button { nav.sheet = nil } label: {
                    Text("Done")
                        .font(.margin(Fonts.ui, 15.5, weight: .medium))
                        .foregroundStyle(palette.ink.color)
                        .padding(.horizontal, 12)
                        .frame(height: 44)
                }
                .buttonStyle(PressStyle(radius: 10))
                .padding(.trailing, -8)
            }
        }
        .frame(minHeight: 44)
        .padding(EdgeInsets(top: 20, leading: 22, bottom: 6, trailing: 22))
    }
}

/// Everything about one entry that isn't its words: kind, horizon, icon, cover, and what can be done with it.
struct DetailsView: View {
    let entryID: String
    let wide: Bool
    @Environment(Store.self) private var store
    @Environment(Nav.self) private var nav
    @Environment(\.palette) private var palette
    @State private var photo: PhotosPickerItem?
    @State private var share: ShareItem?
    @State private var confirmDelete = false
    @State private var exportError: String?

    var body: some View {
        if let e = store.entry(entryID) {
            VStack(alignment: .leading, spacing: 24) {
                kind(e)
                icons(e)
                covers(e)
                actions(e)
            }
            .padding(EdgeInsets(top: 10, leading: 22, bottom: 44, trailing: 22))
            .onChange(of: photo) { _, item in load(item) }
            .sheet(item: $share) { item in ShareSheet(items: [item.url]) }
            .confirmationDialog("Delete this entry?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Delete", role: .destructive) {
                    nav.sheet = nil
                    nav.showingEntry = false
                    store.delete(entryID)
                }
            } message: {
                Text("This can’t be undone.")
            }
            .alert("Couldn’t export", isPresented: Binding(get: { exportError != nil }, set: { if !$0 { exportError = nil } })) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(exportError ?? "")
            }
        }
    }

    private func kind(_ e: Entry) -> some View {
        let words = MarkdownText.wordCount(e.body)
        let minutes = max(1, Int((Double(words) / 220).rounded()))
        return VStack(alignment: .leading, spacing: 10) {
            Segments(ids: Content.kinds.map(\.id), selection: e.kind, name: "Kind", onSelect: { id in
                store.update(entryID) { $0.kind = id }
            }) { id in
                HStack(spacing: 8) {
                    Circle().fill(Palette.kindColor(id).color).frame(width: 7, height: 7)
                    Text(Content.kind(id).label).font(.margin(Fonts.ui, 14.5)).lineLimit(1).minimumScaleFactor(0.8)
                }
            }
            if e.kind == "aspiration" {
                HStack(spacing: 4) {
                    ForEach(Content.horizons, id: \.self) { h in
                        let on = (e.horizon ?? "This year") == h
                        Button { store.update(entryID) { $0.horizon = h } } label: {
                            Text(h)
                                .font(.margin(Fonts.ui, 14.5))
                                .foregroundStyle((on ? palette.ink : palette.ink2).color)
                                .padding(.bottom, 4)
                                .overlay(alignment: .bottom) {
                                    Rectangle().fill(on ? palette.accent.color : Color.clear).frame(height: 1.5)
                                }
                                .padding(.horizontal, 8)
                                .frame(height: 44)
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .accessibilityAddTraits(on ? .isSelected : [])
                    }
                }
                .padding(.horizontal, -8)
                .accessibilityElement(children: .contain)
                .accessibilityLabel("Horizon")
            }
            Text("\(words) \(words == 1 ? "word" : "words") · \(minutes) min read")
                .font(.margin(Fonts.ui, 13.5))
                .foregroundStyle(palette.ink2.color)
        }
    }

    private func groupHeader(_ title: String, canRemove: Bool, remove: @escaping () -> Void) -> some View {
        HStack {
            Text(title).marginLabel(palette)
            Spacer()
            if canRemove {
                Button(action: remove) {
                    Text("Remove")
                        .font(.margin(Fonts.ui, 14))
                        .foregroundStyle(palette.ink2.color)
                        .padding(.horizontal, 8)
                        .frame(height: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .padding(.vertical, -12)
                .padding(.trailing, -8)
                .accessibilityLabel("Remove \(title.lowercased())")
            }
        }
    }

    private func icons(_ e: Entry) -> some View {
        let current = e.icon ?? ""
        return VStack(alignment: .leading, spacing: 8) {
            groupHeader("Icon", canRemove: !current.isEmpty) { store.update(entryID) { $0.icon = nil } }
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 4), count: 6), spacing: 4) {
                ForEach(Decor.glyphs.indices, id: \.self) { i in
                    let g = Decor.glyphs[i]
                    let on = current == g
                    Button { store.update(entryID) { $0.icon = g } } label: {
                        Text(g + Content.textGlyph)
                            .font(.margin(Fonts.display, 28))
                            .foregroundStyle(palette.accent.color)
                            .frame(maxWidth: .infinity, minHeight: 48)
                            .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(on ? palette.active.color : Color.clear))
                    }
                    .buttonStyle(PressStyle(radius: 10))
                    .accessibilityLabel(i < Decor.glyphNames.count ? Decor.glyphNames[i] : "Icon")
                    .accessibilityAddTraits(on ? .isSelected : [])
                }
            }
        }
    }

    private func covers(_ e: Entry) -> some View {
        let current = e.cover ?? ""
        return VStack(alignment: .leading, spacing: 8) {
            groupHeader("Cover", canRemove: !current.isEmpty) { store.update(entryID) { $0.cover = nil } }
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 4), spacing: 8) {
                ForEach(Decor.tones) { tone in
                    let on = current == tone.value
                    Button { store.update(entryID) { $0.cover = tone.value } } label: {
                        RoundedRectangle(cornerRadius: 10, style: .continuous)
                            .fill((Cover.color(tone.value) ?? palette.paper2).color)
                            .frame(height: 48)
                            .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).strokeBorder(Color.black.opacity(0.08), lineWidth: 1))
                            .padding(on ? 4 : 0)
                            .overlay {
                                if on { RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(palette.ink.color, lineWidth: 2) }
                            }
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(tone.name)
                    .accessibilityAddTraits(on ? .isSelected : [])
                }
            }
            PhotosPicker(selection: $photo, matching: .images) {
                Text(Cover.isPhoto(current) ? "Choose another photo" : "Choose a photo")
                    .font(.margin(Fonts.ui, 15))
                    .foregroundStyle(palette.ink.color)
                    .frame(maxWidth: .infinity, minHeight: 48)
                    .overlay(
                        RoundedRectangle(cornerRadius: 10, style: .continuous)
                            .strokeBorder(palette.ink3.color, style: StrokeStyle(lineWidth: 1, dash: [4, 3]))
                    )
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        }
    }

    private func actions(_ e: Entry) -> some View {
        let versions = store.versions(entryID).count
        return VStack(spacing: 0) {
            ActionRow(label: e.isPinned ? "Unpin" : "Pin to top") {
                store.update(entryID) { $0.pinned = !e.isPinned }
            }
            ActionRow(label: e.isArchived ? "Restore from archive" : "Archive") {
                store.update(entryID) { $0.archived = !e.isArchived }
                if !wide { nav.sheet = nil }
            }
            ActionRow(label: "Version history", hint: versions > 0 ? "\(versions)" : "") { nav.sheet = .history }
            ActionRow(label: "Export as Markdown", hint: ".md") { export { try Exporter.markdown(e) } }
            ActionRow(label: "Export as PDF", hint: ".pdf") {
                export { try Exporter.pdf(e, family: Fonts.writingFamily(store.settings.font)) }
            }
            ActionRow(label: "Delete entry", destructive: true) { confirmDelete = true }
        }
        .overlay(alignment: .top) { Rectangle().fill(palette.line.color).frame(height: 1) }
    }

    private func export(_ make: () throws -> URL) {
        store.saveNow()
        do { share = ShareItem(url: try make()) } catch { exportError = error.localizedDescription }
    }

    private func load(_ item: PhotosPickerItem?) {
        guard let item else { return }
        Task {
            if let data = try? await item.loadTransferable(type: Data.self),
               let image = UIImage(data: data),
               let url = Cover.dataURL(from: image) {
                store.update(entryID) { $0.cover = url }
            }
            photo = nil
        }
    }
}

/// The versions kept of one entry. Choose one to read it; restore puts it back and keeps what was there.
struct HistoryView: View {
    let entryID: String
    @Environment(Store.self) private var store
    @Environment(Nav.self) private var nav
    @Environment(\.palette) private var palette
    /// 0 is the entry as it is now; 1 and up are saved versions, newest first.
    @State private var selected = 0

    private static let time: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_GB")
        f.dateFormat = "HH:mm"
        return f
    }()

    var body: some View {
        if let e = store.entry(entryID) {
            let saved = Array(store.versions(entryID).reversed())
            let index = min(selected, saved.count)
            let title = index == 0 ? e.title : saved[index - 1].title
            let text = index == 0 ? e.body : saved[index - 1].body

            VStack(alignment: .leading, spacing: 16) {
                Text(saved.isEmpty
                     ? "A version is kept every few minutes while you write. None yet for this entry."
                     : "A version is kept every few minutes while you write.")
                    .font(.margin(Fonts.ui, 14))
                    .foregroundStyle(palette.ink2.color)
                    .lineSpacing(3)

                VStack(spacing: 2) {
                    versionRow("Current version", words: MarkdownText.wordCount(e.body), index: 0, on: index == 0)
                    ForEach(saved.indices, id: \.self) { i in
                        versionRow(label(saved[i].t), words: MarkdownText.wordCount(saved[i].body), index: i + 1, on: index == i + 1)
                    }
                }
                .padding(.horizontal, -8)

                VStack(alignment: .leading, spacing: 12) {
                    Text(title.isEmpty ? "Untitled" : title)
                        .font(.margin(Fonts.display, 28))
                        .foregroundStyle(palette.ink.color)
                    Text(MarkdownText.plain(text))
                        .font(.margin(Fonts.writingFamily(store.settings.font), 16))
                        .foregroundStyle(palette.ink.color)
                        .lineSpacing(6)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                .padding(EdgeInsets(top: 18, leading: 18, bottom: 20, trailing: 18))
                .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(palette.raised.color))
                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(palette.line.color, lineWidth: 1))

                if index > 0 {
                    Button {
                        store.restore(entryID, to: saved[index - 1])
                        selected = 0
                        nav.sheet = nil
                    } label: {
                        Text("Restore this version")
                            .font(.margin(Fonts.ui, 15.5))
                            .foregroundStyle(palette.paper.color)
                            .frame(maxWidth: .infinity, minHeight: 48)
                            .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(palette.ink.color))
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(EdgeInsets(top: 6, leading: 22, bottom: 44, trailing: 22))
        }
    }

    private func label(_ t: Double) -> String {
        Content.dateLabel(t) + ", " + Self.time.string(from: Date(timeIntervalSince1970: t / 1000))
    }

    private func versionRow(_ label: String, words: Int, index: Int, on: Bool) -> some View {
        Button { selected = index } label: {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                Text(label).font(.margin(Fonts.ui, 15.5)).foregroundStyle(palette.ink.color)
                Spacer(minLength: 8)
                Text("\(words) \(words == 1 ? "word" : "words")").font(.margin(Fonts.ui, 13)).foregroundStyle(palette.ink2.color)
            }
            .padding(.horizontal, 12)
            .frame(minHeight: 48)
            .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(on ? palette.active.color : Color.clear))
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle(radius: 10))
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}
