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
    private var formatBar: FormatBar?

    private var textView: MarginTextView? { container?.textView }

    init(_ parent: MarkdownEditor) {
        self.parent = parent
        self.styler = MarkdownStyler(palette: parent.palette, family: Fonts.writingFamily(parent.fontChoice))
        self.lastFocusBody = parent.focusBody
    }

    func attach(_ c: EditorContainer) {
        container = c
        let tv = c.textView
        tv.delegate = self
        tv.marginStorage.delegate = self
        tv.spellCheckingType = .yes
        tv.autocapitalizationType = .sentences
        let bar = FormatBar { [weak self] action in self?.format(action) }
        tv.inputAccessoryView = bar
        formatBar = bar
        let tap = UITapGestureRecognizer(target: self, action: #selector(handleTap(_:)))
        tap.delegate = self
        tv.addGestureRecognizer(tap)
        c.header.rootView = parent.header
        applyAppearance()
        tv.text = parent.text
        updatePlaceholder()
    }

    /// Brings the view up to date with SwiftUI (called on every update).
    func sync() {
        guard let c = container, let tv = textView else { return }
        c.header.rootView = parent.header
        c.setNeedsLayout()
        let family = Fonts.writingFamily(parent.fontChoice)
        if family != styler.family || parent.palette.isDark != styler.palette.isDark {
            styler = MarkdownStyler(palette: parent.palette, family: family)
            applyAppearance()
            restyle()
        }
        if !applying, tv.text != parent.text { tv.text = parent.text; updatePlaceholder() }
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
        tv.placeholder.textColor = styler.palette.ink3
        tv.placeholder.text = "Begin anywhere."
        formatBar?.setTint(styler.palette.ink2)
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
        guard let edit else { return true }
        apply(edit)
        return false
    }

    func textViewDidChange(_ tv: UITextView) {
        textChanged()
    }

    func textViewDidChangeSelection(_ tv: UITextView) {
        guard !applying, tv.markedTextRange == nil else { return }
        if let r = TextOps.snap(tv.text ?? "", tv.selectedRange), r != tv.selectedRange {
            applying = true
            tv.selectedRange = r
            applying = false
        }
        tv.typingAttributes = styler.baseAttributes
        container?.scrollCaretVisible()
    }

    private func textChanged() {
        guard let tv = textView else { return }
        if parent.text != tv.text { parent.text = tv.text }
        updatePlaceholder()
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
        applying = false
        textChanged()
    }

    // MARK: Format bar

    func format(_ action: FormatAction) {
        guard let tv = textView else { return }
        let text = tv.text ?? "", sel = tv.selectedRange
        switch action {
        case .h1: apply(TextOps.toggleBlock(text, sel, kind: .h1))
        case .h2: apply(TextOps.toggleBlock(text, sel, kind: .h2))
        case .quote: apply(TextOps.toggleBlock(text, sel, kind: .quote))
        case .bullet: apply(TextOps.toggleBlock(text, sel, kind: .bullet))
        case .ordered: apply(TextOps.toggleBlock(text, sel, kind: .ordered(1)))
        case .task: apply(TextOps.toggleBlock(text, sel, kind: .task(false)))
        case .bold: apply(TextOps.toggleInline(text, sel, marker: "**"))
        case .italic: apply(TextOps.toggleInline(text, sel, marker: "*"))
        case .strike: apply(TextOps.toggleInline(text, sel, marker: "~~"))
        case .mark: apply(TextOps.toggleInline(text, sel, marker: "=="))
        case .code: apply(TextOps.toggleInline(text, sel, marker: "`"))
        case .link: askForLink(sel)
        case .dismiss: tv.resignFirstResponder()
        }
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
