import CoreText
import SwiftUI
import UIKit

/// The three bundled typefaces: Instrument Serif (titles), Newsreader (writing), Instrument Sans (interface).
enum Fonts {
    static let display = "Instrument Serif"
    static let text = "Newsreader"
    static let ui = "Instrument Sans"

    enum Weight: String { case regular = "Regular", medium = "Medium", semibold = "SemiBold" }

    /// The Text size setting as a multiplier on every font size in the interface and the editor.
    /// `RootView` sets it before anything is laid out; exports ignore it.
    static var scale: CGFloat = 1

    /// The three text sizes offered in Settings.
    static let sizes: [(id: String, scale: CGFloat)] = [("Small", 0.9), ("Default", 1), ("Large", 1.15)]

    static func scale(for id: String) -> CGFloat { sizes.first { $0.id == id }?.scale ?? 1 }

    /// Registers the bundled .ttf files for this process. Call once at launch.
    static func register() {
        var urls = Bundle.main.urls(forResourcesWithExtension: "ttf", subdirectory: nil) ?? []
        urls += Bundle.main.urls(forResourcesWithExtension: "ttf", subdirectory: "Fonts") ?? []
        for url in urls { CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil) }
    }

    /// A face of one of the bundled families, by its named instance (e.g. "SemiBold Italic").
    private static var cache: [String: UIFont] = [:]

    static func font(_ family: String, _ size: CGFloat, weight: Weight = .regular, italic: Bool = false) -> UIFont {
        let key = "\(family)|\(size)|\(weight.rawValue)|\(italic)"
        if let f = cache[key] { return f }
        let f = makeFont(family, size, weight: weight, italic: italic)
        cache[key] = f
        return f
    }

    private static func makeFont(_ family: String, _ size: CGFloat, weight: Weight, italic: Bool) -> UIFont {
        var face = weight.rawValue
        if italic { face = weight == .regular ? "Italic" : face + " Italic" }
        if family == display { face = italic ? "Italic" : "Regular" }
        if family == ui && italic { face = weight.rawValue }
        let d = UIFontDescriptor(fontAttributes: [.family: family, .face: face])
        var f = UIFont(descriptor: d, size: size)
        if f.familyName != family {
            // Not registered (shouldn't happen): fall back to the system's serif or sans.
            let sys = UIFont.systemFont(ofSize: size, weight: weight == .semibold ? .semibold : weight == .medium ? .medium : .regular)
            let design: UIFontDescriptor.SystemDesign = family == ui ? .default : .serif
            f = UIFont(descriptor: sys.fontDescriptor.withDesign(design) ?? sys.fontDescriptor, size: size)
        }
        if family == ui && italic {
            // Instrument Sans has no italic: slant it slightly.
            let m = CGAffineTransform(a: 1, b: 0, c: 0.2, d: 1, tx: 0, ty: 0)
            f = UIFont(descriptor: f.fontDescriptor.withMatrix(m), size: size)
        }
        return f
    }

    /// The same font with bold and/or italic switched on or off.
    static func restyle(_ f: UIFont, bold: Bool? = nil, italic: Bool? = nil) -> UIFont {
        let face = (f.fontDescriptor.object(forKey: .face) as? String) ?? "Regular"
        let isItalic = italic ?? face.contains("Italic")
        let isBold = bold ?? (face.contains("Bold"))
        let weight: Weight = isBold ? .semibold : (face.hasPrefix("Medium") ? .medium : .regular)
        let family = [display, text, ui].contains(f.familyName) ? f.familyName : text
        return font(family, f.pointSize, weight: weight, italic: isItalic)
    }

    /// The writing font chosen in Settings ("Serif" or "Sans").
    static func writingFamily(_ choice: String) -> String { choice == "Sans" ? ui : text }
}

extension Font {
    static func margin(_ family: String, _ size: CGFloat, weight: Fonts.Weight = .regular, italic: Bool = false) -> Font {
        Font(Fonts.font(family, size * Fonts.scale, weight: weight, italic: italic) as CTFont)
    }

    /// The same, at exactly `size`: for text that is already scaled, or must not follow the Text size setting.
    static func exact(_ family: String, _ size: CGFloat, weight: Fonts.Weight = .regular, italic: Bool = false) -> Font {
        Font(Fonts.font(family, size, weight: weight, italic: italic) as CTFont)
    }
}
