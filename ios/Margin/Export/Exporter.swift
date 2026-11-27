import SwiftUI
import UIKit

/// Writes an entry to a temporary file for the share sheet.
enum Exporter {
    private static func tempURL(_ name: String) -> URL {
        FileManager.default.temporaryDirectory.appendingPathComponent(name)
    }

    /// `# Title` followed by the body, like the desktop app's Markdown export.
    static func markdown(_ e: Entry) throws -> URL {
        let url = tempURL(Content.slug(e.title) + ".md")
        let text = "# " + (e.title.isEmpty ? "Untitled" : e.title) + "\n\n" + e.body + "\n"
        try text.write(to: url, atomically: true, encoding: .utf8)
        return url
    }

    /// An A4 PDF in the Paper theme: date line, serif title, then the formatted body.
    static func pdf(_ e: Entry, family: String) throws -> URL {
        let page = CGSize(width: 595.28, height: 841.89)
        let margin = UIEdgeInsets(top: 62.4, left: 56.7, bottom: 62.4, right: 56.7)
        let width = page.width - margin.left - margin.right
        let height = page.height - margin.top - margin.bottom
        let palette = Palette.paperTheme

        let date = NSAttributedString(string: Content.fullDateLabel(e.created).uppercased(), attributes: [
            .font: Fonts.font(Fonts.ui, 8.5), .foregroundColor: palette.ink3, .kern: 0.7,
        ])
        let titleStyle = NSMutableParagraphStyle(); titleStyle.lineHeightMultiple = 1.05
        let title = NSAttributedString(string: e.title.isEmpty ? "Untitled" : e.title, attributes: [
            .font: Fonts.font(Fonts.display, 30), .foregroundColor: palette.ink, .paragraphStyle: titleStyle,
        ])
        let bound = CGSize(width: width, height: .greatestFiniteMagnitude)
        let dateH = ceil(date.boundingRect(with: bound, options: [.usesLineFragmentOrigin], context: nil).height)
        let titleH = ceil(title.boundingRect(with: bound, options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil).height)
        let headerH = dateH + 14 + titleH + 20

        // Lay the body out with the editor's own styling and drawing, page by page.
        let storage = NSTextStorage(string: e.body)
        let layout = MarginLayoutManager()
        layout.palette = palette
        layout.delegate = layout
        storage.addLayoutManager(layout)
        storage.beginEditing()
        MarkdownStyler(palette: palette, family: family, size: 12).apply(to: storage)
        storage.endEditing()

        var containers: [NSTextContainer] = []
        while containers.count < 500 {
            let h = containers.isEmpty ? height - headerH : height
            let c = NSTextContainer(size: CGSize(width: width, height: h))
            c.lineFragmentPadding = 0
            layout.addTextContainer(c)
            containers.append(c)
            let r = layout.glyphRange(for: c)
            if NSMaxRange(r) >= layout.numberOfGlyphs { break }
        }

        let renderer = UIGraphicsPDFRenderer(bounds: CGRect(origin: .zero, size: page))
        let data = renderer.pdfData { ctx in
            for (i, c) in containers.enumerated() {
                ctx.beginPage()
                var y = margin.top
                if i == 0 {
                    date.draw(with: CGRect(x: margin.left, y: y, width: width, height: dateH), options: [.usesLineFragmentOrigin], context: nil)
                    title.draw(with: CGRect(x: margin.left, y: y + dateH + 14, width: width, height: titleH), options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil)
                    y += headerH
                }
                let glyphs = layout.glyphRange(for: c)
                let origin = CGPoint(x: margin.left, y: y)
                layout.drawBackground(forGlyphRange: glyphs, at: origin)
                layout.drawGlyphs(forGlyphRange: glyphs, at: origin)
            }
        }
        let url = tempURL(Content.slug(e.title) + ".pdf")
        try data.write(to: url, options: .atomic)
        return url
    }
}

/// A file to hand to the share sheet.
struct ShareItem: Identifiable {
    let id = UUID()
    let url: URL
}

struct ShareSheet: UIViewControllerRepresentable {
    let items: [Any]
    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: items, applicationActivities: nil)
    }
    func updateUIViewController(_ vc: UIActivityViewController, context: Context) {}
}
