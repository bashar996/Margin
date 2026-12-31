import SwiftUI
import UIKit

extension UIColor {
    convenience init(hex: UInt32, alpha: CGFloat = 1) {
        self.init(red: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255, alpha: alpha)
    }
}

/// The design's colour tokens for one theme.
/// `ink2` is the lightest tone that may carry text; `ink3` is for rules, rings and other non-text marks only.
struct Palette {
    let paper, paper2, ink, ink2, ink3, line, hover, active, raised, accent, sel: UIColor
    let isDark: Bool
    /// The Text size setting (see `Fonts.scale`). It travels with the colours so that every view
    /// that draws with the palette is redrawn when the size changes.
    var textScale: CGFloat = 1

    static let paperTheme = Palette(
        paper: UIColor(hex: 0xF6F3EC), paper2: UIColor(hex: 0xEFEBE3),
        ink: UIColor(hex: 0x2A2724), ink2: UIColor(hex: 0x645E57), ink3: UIColor(hex: 0xA39C91),
        line: UIColor(hex: 0x2A2724, alpha: 0.09), hover: UIColor(hex: 0x2A2724, alpha: 0.05), active: UIColor(hex: 0x2A2724, alpha: 0.065),
        raised: UIColor(hex: 0xFBFAF6), accent: UIColor(hex: 0xB86A4B), sel: UIColor(hex: 0xC47856, alpha: 0.22),
        isDark: false)

    static let nightTheme = Palette(
        paper: UIColor(hex: 0x1D1C1A), paper2: UIColor(hex: 0x191816),
        ink: UIColor(hex: 0xEAE5DB), ink2: UIColor(hex: 0xA8A195), ink3: UIColor(hex: 0x716B62),
        line: UIColor(hex: 0xEAE5DB, alpha: 0.08), hover: UIColor(hex: 0xEAE5DB, alpha: 0.05), active: UIColor(hex: 0xEAE5DB, alpha: 0.07),
        raised: UIColor(hex: 0x2A2826), accent: UIColor(hex: 0xD58A6A), sel: UIColor(hex: 0xD58A6A, alpha: 0.3),
        isDark: true)

    /// "Paper", "Night", or "System" (follows the phone's light/dark setting).
    static func forTheme(_ theme: String, scheme: ColorScheme) -> Palette {
        switch theme {
        case "Paper": return paperTheme
        case "Night": return nightTheme
        default: return scheme == .dark ? nightTheme : paperTheme
        }
    }

    static func kindColor(_ kind: String) -> UIColor { UIColor(hex: Content.kind(kind).hex) }

    /// The accent, dark enough to read as small text on paper. Use it for text; `accent` is for marks and fills.
    var accentInk: UIColor { isDark ? accent : UIColor(hex: 0x96492C) }
    /// The same colours carrying a text size.
    func scaled(_ scale: CGFloat) -> Palette {
        var p = self
        p.textScale = scale
        return p
    }

    /// The veil behind a sheet.
    var scrim: UIColor { isDark ? UIColor(white: 0, alpha: 0.42) : UIColor(hex: 0x2A241E, alpha: 0.16) }
}

extension UIColor {
    var color: Color { Color(uiColor: self) }
}

private struct PaletteKey: EnvironmentKey {
    static let defaultValue = Palette.paperTheme
}

extension EnvironmentValues {
    var palette: Palette {
        get { self[PaletteKey.self] }
        set { self[PaletteKey.self] = newValue }
    }
}
