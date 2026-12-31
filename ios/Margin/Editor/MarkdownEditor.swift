import SwiftUI
import UIKit

/// The entry page: header (date, title) and the live-Markdown body, scrolling together.
struct MarkdownEditor: UIViewRepresentable {
    @Binding var text: String
    var palette: Palette
    var fontChoice: String
    /// Increment to put the caret at the start of the body (e.g. after Return in the title).
    var focusBody: Int
    var onOpenEntry: (String) -> Void
    /// Where the rail and the format panel reach the editor.
    var bridge: EditorBridge
    var header: AnyView

    func makeCoordinator() -> EditorCoordinator { EditorCoordinator(self) }

    func makeUIView(context: Context) -> EditorContainer {
        let view = EditorContainer()
        context.coordinator.attach(view)
        return view
    }

    func updateUIView(_ view: EditorContainer, context: Context) {
        context.coordinator.parent = self
        context.coordinator.sync()
    }
}

@MainActor
final class EditorCoordinator: NSObject, UITextViewDelegate, NSTextStorageDelegate, UIGestureRecognizerDelegate {
    var parent: MarkdownEditor
    private weak var container: EditorContainer?
    private var styler: MarkdownStyler
    private var applying = false
    private var lastFocusBody: Int
    private var panel: FormatPanelInput?
    /// One grid per table in the body, in order, laid over the table's hidden Markdown.
    private var tables: [TableOverlay] = []
    private var placingTables = false
    private var tableWidth: CGFloat = 0
    /// Where the caret was, so arrow keys can pass over hidden lines in the direction they were going.
    private var lastCaret = 0

    /// The body size at the current Text size setting.
    private static func bodySize(_ palette: Palette) -> CGFloat { 18 * palette.textScale }

    private var textView: MarginTextView? { container?.textView }

    init(_ parent: MarkdownEditor) {
        self.parent = parent
        self.styler = MarkdownStyler(palette: parent.palette, family: Fonts.writingFamily(parent.fontChoice), size: EditorCoordinator.bodySize(parent.palette), tableHeights: [])
        self.lastFocusBody = parent.focusBody
    }

    func attach(_ c: EditorContainer) {
        container = c
        let tv = c.textView
        tv.delegate = self
        tv.marginStorage.delegate = self
        tv.spellCheckingType = .yes
        tv.autocapitalizationType = .sentences
        let bridge = parent.bridge
        bridge.perform = { [weak self] action in self?.format(action) }
        bridge.undo = { [weak self] in self?.step(redo: false) }
        bridge.redo = { [weak self] in self?.step(redo: true) }
        bridge.setPanel = { [weak self] open in self?.setPanel(open) }
        if bridge.panelOpen { bridge.panelOpen = false }
        let tap = UITapGestureRecognizer(target: self, action: #selector(handleTap(_:)))
        tap.delegate = self
        tv.addGestureRecognizer(tap)
        c.header.rootView = parent.header
        applyAppearance()
        tv.text = parent.text
        updatePlaceholder()
        tv.onLayout = { [weak self] in self?.tablesNeedPlacing() }
    }

    /// Brings the view up to date with SwiftUI (called on every update).
    func sync() {
        guard let c = container, let tv = textView else { return }
        c.header.rootView = parent.header
        c.setNeedsLayout()
        let family = Fonts.writingFamily(parent.fontChoice)
        let size = Self.bodySize(parent.palette)
        if family != styler.family || parent.palette.isDark != styler.palette.isDark || size != styler.size {
            styler = MarkdownStyler(palette: parent.palette, family: family, size: size, tableHeights: styler.tableHeights)
            applyAppearance()
            restyle()
            placeTables()
        }
        if !applying, tv.text != parent.text { tv.text = parent.text; updatePlaceholder(); placeTables() }
        if parent.focusBody != lastFocusBody {
            lastFocusBody = parent.focusBody
            tv.becomeFirstResponder()
            tv.selectedRange = NSRange(location: 0, length: 0)
        }
    }

    private func applyAppearance() {
        guard let tv = textView else { return }
        tv.marginLayout.palette = styler.palette
        tv.tintColor = styler.palette.accent
        tv.typingAttributes = styler.baseAttributes
        tv.keyboardAppearance = styler.palette.isDark ? .dark : .light
        tv.placeholder.font = styler.bodyFont
        tv.placeholder.textColor = styler.palette.ink2
        tv.placeholder.text = "Begin anywhere. Aa in the rail formats."
        panel?.update(styler.palette)
    }

    private func restyle() {
        guard let tv = textView else { return }
        let s = tv.marginStorage
        s.beginEditing()
        styler.apply(to: s)
        s.endEditing()
        tv.setNeedsDisplay()
    }

    private func updatePlaceholder() {
        textView?.placeholder.isHidden = !(textView?.text ?? "").isEmpty
    }

    // MARK: Text storage

    // NSTextStorageDelegate isn't main-actor isolated, but text storage edits only happen on the main thread.
    nonisolated func textStorage(_ textStorage: NSTextStorage, didProcessEditing editedMask: NSTextStorage.EditActions, range editedRange: NSRange, changeInLength delta: Int) {
        guard editedMask.contains(.editedCharacters) else { return }
        MainActor.assumeIsolated { styler.apply(to: textStorage) }
    }

    // MARK: Typing

    func textView(_ tv: UITextView, shouldChangeTextIn range: NSRange, replacementText text: String) -> Bool {
        guard tv.markedTextRange == nil, !applying else { return true }
        let current = tv.text ?? ""
        var edit: TextOps.Edit?
        if text == "\n" {
            edit = TextOps.returnKey(current, range)
        } else if text == " ", range.length == 0 {
            edit = TextOps.space(current, range)
        } else if text.isEmpty, range.length == 1, tv.selectedRange.length == 0 {
            edit = TextOps.backspace(current, NSRange(location: range.location + 1, length: 0))
        }
        // A table is edited through its grid: typing must not cut into the Markdown behind it.
        guard let edit else { return !TextOps.breaksTable(current, range) }
        apply(edit)
        return false
    }

    func textViewDidChange(_ tv: UITextView) {
        textChanged()
    }

    func textViewDidChangeSelection(_ tv: UITextView) {
        guard !applying, tv.markedTextRange == nil else { return }
        if let r = TextOps.snap(tv.text ?? "", tv.selectedRange, from: lastCaret), r != tv.selectedRange {
            applying = true
            tv.selectedRange = r
            applying = false
        }
        lastCaret = tv.selectedRange.location
        tv.typingAttributes = styler.baseAttributes
        container?.scrollCaretVisible()
        updateBlock()
    }

    func textViewDidEndEditing(_ tv: UITextView) {
        // The panel belongs to a writing session: the next tap in the text brings the keyboard.
        if tv.inputView != nil { tv.inputView = nil }
        if parent.bridge.panelOpen { parent.bridge.panelOpen = false }
    }

    /// Undo or redo from the rail. The text view's own undo stack is used, so shake and ⌘Z agree with it.
    private func step(redo: Bool) {
        guard let tv = textView, let undo = tv.undoManager else { return }
        if redo { if undo.canRedo { undo.redo() } } else if undo.canUndo { undo.undo() }
        textChanged()
    }

    /// Tells the format panel what the caret is in: the kind of line, and whether it is inside a code block or a callout.
    private func updateBlock() {
        guard let tv = textView else { return }
        let lines = MarkdownDoc.lines(tv.text ?? "")
        let here = lines[MarkdownDoc.index(at: tv.selectedRange.location, in: lines)]
        var kind = BlockKind.paragraph
        if case .block(let b) = here.role { kind = b.kind }
        let bridge = parent.bridge
        if bridge.block != kind { bridge.block = kind }
        if bridge.inCode != here.isCode { bridge.inCode = here.isCode }
        if bridge.inCallout != here.isCallout { bridge.inCallout = here.isCallout }
    }

    // MARK: Tables

    /// The text view laid out: if its width changed, the grids need measuring again.
    private func tablesNeedPlacing() {
        guard let tv = textView, !placingTables else { return }
        if abs(tv.bounds.width - tableWidth) > 0.5 { placeTables() }
    }

    /// Makes one grid per table, measures each, leaves that much room in the text and puts the grids there.
    private func placeTables() {
        guard let tv = textView, !placingTables else { return }
        let tc = tv.textContainer
        let width = tv.bounds.width - tv.textContainerInset.left - tv.textContainerInset.right - 2 * tc.lineFragmentPadding
        guard width > 40 else { return }
        placingTables = true
        defer { placingTables = false }
        tableWidth = tv.bounds.width

        let spans = MarkdownDoc.tables(tv.text ?? "")
        // Nearly every entry has no table: nothing to measure or place.
        if spans.isEmpty, tables.isEmpty { return }
        while tables.count > spans.count { tables.removeLast().removeFromSuperview() }
        while tables.count < spans.count {
            let model = TableModel(data: spans[tables.count].data, palette: styler.palette, family: styler.family, size: styler.size)
            let overlay = TableOverlay(model: model)
            model.onChange = { [weak self, weak overlay] data in self?.tableChanged(overlay, data) }
            model.onDelete = { [weak self, weak overlay] in self?.tableChanged(overlay, nil) }
            model.onLayout = { [weak self] in DispatchQueue.main.async { self?.placeTables() } }
            model.onFocus = { [weak self, weak overlay] in
                DispatchQueue.main.async {
                    guard let self, let overlay, let c = self.container else { return }
                    c.scrollRectToVisible(c.convert(overlay.bounds, from: overlay).insetBy(dx: 0, dy: -24), animated: true)
                }
            }
            tv.addSubview(overlay)
            tables.append(overlay)
        }

        var heights: [CGFloat] = []
        for (i, span) in spans.enumerated() {
            let m = tables[i].model
            // While you type in a cell the grid is ahead of the text by a space at most: leave it alone then.
            if m.data.trimmed != span.data { m.data = span.data }
            if m.size != styler.size { m.size = styler.size }
            if m.family != styler.family { m.family = styler.family }
            if m.palette.isDark != styler.palette.isDark || m.palette.textScale != styler.palette.textScale { m.palette = styler.palette }
            heights.append(ceil(tables[i].height(for: width)))
        }
        if styler.tableHeights != heights {
            styler.tableHeights = heights
            restyle()
        }

        let lm = tv.marginLayout
        lm.ensureLayout(for: tc)
        for (i, span) in spans.enumerated() where span.range.location < tv.marginStorage.length {
            let g = lm.glyphIndexForCharacter(at: span.range.location)
            let line = lm.lineFragmentRect(forGlyphAt: g, effectiveRange: nil)
            tables[i].frame = CGRect(
                x: tv.textContainerInset.left + tc.lineFragmentPadding,
                y: tv.textContainerInset.top + line.minY + MarkdownStyler.tableMargin,
                width: width,
                height: heights[i])
        }
        container?.setNeedsLayout()
    }

    /// A grid's cells changed, or (nil) its table was deleted: write that back to the body.
    private func tableChanged(_ overlay: TableOverlay?, _ data: TableData?) {
        guard let tv = textView, let overlay, let index = tables.firstIndex(where: { $0 === overlay }) else { return }
        guard let edit = TextOps.replaceTable(tv.text ?? "", index: index, with: data, selection: tv.selectedRange) else { return }
        apply(edit)
    }

    /// Swaps the keyboard for the format panel, or back. The caret and selection stay put.
    private func setPanel(_ open: Bool) {
        guard let tv = textView else { return }
        if open {
            let p = panel ?? FormatPanelInput(bridge: parent.bridge, palette: styler.palette)
            panel = p
            tv.inputView = p
            if tv.isFirstResponder { tv.reloadInputViews() } else { tv.becomeFirstResponder() }
        } else {
            tv.inputView = nil
            if tv.isFirstResponder { tv.reloadInputViews() }
        }
        parent.bridge.panelOpen = open
    }

    private func textChanged() {
        guard let tv = textView else { return }
        if parent.text != tv.text { parent.text = tv.text }
        updatePlaceholder()
        updateBlock()
        placeTables()
        container?.setNeedsLayout()
        container?.scrollCaretVisible()
    }

    /// Applies an edit as the smallest replacement, so it can be undone like typing.
    private func apply(_ edit: TextOps.Edit) {
        guard let tv = textView else { return }
        let (r, replacement) = TextOps.diff(tv.text ?? "", edit.text)
        applying = true
        if let start = tv.position(from: tv.beginningOfDocument, offset: r.location),
           let end = tv.position(from: start, offset: r.length),
           let range = tv.textRange(from: start, to: end) {
            tv.replace(range, withText: replacement)
        } else {
            tv.text = edit.text
        }
        tv.selectedRange = edit.selection
        lastCaret = edit.selection.location
        applying = false
        textChanged()
    }

    // MARK: Formatting

    func format(_ action: FormatAction) {
        guard let tv = textView else { return }
        var text = tv.text ?? "", sel = tv.selectedRange
        let lines = MarkdownDoc.lines(text)
        let at = MarkdownDoc.index(at: sel.location, in: lines)
        let here = lines[at]

        // Actions that mean the same wherever the caret is.
        switch action {
        case .codeBlock: apply(TextOps.toggleCode(text, sel)); return
        case .callout: apply(TextOps.toggleCallout(text, sel)); return
        case .indent: apply(TextOps.indent(text, sel, by: 1)); return
        case .outdent: apply(TextOps.indent(text, sel, by: -1)); return
        case .table: insertTable(text, sel); return
        case .date: apply(insertText(Content.fullDateLabel(nowMillis()), text, sel)); return
        case .link: if !here.isCode { askForLink(sel) }; return
        default: break
        }

        if here.isCode || here.isCallout {
            switch action {
            case .rule:
                // A divider goes after the block, not inside it.
                sel = NSRange(location: NSMaxRange(MarkdownDoc.range(of: MarkdownDoc.group(around: at, in: lines), in: lines)), length: 0)
            case .paragraph, .h1, .h2, .h3, .quote, .bullet, .ordered, .task:
                // Turning a line of a code block or callout into something else takes the block apart first.
                let plain = TextOps.unwrap(text, NSRange(location: sel.location, length: 0))
                if action == .paragraph { apply(plain); return }
                text = plain.text
                sel = plain.selection
            default:
                // Text styles are off inside a code block.
                if here.isCode { return }
            }
        }

        switch action {
        case .paragraph: apply(TextOps.toggleBlock(text, sel, kind: .paragraph))
        case .h1: apply(TextOps.toggleBlock(text, sel, kind: .h1))
        case .h2: apply(TextOps.toggleBlock(text, sel, kind: .h2))
        case .h3: apply(TextOps.toggleBlock(text, sel, kind: .h3))
        case .quote: apply(TextOps.toggleBlock(text, sel, kind: .quote))
        case .bullet: apply(TextOps.toggleBlock(text, sel, kind: .bullet))
        case .ordered: apply(TextOps.toggleBlock(text, sel, kind: .ordered(1)))
        case .task: apply(TextOps.toggleBlock(text, sel, kind: .task(false)))
        case .bold: apply(TextOps.toggleInline(text, sel, marker: "**"))
        case .italic: apply(TextOps.toggleInline(text, sel, marker: "*"))
        case .underline: apply(TextOps.toggleWrap(text, sel, open: "<u>", close: "</u>"))
        case .strike: apply(TextOps.toggleInline(text, sel, marker: "~~"))
        case .mark: apply(TextOps.toggleInline(text, sel, marker: "=="))
        case .code: apply(TextOps.toggleInline(text, sel, marker: "`"))
        case .rule: apply(insertRule(text, sel))
        case .codeBlock, .callout, .indent, .outdent, .table, .date, .link: break
        }
    }

    /// Adds a table after the caret's line and puts the caret in its first cell.
    private func insertTable(_ text: String, _ sel: NSRange) {
        let before = MarkdownDoc.tables(text).count
        let edit = TextOps.insertTable(text, sel)
        guard edit.text != text else { return }
        apply(edit)
        let now = MarkdownDoc.tables(edit.text)
        guard now.count == before + 1, now.count == tables.count,
              let index = now.lastIndex(where: { $0.range.location < edit.selection.location }) else { return }
        tables[index].model.wantsFocus = TableCell(row: 0, column: 0)
    }

    /// A divider on its own line after the caret's line, with the caret on a fresh line below it.
    private func insertRule(_ text: String, _ sel: NSRange) -> TextOps.Edit {
        let ns = text as NSString
        let line = TextOps.line(ns, at: NSMaxRange(sel))
        let end = NSMaxRange(line)
        let empty = ns.substring(with: line).trimmingCharacters(in: .whitespaces).isEmpty
        let insert = empty ? "---\n" : "\n---\n"
        let at = empty ? NSRange(location: line.location, length: line.length) : NSRange(location: end, length: 0)
        let t = ns.replacingCharacters(in: at, with: insert)
        return TextOps.Edit(text: t, selection: NSRange(location: at.location + (insert as NSString).length, length: 0))
    }

    private func insertText(_ s: String, _ text: String, _ sel: NSRange) -> TextOps.Edit {
        let t = (text as NSString).replacingCharacters(in: sel, with: s)
        return TextOps.Edit(text: t, selection: NSRange(location: sel.location + (s as NSString).length, length: 0))
    }

    private func askForLink(_ sel: NSRange) {
        guard let tv = textView, var top = tv.window?.rootViewController else { return }
        while let p = top.presentedViewController { top = p }
        let alert = UIAlertController(title: "Add a link", message: nil, preferredStyle: .alert)
        alert.addTextField { f in
            f.placeholder = "https://"
            f.keyboardType = .URL
            f.autocapitalizationType = .none
            f.autocorrectionType = .no
        }
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in tv.becomeFirstResponder() })
        alert.addAction(UIAlertAction(title: "Add", style: .default) { [weak self] _ in
            let url = alert.textFields?.first?.text ?? ""
            tv.becomeFirstResponder()
            guard let self, !url.trimmingCharacters(in: .whitespaces).isEmpty else { return }
            self.apply(TextOps.link(tv.text ?? "", sel, url: url))
        })
        top.present(alert, animated: true)
    }

    // MARK: Taps on checkboxes and links

    private enum Hit { case check(Int), link(String) }

    private func hit(at point: CGPoint) -> Hit? {
        guard let tv = textView else { return nil }
        let lm = tv.marginLayout, tc = tv.textContainer
        guard lm.numberOfGlyphs > 0 else { return nil }
        let p = CGPoint(x: point.x - tv.textContainerInset.left, y: point.y - tv.textContainerInset.top)
        let g = lm.glyphIndex(for: p, in: tc, fractionOfDistanceThroughGlyph: nil)
        let line = lm.lineFragmentRect(forGlyphAt: g, effectiveRange: nil)
        guard p.y >= line.minY - 4, p.y <= line.maxY + 4 else { return nil }
        let ci = lm.characterIndexForGlyph(at: g)
        let ns = tv.marginStorage.string as NSString
        guard ci <= ns.length else { return nil }
        let lr = TextOps.line(ns, at: ci)
        if case .task = LineBlock.parse(ns.substring(with: lr)).kind, p.x < tc.lineFragmentPadding + 30 {
            return .check(lr.location)
        }
        // Links open on tap while reading; while writing, a tap just places the caret.
        if !tv.isFirstResponder, ci < ns.length, let url = tv.marginStorage.attribute(.marginLink, at: ci, effectiveRange: nil) as? String {
            return .link(url)
        }
        return nil
    }

    func gestureRecognizerShouldBegin(_ g: UIGestureRecognizer) -> Bool {
        guard let tv = textView else { return false }
        return hit(at: g.location(in: tv)) != nil
    }

    /// While our tap is deciding, the text view's own taps wait, so ticking a box doesn't move the caret.
    func gestureRecognizer(_ g: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool {
        guard let tv = textView, let v = other.view else { return false }
        return other is UITapGestureRecognizer && v.isDescendant(of: tv)
    }

    @objc private func handleTap(_ g: UITapGestureRecognizer) {
        guard g.state == .ended, let tv = textView, let h = hit(at: g.location(in: tv)) else { return }
        switch h {
        case .check(let loc):
            if let e = TextOps.toggleTask(tv.text ?? "", at: loc) {
                let keep = tv.selectedRange
                apply(TextOps.Edit(text: e.text, selection: keep))
                UIImpactFeedbackGenerator(style: .light).impactOccurred()
            }
        case .link(let url):
            if url.hasPrefix("#entry:") { parent.onOpenEntry(String(url.dropFirst(7))) }
            else if let u = URL(string: url) { UIApplication.shared.open(u) }
        }
    }
}
