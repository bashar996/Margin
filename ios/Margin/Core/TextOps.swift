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

    /// Return inside a list: continue the list, or leave it when the item is empty.
    static func returnKey(_ text: String, _ sel: NSRange) -> Edit? {
        guard sel.length == 0 else { return nil }
        let ns = text as NSString, lr = line(ns, at: sel.location)
        let block = LineBlock.parse(ns.substring(with: lr))
        guard block.kind.isList, sel.location >= lr.location + block.prefix else { return nil }
        let content = ns.substring(with: NSRange(location: lr.location + block.prefix, length: lr.length - block.prefix))
        if content.trimmingCharacters(in: .whitespaces).isEmpty {
            // Empty item: remove its marker and stay on this line as a paragraph.
            let t = ns.replacingCharacters(in: NSRange(location: lr.location, length: lr.length), with: "")
            return Edit(text: t, selection: NSRange(location: lr.location, length: 0))
        }
        let next: String
        switch block.kind {
        case .ordered(let n): next = "\(n + 1). "
        case .task: next = "- [ ] "
        default: next = "- "
        }
        let insert = "\n" + next
        let t = ns.replacingCharacters(in: sel, with: insert)
        return Edit(text: t, selection: NSRange(location: sel.location + (insert as NSString).length, length: 0))
    }

    /// Backspace right after a block's prefix turns the line back into a paragraph.
    static func backspace(_ text: String, _ sel: NSRange) -> Edit? {
        guard sel.length == 0, sel.location > 0 else { return nil }
        let ns = text as NSString, lr = line(ns, at: sel.location)
        let block = LineBlock.parse(ns.substring(with: lr))
        guard block.kind != .paragraph, block.kind != .rule, block.prefix > 0, sel.location == lr.location + block.prefix else { return nil }
        let t = ns.replacingCharacters(in: NSRange(location: lr.location, length: block.prefix), with: "")
        return Edit(text: t, selection: NSRange(location: lr.location, length: 0))
    }

    /// Space after `[]` or `[ ]` at the start of a line makes a checklist item.
    static func space(_ text: String, _ sel: NSRange) -> Edit? {
        guard sel.length == 0 else { return nil }
        let ns = text as NSString, lr = line(ns, at: sel.location)
        let before = ns.substring(with: NSRange(location: lr.location, length: sel.location - lr.location))
        guard before == "[]" || before == "[ ]" else { return nil }
        let t = ns.replacingCharacters(in: NSRange(location: lr.location, length: (before as NSString).length), with: "- [ ] ")
        return Edit(text: t, selection: NSRange(location: lr.location + 6, length: 0))
    }

    /// Moves a collapsed caret out of a hidden prefix (e.g. "- [ ] ") to the start of the content.
    static func snap(_ text: String, _ sel: NSRange) -> NSRange? {
        guard sel.length == 0 else { return nil }
        let ns = text as NSString, lr = line(ns, at: sel.location)
        let block = LineBlock.parse(ns.substring(with: lr))
        guard block.kind.hidesPrefix, block.prefix > 0 else { return nil }
        let end = lr.location + block.prefix
        if sel.location >= lr.location && sel.location < end { return NSRange(location: end, length: 0) }
        return nil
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

    // MARK: Format bar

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
            out.append(k.prefix + content)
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
