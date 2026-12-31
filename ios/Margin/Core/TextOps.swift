import Foundation

/// Pure editing operations on Markdown text. Ranges are NSRange (UTF-16), like UITextView's.
/// Each returns the new text and selection, or nil when the default behaviour should apply.
enum TextOps {
    struct Edit: Equatable {
        var text: String
        var selection: NSRange
    }

    /// The line around `location`, without its trailing newline.
    static func line(_ ns: NSString, at location: Int) -> NSRange {
        var r = ns.lineRange(for: NSRange(location: min(location, ns.length), length: 0))
        if r.length > 0, ns.character(at: NSMaxRange(r) - 1) == 10 { r.length -= 1 }
        return r
    }

    // MARK: Typing

    /// The spaces and tabs a line starts with.
    static func leadingSpace(_ ns: NSString, _ line: NSRange) -> Int {
        var n = 0
        while n < line.length {
            let c = ns.character(at: line.location + n)
            if c == 32 || c == 9 { n += 1 } else { break }
        }
        return n
    }

    /// Return: continues a list or a callout, opens and leaves a code block. Nil means "just add a line".
    static func returnKey(_ text: String, _ sel: NSRange) -> Edit? {
        guard sel.length == 0 else { return nil }
        let ns = text as NSString
        let lines = MarkdownDoc.lines(text)
        let i = MarkdownDoc.index(at: sel.location, in: lines)
        let l = lines[i], lr = l.range

        switch l.role {
        case .fenceOpen:
            // Return after typing ``` starts a code block: close it and put the caret inside.
            let g = MarkdownDoc.group(around: i, in: lines)
            let closed = lines[g.upperBound - 1].role == .fenceClose
            guard !closed, sel.location == NSMaxRange(lr) else { return nil }
            let t = ns.replacingCharacters(in: sel, with: "\n\n```")
            return Edit(text: t, selection: NSRange(location: sel.location + 1, length: 0))

        case .code:
            // Return on an empty last line leaves the block.
            guard lr.length == 0, i > 0, i + 1 < lines.count, lines[i + 1].role == .fenceClose, lines[i - 1].role == .code else { return nil }
            let close = lines[i + 1].range
            var t = ns.replacingCharacters(in: NSRange(location: lr.location, length: 1), with: "") as NSString
            let afterClose = lr.location + close.length
            let nextIsEmpty = i + 2 < lines.count && lines[i + 2].range.length == 0
            if !nextIsEmpty { t = t.replacingCharacters(in: NSRange(location: afterClose, length: 0), with: "\n") as NSString }
            return Edit(text: t as String, selection: NSRange(location: afterClose + 1, length: 0))

        case .callout(let prefix, _):
            guard sel.location >= lr.location + prefix else { return nil }
            let content = ns.substring(with: NSRange(location: lr.location + prefix, length: lr.length - prefix))
            let g = MarkdownDoc.group(around: i, in: lines)
            if content.trimmingCharacters(in: .whitespaces).isEmpty, i == g.upperBound - 1 {
                // An empty last line leaves the callout. If it was the callout's only line, the callout goes.
                let hasOtherText = g.contains { j in
                    if j == i { return false }
                    if case .callout = lines[j].role { return true }
                    return false
                }
                let cut = hasOtherText ? lr : MarkdownDoc.range(of: g, in: lines)
                let t = ns.replacingCharacters(in: cut, with: "")
                return Edit(text: t, selection: NSRange(location: cut.location, length: 0))
            }
            let insert = "\n> "
            let t = ns.replacingCharacters(in: sel, with: insert)
            return Edit(text: t, selection: NSRange(location: sel.location + 3, length: 0))

        case .block(let block):
            guard block.kind.isList, sel.location >= lr.location + block.prefix else { return nil }
            let content = ns.substring(with: NSRange(location: lr.location + block.prefix, length: lr.length - block.prefix))
            if content.trimmingCharacters(in: .whitespaces).isEmpty {
                // Empty item: a nested one lifts out a level, a top-level one becomes a plain line.
                if block.indent > 0 { return indent(text, sel, by: -1) }
                let t = ns.replacingCharacters(in: NSRange(location: lr.location, length: lr.length), with: "")
                return Edit(text: t, selection: NSRange(location: lr.location, length: 0))
            }
            let next: String
            switch block.kind {
            case .ordered(let n): next = "\(n + 1). "
            case .task: next = "- [ ] "
            default: next = "- "
            }
            let pad = ns.substring(with: NSRange(location: lr.location, length: leadingSpace(ns, lr)))
            let insert = "\n" + pad + next
            let t = ns.replacingCharacters(in: sel, with: insert)
            return Edit(text: t, selection: NSRange(location: sel.location + (insert as NSString).length, length: 0))

        default:
            return nil
        }
    }

    /// Backspace at the start of a block's text: undoes the block (list item, heading, quote, callout),
    /// lifts a nested item, and never joins text onto the hidden lines of a code block or table.
    static func backspace(_ text: String, _ sel: NSRange) -> Edit? {
        guard sel.length == 0, sel.location > 0 else { return nil }
        let ns = text as NSString
        let lines = MarkdownDoc.lines(text)
        let i = MarkdownDoc.index(at: sel.location, in: lines)
        let l = lines[i], lr = l.range
        let stay = Edit(text: text, selection: sel)

        switch l.role {
        case .code:
            guard sel.location == lr.location, i > 0 else { return nil }
            guard case .fenceOpen = lines[i - 1].role else { return nil }
            // At the very start of the code: an empty block goes away, otherwise nothing happens.
            let g = MarkdownDoc.group(around: i, in: lines)
            let codeLines = g.filter { lines[$0].role == .code }.count
            guard codeLines == 1, lr.length == 0 else { return stay }
            let cut = MarkdownDoc.range(of: g, in: lines)
            return Edit(text: ns.replacingCharacters(in: cut, with: ""), selection: NSRange(location: cut.location, length: 0))

        case .callout(let prefix, let first):
            guard sel.location == lr.location + prefix else { return nil }
            if first {
                // At the start of a callout: it becomes plain text again.
                return unwrap(text, NSRange(location: sel.location, length: 0))
            }
            // Further down: join this line onto the one before, like any two lines.
            let prev = lines[i - 1].range
            let cut = NSRange(location: NSMaxRange(prev), length: lr.location + prefix - NSMaxRange(prev))
            return Edit(text: ns.replacingCharacters(in: cut, with: ""), selection: NSRange(location: cut.location, length: 0))

        case .block(let block):
            if sel.location == lr.location, i > 0, lines[i - 1].isHidden {
                // The line above is the hidden end of a code block or a table: there is nothing to join onto.
                guard lines[i - 1].role == .fenceClose, i >= 2, lines[i - 2].role == .code else { return stay }
                let end = NSMaxRange(lines[i - 2].range)
                if lr.length == 0, i + 1 < lines.count {
                    // An empty line goes; the caret lands at the end of the code.
                    let t = ns.replacingCharacters(in: NSRange(location: lr.location - 1, length: 1), with: "")
                    return Edit(text: t, selection: NSRange(location: end, length: 0))
                }
                return Edit(text: text, selection: NSRange(location: end, length: 0))
            }
            guard block.kind != .paragraph, block.kind != .rule, block.prefix > 0, sel.location == lr.location + block.prefix else { return nil }
            if block.kind.isList, block.indent > 0 { return indent(text, sel, by: -1) }
            let t = ns.replacingCharacters(in: NSRange(location: lr.location, length: block.prefix), with: "")
            return Edit(text: t, selection: NSRange(location: lr.location, length: 0))

        default:
            return nil
        }
    }

    /// Space after `[]` or `[ ]` at the start of a line makes a checklist item.
    static func space(_ text: String, _ sel: NSRange) -> Edit? {
        guard sel.length == 0 else { return nil }
        let ns = text as NSString, lr = line(ns, at: sel.location)
        let before = ns.substring(with: NSRange(location: lr.location, length: sel.location - lr.location))
        guard before == "[]" || before == "[ ]" else { return nil }
        let lines = MarkdownDoc.lines(text)
        guard case .block = lines[MarkdownDoc.index(at: sel.location, in: lines)].role else { return nil }
        let t = ns.replacingCharacters(in: NSRange(location: lr.location, length: (before as NSString).length), with: "- [ ] ")
        return Edit(text: t, selection: NSRange(location: lr.location + 6, length: 0))
    }

    /// Moves a collapsed caret out of syntax the editor hides: a prefix such as "- [ ] ", the fence lines of a
    /// code block, a callout's marker, a table's Markdown. `previous` is where the caret was, so arrow keys pass
    /// over a hidden line in the direction they were going.
    static func snap(_ text: String, _ sel: NSRange, from previous: Int? = nil) -> NSRange? {
        guard sel.length == 0 else { return nil }
        let lines = MarkdownDoc.lines(text)
        let i = MarkdownDoc.index(at: sel.location, in: lines)
        let l = lines[i], lr = l.range

        func textStart(_ j: Int) -> Int {
            switch lines[j].role {
            case .callout(let prefix, _): return lines[j].range.location + prefix
            case .block(let b): return lines[j].range.location + (b.kind.hidesPrefix ? b.prefix : 0)
            default: return lines[j].range.location
            }
        }

        if l.isHidden {
            var a = i, b = i
            while a > 0, lines[a - 1].isHidden { a -= 1 }
            while b + 1 < lines.count, lines[b + 1].isHidden { b += 1 }
            let before: Int? = a > 0 ? NSMaxRange(lines[a - 1].range) : nil
            let after: Int? = b + 1 < lines.count ? textStart(b + 1) : nil
            let forward: Bool
            if let p = previous, p != sel.location {
                forward = p < sel.location
            } else if l.role == .fenceClose {
                forward = false
            } else if l.isTable {
                forward = sel.location - lines[a].range.location > NSMaxRange(lines[b].range) - sel.location
            } else {
                forward = true
            }
            guard let target = forward ? (after ?? before) : (before ?? after), target != sel.location else { return nil }
            return NSRange(location: target, length: 0)
        }

        let start = textStart(i)
        if start > lr.location, sel.location >= lr.location, sel.location < start { return NSRange(location: start, length: 0) }
        return nil
    }

    // MARK: Lists

    /// Nests the list items in the selection one level deeper (`delta` 1) or lifts them out one level (-1).
    /// An item can only nest under an item above it; lifting a top-level item takes it out of the list.
    static func indent(_ text: String, _ sel: NSRange, by delta: Int) -> Edit {
        let ns = text as NSString
        let lines = MarkdownDoc.lines(text)
        let a = MarkdownDoc.index(at: sel.location, in: lines)
        let b = max(a, MarkdownDoc.index(at: sel.length > 0 ? NSMaxRange(sel) - 1 : sel.location, in: lines))
        var out = ns
        var total = 0, firstDelta = 0
        for j in stride(from: b, through: a, by: -1) {
            guard case .block(let block) = lines[j].role, block.kind.isList else { continue }
            let lr = lines[j].range
            let space = leadingSpace(ns, lr)
            var cut = NSRange(location: lr.location, length: space)
            var put = ""
            if delta > 0 {
                guard block.indent < LineBlock.maxIndent, j > 0 else { continue }
                guard case .block(let above) = lines[j - 1].role, above.kind.isList, above.indent >= block.indent else { continue }
                put = String(repeating: " ", count: (block.indent + 1) * 4)
            } else if block.indent > 0 {
                put = String(repeating: " ", count: (block.indent - 1) * 4)
            } else {
                cut = NSRange(location: lr.location, length: block.prefix)
            }
            out = out.replacingCharacters(in: cut, with: put) as NSString
            let d = (put as NSString).length - cut.length
            total += d
            if j == a { firstDelta = d }
        }
        let lineStart = lines[a].range.location
        if sel.length == 0 {
            return Edit(text: out as String, selection: NSRange(location: max(lineStart, sel.location + firstDelta), length: 0))
        }
        let start = max(lineStart, sel.location + firstDelta)
        let end = max(start, NSMaxRange(sel) + total)
        return Edit(text: out as String, selection: NSRange(location: start, length: end - start))
    }

    // MARK: Callouts and code blocks

    /// The first and last line the selection touches.
    private static func span(_ sel: NSRange, _ lines: [DocLine]) -> ClosedRange<Int> {
        let a = MarkdownDoc.index(at: sel.location, in: lines)
        let b = max(a, MarkdownDoc.index(at: sel.length > 0 ? NSMaxRange(sel) - 1 : sel.location, in: lines))
        return a...b
    }

    /// Takes the callout or code block around the caret apart, leaving its text as plain lines.
    /// Returns the text unchanged when the caret is in neither.
    static func unwrap(_ text: String, _ sel: NSRange) -> Edit {
        let ns = text as NSString
        let lines = MarkdownDoc.lines(text)
        let i = MarkdownDoc.index(at: sel.location, in: lines)
        guard lines[i].isCallout || lines[i].isCode else { return Edit(text: text, selection: sel) }
        let g = MarkdownDoc.group(around: i, in: lines)
        var kept: [String] = []
        var caret = 0, length = 0
        for j in g {
            let r = lines[j].range
            var skip = 0
            switch lines[j].role {
            case .fenceOpen, .fenceClose, .calloutMarker: continue
            case .callout(let prefix, _): skip = prefix
            default: break
            }
            let content = ns.substring(with: NSRange(location: r.location + skip, length: r.length - skip))
            if j == i { caret = length + max(0, min(sel.location - r.location - skip, r.length - skip)) }
            if j < i { caret = length + (content as NSString).length }
            kept.append(content)
            length += (content as NSString).length + 1
        }
        let whole = MarkdownDoc.range(of: g, in: lines)
        let replacement = kept.joined(separator: "\n")
        let t = ns.replacingCharacters(in: whole, with: replacement)
        return Edit(text: t, selection: NSRange(location: whole.location + min(caret, (replacement as NSString).length), length: 0))
    }

    /// Makes the selected lines a callout, or turns the callout around the caret back into plain lines.
    static func toggleCallout(_ text: String, _ sel: NSRange) -> Edit {
        let ns = text as NSString
        let lines = MarkdownDoc.lines(text)
        let s = span(sel, lines)
        if lines[s.lowerBound].isCallout { return unwrap(text, NSRange(location: sel.location, length: 0)) }
        var body: [String] = []
        for j in s {
            guard case .block(let block) = lines[j].role else { return Edit(text: text, selection: sel) }
            let r = lines[j].range
            let skip = block.kind == .rule ? 0 : block.prefix
            body.append("> " + ns.substring(with: NSRange(location: r.location + skip, length: r.length - skip)))
        }
        // A quote directly above would swallow the callout, and one directly below would join it: keep them apart.
        func isQuote(_ j: Int) -> Bool {
            guard j >= 0, j < lines.count else { return false }
            if lines[j].isCallout { return true }
            if case .block(let b) = lines[j].role { return b.kind == .quote }
            return false
        }
        let lead = isQuote(s.lowerBound - 1) ? "\n" : ""
        let trail = isQuote(s.upperBound + 1) ? "\n" : ""
        let replacement = lead + "> [!note]\n" + body.joined(separator: "\n") + trail
        let whole = MarkdownDoc.range(of: s.lowerBound..<(s.upperBound + 1), in: lines)
        let t = ns.replacingCharacters(in: whole, with: replacement)
        return Edit(text: t, selection: NSRange(location: whole.location + (replacement as NSString).length - (trail as NSString).length, length: 0))
    }

    /// Makes the selected lines a code block, or turns the code block around the caret back into plain lines.
    static func toggleCode(_ text: String, _ sel: NSRange) -> Edit {
        let ns = text as NSString
        let lines = MarkdownDoc.lines(text)
        let s = span(sel, lines)
        if lines[s.lowerBound].isCode { return unwrap(text, NSRange(location: sel.location, length: 0)) }
        for j in s { guard case .block = lines[j].role else { return Edit(text: text, selection: sel) } }
        let whole = MarkdownDoc.range(of: s.lowerBound..<(s.upperBound + 1), in: lines)
        let raw = ns.substring(with: whole)
        // Always leave a line after the block to write on.
        let atEnd = s.upperBound == lines.count - 1
        let replacement = "```\n" + raw + "\n```" + (atEnd ? "\n" : "")
        let t = ns.replacingCharacters(in: whole, with: replacement)
        let caret = sel.length == 0 ? sel.location + 4 : whole.location + 4 + (raw as NSString).length
        return Edit(text: t, selection: NSRange(location: caret, length: 0))
    }

    // MARK: Tables

    /// Adds an empty table after the caret's line (or in its place when the line is empty), with a line to write on after it.
    /// `selection` is where the caret goes if the table is not being edited: the line after it.
    static func insertTable(_ text: String, _ sel: NSRange, columns: Int = 3, rows: Int = 3) -> Edit {
        let ns = text as NSString
        let lines = MarkdownDoc.lines(text)
        let i = MarkdownDoc.index(at: NSMaxRange(sel), in: lines)
        guard case .block = lines[i].role else { return Edit(text: text, selection: sel) }
        let lr = lines[i].range
        let table = TableData(columns: columns, rows: rows).markdown
        let empty = ns.substring(with: lr).trimmingCharacters(in: .whitespaces).isEmpty
        let at = empty ? lr : NSRange(location: NSMaxRange(lr), length: 0)
        let needsLineAfter = i == lines.count - 1 || lines[i + 1].isTable
        let insert = (empty ? "" : "\n") + table + (needsLineAfter ? "\n" : "")
        let t = ns.replacingCharacters(in: at, with: insert)
        let afterTable = at.location + (insert as NSString).length + (needsLineAfter ? 0 : 1)
        return Edit(text: t, selection: NSRange(location: min(afterTable, (t as NSString).length), length: 0))
    }

    /// Replaces table number `index` with new cells, or removes it when `data` is nil. Nil if there is no such table.
    static func replaceTable(_ text: String, index: Int, with data: TableData?, selection sel: NSRange) -> Edit? {
        let ns = text as NSString
        let tables = MarkdownDoc.tables(text)
        guard index >= 0, index < tables.count else { return nil }
        var old = tables[index].range
        var new = data?.markdown ?? ""
        if data == nil {
            // Take the table's line break with it.
            if NSMaxRange(old) < ns.length { old.length += 1 } else if old.location > 0 { old.location -= 1; old.length += 1 }
            new = ""
        }
        let t = ns.replacingCharacters(in: old, with: new)
        let delta = (new as NSString).length - old.length
        var s = sel
        if s.location >= NSMaxRange(old) { s.location += delta } else if s.location > old.location { s = NSRange(location: old.location + (new as NSString).length, length: 0) }
        s.location = max(0, min(s.location, (t as NSString).length))
        s.length = min(s.length, (t as NSString).length - s.location)
        return Edit(text: t, selection: s)
    }

    /// True when typing or deleting at `range` would leave a table's Markdown half-edited.
    /// A table is edited through its cells; in the text it can only be removed whole.
    static func breaksTable(_ text: String, _ range: NSRange) -> Bool {
        for span in MarkdownDoc.tables(text) {
            let s = span.range.location, e = NSMaxRange(span.range)
            if range.length == 0 {
                if range.location >= s && range.location <= e { return true }
            } else {
                let touches = range.location < e + 1 && NSMaxRange(range) > s - 1
                let covers = range.location <= s && NSMaxRange(range) >= e
                if touches && !covers { return true }
            }
        }
        return false
    }

    // MARK: Checklists

    /// Ticks or unticks the checklist item on the line at `location`.
    static func toggleTask(_ text: String, at location: Int) -> Edit? {
        let ns = text as NSString, lr = line(ns, at: location)
        let lineText = ns.substring(with: lr)
        guard case .task(let done) = LineBlock.parse(lineText).kind else { return nil }
        let open = (lineText as NSString).range(of: "[")
        guard open.location != NSNotFound else { return nil }
        let t = ns.replacingCharacters(in: NSRange(location: lr.location + open.location, length: 3), with: done ? "[ ]" : "[x]")
        return Edit(text: t, selection: NSRange(location: location, length: 0))
    }

    // MARK: Formatting

    /// Wraps the selection in `marker` (e.g. "**"), or removes it when already wrapped.
    /// With no selection, inserts an empty pair and puts the caret between.
    static func toggleInline(_ text: String, _ sel: NSRange, marker: String) -> Edit {
        let ns = text as NSString, m = (marker as NSString).length
        if sel.length == 0 {
            let t = ns.replacingCharacters(in: sel, with: marker + marker)
            return Edit(text: t, selection: NSRange(location: sel.location + m, length: 0))
        }
        let end = NSMaxRange(sel)
        let before = sel.location >= m ? ns.substring(with: NSRange(location: sel.location - m, length: m)) : ""
        let after = end + m <= ns.length ? ns.substring(with: NSRange(location: end, length: m)) : ""
        // "*" next to "**" belongs to bold, so it doesn't count as an italic marker.
        let boldNeighbour = marker == "*" && (
            (sel.location >= 2 && ns.substring(with: NSRange(location: sel.location - 2, length: 1)) == "*") ||
            (end + 2 <= ns.length && ns.substring(with: NSRange(location: end + 1, length: 1)) == "*"))
        if before == marker && after == marker && !boldNeighbour {
            var t = ns.replacingCharacters(in: NSRange(location: end, length: m), with: "") as NSString
            t = t.replacingCharacters(in: NSRange(location: sel.location - m, length: m), with: "") as NSString
            return Edit(text: t as String, selection: NSRange(location: sel.location - m, length: sel.length))
        }
        let inner = ns.substring(with: sel)
        if inner.count >= 2 * marker.count, inner.hasPrefix(marker), inner.hasSuffix(marker) {
            let stripped = (inner as NSString).substring(with: NSRange(location: m, length: (inner as NSString).length - 2 * m))
            let t = ns.replacingCharacters(in: sel, with: stripped)
            return Edit(text: t, selection: NSRange(location: sel.location, length: (stripped as NSString).length))
        }
        let t = ns.replacingCharacters(in: sel, with: marker + inner + marker)
        return Edit(text: t, selection: NSRange(location: sel.location + m, length: sel.length))
    }

    /// Like `toggleInline`, for a pair that opens and closes differently (`<u>` and `</u>`).
    static func toggleWrap(_ text: String, _ sel: NSRange, open: String, close: String) -> Edit {
        let ns = text as NSString, o = (open as NSString).length, c = (close as NSString).length
        if sel.length == 0 {
            let t = ns.replacingCharacters(in: sel, with: open + close)
            return Edit(text: t, selection: NSRange(location: sel.location + o, length: 0))
        }
        let end = NSMaxRange(sel)
        let before = sel.location >= o ? ns.substring(with: NSRange(location: sel.location - o, length: o)) : ""
        let after = end + c <= ns.length ? ns.substring(with: NSRange(location: end, length: c)) : ""
        if before == open && after == close {
            var t = ns.replacingCharacters(in: NSRange(location: end, length: c), with: "") as NSString
            t = t.replacingCharacters(in: NSRange(location: sel.location - o, length: o), with: "") as NSString
            return Edit(text: t as String, selection: NSRange(location: sel.location - o, length: sel.length))
        }
        let inner = ns.substring(with: sel) as NSString
        if inner.length >= o + c, inner.hasPrefix(open), inner.hasSuffix(close) {
            let stripped = inner.substring(with: NSRange(location: o, length: inner.length - o - c))
            let t = ns.replacingCharacters(in: sel, with: stripped)
            return Edit(text: t, selection: NSRange(location: sel.location, length: (stripped as NSString).length))
        }
        let t = ns.replacingCharacters(in: sel, with: open + (inner as String) + close)
        return Edit(text: t, selection: NSRange(location: sel.location + o, length: sel.length))
    }

    /// Makes every line in the selection `kind`, or turns them back into paragraphs
    /// when they all already are. Ordered lists are numbered from 1.
    static func toggleBlock(_ text: String, _ sel: NSRange, kind: BlockKind) -> Edit {
        let ns = text as NSString
        let first = line(ns, at: sel.location)
        let lastLoc = sel.length > 0 ? NSMaxRange(sel) - 1 : sel.location
        let last = line(ns, at: max(sel.location, lastLoc))
        let whole = NSRange(location: first.location, length: NSMaxRange(last) - first.location)
        let lines = ns.substring(with: whole).components(separatedBy: "\n")
        let blocks = lines.map(LineBlock.parse)
        let allSame = blocks.allSatisfy { $0.kind.sameKind(kind) }
        var out: [String] = []
        for (i, l) in lines.enumerated() {
            let content = (l as NSString).substring(from: blocks[i].prefix)
            if allSame { out.append(content); continue }
            var k = kind
            if case .ordered = kind { k = .ordered(i + 1) }
            // A list item that changes kind stays at its level.
            let pad = kind.isList && blocks[i].kind.isList ? (l as NSString).substring(to: leadingSpace(l as NSString, NSRange(location: 0, length: (l as NSString).length))) : ""
            out.append(pad + k.prefix + content)
        }
        let replacement = out.joined(separator: "\n")
        let t = ns.replacingCharacters(in: whole, with: replacement)
        if lines.count == 1 {
            let newPrefix = allSame ? 0 : ((out[0] as NSString).length - ((lines[0] as NSString).length - blocks[0].prefix))
            let offset = max(0, sel.location - whole.location - blocks[0].prefix)
            return Edit(text: t, selection: NSRange(location: whole.location + newPrefix + offset, length: sel.length))
        }
        return Edit(text: t, selection: NSRange(location: whole.location, length: (replacement as NSString).length))
    }

    /// Turns the selection into a Markdown link to `url`.
    static func link(_ text: String, _ sel: NSRange, url: String) -> Edit {
        let ns = text as NSString
        var u = url.trimmingCharacters(in: .whitespaces)
        if !u.isEmpty, u.range(of: #"^[a-zA-Z]+:"#, options: .regularExpression) == nil { u = "https://" + u }
        let label = sel.length > 0 ? ns.substring(with: sel) : "link"
        let t = ns.replacingCharacters(in: sel, with: "[" + label + "](" + u + ")")
        return Edit(text: t, selection: NSRange(location: sel.location + 1, length: (label as NSString).length))
    }

    /// The smallest single replacement that turns `old` into `new`, for undo-friendly edits.
    static func diff(_ old: String, _ new: String) -> (range: NSRange, replacement: String) {
        let a = old as NSString, b = new as NSString
        var start = 0
        while start < a.length, start < b.length, a.character(at: start) == b.character(at: start) { start += 1 }
        var ea = a.length, eb = b.length
        while ea > start, eb > start, a.character(at: ea - 1) == b.character(at: eb - 1) { ea -= 1; eb -= 1 }
        // Never split an emoji or other surrogate pair.
        if start > 0, UTF16.isLeadSurrogate(a.character(at: start - 1)) { start -= 1 }
        if ea < a.length, UTF16.isTrailSurrogate(a.character(at: ea)), eb < b.length { ea += 1; eb += 1 }
        return (NSRange(location: start, length: ea - start), b.substring(with: NSRange(location: start, length: eb - start)))
    }
}
