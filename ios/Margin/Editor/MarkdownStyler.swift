import UIKit

extension NSAttributedString.Key {
    /// On the first character of a list line or divider: "bullet", "check", "checkDone" or "rule".
    static let marginBlock = NSAttributedString.Key("marginBlock")
    /// Markdown syntax the editor hides (the layout manager gives it no width).
    static let marginHidden = NSAttributedString.Key("marginHidden")
    /// A link's target: a URL, or "#entry:<id>" for a link to another entry.
    static let marginLink = NSAttributedString.Key("marginLink")
    /// Over every line of a code block or callout: "code:<n>:<language>" or "callout:<n>". The layout manager draws one panel behind the run.
    static let marginBox = NSAttributedString.Key("marginBox")
}

/// Styles Markdown text in place so it reads like the formatted page, the way the desktop
/// editor looks: headings, quotes, callouts, nested lists, checklists, code blocks, bold, italic,
/// underline, highlights, links and tags. The text itself is never changed, so the stored body stays plain Markdown.
struct MarkdownStyler {
    var palette: Palette
    var family: String
    var size: CGFloat = 18
    /// The editor shows each table as a grid laid over the text, and hides the table's Markdown behind it:
    /// this is the height to leave for each table, in order. Nil (export) leaves tables as readable rows of text.
    var tableHeights: [CGFloat]? = nil

    /// How far each level of a nested list steps in.
    static let listStep: CGFloat = 22
    /// Clear space above and below the panel of a code block or callout. The layout manager leaves it unpainted.
    static let boxMargin: CGFloat = 8
    /// Space above and below a table's grid.
    static let tableMargin: CGFloat = 10

    var bodyFont: UIFont { Fonts.font(family, size) }

    var baseAttributes: [NSAttributedString.Key: Any] {
        [.font: bodyFont, .foregroundColor: palette.ink, .paragraphStyle: paragraph(minHeight: bodyFont.lineHeight)]
    }

    func paragraph(indent: CGFloat = 0, first: CGFloat? = nil, before: CGFloat = 0, after: CGFloat = 3, minHeight: CGFloat = 0, tail: CGFloat = 0) -> NSParagraphStyle {
        let p = NSMutableParagraphStyle()
        p.lineSpacing = size * 0.42
        p.paragraphSpacing = after
        p.paragraphSpacingBefore = before
        p.headIndent = indent
        p.firstLineHeadIndent = first ?? indent
        p.tailIndent = -tail
        p.minimumLineHeight = minHeight
        return p
    }

    /// A line that is all hidden syntax, squeezed to exactly `height`. It keeps its place in the text and gives the block its padding.
    private func strut(_ height: CGFloat) -> [NSAttributedString.Key: Any] {
        let p = NSMutableParagraphStyle()
        p.minimumLineHeight = height
        p.maximumLineHeight = height
        p.lineSpacing = 0
        p.paragraphSpacing = 0
        return [.font: UIFont.systemFont(ofSize: 1), .foregroundColor: UIColor.clear, .paragraphStyle: p, .marginHidden: true]
    }

    private static func re(_ p: String) -> NSRegularExpression { try! NSRegularExpression(pattern: p) }
    private static let code = re(#"`([^`\n]+)`"#)
    private static let bold = re(#"\*\*([^*\n]+)\*\*"#)
    private static let italic = re(#"(?<!\*)\*(?!\*)([^*\n]+?)\*(?!\*)"#)
    private static let strike = re(#"~~([^~\n]+)~~"#)
    private static let mark = re(#"==([^=\n]+)=="#)
    private static let underline = re(#"<u>([^<\n]+)</u>"#)
    private static let link = re(#"\[([^\]\n]+)\]\(([^)\s]+)\)"#)
    private static let tag = re(#"(?:^|(?<=\s))#[\p{L}\p{N}_-]+"#)

    /// Restyles the whole text. Safe to call from `textStorage(_:didProcessEditing:...)`.
    func apply(to s: NSTextStorage) {
        let ns = s.string as NSString
        guard ns.length > 0 else { return }
        s.setAttributes(baseAttributes, range: NSRange(location: 0, length: ns.length))
        let lines = MarkdownDoc.lines(s.string)
        var boxStart = 0
        for (i, l) in lines.enumerated() {
            // The line with its newline, so paragraph styles reach the end of the paragraph.
            let end = i + 1 < lines.count ? lines[i + 1].range.location : ns.length
            let full = NSRange(location: l.range.location, length: end - l.range.location)
            let lh = bodyFont.lineHeight

            switch l.role {
            case .block(let block):
                styleLine(s, ns, line: full, content: l.range, block: block)

            case .fenceOpen(let language):
                boxStart = l.range.location
                s.addAttributes(strut(Self.boxMargin + 12), range: full)
                // Remember the language for the panel's corner label.
                s.addAttribute(.marginBox, value: "code:\(l.group):\(language)", range: full)

            case .code:
                let f = UIFont.monospacedSystemFont(ofSize: size * 0.78, weight: .regular)
                let p = NSMutableParagraphStyle()
                p.lineSpacing = size * 0.24
                p.headIndent = 14
                p.firstLineHeadIndent = 14
                p.tailIndent = -14
                p.minimumLineHeight = f.lineHeight
                s.addAttributes([.font: f, .paragraphStyle: p], range: full)
                extendBox(s, ns, from: boxStart, through: full)

            case .fenceClose:
                s.addAttributes(strut(Self.boxMargin + 12), range: full)
                extendBox(s, ns, from: boxStart, through: l.range)

            case .calloutMarker:
                boxStart = l.range.location
                s.addAttributes(strut(Self.boxMargin + 10), range: full)
                s.addAttribute(.marginBox, value: "callout:\(l.group)", range: full)

            case .callout(let prefix, let first):
                if first, i == 0 || !lines[i - 1].isCallout { boxStart = l.range.location }
                let last = i + 1 >= lines.count || !lines[i + 1].isCallout
                let opensBox = boxStart == l.range.location
                s.addAttribute(.paragraphStyle, value: paragraph(indent: 38, before: opensBox ? Self.boxMargin + 10 : 0, after: last ? Self.boxMargin + 6 : 3, minHeight: lh, tail: 14), range: full)
                if prefix > 0 { hide(s, NSRange(location: l.range.location, length: prefix)) }
                if first, l.range.length > 0 { s.addAttribute(.marginBlock, value: "spark", range: NSRange(location: l.range.location, length: 1)) }
                let body = NSRange(location: l.range.location + prefix, length: l.range.length - prefix)
                if body.length > 0 { inline(s, ns, body) }
                s.addAttribute(.marginBox, value: "callout:\(l.group)", range: NSRange(location: boxStart, length: NSMaxRange(l.range) - boxStart))

            case .tableHead, .tableRule, .tableRow:
                guard let heights = tableHeights else {
                    // Export: the rows stay as text, in the interface font, with the bars quiet.
                    s.addAttributes([.font: Fonts.font(Fonts.ui, size * 0.86, weight: l.role == .tableHead ? .semibold : .regular), .foregroundColor: l.role == .tableRule ? palette.ink3 : palette.ink], range: full)
                    continue
                }
                if l.role == .tableHead {
                    let rows = lines[i...].prefix(while: { $0.isTable && $0.group == l.group }).count - 1
                    let h = l.group < heights.count ? heights[l.group] : CGFloat(max(1, rows)) * 40
                    s.addAttributes(strut(h + 2 * Self.tableMargin), range: full)
                } else {
                    s.addAttributes(strut(0.01), range: full)
                }
            }
        }
    }

    /// Stretches the panel that started at `start` to cover `r` as well.
    private func extendBox(_ s: NSTextStorage, _ ns: NSString, from start: Int, through r: NSRange) {
        guard start < ns.length, let value = s.attribute(.marginBox, at: start, effectiveRange: nil) else { return }
        s.addAttribute(.marginBox, value: value, range: NSRange(location: start, length: NSMaxRange(r) - start))
    }

    private func styleLine(_ s: NSTextStorage, _ ns: NSString, line lr: NSRange, content: NSRange, block: LineBlock) {
        let prefix = NSRange(location: content.location, length: block.prefix)
        let body = NSRange(location: content.location + block.prefix, length: content.length - block.prefix)
        let lh = bodyFont.lineHeight
        let step = CGFloat(block.indent) * Self.listStep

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
            s.addAttribute(.paragraphStyle, value: paragraph(indent: 26 + step, minHeight: lh), range: lr)
            let mark = block.indent % 3 == 0 ? "bullet" : block.indent % 3 == 1 ? "bulletRing" : "bulletSquare"
            s.addAttribute(.marginBlock, value: mark, range: NSRange(location: prefix.location, length: 1))
        case .ordered:
            // The spaces that nest the item are hidden; the number stays and the text hangs after it.
            let space = TextOps.leadingSpace(ns, content)
            if space > 0 { hide(s, NSRange(location: content.location, length: space)) }
            s.addAttribute(.paragraphStyle, value: paragraph(indent: 26 + step, first: step, minHeight: lh), range: lr)
            s.addAttribute(.foregroundColor, value: palette.ink2, range: NSRange(location: prefix.location + space, length: prefix.length - space))
        case .task(let done):
            s.addAttribute(.paragraphStyle, value: paragraph(indent: 30 + step, minHeight: lh), range: lr)
            s.addAttribute(.marginBlock, value: done ? "checkDone" : "check", range: NSRange(location: prefix.location, length: 1))
            if done {
                s.addAttributes([.foregroundColor: palette.ink2, .strikethroughStyle: NSUnderlineStyle.single.rawValue, .strikethroughColor: palette.ink3], range: body)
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
            s.addAttributes([.strikethroughStyle: NSUnderlineStyle.single.rawValue, .strikethroughColor: p.ink3, .foregroundColor: p.ink2], range: inner)
        }
        wrap(s, Self.mark, r, open: 2, close: { _ in 2 }) { inner, _ in s.addAttribute(.backgroundColor, value: p.sel, range: inner) }
        wrap(s, Self.underline, r, open: 3, close: { _ in 4 }) { inner, _ in
            s.addAttributes([.underlineStyle: NSUnderlineStyle.single.rawValue, .underlineColor: p.ink], range: inner)
        }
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
