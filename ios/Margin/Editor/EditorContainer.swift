import SwiftUI
import UIKit

/// The writing text view: TextKit 1 with Margin's layout manager, and a placeholder label.
final class MarginTextView: UITextView {
    let marginStorage = NSTextStorage()
    let marginLayout = MarginLayoutManager()
    let placeholder = UILabel()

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
        NSLayoutConstraint.activate([
            g.widthAnchor.constraint(equalTo: frameLayoutGuide.widthAnchor),
            hv.topAnchor.constraint(equalTo: g.topAnchor, constant: 18),
            hv.leadingAnchor.constraint(equalTo: g.leadingAnchor, constant: side),
            hv.trailingAnchor.constraint(equalTo: g.trailingAnchor, constant: -side),
            headerHeight,
            textView.topAnchor.constraint(equalTo: hv.bottomAnchor, constant: 10),
            textView.leadingAnchor.constraint(equalTo: g.leadingAnchor, constant: side - pad),
            textView.trailingAnchor.constraint(equalTo: g.trailingAnchor, constant: -side + pad),
            textView.bottomAnchor.constraint(equalTo: g.bottomAnchor, constant: -140),
            textView.heightAnchor.constraint(greaterThanOrEqualToConstant: 260),
        ])
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override func layoutSubviews() {
        let w = bounds.width - 2 * side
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
