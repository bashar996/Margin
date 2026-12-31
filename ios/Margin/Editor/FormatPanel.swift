import SwiftUI
import UIKit

enum FormatAction {
    case paragraph, h1, h2, h3, quote, callout, codeBlock
    case bold, italic, underline, strike, mark, code, link
    case bullet, ordered, task, indent, outdent
    case table, rule, date
}

extension BlockKind {
    /// The name shown at the top of the format panel.
    var label: String {
        switch self {
        case .paragraph: return "Text"
        case .h1: return "Heading"
        case .h2: return "Subheading"
        case .h3: return "Label"
        case .quote: return "Quote"
        case .bullet: return "Bulleted list"
        case .ordered: return "Numbered list"
        case .task: return "Checklist"
        case .rule: return "Divider"
        }
    }
}

/// The format panel as a keyboard: it takes the keyboard's place while it is open,
/// so the caret and the selection stay where they are and every control applies to them.
final class FormatPanelInput: UIInputView {
    private let host: UIHostingController<AnyView>
    private let bridge: EditorBridge
    private var height: NSLayoutConstraint!

    init(bridge: EditorBridge, palette: Palette) {
        self.bridge = bridge
        host = UIHostingController(rootView: AnyView(EmptyView()))
        super.init(frame: CGRect(x: 0, y: 0, width: 0, height: 340), inputViewStyle: .keyboard)
        allowsSelfSizing = true
        let v = host.view!
        v.translatesAutoresizingMaskIntoConstraints = false
        addSubview(v)
        height = heightAnchor.constraint(equalToConstant: 340)
        NSLayoutConstraint.activate([
            height,
            v.leadingAnchor.constraint(equalTo: leadingAnchor),
            v.trailingAnchor.constraint(equalTo: trailingAnchor),
            v.topAnchor.constraint(equalTo: topAnchor),
            v.bottomAnchor.constraint(equalTo: bottomAnchor),
        ])
        update(palette)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func update(_ palette: Palette) {
        backgroundColor = palette.paper
        host.view.backgroundColor = palette.paper
        host.rootView = AnyView(FormatPanel(bridge: bridge).environment(\.palette, palette))
    }

    // A little under half the screen, so the line being formatted stays in view on a short display. Longer content scrolls.
    override func didMoveToWindow() {
        super.didMoveToWindow()
        guard let screen = window?.windowScene?.screen.bounds.height ?? window?.bounds.height else { return }
        let h = min(400, max(288, (screen * 0.44).rounded()))
        if height.constant != h { height.constant = h }
    }
}

/// Aa in the rail opens this. Text styles, what the block is, lists, and things to insert.
/// It sits under the entry: the strips either side continue the list and the rail down to the bottom edge.
struct FormatPanel: View {
    let bridge: EditorBridge
    @Environment(\.palette) private var palette

    private let turns: [(FormatAction, BlockKind)] = [
        (.paragraph, .paragraph), (.h1, .h1), (.h2, .h2), (.h3, .h3), (.quote, .quote),
    ]

    var body: some View {
        HStack(spacing: 0) {
            if bridge.entryLeading > 0 {
                palette.paper.color
                    .frame(width: bridge.entryLeading)
                    .overlay(alignment: .trailing) { Rectangle().fill(palette.line.color).frame(width: 1) }
            }
            ScrollView {
                VStack(alignment: .leading, spacing: 8) {
                    header
                    if bridge.inCode {
                        Text("Text styles are off inside a code block.")
                            .font(.margin(Fonts.ui, 14))
                            .foregroundStyle(palette.ink2.color)
                            .padding(.horizontal, 4)
                            .frame(minHeight: 44, alignment: .leading)
                    } else {
                        marks
                    }
                    turnInto
                    lists
                    inserts
                }
                .padding(EdgeInsets(top: 6, leading: 14, bottom: 36, trailing: 14))
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .scrollBounceBehavior(.basedOnSize)
            .background(palette.raised.color)
            .overlay(alignment: .top) { Rectangle().fill(palette.line.color).frame(height: 1) }
            if bridge.entryTrailing > 0 {
                palette.paper2.color
                    .frame(width: bridge.entryTrailing)
                    .overlay(alignment: .leading) { Rectangle().fill(palette.line.color).frame(width: 1) }
            }
        }
        .ignoresSafeArea(.container, edges: [.horizontal, .bottom])
    }

    private var contextLabel: String {
        if bridge.inCode { return "Code block" }
        if bridge.inCallout { return "Callout" }
        return bridge.block.label
    }

    private var header: some View {
        HStack(spacing: 12) {
            Text(contextLabel).marginLabel(palette)
            Spacer(minLength: 8)
            Button { bridge.setPanel(false) } label: {
                Image(systemName: "chevron.down")
                    .font(.system(size: 16, weight: .medium))
                    .foregroundStyle(palette.ink2.color)
                    .frame(width: 44, height: 44)
            }
            .buttonStyle(PressStyle())
            .accessibilityLabel("Hide formatting")
        }
        .padding(.leading, 4)
    }

    private var marks: some View {
        HStack(spacing: 4) {
            mark(.bold, "Bold") { Text("B").font(.margin(Fonts.ui, 18, weight: .semibold)) }
            mark(.italic, "Italic") { Text("I").font(.margin(Fonts.text, 20, italic: true)) }
            mark(.underline, "Underline") { Text("U").font(.margin(Fonts.ui, 18)).underline() }
            mark(.strike, "Strikethrough") { Text("S").font(.margin(Fonts.ui, 18)).strikethrough() }
            mark(.mark, "Highlight") {
                Text("A").font(.margin(Fonts.ui, 15, weight: .semibold))
                    .padding(.horizontal, 5).padding(.vertical, 3)
                    .background(RoundedRectangle(cornerRadius: 4).fill(palette.sel.color))
            }
            mark(.code, "Inline code") { Image(systemName: "chevron.left.forwardslash.chevron.right").font(.system(size: 15, weight: .medium)) }
            mark(.link, "Link") { Image(systemName: "link").font(.system(size: 16, weight: .medium)) }
        }
    }

    private var turnInto: some View {
        let plain = !bridge.inCode && !bridge.inCallout
        return Flow(spacing: 6) {
            ForEach(turns.indices, id: \.self) { i in
                let t = turns[i]
                chip(t.1.label, on: plain && bridge.block == t.1) { bridge.perform(t.0) }
            }
            chip("Callout", on: bridge.inCallout) { bridge.perform(.callout) }
            chip("Code", on: bridge.inCode) { bridge.perform(.codeBlock) }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Turn into")
    }

    private var lists: some View {
        let plain = !bridge.inCode && !bridge.inCallout
        return HStack(spacing: 4) {
            icon(.bullet, "Bulleted list", "list.bullet", on: plain && bridge.block == .bullet)
            icon(.ordered, "Numbered list", "list.number", on: plain && isOrdered)
            icon(.task, "Checklist", "checklist", on: plain && isTask)
            Rectangle().fill(palette.line.color).frame(width: 1, height: 20).padding(.horizontal, 5)
            icon(.outdent, "Lift list item out one level", "decrease.indent", on: false)
                .disabled(!bridge.block.isList)
                .opacity(bridge.block.isList ? 1 : 0.4)
            icon(.indent, "Nest list item one level", "increase.indent", on: false)
                .disabled(!bridge.block.isList)
                .opacity(bridge.block.isList ? 1 : 0.4)
        }
    }

    private var inserts: some View {
        Flow(spacing: 6) {
            if !bridge.inCode && !bridge.inCallout {
                chip("Table", on: false) { bridge.perform(.table) }
            }
            chip("Divider", on: false) { bridge.perform(.rule) }
            chip("Today’s date", on: false) { bridge.perform(.date) }
        }
    }

    private var isOrdered: Bool { if case .ordered = bridge.block { return true }; return false }
    private var isTask: Bool { if case .task = bridge.block { return true }; return false }

    private func mark<L: View>(_ action: FormatAction, _ name: String, @ViewBuilder label: () -> L) -> some View {
        Button { bridge.perform(action) } label: {
            label()
                .foregroundStyle(palette.ink.color)
                .frame(minWidth: 36, maxWidth: 44, minHeight: 44, maxHeight: 44)
        }
        .buttonStyle(PressStyle(radius: 11))
        .accessibilityLabel(name)
    }

    private func icon(_ action: FormatAction, _ name: String, _ symbol: String, on: Bool) -> some View {
        Button { bridge.perform(action) } label: {
            Image(systemName: symbol)
                .font(.system(size: 17, weight: .regular))
                .foregroundStyle((on ? palette.ink : palette.ink2).color)
                .frame(width: 44, height: 44)
                .background(RoundedRectangle(cornerRadius: 11, style: .continuous).fill(on ? palette.active.color : Color.clear))
        }
        .buttonStyle(PressStyle(radius: 11))
        .accessibilityLabel(name)
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    private func chip(_ title: String, on: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.margin(Fonts.ui, 14.5))
                .foregroundStyle(palette.ink.color)
                .padding(.horizontal, 14)
                .frame(height: 44)
                .background(RoundedRectangle(cornerRadius: 11, style: .continuous).fill(on ? palette.active.color : Color.clear))
                .overlay(RoundedRectangle(cornerRadius: 11, style: .continuous).strokeBorder(palette.line.color, lineWidth: 1))
        }
        .buttonStyle(PressStyle(radius: 11))
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}
