import SwiftUI
import UIKit

/// Icons and cover tones an entry can carry. Same lists and values as the desktop app.
enum Decor {
    static let glyphs = ["✦", "✧", "✶", "❋", "✺", "❦", "☾", "☼", "◐", "◇", "△", "○", "∞", "✎", "⚘", "♡", "☁", "✳"]
    static let glyphNames = [
        "Four-point star", "Open star", "Six-point star", "Blossom", "Sunburst", "Floral heart", "Moon", "Sun", "Half circle",
        "Diamond", "Triangle", "Circle", "Infinity", "Pencil", "Flower", "Heart", "Cloud", "Asterisk",
    ]

    struct Tone: Identifiable {
        let name: String
        let value: String
        var id: String { value }
    }

    static let tones = [
        Tone(name: "Sand", value: "oklch(0.89 0.03 80)"), Tone(name: "Ochre", value: "oklch(0.82 0.09 82)"),
        Tone(name: "Clay", value: "oklch(0.78 0.07 45)"), Tone(name: "Terracotta", value: "oklch(0.62 0.11 40)"),
        Tone(name: "Sage", value: "oklch(0.8 0.04 145)"), Tone(name: "Sea", value: "oklch(0.74 0.05 230)"),
        Tone(name: "Dusk", value: "oklch(0.45 0.04 270)"), Tone(name: "Ink", value: "oklch(0.28 0.01 60)"),
    ]
}

/// Turns an entry's `cover` string into something drawable. A cover is either a CSS `oklch(L C H)` colour
/// (the tones above) or a `data:` URL holding a photo, exactly as the desktop app stores it.
enum Cover {
    private static let images = NSCache<NSString, UIImage>()

    static func isPhoto(_ cover: String) -> Bool { cover.hasPrefix("data:") }

    /// The colour of an `oklch(L C H)` string, converted to sRGB.
    static func color(_ css: String) -> UIColor? {
        guard css.hasPrefix("oklch("), css.hasSuffix(")") else { return nil }
        let inner = css.dropFirst(6).dropLast()
        let parts = inner.split(whereSeparator: { $0 == " " || $0 == "," }).compactMap { Double($0) }
        guard parts.count >= 3 else { return nil }
        let L = parts[0], C = parts[1], h = parts[2] * Double.pi / 180
        let a = C * cos(h), b = C * sin(h)
        let l = pow(L + 0.3963377774 * a + 0.2158037573 * b, 3)
        let m = pow(L - 0.1055613458 * a - 0.0638541728 * b, 3)
        let s = pow(L - 0.0894841775 * a - 1.2914855480 * b, 3)
        func gamma(_ x: Double) -> CGFloat {
            let v = min(1, max(0, x))
            return CGFloat(v <= 0.0031308 ? 12.92 * v : 1.055 * pow(v, 1 / 2.4) - 0.055)
        }
        return UIColor(
            red: gamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
            green: gamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
            blue: gamma(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s),
            alpha: 1)
    }

    /// The photo inside a `data:image/...;base64,...` URL. Decoded once and cached.
    static func image(_ dataURL: String) -> UIImage? {
        let key = "\(dataURL.count)-\(dataURL.hashValue)" as NSString
        if let hit = images.object(forKey: key) { return hit }
        guard let comma = dataURL.firstIndex(of: ","),
              let data = Data(base64Encoded: String(dataURL[dataURL.index(after: comma)...]), options: .ignoreUnknownCharacters),
              let img = UIImage(data: data) else { return nil }
        images.setObject(img, forKey: key)
        return img
    }

    /// A photo as the `data:` URL the desktop app stores: at most 1600 px wide, JPEG at 82%.
    static func dataURL(from image: UIImage) -> String? {
        let maxWidth: CGFloat = 1600
        let scale = min(1, maxWidth / max(1, image.size.width))
        let size = CGSize(width: (image.size.width * scale).rounded(), height: (image.size.height * scale).rounded())
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let scaled = UIGraphicsImageRenderer(size: size, format: format).image { _ in
            image.draw(in: CGRect(origin: .zero, size: size))
        }
        guard let jpeg = scaled.jpegData(compressionQuality: 0.82) else { return nil }
        return "data:image/jpeg;base64," + jpeg.base64EncodedString()
    }
}

/// An entry's cover, filling whatever frame it is given.
struct CoverView: View {
    let cover: String

    var body: some View {
        if Cover.isPhoto(cover), let img = Cover.image(cover) {
            Color.clear.overlay(Image(uiImage: img).resizable().scaledToFill()).clipped()
        } else {
            Color(uiColor: Cover.color(cover) ?? UIColor(hex: 0xD9D3C8))
        }
    }
}
