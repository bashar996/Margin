import SwiftUI
import UIKit

/// The writing text view: TextKit 1 with Margin's layout manager, and a placeholder label.
final class MarginTextView: UITextView {
    let marginStorage = NSTextStorage()
    let marginLayout = MarginLayoutManager()
    let placeholder = UILabel()
    /// Called after the text view lays out, so the editor can keep its table grids in place.
    var onLayout: (() -> Void)?

    init() {
        let container = NSTextContainer(size: CGSize(width: 0, height: CGFloat.greatestFiniteMagnitude))
        container.widthTracksTextView = true
        marginStorage.addLayoutManager(marginLayout)
        marginLayout.addTextContainer(container)
        super.init(frame: .zero, textContainer: container)
        marginLayout.delegate = marginLayout
        placeholder.numberOfLines = 0
        placeholder.isUserInteractionEnabled = false
        addSubview(placeholder)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override func layoutSubviews() {
        super.layoutSubviews()
        let x = textContainerInset.left + textContainer.lineFragmentPadding
        let w = max(0, bounds.width - x - textContainerInset.right - textContainer.lineFragmentPadding)
        let h = placeholder.sizeThatFits(CGSize(width: w, height: .greatestFiniteMagnitude)).height
        placeholder.frame = CGRect(x: x, y: textContainerInset.top, width: w, height: h)
        onLayout?()
    }
}

/// Scrolls the entry's header (date, title) and its body together, like one page.
/// The text view doesn't scroll itself; it grows with its text and this view keeps the caret visible.
final class EditorContainer: UIScrollView {
    let textView = MarginTextView()
    let header = UIHostingController(rootView: AnyView(EmptyView()))
    private var headerHeight: NSLayoutConstraint!
    private var lastHeight: CGFloat = 0
    let side: CGFloat = 22
    /// On wide screens (iPad) the page stays a readable column, centred.
    let maxColumn: CGFloat = 680

    init() {
        super.init(frame: .zero)
        alwaysBounceVertical = true
        keyboardDismissMode = .interactive
        backgroundColor = .clear

        header.safeAreaRegions = []
        let hv = header.view!
        hv.backgroundColor = .clear
        hv.translatesAutoresizingMaskIntoConstraints = false

        textView.translatesAutoresizingMaskIntoConstraints = false
        textView.isScrollEnabled = false
        textView.backgroundColor = .clear
        textView.textContainerInset = UIEdgeInsets(top: 2, left: 0, bottom: 0, right: 0)

        addSubview(hv)
        addSubview(textView)
        let g = contentLayoutGuide
        headerHeight = hv.heightAnchor.constraint(equalToConstant: 100)
        let pad = textView.textContainer.lineFragmentPadding
        // The header fills the width less the side margins, up to `maxColumn`.
        let fill = hv.widthAnchor.constraint(equalTo: g.widthAnchor, constant: -2 * side)
        fill.priority = .defaultHigh
        NSLayoutConstraint.activate([
            g.widthAnchor.constraint(equalTo: frameLayoutGuide.widthAnchor),
            hv.topAnchor.constraint(equalTo: g.topAnchor, constant: 18),
            hv.centerXAnchor.constraint(equalTo: g.centerXAnchor),
            hv.widthAnchor.constraint(lessThanOrEqualToConstant: maxColumn),
            hv.widthAnchor.constraint(lessThanOrEqualTo: g.widthAnchor, constant: -2 * side),
            fill,
            headerHeight,
            textView.topAnchor.constraint(equalTo: hv.bottomAnchor, constant: 10),
            textView.leadingAnchor.constraint(equalTo: hv.leadingAnchor, constant: -pad),
            textView.trailingAnchor.constraint(equalTo: hv.trailingAnchor, constant: pad),
            textView.bottomAnchor.constraint(equalTo: g.bottomAnchor, constant: -140),
            textView.heightAnchor.constraint(greaterThanOrEqualToConstant: 260),
        ])
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override func layoutSubviews() {
        let w = min(bounds.width - 2 * side, maxColumn)
        if w > 0 {
            let h = header.sizeThatFits(in: CGSize(width: w, height: .greatestFiniteMagnitude)).height
            if abs(headerHeight.constant - h) > 0.5 { headerHeight.constant = h }
        }
        super.layoutSubviews()
        // The keyboard appearing shrinks this view: keep the line being written in sight.
        if bounds.height != lastHeight {
            let shrank = bounds.height < lastHeight
            lastHeight = bounds.height
            if shrank { DispatchQueue.main.async { self.scrollCaretVisible() } }
        }
    }

    func scrollCaretVisible() {
        guard textView.isFirstResponder, let r = textView.selectedTextRange else { return }
        layoutIfNeeded()
        let caret = textView.caretRect(for: r.end)
        guard !caret.isNull, !caret.isInfinite else { return }
        scrollRectToVisible(convert(caret, from: textView).insetBy(dx: 0, dy: -32), animated: false)
    }
}
