import SwiftUI
import UIKit

extension UIColor {
    convenience init(hex: UInt32, alpha: CGFloat = 1) {
        self.init(red: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255, alpha: alpha)
    }
}

/// The design's colour tokens for one theme.
struct Palette {
    let paper, paper2, ink, ink2, ink3, line, hover, active, raised, accent, sel: UIColor
    let isDark: Bool

    static let paperTheme = Palette(
        paper: UIColor(hex: 0xF6F3EC), paper2: UIColor(hex: 0xEFEBE3),
        ink: UIColor(hex: 0x2A2724), ink2: UIColor(hex: 0x6E6860), ink3: UIColor(hex: 0xA39C91),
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
