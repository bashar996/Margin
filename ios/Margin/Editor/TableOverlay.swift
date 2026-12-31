import Observation
import SwiftUI
import UIKit

struct TableCell: Hashable {
    var row: Int
    var column: Int
}

/// One table as the editor shows it. The body keeps the table as Markdown; this is the same table as cells,
/// which the grid edits and the editor writes back.
@MainActor
@Observable
final class TableModel {
    var data: TableData
    var palette: Palette
    var family: String
    /// The body text size, already scaled by the Text size setting.
    var size: CGFloat
    /// Set by the editor to put the caret in a cell (after inserting a table).
    var wantsFocus: TableCell?

    /// The cells changed: write them back to the body.
    @ObservationIgnored var onChange: (TableData) -> Void = { _ in }
    @ObservationIgnored var onDelete: () -> Void = {}
    /// The grid's height may have changed (a cell wrapped, the controls appeared).
    @ObservationIgnored var onLayout: () -> Void = {}
    @ObservationIgnored var onFocus: () -> Void = {}

    init(data: TableData, palette: Palette, family: String, size: CGFloat) {
        self.data = data
        self.palette = palette
        self.family = family
        self.size = size
    }
}

/// The grid laid over a table's (hidden) Markdown in the text view.
final class TableOverlay: UIView {
    let model: TableModel
    private let host: UIHostingController<TableGrid>

    init(model: TableModel) {
        self.model = model
        host = UIHostingController(rootView: TableGrid(model: model))
        super.init(frame: .zero)
        host.safeAreaRegions = []
        host.view.backgroundColor = .clear
        host.view.frame = bounds
        host.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        addSubview(host.view)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    /// How tall the grid is at `width`.
    func height(for width: CGFloat) -> CGFloat {
        host.sizeThatFits(in: CGSize(width: width, height: .greatestFiniteMagnitude)).height
    }

    // The grid has text fields and a menu: give its controller a parent so both behave.
    override func didMoveToWindow() {
        super.didMoveToWindow()
        guard window != nil, host.parent == nil else { return }
        var responder: UIResponder? = next
        while let r = responder {
            if let vc = r as? UIViewController {
                vc.addChild(host)
                host.didMove(toParent: vc)
                break
            }
            responder = r.next
        }
    }

    override func removeFromSuperview() {
        if host.parent != nil {
            host.willMove(toParent: nil)
            host.removeFromParent()
        }
        super.removeFromSuperview()
    }
}

/// A table you edit in place: tap a cell and type. Return moves to the next cell.
/// While a cell has the caret, a row of controls under the table adds and removes rows and columns.
struct TableGrid: View {
    let model: TableModel
    @FocusState private var focus: TableCell?

    var body: some View {
        let p = model.palette
        VStack(alignment: .leading, spacing: 0) {
            ForEach(0..<model.data.rows.count, id: \.self) { r in
                HStack(alignment: .top, spacing: 0) {
                    ForEach(0..<model.data.columns, id: \.self) { c in
                        cell(r, c)
                    }
                }
                .overlay(alignment: .bottom) {
                    Rectangle().fill((r == 0 ? p.ink3 : p.line).color).frame(height: 1)
                }
            }
            if let f = focus { controls(f) }
        }
        .environment(\.palette, p)
        .onChange(of: focus) { _, f in
            model.onLayout()
            if f != nil { model.onFocus() }
        }
        .onChange(of: model.wantsFocus, initial: true) { _, wanted in
            guard let wanted else { return }
            model.wantsFocus = nil
            DispatchQueue.main.async { focus = wanted }
        }
    }

    private func cell(_ r: Int, _ c: Int) -> some View {
        let p = model.palette
        let id = TableCell(row: r, column: c)
        let header = r == 0
        return TextField("", text: text(r, c), axis: .vertical)
            .font(header ? Font.exact(Fonts.ui, model.size * 0.72, weight: .semibold) : Font.exact(model.family, model.size * 0.89))
            .foregroundStyle((header ? p.ink2 : p.ink).color)
            .tint(p.accent.color)
            .focused($focus, equals: id)
            .lineLimit(1...12)
            .padding(.horizontal, 10)
            .padding(.vertical, 9)
            .frame(maxWidth: .infinity, minHeight: 40, alignment: .topLeading)
            .background(focus == id ? p.hover.color : Color.clear)
            .contentShape(Rectangle())
            .onTapGesture { focus = id }
            .accessibilityLabel(header ? "Column \(c + 1) heading" : "Row \(r), column \(c + 1)")
    }

    private func text(_ r: Int, _ c: Int) -> Binding<String> {
        Binding(
            get: {
                let rows = model.data.rows
                return r < rows.count && c < rows[r].count ? rows[r][c] : ""
            },
            set: { v in
                guard r < model.data.rows.count, c < model.data.rows[r].count else { return }
                if v.contains("\n") {
                    // Return moves on to the next cell; a cell is a single run of text.
                    let clean = v.replacingOccurrences(of: "\n", with: "")
                    if clean != model.data.rows[r][c] {
                        model.data.rows[r][c] = clean
                        model.onChange(model.data)
                    }
                    focus = next(after: TableCell(row: r, column: c))
                } else if v != model.data.rows[r][c] {
                    model.data.rows[r][c] = v
                    model.onChange(model.data)
                }
            }
        )
    }

    private func next(after cell: TableCell) -> TableCell? {
        if cell.column + 1 < model.data.columns { return TableCell(row: cell.row, column: cell.column + 1) }
        if cell.row + 1 < model.data.rows.count { return TableCell(row: cell.row + 1, column: 0) }
        return nil
    }

    private func controls(_ f: TableCell) -> some View {
        let p = model.palette
        return HStack(spacing: 6) {
            chip("Add row") {
                model.data.addRow(after: f.row)
                model.onChange(model.data)
                focus = TableCell(row: max(1, f.row + 1), column: f.column)
            }
            chip("Add column") {
                model.data.addColumn(after: f.column)
                model.onChange(model.data)
                focus = TableCell(row: f.row, column: f.column + 1)
            }
            Spacer(minLength: 0)
            Menu {
                Button("Delete row", systemImage: "rectangle.grid.1x2") {
                    let row = f.row
                    model.data.deleteRow(row)
                    model.onChange(model.data)
                    focus = TableCell(row: min(row, model.data.rows.count - 1), column: f.column)
                }
                .disabled(f.row == 0 || model.data.rows.count <= 2)
                Button("Delete column", systemImage: "rectangle.split.3x1") {
                    let column = f.column
                    model.data.deleteColumn(column)
                    model.onChange(model.data)
                    focus = TableCell(row: f.row, column: min(column, model.data.columns - 1))
                }
                .disabled(model.data.columns <= 1)
                Button("Delete table", systemImage: "trash", role: .destructive) {
                    focus = nil
                    model.onDelete()
                }
            } label: {
                Image(systemName: "ellipsis")
                    .font(.system(size: 17, weight: .medium))
                    .foregroundStyle(p.ink2.color)
                    .frame(width: 44, height: 44)
                    .contentShape(Rectangle())
            }
            .accessibilityLabel("More table actions")
        }
        .padding(.top, 6)
    }

    private func chip(_ title: String, action: @escaping () -> Void) -> some View {
        let p = model.palette
        return Button(action: action) {
            Text(title)
                .font(.margin(Fonts.ui, 14))
                .foregroundStyle(p.ink.color)
                .padding(.horizontal, 12)
                .frame(height: 40)
                .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).strokeBorder(p.line.color, lineWidth: 1))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}
