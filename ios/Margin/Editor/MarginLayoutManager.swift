import UIKit

/// TextKit 1 layout manager that hides Markdown syntax (no width, no ink) and draws
/// list bullets, checklist circles and dividers in the left gutter, and the panel behind a code block or callout.
final class MarginLayoutManager: NSLayoutManager, NSLayoutManagerDelegate {
    var palette = Palette.paperTheme

    // Hidden characters become null glyphs: they take no space but keep the line's font metrics,
    // so the caret stays full height on an empty list item.
    func layoutManager(_ layoutManager: NSLayoutManager, shouldGenerateGlyphs glyphs: UnsafePointer<CGGlyph>, properties props: UnsafePointer<NSLayoutManager.GlyphProperty>, characterIndexes charIndexes: UnsafePointer<Int>, font aFont: UIFont, forGlyphRange glyphRange: NSRange) -> Int {
        guard let storage = layoutManager.textStorage else { return 0 }
        var newProps = [NSLayoutManager.GlyphProperty](repeating: [], count: glyphRange.length)
        var changed = false
        for i in 0..<glyphRange.length {
            let ci = charIndexes[i]
            var p = props[i]
            if ci < storage.length, storage.attribute(.marginHidden, at: ci, effectiveRange: nil) != nil {
                p = .null
                changed = true
            }
            newProps[i] = p
        }
        guard changed else { return 0 }
        layoutManager.setGlyphs(glyphs, properties: newProps, characterIndexes: charIndexes, font: aFont, forGlyphRange: glyphRange)
        return glyphRange.length
    }

    override func drawBackground(forGlyphRange glyphsToShow: NSRange, at origin: CGPoint) {
        guard let storage = textStorage, storage.length > 0 else {
            super.drawBackground(forGlyphRange: glyphsToShow, at: origin)
            return
        }
        let chars = characterRange(forGlyphRange: glyphsToShow, actualGlyphRange: nil)
        // Panels go under everything else, including highlights and inline code.
        drawBoxes(storage, in: chars, at: origin)
        super.drawBackground(forGlyphRange: glyphsToShow, at: origin)
        storage.enumerateAttribute(.marginBlock, in: chars, options: []) { value, range, _ in
            guard let kind = value as? String else { return }
            let g = glyphIndexForCharacter(at: range.location)
            guard g < numberOfGlyphs, let container = textContainer(forGlyphAt: g, effectiveRange: nil) else { return }
            let line = lineFragmentRect(forGlyphAt: g, effectiveRange: nil)
            let font = (storage.attribute(.font, at: range.location, effectiveRange: nil) as? UIFont) ?? UIFont.systemFont(ofSize: 17)
            let para = storage.attribute(.paragraphStyle, at: range.location, effectiveRange: nil) as? NSParagraphStyle
            let top = origin.y + line.minY + (para?.paragraphSpacingBefore ?? 0)
            let baseline = top + font.ascender
            let left = origin.x + line.minX + container.lineFragmentPadding
            let em = font.pointSize
            // Where the text starts: the marker sits just left of it, however deep the item is nested.
            let textStart = left + (para?.firstLineHeadIndent ?? 0)

            switch kind {
            case "bullet", "bulletRing", "bulletSquare":
                let r = em * 0.13
                let dot = CGRect(x: textStart - 17 - r, y: baseline - font.xHeight / 2 - r, width: 2 * r, height: 2 * r)
                if kind == "bullet" {
                    palette.ink.setFill()
                    UIBezierPath(ovalIn: dot).fill()
                } else if kind == "bulletRing" {
                    let path = UIBezierPath(ovalIn: dot.insetBy(dx: 0.5, dy: 0.5))
                    path.lineWidth = 1
                    palette.ink.setStroke()
                    path.stroke()
                } else {
                    palette.ink.setFill()
                    UIBezierPath(rect: dot.insetBy(dx: 0.4, dy: 0.4)).fill()
                }
            case "spark":
                // The mark at the start of a callout, as on the desktop.
                let glyph = NSAttributedString(string: "\u{2726}\u{FE0E}", attributes: [
                    .font: Fonts.font(Fonts.display, em), .foregroundColor: palette.accent,
                ])
                glyph.draw(at: CGPoint(x: left + 14, y: baseline - Fonts.font(Fonts.display, em).ascender))
            case "check", "checkDone":
                let d = em * 0.72
                let rect = CGRect(x: textStart - 19 - d / 2, y: baseline - em * 0.28 - d / 2, width: d, height: d)
                let path = UIBezierPath(ovalIn: rect.insetBy(dx: 0.75, dy: 0.75))
                path.lineWidth = 1.5
                if kind == "checkDone" {
                    palette.accent.setFill(); path.fill()
                    palette.accent.setStroke()
                } else {
                    palette.ink3.setStroke()
                }
                path.stroke()
            case "rule":
                let width = container.size.width - 2 * container.lineFragmentPadding
                palette.ink3.withAlphaComponent(0.45).setFill()
                UIBezierPath(rect: CGRect(x: left + width * 0.3, y: top + font.lineHeight / 2, width: width * 0.4, height: 1)).fill()
            default:
                break
            }
        }
    }

    /// The panels behind code blocks and callouts. A panel is one run of `.marginBox`, drawn whole
    /// whenever any of its lines is redrawn.
    private func drawBoxes(_ storage: NSTextStorage, in chars: NSRange, at origin: CGPoint) {
        var loc = chars.location
        let end = min(NSMaxRange(chars), storage.length)
        while loc < end {
            var run = NSRange(location: loc, length: 0)
            let value = storage.attribute(.marginBox, at: loc, longestEffectiveRange: &run, in: NSRange(location: 0, length: storage.length))
            defer { loc = max(NSMaxRange(run), loc + 1) }
            guard let kind = value as? String, run.length > 0 else { continue }
            let glyphs = glyphRange(forCharacterRange: run, actualCharacterRange: nil)
            guard glyphs.length > 0, let container = textContainer(forGlyphAt: glyphs.location, effectiveRange: nil) else { continue }
            let first = lineFragmentRect(forGlyphAt: glyphs.location, effectiveRange: nil)
            let last = lineFragmentRect(forGlyphAt: NSMaxRange(glyphs) - 1, effectiveRange: nil)
            let pad = container.lineFragmentPadding
            let isCode = kind.hasPrefix("code")
            // The first and last lines carry the panel's outer margin as well as its padding.
            let margin = MarkdownStyler.boxMargin
            let rect = CGRect(
                x: origin.x + pad,
                y: origin.y + first.minY + margin,
                width: container.size.width - 2 * pad,
                height: max(0, last.maxY - first.minY - 2 * margin))
            palette.paper2.setFill()
            UIBezierPath(roundedRect: rect, cornerRadius: 10).fill()

            let parts = kind.split(separator: ":", maxSplits: 2, omittingEmptySubsequences: false)
            if isCode, parts.count == 3, !parts[2].isEmpty {
                let label = NSAttributedString(string: parts[2].uppercased(), attributes: [
                    .font: Fonts.font(Fonts.ui, 10.5), .foregroundColor: palette.ink2, .kern: 0.8,
                ])
                let size = label.size()
                label.draw(at: CGPoint(x: rect.maxX - 12 - size.width, y: rect.minY + 8))
            }
        }
    }
}
