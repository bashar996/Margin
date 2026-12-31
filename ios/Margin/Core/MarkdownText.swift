import Foundation

/// Plain-text helpers over the Markdown stored in an entry's body (ports of the desktop app's helpers).
enum MarkdownText {
    private static func re(_ p: String, _ o: NSRegularExpression.Options = []) -> NSRegularExpression {
        try! NSRegularExpression(pattern: p, options: o)
    }
    private static func replace(_ s: String, _ r: NSRegularExpression, _ template: String) -> String {
        r.stringByReplacingMatches(in: s, range: NSRange(location: 0, length: (s as NSString).length), withTemplate: template)
    }

    private static let fences = re(#"^```.*$"#, .anchorsMatchLines)
    private static let tableRules = re(#"^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$"#, .anchorsMatchLines)
    private static let tableEdges = re(#"^[ \t]*\|[ \t]*|[ \t]*\|[ \t]*$"#, .anchorsMatchLines)
    private static let tableRows = re(#"^[ \t]*\|.*\|[ \t]*$"#, .anchorsMatchLines)
    private static let pipes = re(#"[ \t]*(?<!\\)\|[ \t]*"#)
    private static let calloutMarks = re(#"^>\s?\[![\w-]+\][ \t]*"#, .anchorsMatchLines)
    private static let underlines = re(#"</?u>"#, .caseInsensitive)
    private static let breaks = re(#"<br\s*/?>"#, .caseInsensitive)
    private static let blockMarks = re(#"^#{1,3}\s+|^>\s?|^[ \t]*[-*]\s+(\[[ xX]\]\s+)?|^[ \t]*\d+[.)]\s+"#, .anchorsMatchLines)
    private static let rules = re(#"^(-{3,}|\*{3,})$"#, .anchorsMatchLines)
    private static let links = re(#"\[([^\]]+)\]\([^)]*\)"#)
    private static let marks = re(#"\*\*|==|~~|`"#)
    private static let italics = re(#"(^|[^*])\*([^*\n]+)\*"#)
    private static let tagPattern = re(#"(^|\s)#([\p{L}\p{N}_-]+)"#)
    private static let doneTask = re(#"^\s*[-*]\s+\[[xX]\]"#, .anchorsMatchLines)
    private static let openTask = re(#"^\s*[-*]\s+\[ \]"#, .anchorsMatchLines)

    /// The body with all Markdown syntax removed, for excerpts, search and word counts.
    static func plain(_ s: String) -> String {
        var t = replace(s, fences, "")
        t = replace(t, tableRules, "")
        t = tableText(t)
        t = replace(t, calloutMarks, "")
        t = replace(t, blockMarks, "")
        t = replace(t, rules, "")
        t = replace(t, links, "$1")
        t = replace(t, marks, "")
        t = replace(t, italics, "$1$2")
        t = replace(t, underlines, "")
        t = replace(t, breaks, " ")
        return t
    }

    /// Table rows as their cell text, two spaces apart, without the pipes.
    private static func tableText(_ s: String) -> String {
        let ns = s as NSString
        var out = s as NSString
        for m in tableRows.matches(in: s, range: NSRange(location: 0, length: ns.length)).reversed() {
            var row = replace(ns.substring(with: m.range), tableEdges, "")
            row = replace(row, pipes, "  ").replacingOccurrences(of: "\\|", with: "|")
            out = out.replacingCharacters(in: m.range, with: row) as NSString
        }
        return out as String
    }

    /// Unique lowercase #tags, in order of first appearance.
    static func tags(_ body: String) -> [String] {
        let ns = body as NSString
        var seen: [String] = []
        for m in tagPattern.matches(in: body, range: NSRange(location: 0, length: ns.length)) {
            let t = ns.substring(with: m.range(at: 2)).lowercased()
            if !seen.contains(t) { seen.append(t) }
        }
        return seen
    }

    /// Checklist progress, or nil when the body has no checklist items.
    static func progress(_ body: String) -> (done: Int, total: Int)? {
        let r = NSRange(location: 0, length: (body as NSString).length)
        let done = doneTask.numberOfMatches(in: body, range: r), open = openTask.numberOfMatches(in: body, range: r)
        return done + open > 0 ? (done, done + open) : nil
    }

    static func wordCount(_ body: String) -> Int {
        plain(body).split(whereSeparator: { $0.isWhitespace }).count
    }

    /// One-line excerpt for the entry list.
    static func excerpt(_ body: String) -> String {
        let t = plain(body).split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
        return String(t.prefix(140))
    }
}

/// The block kind of one line of Markdown, and how long its syntax prefix is.
enum BlockKind: Equatable {
    case paragraph, h1, h2, h3, quote, bullet, ordered(Int), task(Bool), rule

    /// Same kind, ignoring the number of an ordered item and whether a task is done.
    func sameKind(_ o: BlockKind) -> Bool {
        switch (self, o) {
        case (.ordered, .ordered), (.task, .task): return true
        default: return self == o
        }
    }

    /// The Markdown prefix that starts a new line of this kind.
    var prefix: String {
        switch self {
        case .paragraph: return ""
        case .h1: return "# "
        case .h2: return "## "
        case .h3: return "### "
        case .quote: return "> "
        case .bullet: return "- "
        case .ordered(let n): return "\(n). "
        case .task(let done): return done ? "- [x] " : "- [ ] "
        case .rule: return "---"
        }
    }

    /// Kinds whose prefix the editor hides (ordered-list numbers stay visible).
    var hidesPrefix: Bool {
        switch self {
        case .paragraph, .ordered: return false
        default: return true
        }
    }

    var isList: Bool {
        switch self {
        case .bullet, .ordered, .task: return true
        default: return false
        }
    }
}

struct LineBlock: Equatable {
    var kind: BlockKind
    /// Length of the syntax prefix in UTF-16 units (NSString / NSRange units). For a list item it includes the leading spaces.
    var prefix: Int
    /// How deep a list item is nested: 0 at the top. The desktop app writes four spaces per level.
    var indent = 0

    /// The deepest level a list can nest to (six levels, like the desktop app).
    static let maxIndent = 5

    /// The nesting level for a run of leading whitespace. Two to five spaces is one level, so hand-typed lists nest too.
    static func level(_ whitespace: String) -> Int {
        var width = 0
        for ch in whitespace.utf16 { width += ch == 9 ? 4 : 1 }
        return min(maxIndent, (width + 2) / 4)
    }

    private static func re(_ p: String) -> NSRegularExpression { try! NSRegularExpression(pattern: p) }
    private static let heading = re(#"^(#{1,3})\s+"#)
    private static let rule = re(#"^\s*(-{3,}|\*{3,})\s*$"#)
    private static let quote = re(#"^>\s?"#)
    private static let task = re(#"^([ \t]*)[-*]\s+\[( |x|X)\](\s+|$)"#)
    private static let bullet = re(#"^([ \t]*)[-*]\s+"#)
    private static let ordered = re(#"^([ \t]*)(\d+)[.)]\s+"#)

    /// Parses a single line (without its newline).
    static func parse(_ line: String) -> LineBlock {
        let ns = line as NSString, all = NSRange(location: 0, length: ns.length)
        if let m = heading.firstMatch(in: line, range: all) {
            let level = m.range(at: 1).length
            return LineBlock(kind: level == 1 ? .h1 : level == 2 ? .h2 : .h3, prefix: m.range.length)
        }
        if rule.firstMatch(in: line, range: all) != nil { return LineBlock(kind: .rule, prefix: ns.length) }
        if let m = quote.firstMatch(in: line, range: all) { return LineBlock(kind: .quote, prefix: m.range.length) }
        if let m = task.firstMatch(in: line, range: all) {
            let mark = ns.substring(with: m.range(at: 2))
            return LineBlock(kind: .task(mark != " "), prefix: m.range.length, indent: level(ns.substring(with: m.range(at: 1))))
        }
        if let m = bullet.firstMatch(in: line, range: all) {
            return LineBlock(kind: .bullet, prefix: m.range.length, indent: level(ns.substring(with: m.range(at: 1))))
        }
        if let m = ordered.firstMatch(in: line, range: all) {
            return LineBlock(kind: .ordered(Int(ns.substring(with: m.range(at: 2))) ?? 1), prefix: m.range.length, indent: level(ns.substring(with: m.range(at: 1))))
        }
        return LineBlock(kind: .paragraph, prefix: 0)
    }
}
