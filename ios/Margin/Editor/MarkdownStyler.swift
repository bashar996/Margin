import UIKit

extension NSAttributedString.Key {
    /// On the first character of a list line or divider: "bullet", "check", "checkDone" or "rule".
    static let marginBlock = NSAttributedString.Key("marginBlock")
    /// Markdown syntax the editor hides (the layout manager gives it no width).
    static let marginHidden = NSAttributedString.Key("marginHidden")
    /// A link's target: a URL, or "#entry:<id>" for a link to another entry.
    static let marginLink = NSAttributedString.Key("marginLink")
}

/// Styles Markdown text in place so it reads like the formatted page, the way the desktop
/// editor looks: headings, quotes, lists, checklists, bold, italic, highlights, links and tags.
/// The text itself is never changed, so the stored body stays plain Markdown.
struct MarkdownStyler {
    var palette: Palette
    var family: String
    var size: CGFloat = 18

    var bodyFont: UIFont { Fonts.font(family, size) }

    var baseAttributes: [NSAttributedString.Key: Any] {
        [.font: bodyFont, .foregroundColor: palette.ink, .paragraphStyle: paragraph(minHeight: bodyFont.lineHeight)]
    }

    func paragraph(indent: CGFloat = 0, first: CGFloat? = nil, before: CGFloat = 0, after: CGFloat = 3, minHeight: CGFloat = 0) -> NSParagraphStyle {
        let p = NSMutableParagraphStyle()
        p.lineSpacing = size * 0.42
        p.paragraphSpacing = after
        p.paragraphSpacingBefore = before
        p.headIndent = indent
        p.firstLineHeadIndent = first ?? indent
        p.minimumLineHeight = minHeight
        return p
    }

    private static func re(_ p: String) -> NSRegularExpression { try! NSRegularExpression(pattern: p) }
    private static let code = re(#"`([^`\n]+)`"#)
    private static let bold = re(#"\*\*([^*\n]+)\*\*"#)
    private static let italic = re(#"(?<!\*)\*(?!\*)([^*\n]+?)\*(?!\*)"#)
    private static let strike = re(#"~~([^~\n]+)~~"#)
    private static let mark = re(#"==([^=\n]+)=="#)
    private static let link = re(#"\[([^\]\n]+)\]\(([^)\s]+)\)"#)
    private static let tag = re(#"(?:^|(?<=\s))#[\p{L}\p{N}_-]+"#)

    /// Restyles the whole text. Safe to call from `textStorage(_:didProcessEditing:...)`.
    func apply(to s: NSTextStorage) {
        let ns = s.string as NSString
        guard ns.length > 0 else { return }
        s.setAttributes(baseAttributes, range: NSRange(location: 0, length: ns.length))
        var loc = 0
        while loc < ns.length {
            let lr = ns.lineRange(for: NSRange(location: loc, length: 0))
            var content = lr
            if content.length > 0, ns.character(at: NSMaxRange(content) - 1) == 10 { content.length -= 1 }
            styleLine(s, ns, line: lr, content: content)
            loc = NSMaxRange(lr)
        }
    }

    private func styleLine(_ s: NSTextStorage, _ ns: NSString, line lr: NSRange, content: NSRange) {
        let block = LineBlock.parse(ns.substring(with: content))
        let prefix = NSRange(location: content.location, length: block.prefix)
        let body = NSRange(location: content.location + block.prefix, length: content.length - block.prefix)
        let lh = bodyFont.lineHeight

        switch block.kind {
        case .paragraph:
            break
        case .h1:
            let f = Fonts.font(Fonts.display, size * 1.6)
            s.addAttributes([.font: f, .paragraphStyle: paragraph(before: size * 0.6, after: 4, minHeight: f.lineHeight)], range: lr)
        case .h2:
            let f = Fonts.font(Fonts.display, size * 1.3)
            s.addAttributes([.font: f, .paragraphStyle: paragraph(before: size * 0.5, after: 2, minHeight: f.lineHeight)], range: lr)
        case .h3:
            let f = Fonts.font(Fonts.ui, size * 0.72, weight: .semibold)
            s.addAttributes([.font: f, .foregroundColor: palette.ink2, .kern: 1.2, .paragraphStyle: paragraph(before: size * 0.6, after: 2, minHeight: f.lineHeight)], range: lr)
        case .quote:
            s.addAttributes([.font: Fonts.font(family, size * 1.06, italic: true), .foregroundColor: palette.ink2, .paragraphStyle: paragraph(indent: 22, minHeight: lh)], range: lr)
        case .bullet:
            s.addAttribute(.paragraphStyle, value: paragraph(indent: 26, minHeight: lh), range: lr)
            s.addAttribute(.marginBlock, value: "bullet", range: NSRange(location: prefix.location, length: 1))
        case .ordered:
            s.addAttribute(.paragraphStyle, value: paragraph(indent: 26, first: 0, minHeight: lh), range: lr)
            s.addAttribute(.foregroundColor, value: palette.ink3, range: prefix)
        case .task(let done):
            s.addAttribute(.paragraphStyle, value: paragraph(indent: 30, minHeight: lh), range: lr)
            s.addAttribute(.marginBlock, value: done ? "checkDone" : "check", range: NSRange(location: prefix.location, length: 1))
            if done {
                s.addAttributes([.foregroundColor: palette.ink3, .strikethroughStyle: NSUnderlineStyle.single.rawValue, .strikethroughColor: palette.ink3], range: body)
            }
        case .rule:
            s.addAttribute(.paragraphStyle, value: paragraph(before: 6, after: 6, minHeight: lh), range: lr)
            s.addAttribute(.marginBlock, value: "rule", range: NSRange(location: prefix.location, length: 1))
        }

        if block.kind.hidesPrefix, prefix.length > 0 { hide(s, prefix) }
        if block.kind != .rule, body.length > 0 { inline(s, ns, body) }
    }

    private func hide(_ s: NSTextStorage, _ r: NSRange) {
        guard r.length > 0 else { return }
        s.addAttributes([.marginHidden: true, .foregroundColor: UIColor.clear], range: r)
    }

    /// Hides `open` characters before and `close` characters after each match, and styles what's between.
    private func wrap(_ s: NSTextStorage, _ re: NSRegularExpression, _ r: NSRange, open: Int, close: (NSTextCheckingResult) -> Int, style: (NSRange, NSTextCheckingResult) -> Void) {
        for m in re.matches(in: s.string, range: r) {
            let c = close(m), w = m.range
            guard w.length > open + c else { continue }
            hide(s, NSRange(location: w.location, length: open))
            hide(s, NSRange(location: NSMaxRange(w) - c, length: c))
            style(NSRange(location: w.location + open, length: w.length - open - c), m)
        }
    }

    private func restyleFonts(_ s: NSTextStorage, _ r: NSRange, bold: Bool? = nil, italic: Bool? = nil) {
        s.enumerateAttribute(.font, in: r, options: []) { v, sub, _ in
            if let f = v as? UIFont { s.addAttribute(.font, value: Fonts.restyle(f, bold: bold, italic: italic), range: sub) }
        }
    }

    private func inline(_ s: NSTextStorage, _ ns: NSString, _ r: NSRange) {
        let p = palette
        wrap(s, Self.code, r, open: 1, close: { _ in 1 }) { inner, _ in
            s.addAttributes([.font: UIFont.monospacedSystemFont(ofSize: self.size * 0.82, weight: .regular), .backgroundColor: p.hover], range: inner)
        }
        wrap(s, Self.bold, r, open: 2, close: { _ in 2 }) { inner, _ in self.restyleFonts(s, inner, bold: true) }
        wrap(s, Self.italic, r, open: 1, close: { _ in 1 }) { inner, _ in self.restyleFonts(s, inner, italic: true) }
        wrap(s, Self.strike, r, open: 2, close: { _ in 2 }) { inner, _ in
            s.addAttributes([.strikethroughStyle: NSUnderlineStyle.single.rawValue, .strikethroughColor: p.ink3, .foregroundColor: p.ink3], range: inner)
        }
        wrap(s, Self.mark, r, open: 2, close: { _ in 2 }) { inner, _ in s.addAttribute(.backgroundColor, value: p.sel, range: inner) }
        wrap(s, Self.link, r, open: 1, close: { m in m.range.length - 1 - m.range(at: 1).length }) { inner, m in
            let url = ns.substring(with: m.range(at: 2))
            if url.hasPrefix("#entry:") {
                s.addAttributes([.underlineStyle: NSUnderlineStyle.thick.rawValue, .underlineColor: p.accent, .marginLink: url], range: inner)
            } else {
                s.addAttributes([.foregroundColor: p.accent, .underlineStyle: NSUnderlineStyle.single.rawValue, .underlineColor: p.accent, .marginLink: url], range: inner)
            }
        }
        for m in Self.tag.matches(in: s.string, range: r) {
            s.addAttributes([.foregroundColor: p.accent, .backgroundColor: p.hover], range: m.range)
        }
    }
}
