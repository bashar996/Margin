import UIKit

/// TextKit 1 layout manager that hides Markdown syntax (no width, no ink) and draws
/// list bullets, checklist circles and dividers in the left gutter.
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
        super.drawBackground(forGlyphRange: glyphsToShow, at: origin)
        guard let storage = textStorage, storage.length > 0 else { return }
        let chars = characterRange(forGlyphRange: glyphsToShow, actualGlyphRange: nil)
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

            switch kind {
            case "bullet":
                let r = em * 0.13
                palette.ink.setFill()
                UIBezierPath(ovalIn: CGRect(x: left + 9 - r, y: baseline - font.xHeight / 2 - r, width: 2 * r, height: 2 * r)).fill()
            case "check", "checkDone":
                let d = em * 0.72
                let rect = CGRect(x: left + 11 - d / 2, y: baseline - em * 0.28 - d / 2, width: d, height: d)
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
}
