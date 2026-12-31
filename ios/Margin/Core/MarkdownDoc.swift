import Foundation

/// One line of an entry's body, with what it is once its neighbours are taken into account.
/// A line on its own can't say whether it is code, part of a callout or a table row; the lines around it decide.
struct DocLine: Equatable {
    enum Role: Equatable {
        /// An ordinary line: paragraph, heading, quote, list item or divider.
        case block(LineBlock)
        /// The line that opens a code block: three backticks and, optionally, a language.
        case fenceOpen(String)
        /// A line of code.
        case code
        /// The three backticks that close a code block.
        case fenceClose
        /// `> [!note]` on a line of its own: it makes the quote below it a callout.
        case calloutMarker
        /// A line of a callout. `prefix` is the length of the hidden syntax; `first` is true on its first line of text.
        case callout(prefix: Int, first: Bool)
        case tableHead, tableRule, tableRow
    }

    /// The line without its newline, in UTF-16 units.
    var range: NSRange
    var role: Role
    /// Which code block, callout or table this line belongs to, counted from 0 for each kind. -1 for an ordinary line.
    var group = -1

    /// The whole line is syntax the editor hides: the caret has no business in it.
    var isHidden: Bool {
        switch role {
        case .fenceOpen, .fenceClose, .calloutMarker, .tableHead, .tableRule, .tableRow: return true
        default: return false
        }
    }

    var isTable: Bool {
        switch role {
        case .tableHead, .tableRule, .tableRow: return true
        default: return false
        }
    }

    var isCode: Bool {
        switch role {
        case .fenceOpen, .code, .fenceClose: return true
        default: return false
        }
    }

    var isCallout: Bool {
        switch role {
        case .calloutMarker, .callout: return true
        default: return false
        }
    }
}

/// A table in the body: where its Markdown is, and its cells.
struct TableSpan: Equatable {
    /// From the start of the header row to the end of the last row, without the final newline.
    var range: NSRange
    var data: TableData
}

/// The cells of a table. Row 0 is the header. Every row has the same number of cells.
struct TableData: Equatable {
    var rows: [[String]]

    var columns: Int { rows.first?.count ?? 0 }

    init(rows: [[String]]) {
        let n = max(1, rows.map(\.count).max() ?? 1)
        self.rows = rows.isEmpty ? [Array(repeating: "", count: n)] : rows.map { r in
            r.count >= n ? Array(r.prefix(n)) : r + Array(repeating: "", count: n - r.count)
        }
    }

    /// An empty table with a header row.
    init(columns: Int, rows: Int) {
        self.rows = Array(repeating: Array(repeating: "", count: max(1, columns)), count: max(1, rows))
    }

    /// The cells of one row of a Markdown table. `\|` is a literal bar inside a cell.
    static func cells(_ line: String) -> [String] {
        var s = Substring(line.trimmingCharacters(in: .whitespaces))
        if s.hasPrefix("|") { s = s.dropFirst() }
        if s.hasSuffix("|"), !s.hasSuffix("\\|") { s = s.dropLast() }
        var out: [String] = []
        var cur = ""
        let chars = Array(s)
        var i = 0
        while i < chars.count {
            if chars[i] == "\\", i + 1 < chars.count, chars[i + 1] == "|" {
                cur.append("|")
                i += 1
            } else if chars[i] == "|" {
                out.append(cur.trimmingCharacters(in: .whitespaces))
                cur = ""
            } else {
                cur.append(chars[i])
            }
            i += 1
        }
        out.append(cur.trimmingCharacters(in: .whitespaces))
        return out
    }

    /// The table as the desktop app writes it: `| a | b |`, a rule under the header, then the rows.
    var markdown: String {
        func line(_ r: [String]) -> String {
            "| " + r.map { $0.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: "\n", with: " ").replacingOccurrences(of: "|", with: "\\|") }.joined(separator: " | ") + " |"
        }
        guard let head = rows.first else { return "" }
        let rule = "| " + Array(repeating: "---", count: head.count).joined(separator: " | ") + " |"
        return ([line(head), rule] + rows.dropFirst().map(line)).joined(separator: "\n")
    }

    /// The same table with the space around each cell's text removed, which is how it reads back from Markdown.
    var trimmed: TableData {
        TableData(rows: rows.map { $0.map { $0.trimmingCharacters(in: .whitespaces) } })
    }

    mutating func addRow(after row: Int) {
        let at = min(max(row + 1, 1), rows.count)
        rows.insert(Array(repeating: "", count: columns), at: at)
    }

    mutating func addColumn(after column: Int) {
        let at = min(max(column + 1, 0), columns)
        for i in rows.indices { rows[i].insert("", at: at) }
    }

    /// Removes a row. The header stays, and so does the last remaining row.
    mutating func deleteRow(_ row: Int) {
        guard rows.count > 2, row >= 1, row < rows.count else { return }
        rows.remove(at: row)
    }

    /// Removes a column, unless it is the only one.
    mutating func deleteColumn(_ column: Int) {
        guard columns > 1, column >= 0, column < columns else { return }
        for i in rows.indices { rows[i].remove(at: column) }
    }
}

/// Reads the body line by line the way the desktop app's Markdown parser does.
enum MarkdownDoc {
    private static func re(_ p: String) -> NSRegularExpression { try! NSRegularExpression(pattern: p) }
    private static let fenceOpen = re(#"^```\s*([\w+#.-]*)\s*$"#)
    private static let fenceClose = re(#"^```\s*$"#)
    private static let tableRule = re(#"^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$"#)
    private static let tableStart = re(#"^\s*\|"#)
    private static let calloutMark = re(#"^>\s?\[!([\w-]+)\][ \t]*"#)
    private static let quote = re(#"^>\s?"#)

    private static func matches(_ r: NSRegularExpression, _ s: String) -> Bool {
        r.firstMatch(in: s, range: NSRange(location: 0, length: (s as NSString).length)) != nil
    }

    /// Every line of `text`, in order. An empty text is one empty line.
    static func lines(_ text: String) -> [DocLine] {
        let ns = text as NSString
        var ranges: [NSRange] = []
        var loc = 0
        while loc <= ns.length {
            let full = ns.lineRange(for: NSRange(location: loc, length: 0))
            var r = full
            let endsWithNewline = r.length > 0 && ns.character(at: NSMaxRange(r) - 1) == 10
            if endsWithNewline { r.length -= 1 }
            ranges.append(r)
            if NSMaxRange(full) >= ns.length {
                // A final newline leaves one more, empty, line after it.
                if endsWithNewline { ranges.append(NSRange(location: ns.length, length: 0)) }
                break
            }
            loc = NSMaxRange(full)
        }

        var out: [DocLine] = []
        out.reserveCapacity(ranges.count)
        var inCode = false, codes = -1, callouts = -1, tables = -1
        var inCallout = false, calloutHasText = false, lastWasQuote = false
        var i = 0
        while i < ranges.count {
            let r = ranges[i]
            let line = ns.substring(with: r)
            let all = NSRange(location: 0, length: r.length)

            if inCode {
                if matches(fenceClose, line) {
                    out.append(DocLine(range: r, role: .fenceClose, group: codes))
                    inCode = false
                } else {
                    out.append(DocLine(range: r, role: .code, group: codes))
                }
                lastWasQuote = false
                i += 1
                continue
            }

            if let m = fenceOpen.firstMatch(in: line, range: all) {
                codes += 1
                inCode = true
                inCallout = false
                lastWasQuote = false
                out.append(DocLine(range: r, role: .fenceOpen((line as NSString).substring(with: m.range(at: 1))), group: codes))
                i += 1
                continue
            }

            if matches(tableStart, line), i + 1 < ranges.count {
                let next = ns.substring(with: ranges[i + 1])
                if next.contains("-"), matches(tableRule, next) {
                    tables += 1
                    out.append(DocLine(range: r, role: .tableHead, group: tables))
                    out.append(DocLine(range: ranges[i + 1], role: .tableRule, group: tables))
                    i += 2
                    while i < ranges.count, matches(tableStart, ns.substring(with: ranges[i])) {
                        out.append(DocLine(range: ranges[i], role: .tableRow, group: tables))
                        i += 1
                    }
                    inCallout = false
                    lastWasQuote = false
                    continue
                }
            }

            if let q = quote.firstMatch(in: line, range: all) {
                if !lastWasQuote {
                    // The first line of a quote decides whether the whole quote is a callout.
                    // A marker on a line of its own needs a quoted line under it to be a callout.
                    let markerOnly = calloutMark.firstMatch(in: line, range: all).map { $0.range.length == r.length } ?? false
                    let quotedBelow = i + 1 < ranges.count && matches(quote, ns.substring(with: ranges[i + 1]))
                    if let m = calloutMark.firstMatch(in: line, range: all), !markerOnly || quotedBelow {
                        callouts += 1
                        inCallout = true
                        if m.range.length == r.length {
                            calloutHasText = false
                            out.append(DocLine(range: r, role: .calloutMarker, group: callouts))
                        } else {
                            calloutHasText = true
                            out.append(DocLine(range: r, role: .callout(prefix: m.range.length, first: true), group: callouts))
                        }
                    } else {
                        inCallout = false
                        out.append(DocLine(range: r, role: .block(LineBlock(kind: .quote, prefix: q.range.length))))
                    }
                } else if inCallout {
                    out.append(DocLine(range: r, role: .callout(prefix: q.range.length, first: !calloutHasText), group: callouts))
                    calloutHasText = true
                } else {
                    out.append(DocLine(range: r, role: .block(LineBlock(kind: .quote, prefix: q.range.length))))
                }
                lastWasQuote = true
                i += 1
                continue
            }

            inCallout = false
            lastWasQuote = false
            out.append(DocLine(range: r, role: .block(LineBlock.parse(line))))
            i += 1
        }
        return out
    }

    /// The index of the line the character at `location` is on. The end of a line belongs to that line.
    static func index(at location: Int, in lines: [DocLine]) -> Int {
        var lo = 0, hi = lines.count - 1
        while lo < hi {
            let mid = (lo + hi + 1) / 2
            if lines[mid].range.location <= location { lo = mid } else { hi = mid - 1 }
        }
        return max(0, lo)
    }

    /// The lines that make up the code block, callout or table that line `i` belongs to.
    static func group(around i: Int, in lines: [DocLine]) -> Range<Int> {
        let l = lines[i]
        guard l.group >= 0 else { return i..<(i + 1) }
        func same(_ o: DocLine) -> Bool {
            o.group == l.group && o.isCode == l.isCode && o.isCallout == l.isCallout && o.isTable == l.isTable
        }
        var a = i, b = i
        while a > 0, same(lines[a - 1]) { a -= 1 }
        while b + 1 < lines.count, same(lines[b + 1]) { b += 1 }
        return a..<(b + 1)
    }

    /// The characters lines `r` cover, from the start of the first to the end of the last (no final newline).
    static func range(of r: Range<Int>, in lines: [DocLine]) -> NSRange {
        let first = lines[r.lowerBound].range, last = lines[r.upperBound - 1].range
        return NSRange(location: first.location, length: NSMaxRange(last) - first.location)
    }

    /// Every table in the text, in order.
    static func tables(_ text: String, lines given: [DocLine]? = nil) -> [TableSpan] {
        let ns = text as NSString
        let lines = given ?? MarkdownDoc.lines(text)
        var out: [TableSpan] = []
        var i = 0
        while i < lines.count {
            guard lines[i].role == .tableHead else { i += 1; continue }
            let g = group(around: i, in: lines)
            var rows: [[String]] = []
            for j in g where lines[j].role != .tableRule {
                rows.append(TableData.cells(ns.substring(with: lines[j].range)))
            }
            // The header decides how many columns there are, as on the desktop.
            let n = rows.first?.count ?? 1
            rows = rows.map { $0.count >= n ? Array($0.prefix(n)) : $0 + Array(repeating: "", count: n - $0.count) }
            out.append(TableSpan(range: range(of: g, in: lines), data: TableData(rows: rows)))
            i = g.upperBound
        }
        return out
    }
}
