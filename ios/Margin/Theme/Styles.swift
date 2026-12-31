import SwiftUI
import UIKit

extension View {
    /// The small uppercase label above a group, and the entry's date line.
    func marginLabel(_ palette: Palette) -> some View {
        self.font(.margin(Fonts.ui, 12))
            .tracking(0.96)
            .textCase(.uppercase)
            .foregroundStyle(palette.ink2.color)
    }
}

/// A quiet press state: the control's shape fills with a tone while it is held.
struct PressStyle: ButtonStyle {
    @Environment(\.palette) private var palette
    var radius: CGFloat = 12

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .background(
                RoundedRectangle(cornerRadius: radius, style: .continuous)
                    .fill(configuration.isPressed ? palette.active.color : Color.clear)
            )
            .contentShape(Rectangle())
    }
}

/// A row of equal segments on a tinted track, the chosen one raised. Used for kind and writing font.
struct Segments<ID: Hashable, Item: View>: View {
    let ids: [ID]
    let selection: ID
    let name: String
    var onSelect: (ID) -> Void
    @ViewBuilder var label: (ID) -> Item
    @Environment(\.palette) private var palette

    var body: some View {
        HStack(spacing: 2) {
            ForEach(ids, id: \.self) { id in
                let on = id == selection
                Button { onSelect(id) } label: {
                    label(id)
                        .foregroundStyle(palette.ink.color)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .background(
                            RoundedRectangle(cornerRadius: 9, style: .continuous)
                                .fill(on ? palette.raised.color : Color.clear)
                                .shadow(color: .black.opacity(on ? 0.1 : 0), radius: 1.5, y: 1)
                        )
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .padding(3)
        .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(palette.hover.color))
        .accessibilityElement(children: .contain)
        .accessibilityLabel(name)
    }
}

/// One line in a list of actions: label on the left, a quiet hint on the right, a rule beneath.
struct ActionRow: View {
    let label: String
    var hint: String = ""
    var destructive = false
    var action: () -> Void
    @Environment(\.palette) private var palette

    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Text(label)
                    .font(.margin(Fonts.ui, 15.5))
                    .foregroundStyle((destructive ? palette.accentInk : palette.ink).color)
                Spacer(minLength: 8)
                if !hint.isEmpty {
                    Text(hint).font(.margin(Fonts.ui, 13.5)).foregroundStyle(palette.ink2.color)
                }
            }
            .padding(.horizontal, 2)
            .frame(minHeight: 50)
            .contentShape(Rectangle())
            .overlay(alignment: .bottom) { Rectangle().fill(palette.line.color).frame(height: 1) }
        }
        .buttonStyle(.plain)
    }
}

/// Lays children out left to right and wraps to a new line when the row is full.
struct Flow: Layout {
    var spacing: CGFloat = 6

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let rows = arrange(width: proposal.width ?? .infinity, subviews: subviews)
        return CGSize(width: proposal.width ?? rows.width, height: rows.height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let rows = arrange(width: bounds.width, subviews: subviews)
        for (i, p) in rows.points.enumerated() {
            subviews[i].place(at: CGPoint(x: bounds.minX + p.x, y: bounds.minY + p.y), anchor: .topLeading, proposal: .unspecified)
        }
    }

    private func arrange(width: CGFloat, subviews: Subviews) -> (points: [CGPoint], width: CGFloat, height: CGFloat) {
        var points: [CGPoint] = []
        var x: CGFloat = 0, y: CGFloat = 0, rowHeight: CGFloat = 0, widest: CGFloat = 0
        for s in subviews {
            let size = s.sizeThatFits(.unspecified)
            if x > 0, x + size.width > width {
                x = 0
                y += rowHeight + spacing
                rowHeight = 0
            }
            points.append(CGPoint(x: x, y: y))
            x += size.width + spacing
            rowHeight = max(rowHeight, size.height)
            widest = max(widest, x - spacing)
        }
        return (points, widest, y + rowHeight)
    }
}
