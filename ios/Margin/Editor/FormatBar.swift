import UIKit

enum FormatAction {
    case h1, h2, bold, italic, strike, mark, code, quote, bullet, ordered, task, link, dismiss
}

/// The bar above the keyboard: the iPhone stand-in for the desktop's selection toolbar and slash menu.
final class FormatBar: UIInputView {
    private let onAction: (FormatAction) -> Void
    private let scroll = UIScrollView()
    private let stack = UIStackView()
    private var buttons: [UIButton] = []

    init(onAction: @escaping (FormatAction) -> Void) {
        self.onAction = onAction
        super.init(frame: CGRect(x: 0, y: 0, width: 0, height: 46), inputViewStyle: .keyboard)
        allowsSelfSizing = true

        stack.axis = .horizontal
        stack.spacing = 2
        stack.alignment = .center
        stack.translatesAutoresizingMaskIntoConstraints = false
        scroll.showsHorizontalScrollIndicator = false
        scroll.translatesAutoresizingMaskIntoConstraints = false
        scroll.addSubview(stack)
        addSubview(scroll)

        let items: [(FormatAction, String?, String?)] = [
            (.h1, nil, "H1"), (.h2, nil, "H2"),
            (.bold, "bold", nil), (.italic, "italic", nil), (.strike, "strikethrough", nil),
            (.mark, "highlighter", nil), (.code, "chevron.left.forwardslash.chevron.right", nil),
            (.quote, "text.quote", nil), (.bullet, "list.bullet", nil), (.ordered, "list.number", nil),
            (.task, "checklist", nil), (.link, "link", nil),
        ]
        for (action, symbol, title) in items { stack.addArrangedSubview(button(action, symbol: symbol, title: title)) }

        let done = button(.dismiss, symbol: "keyboard.chevron.compact.down", title: nil)
        done.translatesAutoresizingMaskIntoConstraints = false
        addSubview(done)

        NSLayoutConstraint.activate([
            heightAnchor.constraint(equalToConstant: 46),
            scroll.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 6),
            scroll.trailingAnchor.constraint(equalTo: done.leadingAnchor, constant: -4),
            scroll.topAnchor.constraint(equalTo: topAnchor),
            scroll.bottomAnchor.constraint(equalTo: bottomAnchor),
            stack.leadingAnchor.constraint(equalTo: scroll.contentLayoutGuide.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: scroll.contentLayoutGuide.trailingAnchor),
            stack.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor),
            stack.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor),
            stack.heightAnchor.constraint(equalTo: scroll.frameLayoutGuide.heightAnchor),
            done.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -8),
            done.centerYAnchor.constraint(equalTo: centerYAnchor),
        ])
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func setTint(_ color: UIColor) { for b in buttons { b.tintColor = color } }

    private func button(_ action: FormatAction, symbol: String?, title: String?) -> UIButton {
        var config = UIButton.Configuration.plain()
        config.contentInsets = NSDirectionalEdgeInsets(top: 8, leading: 9, bottom: 8, trailing: 9)
        if let symbol {
            config.image = UIImage(systemName: symbol, withConfiguration: UIImage.SymbolConfiguration(pointSize: 16, weight: .regular))
        }
        if let title {
            var t = AttributedString(title)
            t.font = UIFont.systemFont(ofSize: 14, weight: .semibold)
            config.attributedTitle = t
        }
        let b = UIButton(configuration: config, primaryAction: UIAction { [weak self] _ in self?.onAction(action) })
        b.accessibilityLabel = Self.label(action)
        buttons.append(b)
        return b
    }

    private static func label(_ a: FormatAction) -> String {
        switch a {
        case .h1: return "Heading"
        case .h2: return "Subheading"
        case .bold: return "Bold"
        case .italic: return "Italic"
        case .strike: return "Strikethrough"
        case .mark: return "Highlight"
        case .code: return "Inline code"
        case .quote: return "Quote"
        case .bullet: return "Bulleted list"
        case .ordered: return "Numbered list"
        case .task: return "Checklist"
        case .link: return "Link"
        case .dismiss: return "Hide keyboard"
        }
    }
}
