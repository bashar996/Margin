import XCTest
import CryptoKit
import UIKit
@testable import Margin

final class MarkdownTextTests: XCTestCase {
    func testPlainStripsAllSyntax() {
        let md = "# Title\n\n- [x] Done **bold** and *it* ==mark== ~~s~~ `c` [link](https://x.y)"
        XCTAssertEqual(MarkdownText.plain(md), "Title\n\nDone bold and it mark s c link")
    }

    func testTagsAreUniqueLowercaseAndNeedSpaceBefore() {
        XCTAssertEqual(MarkdownText.tags("#Walking and #walking, #café #a-b word#no\n# Heading"), ["walking", "café", "a-b"])
    }

    func testProgressCountsChecklistItems() {
        let p = MarkdownText.progress("- [x] a\n- [ ] b\n* [X] c")
        XCTAssertEqual(p?.done, 2)
        XCTAssertEqual(p?.total, 3)
        XCTAssertNil(MarkdownText.progress("no tasks here"))
    }

    func testWordCountIgnoresSyntax() {
        XCTAssertEqual(MarkdownText.wordCount("Hello **big** world"), 3)
        XCTAssertEqual(MarkdownText.wordCount(""), 0)
    }

    func testExcerptIsOneLine() {
        XCTAssertEqual(MarkdownText.excerpt("# A\n\nb  c\n- d"), "A b c d")
    }
}

final class MarkdownDocTests: XCTestCase {
    private func roles(_ s: String) -> [DocLine.Role] { MarkdownDoc.lines(s).map(\.role) }

    func testLinesCoverTheText() {
        XCTAssertEqual(MarkdownDoc.lines("").map(\.range), [NSRange(location: 0, length: 0)])
        XCTAssertEqual(MarkdownDoc.lines("a\nb").map(\.range), [NSRange(location: 0, length: 1), NSRange(location: 2, length: 1)])
        XCTAssertEqual(MarkdownDoc.lines("a\n").map(\.range), [NSRange(location: 0, length: 1), NSRange(location: 2, length: 0)])
    }

    func testCodeBlock() {
        XCTAssertEqual(roles("```swift\n- not a list\n```\n- a list"), [
            .fenceOpen("swift"), .code, .fenceClose, .block(LineBlock(kind: .bullet, prefix: 2)),
        ])
        XCTAssertEqual(roles("```\nopen to the end"), [.fenceOpen(""), .code])
    }

    func testCallout() {
        // As the desktop writes it: the marker on a line of its own.
        XCTAssertEqual(roles("> [!note]\n> one\n> two\nafter"), [
            .calloutMarker, .callout(prefix: 2, first: true), .callout(prefix: 2, first: false), .block(LineBlock(kind: .paragraph, prefix: 0)),
        ])
        XCTAssertEqual(roles("> [!note] one\n> two"), [.callout(prefix: 10, first: true), .callout(prefix: 2, first: false)])
        // A marker with nothing quoted under it is an ordinary quote.
        XCTAssertEqual(roles("> [!note]\nplain"), [.block(LineBlock(kind: .quote, prefix: 2)), .block(LineBlock(kind: .paragraph, prefix: 0))])
        // A marker further down a quote is just text.
        XCTAssertEqual(roles("> one\n> [!note]"), [.block(LineBlock(kind: .quote, prefix: 2)), .block(LineBlock(kind: .quote, prefix: 2))])
    }

    func testTable() {
        let md = "| A | B |\n| --- | --- |\n| 1 | x \\| y |\nafter"
        XCTAssertEqual(roles(md), [.tableHead, .tableRule, .tableRow, .block(LineBlock(kind: .paragraph, prefix: 0))])
        let tables = MarkdownDoc.tables(md)
        XCTAssertEqual(tables.count, 1)
        XCTAssertEqual(tables[0].data.rows, [["A", "B"], ["1", "x | y"]])
        XCTAssertEqual(tables[0].range, NSRange(location: 0, length: (md as NSString).length - 6))
        XCTAssertEqual(tables[0].data.markdown, "| A | B |\n| --- | --- |\n| 1 | x \\| y |")
        // A line of bars without a rule under it is ordinary text.
        XCTAssertEqual(roles("| A | B |\nplain"), [.block(LineBlock(kind: .paragraph, prefix: 0)), .block(LineBlock(kind: .paragraph, prefix: 0))])
    }

    func testEmptyTableRoundTrips() {
        let md = TableData(columns: 3, rows: 3).markdown
        XCTAssertEqual(md, "|  |  |  |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |")
        XCTAssertEqual(MarkdownDoc.tables(md).first?.data, TableData(columns: 3, rows: 3))
    }

    func testTableRowsAndColumns() {
        var t = TableData(rows: [["A", "B"], ["1", "2"]])
        t.addRow(after: 1)
        t.addColumn(after: 0)
        XCTAssertEqual(t.rows, [["A", "", "B"], ["1", "", "2"], ["", "", ""]])
        t.deleteColumn(1)
        t.deleteRow(2)
        XCTAssertEqual(t.rows, [["A", "B"], ["1", "2"]])
        t.deleteRow(0)
        t.deleteRow(1)
        XCTAssertEqual(t.rows.count, 2, "the header and the last row stay")
    }

    func testNestedListLevels() {
        XCTAssertEqual(LineBlock.parse("    - a"), LineBlock(kind: .bullet, prefix: 6, indent: 1))
        XCTAssertEqual(LineBlock.parse("  - a").indent, 1, "two spaces nest too")
        XCTAssertEqual(LineBlock.parse("        1. a"), LineBlock(kind: .ordered(1), prefix: 11, indent: 2))
        XCTAssertEqual(LineBlock.parse("    - [x] a"), LineBlock(kind: .task(true), prefix: 10, indent: 1))
    }

    func testPlainTextOfNewBlocks() {
        XCTAssertEqual(MarkdownText.plain("```js\nlet a\n```"), "\nlet a\n")
        XCTAssertEqual(MarkdownText.plain("| A | B |\n| --- | --- |\n| 1 | 2 |"), "A  B\n\n1  2")
        XCTAssertEqual(MarkdownText.plain("> [!note]\n> Remember <u>this</u>"), "\nRemember this")
    }
}

final class BlockEditingTests: XCTestCase {
    private func r(_ loc: Int, _ len: Int = 0) -> NSRange { NSRange(location: loc, length: len) }

    func testReturnKeepsANestedItemAtItsLevel() {
        XCTAssertEqual(TextOps.returnKey("- a\n    - b", r(11)), TextOps.Edit(text: "- a\n    - b\n    - ", selection: r(18)))
        // An empty nested item lifts out one level before it leaves the list.
        XCTAssertEqual(TextOps.returnKey("- a\n    - ", r(10)), TextOps.Edit(text: "- a\n- ", selection: r(6)))
    }

    func testNestAndLift() {
        XCTAssertEqual(TextOps.indent("- a\n- b", r(7), by: 1), TextOps.Edit(text: "- a\n    - b", selection: r(11)))
        XCTAssertEqual(TextOps.indent("- a", r(3), by: 1).text, "- a", "the first item has nothing to nest under")
        XCTAssertEqual(TextOps.indent("- a\n    - b", r(11), by: -1), TextOps.Edit(text: "- a\n- b", selection: r(7)))
        XCTAssertEqual(TextOps.indent("- a", r(3), by: -1), TextOps.Edit(text: "a", selection: r(1)))
        XCTAssertEqual(TextOps.backspace("- a\n    - b", r(10)), TextOps.Edit(text: "- a\n- b", selection: r(6)))
    }

    func testReturnInCode() {
        // Return after typing the fence opens a block and puts the caret inside.
        XCTAssertEqual(TextOps.returnKey("```", r(3)), TextOps.Edit(text: "```\n\n```", selection: r(4)))
        // Inside code a line is just a line, even one that looks like a list.
        XCTAssertNil(TextOps.returnKey("```\n- a\n```", r(7)))
        // An empty last line leaves the block.
        XCTAssertEqual(TextOps.returnKey("```\nfoo\n\n```", r(8)), TextOps.Edit(text: "```\nfoo\n```\n", selection: r(12)))
        XCTAssertEqual(TextOps.returnKey("```\nfoo\n\n```\nbar", r(8)), TextOps.Edit(text: "```\nfoo\n```\n\nbar", selection: r(12)))
    }

    func testBackspaceAroundCode() {
        XCTAssertEqual(TextOps.backspace("```\n\n```", r(4)), TextOps.Edit(text: "", selection: r(0)), "an empty block goes")
        XCTAssertEqual(TextOps.backspace("```\nfoo\n```", r(4)), TextOps.Edit(text: "```\nfoo\n```", selection: r(4)), "a block with code stays")
        // From the line after a block the caret steps back into the code.
        XCTAssertEqual(TextOps.backspace("```\nfoo\n```\nbar", r(12)), TextOps.Edit(text: "```\nfoo\n```\nbar", selection: r(7)))
    }

    func testCalloutTyping() {
        XCTAssertEqual(TextOps.returnKey("> [!note]\n> a", r(13)), TextOps.Edit(text: "> [!note]\n> a\n> ", selection: r(16)))
        XCTAssertEqual(TextOps.returnKey("> [!note]\n> a\n> ", r(16)), TextOps.Edit(text: "> [!note]\n> a\n", selection: r(14)))
        XCTAssertEqual(TextOps.backspace("> [!note]\n> a", r(12)), TextOps.Edit(text: "a", selection: r(0)), "at its start a callout becomes text")
        XCTAssertEqual(TextOps.backspace("> [!note]\n> a\n> b", r(16)), TextOps.Edit(text: "> [!note]\n> ab", selection: r(13)))
    }

    func testToggleCalloutAndCode() {
        XCTAssertEqual(TextOps.toggleCallout("hello", r(2)), TextOps.Edit(text: "> [!note]\n> hello", selection: r(17)))
        XCTAssertEqual(TextOps.toggleCallout("> [!note]\n> hello", r(14)), TextOps.Edit(text: "hello", selection: r(2)))
        XCTAssertEqual(TextOps.toggleCode("let a", r(2)), TextOps.Edit(text: "```\nlet a\n```\n", selection: r(6)))
        XCTAssertEqual(TextOps.toggleCode("```\nlet a\n```\n", r(6)), TextOps.Edit(text: "let a\n", selection: r(2)))
    }

    func testCaretPassesOverHiddenLines() {
        let code = "a\n```\nfoo\n```\nb"
        // Stepping right from the end of "a" lands in the code; left from the start of "b" lands at its end.
        XCTAssertEqual(TextOps.snap(code, r(2), from: 1), r(6))
        XCTAssertEqual(TextOps.snap(code, r(13), from: 14), r(9))
        XCTAssertEqual(TextOps.snap(code, r(10), from: 9), r(14))
        XCTAssertNil(TextOps.snap(code, r(7), from: 6))
        // A callout's marker line and prefix are skipped the same way.
        XCTAssertEqual(TextOps.snap("> [!note]\n> a", r(0)), r(12))
        // A table is passed over whole.
        let table = "a\n| A |\n| --- |\n| 1 |\nb"
        XCTAssertEqual(TextOps.snap(table, r(2), from: 1), r(22))
        XCTAssertEqual(TextOps.snap(table, r(21), from: 22), r(1))
    }

    func testTablesAreEditedWhole() {
        let md = "a\n| A |\n| --- |\n| 1 |\nb"
        XCTAssertTrue(TextOps.breaksTable(md, r(5)), "typing inside the Markdown")
        XCTAssertTrue(TextOps.breaksTable(md, r(1, 1)), "deleting the line break before it")
        XCTAssertTrue(TextOps.breaksTable(md, r(21, 1)), "deleting the line break after it")
        XCTAssertFalse(TextOps.breaksTable(md, r(1)), "typing at the end of the line above")
        XCTAssertFalse(TextOps.breaksTable(md, r(2, 19)), "deleting all of it")
        XCTAssertFalse(TextOps.breaksTable(md, r(23)))
        XCTAssertEqual(TextOps.replaceTable(md, index: 0, with: nil, selection: r(23))?.text, "a\nb")
        XCTAssertEqual(TextOps.replaceTable(md, index: 0, with: TableData(rows: [["A"], ["2"]]), selection: r(0))?.text, "a\n| A |\n| --- |\n| 2 |\nb")
    }

    func testInsertTable() {
        let e = TextOps.insertTable("a", r(1), columns: 2, rows: 2)
        XCTAssertEqual(e.text, "a\n|  |  |\n| --- | --- |\n|  |  |\n")
        XCTAssertEqual(e.selection, r((e.text as NSString).length))
        XCTAssertEqual(MarkdownDoc.tables(e.text).count, 1)
    }

    func testUnderline() {
        XCTAssertEqual(TextOps.toggleWrap("hello world", r(6, 5), open: "<u>", close: "</u>"), TextOps.Edit(text: "hello <u>world</u>", selection: r(9, 5)))
        XCTAssertEqual(TextOps.toggleWrap("hello <u>world</u>", r(9, 5), open: "<u>", close: "</u>"), TextOps.Edit(text: "hello world", selection: r(6, 5)))
    }
}

final class LineBlockTests: XCTestCase {
    func testParse() {
        XCTAssertEqual(LineBlock.parse("# A"), LineBlock(kind: .h1, prefix: 2))
        XCTAssertEqual(LineBlock.parse("### A"), LineBlock(kind: .h3, prefix: 4))
        XCTAssertEqual(LineBlock.parse("#A"), LineBlock(kind: .paragraph, prefix: 0))
        XCTAssertEqual(LineBlock.parse("---"), LineBlock(kind: .rule, prefix: 3))
        XCTAssertEqual(LineBlock.parse("> q"), LineBlock(kind: .quote, prefix: 2))
        XCTAssertEqual(LineBlock.parse("- [ ] a"), LineBlock(kind: .task(false), prefix: 6))
        XCTAssertEqual(LineBlock.parse("- [x] a"), LineBlock(kind: .task(true), prefix: 6))
        XCTAssertEqual(LineBlock.parse("- [ ]"), LineBlock(kind: .task(false), prefix: 5))
        XCTAssertEqual(LineBlock.parse("- a"), LineBlock(kind: .bullet, prefix: 2))
        XCTAssertEqual(LineBlock.parse("* a"), LineBlock(kind: .bullet, prefix: 2))
        XCTAssertEqual(LineBlock.parse("12. a"), LineBlock(kind: .ordered(12), prefix: 4))
        XCTAssertEqual(LineBlock.parse("-a"), LineBlock(kind: .paragraph, prefix: 0))
    }
}

final class TextOpsTests: XCTestCase {
    private func r(_ loc: Int, _ len: Int = 0) -> NSRange { NSRange(location: loc, length: len) }

    func testReturnContinuesLists() {
        XCTAssertEqual(TextOps.returnKey("- a", r(3)), TextOps.Edit(text: "- a\n- ", selection: r(6)))
        XCTAssertEqual(TextOps.returnKey("- [x] done", r(10)), TextOps.Edit(text: "- [x] done\n- [ ] ", selection: r(17)))
        XCTAssertEqual(TextOps.returnKey("3. c", r(4)), TextOps.Edit(text: "3. c\n4. ", selection: r(8)))
        XCTAssertNil(TextOps.returnKey("plain", r(5)))
    }

    func testReturnOnEmptyItemLeavesTheList() {
        XCTAssertEqual(TextOps.returnKey("- a\n- ", r(6)), TextOps.Edit(text: "- a\n", selection: r(4)))
        XCTAssertEqual(TextOps.returnKey("- [ ] a\n- [ ] ", r(14)), TextOps.Edit(text: "- [ ] a\n", selection: r(8)))
    }

    func testBackspaceAfterPrefixMakesParagraph() {
        XCTAssertEqual(TextOps.backspace("- a", r(2)), TextOps.Edit(text: "a", selection: r(0)))
        XCTAssertEqual(TextOps.backspace("# T", r(2)), TextOps.Edit(text: "T", selection: r(0)))
        XCTAssertEqual(TextOps.backspace("x\n- [ ] y", r(8)), TextOps.Edit(text: "x\ny", selection: r(2)))
        XCTAssertNil(TextOps.backspace("abc", r(2)))
    }

    func testBracketsThenSpaceMakeChecklist() {
        XCTAssertEqual(TextOps.space("[]", r(2)), TextOps.Edit(text: "- [ ] ", selection: r(6)))
        XCTAssertEqual(TextOps.space("a\n[]", r(4)), TextOps.Edit(text: "a\n- [ ] ", selection: r(8)))
        XCTAssertNil(TextOps.space("a []", r(4)))
    }

    func testCaretSnapsOutOfHiddenPrefix() {
        XCTAssertEqual(TextOps.snap("- [ ] x", r(0)), r(6))
        XCTAssertEqual(TextOps.snap("- [ ] x", r(3)), r(6))
        XCTAssertNil(TextOps.snap("- [ ] x", r(7)))
        XCTAssertNil(TextOps.snap("1. x", r(0)))
        XCTAssertNil(TextOps.snap("x", r(0)))
    }

    func testToggleTask() {
        XCTAssertEqual(TextOps.toggleTask("- [ ] a", at: 3)?.text, "- [x] a")
        XCTAssertEqual(TextOps.toggleTask("- [x] a", at: 0)?.text, "- [ ] a")
        XCTAssertEqual(TextOps.toggleTask("b\n- [ ] a", at: 4)?.text, "b\n- [x] a")
        XCTAssertNil(TextOps.toggleTask("- a", at: 0))
    }

    func testToggleInline() {
        XCTAssertEqual(TextOps.toggleInline("hello world", r(6, 5), marker: "**"), TextOps.Edit(text: "hello **world**", selection: r(8, 5)))
        XCTAssertEqual(TextOps.toggleInline("hello **world**", r(8, 5), marker: "**"), TextOps.Edit(text: "hello world", selection: r(6, 5)))
        XCTAssertEqual(TextOps.toggleInline("hello **world**", r(6, 9), marker: "**"), TextOps.Edit(text: "hello world", selection: r(6, 5)))
        XCTAssertEqual(TextOps.toggleInline("ab", r(1), marker: "*"), TextOps.Edit(text: "a**b", selection: r(2)))
        // Italic next to bold wraps rather than eating the bold markers.
        XCTAssertEqual(TextOps.toggleInline("**w**", r(2, 1), marker: "*").text, "***w***")
    }

    func testToggleBlock() {
        XCTAssertEqual(TextOps.toggleBlock("Title", r(2), kind: .h1), TextOps.Edit(text: "# Title", selection: r(4)))
        XCTAssertEqual(TextOps.toggleBlock("# Title", r(4), kind: .h1), TextOps.Edit(text: "Title", selection: r(2)))
        XCTAssertEqual(TextOps.toggleBlock("## Title", r(3), kind: .h1).text, "# Title")
        XCTAssertEqual(TextOps.toggleBlock("a\nb", r(0, 3), kind: .ordered(1)), TextOps.Edit(text: "1. a\n2. b", selection: r(0, 9)))
        XCTAssertEqual(TextOps.toggleBlock("a", r(0), kind: .task(false)).text, "- [ ] a")
        XCTAssertEqual(TextOps.toggleBlock("- a", r(2), kind: .bullet).text, "a")
    }

    func testLink() {
        XCTAssertEqual(TextOps.link("see this", r(4, 4), url: "example.com"), TextOps.Edit(text: "see [this](https://example.com)", selection: r(5, 4)))
        XCTAssertEqual(TextOps.link("", r(0), url: "mailto:a@b.c").text, "[link](mailto:a@b.c)")
    }

    func testDiffKeepsSurrogatePairsWhole() {
        let d = TextOps.diff("abc", "abXc")
        XCTAssertEqual(d.range, r(2))
        XCTAssertEqual(d.replacement, "X")
        let e = TextOps.diff("héllo👋", "héllo")
        XCTAssertEqual(e.range, r(5, 2))
        XCTAssertEqual(e.replacement, "")
    }
}

final class ContentTests: XCTestCase {
    private func date(_ y: Int, _ m: Int, _ d: Int, _ h: Int = 12) -> Date {
        Calendar.current.date(from: DateComponents(year: y, month: m, day: d, hour: h))!
    }
    private func entry(_ id: String, _ created: Date, kind: String = "idea", body: String = "", pinned: Bool? = nil, archived: Bool? = nil) -> Entry {
        Entry(id: id, kind: kind, horizon: "This year", created: created.timeIntervalSince1970 * 1000, title: id, body: body, pinned: pinned, archived: archived)
    }

    func testSlug() {
        XCTAssertEqual(Content.slug("A small studio by the sea"), "a-small-studio-by-the-sea")
        XCTAssertEqual(Content.slug(""), "entry")
        XCTAssertEqual(Content.slug("¿Qué tal?"), "qué-tal")
    }

    func testOnThisDayPrefersAnniversaries() {
        let now = date(2026, 11, 27)
        let entries = [entry("month", date(2026, 10, 27)), entry("year", date(2025, 11, 27)), entry("other", date(2026, 10, 26))]
        XCTAssertEqual(Content.onThisDay(entries, now: now)?.entry.id, "year")
        XCTAssertEqual(Content.onThisDay(entries, now: now)?.label, "A year ago today")
        XCTAssertEqual(Content.onThisDay([entries[0]], now: now)?.label, "A month ago today")
        XCTAssertNil(Content.onThisDay([entry("old", date(2026, 10, 27), archived: true)], now: now))
        XCTAssertNil(Content.onThisDay([entry("today", now)], now: now))
    }

    func testDateLabel() {
        let now = date(2026, 11, 27, 15)
        XCTAssertEqual(Content.dateLabel(now.timeIntervalSince1970 * 1000, now: now), "Today")
        XCTAssertEqual(Content.dateLabel(date(2026, 11, 26, 23).timeIntervalSince1970 * 1000, now: now), "Yesterday")
        XCTAssertEqual(Content.dateLabel(date(2026, 11, 3).timeIntervalSince1970 * 1000, now: now), "3 Nov")
    }

    func testVisibleFiltersAndSorts() {
        let es = [
            entry("a", date(2026, 1, 1), kind: "idea", body: "#walk"),
            entry("b", date(2026, 1, 3), kind: "reflection", body: "quiet"),
            entry("c", date(2026, 1, 2), kind: "idea", pinned: true),
            entry("d", date(2026, 1, 4), kind: "idea", archived: true),
        ]
        XCTAssertEqual(Content.visible(es, filter: "all", tag: nil, query: "", archived: false).map(\.id), ["c", "b", "a"])
        XCTAssertEqual(Content.visible(es, filter: "idea", tag: nil, query: "", archived: false).map(\.id), ["c", "a"])
        XCTAssertEqual(Content.visible(es, filter: "all", tag: "walk", query: "", archived: false).map(\.id), ["a"])
        XCTAssertEqual(Content.visible(es, filter: "all", tag: nil, query: "QUIET", archived: false).map(\.id), ["b"])
        XCTAssertEqual(Content.visible(es, filter: "all", tag: nil, query: "", archived: true).map(\.id), ["d"])
    }

    func testTopTagsByCount() {
        let es = [entry("a", Date(), body: "#b #a"), entry("b", Date(), body: "#a"), entry("c", Date(), body: "#z", archived: true)]
        XCTAssertEqual(Content.topTags(es), ["a", "b"])
    }

    func testSeed() {
        let s = Content.seed()
        XCTAssertEqual(s.count, 8)
        XCTAssertEqual(Set(s.map(\.id)).count, 8)
        XCTAssertEqual(Content.extraSeed().map(\.id), ["s7", "s8"])
    }
}

@MainActor
final class StoreTests: XCTestCase {
    private var dir: URL!

    override func setUp() {
        super.setUp()
        dir = FileManager.default.temporaryDirectory.appendingPathComponent("margin-tests-" + UUID().uuidString)
    }

    override func tearDown() {
        try? FileManager.default.removeItem(at: dir)
        super.tearDown()
    }

    func testFirstLaunchSeedsAndSaves() {
        let store = Store(directory: dir)
        XCTAssertEqual(store.entries.count, 8)
        XCTAssertTrue(FileManager.default.fileExists(atPath: dir.appendingPathComponent("entries.json").path))
        XCTAssertTrue(FileManager.default.fileExists(atPath: dir.appendingPathComponent("meta.json").path))
        XCTAssertEqual(Store(directory: dir).entries.count, 8, "reloading must not seed again")
    }

    func testReadsDesktopFiles() throws {
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let entries = #"[{"id":"e1","kind":"idea","horizon":"This year","created":1792276643608,"title":"From the Mac","body":"- [x] one","pinned":true}]"#
        let settings = #"{"theme":"Night","font":"Sans","prompt":false,"wide":true,"otd":true,"typewriter":false,"dim":true,"volume":40}"#
        try entries.write(to: dir.appendingPathComponent("entries.json"), atomically: true, encoding: .utf8)
        try settings.write(to: dir.appendingPathComponent("settings.json"), atomically: true, encoding: .utf8)

        let store = Store(directory: dir)
        XCTAssertEqual(store.entry("e1")?.title, "From the Mac")
        XCTAssertEqual(store.entry("e1")?.isPinned, true)
        XCTAssertNotNil(store.entry("s7"), "the on-this-day samples are added once to existing libraries")
        XCTAssertEqual(store.entries.count, 3)
        XCTAssertEqual(store.settings.theme, "Night")
        XCTAssertEqual(store.settings.font, "Sans")
        XCTAssertEqual(store.settings.prompt, false)
        XCTAssertEqual(store.settings.wide, true, "desktop-only settings are kept")
        XCTAssertEqual(store.settings.volume, 40)
    }

    func testUpdateStampsAndPersists() {
        let store = Store(directory: dir)
        let id = store.newEntry(title: "New", kind: "idea")
        store.update(id) { $0.body = "Hello" }
        XCTAssertNotNil(store.entry(id)?.updated)
        store.saveNow()
        XCTAssertEqual(Store(directory: dir).entry(id)?.body, "Hello")
        XCTAssertTrue(FileManager.default.fileExists(atPath: dir.appendingPathComponent("days.json").path))
    }

    func testDelete() {
        let store = Store(directory: dir)
        store.selectedID = "s1"
        store.delete("s1")
        XCTAssertNil(store.entry("s1"))
        XCTAssertNil(store.selectedID)
    }
}

final class StylerTests: XCTestCase {
    func testHidesSyntaxAndMarksBlocks() {
        Fonts.register()
        let s = NSTextStorage(string: "- [ ] a\n**b** #tag")
        MarkdownStyler(palette: .paperTheme, family: Fonts.text).apply(to: s)
        XCTAssertNotNil(s.attribute(.marginHidden, at: 0, effectiveRange: nil))
        XCTAssertEqual(s.attribute(.marginBlock, at: 0, effectiveRange: nil) as? String, "check")
        XCTAssertNil(s.attribute(.marginHidden, at: 6, effectiveRange: nil))
        XCTAssertNotNil(s.attribute(.marginHidden, at: 8, effectiveRange: nil), "opening ** is hidden")
        let bold = s.attribute(.font, at: 10, effectiveRange: nil) as? UIFont
        XCTAssertTrue((bold?.fontDescriptor.object(forKey: .face) as? String ?? "").contains("Bold"))
        XCTAssertEqual(s.attribute(.foregroundColor, at: 15, effectiveRange: nil) as? UIColor, Palette.paperTheme.accent)
    }

    func testBundledFontsAreRegistered() {
        Fonts.register()
        XCTAssertEqual(Fonts.font(Fonts.text, 17).familyName, "Newsreader")
        XCTAssertEqual(Fonts.font(Fonts.display, 17).familyName, "Instrument Serif")
        XCTAssertEqual(Fonts.font(Fonts.ui, 17).familyName, "Instrument Sans")
    }
}

final class ExporterTests: XCTestCase {
    func testExports() throws {
        Fonts.register()
        let e = Content.seed()[0]
        let md = try String(contentsOf: Exporter.markdown(e), encoding: .utf8)
        XCTAssertTrue(md.hasPrefix("# A small studio by the sea\n\nOne room"))
        let pdf = try Data(contentsOf: Exporter.pdf(e, family: Fonts.text))
        XCTAssertEqual(String(data: pdf.prefix(5), encoding: .ascii), "%PDF-")
    }
}

// MARK: - Sync (same cases as tests/syncCore.test.js in the desktop app)

final class SyncPlanTests: XCTestCase {
    private func e(_ id: String, _ updated: Double?, body: String = "") -> Entry {
        Entry(id: id, kind: "idea", created: 1, title: id, body: body, updated: updated)
    }
    private func doc(_ updated: Double, _ entry: Entry?, deleted: Bool = false) -> RemoteDoc {
        RemoteDoc(updated: updated, deleted: deleted, entry: entry)
    }

    func testNewerRemoteWinsAndLocalVersionIsKept() {
        let p = SyncPlan.make(local: [e("a", 10, body: "mine")], tombstones: [:], remote: ["a": doc(20, e("a", 20, body: "theirs"))], full: false)
        XCTAssertEqual(p.upserts.map(\.body), ["theirs"])
        XCTAssertEqual(p.overwritten.map(\.body), ["mine"])
        XCTAssertEqual(p.pushEntries, [])
    }

    func testNoHistoryCopyWhenOnlyTimestampDiffers() {
        let p = SyncPlan.make(local: [e("a", 10)], tombstones: [:], remote: ["a": doc(20, e("a", 20))], full: false)
        XCTAssertEqual(p.upserts.count, 1)
        XCTAssertEqual(p.overwritten, [])
    }

    func testNewerLocalIsPushedAndEqualIsIgnored() {
        let p = SyncPlan.make(local: [e("a", 30), e("b", 5)], tombstones: [:], remote: ["a": doc(20, e("a", 20)), "b": doc(5, e("b", 5))], full: false)
        XCTAssertEqual(p.pushEntries.map(\.id), ["a"])
        XCTAssertEqual(p.upserts, [])
    }

    func testRemoteDeletions() {
        XCTAssertEqual(SyncPlan.make(local: [e("a", 10)], tombstones: [:], remote: ["a": doc(20, nil, deleted: true)], full: false).deletes,
                       [Tombstone(id: "a", updated: 20)])
        let older = SyncPlan.make(local: [e("a", 30)], tombstones: [:], remote: ["a": doc(20, nil, deleted: true)], full: false)
        XCTAssertEqual(older.deletes, [])
        XCTAssertEqual(older.pushEntries.map(\.id), ["a"])
    }

    func testLocalDeletionIsNotUndoneByOlderRemote() {
        let p = SyncPlan.make(local: [], tombstones: ["a": 50], remote: ["a": doc(40, e("a", 40))], full: false)
        XCTAssertEqual(p.upserts, [])
        XCTAssertEqual(p.pushTombstones, [Tombstone(id: "a", updated: 50)])
        let newer = SyncPlan.make(local: [], tombstones: ["a": 50], remote: ["a": doc(60, e("a", 60))], full: false)
        XCTAssertEqual(newer.upserts.map(\.id), ["a"])
    }

    func testFullSyncPushesLocalOnlyData() {
        XCTAssertEqual(SyncPlan.make(local: [e("a", 10)], tombstones: ["gone": 7], remote: [:], full: false), SyncPlan())
        let full = SyncPlan.make(local: [e("a", 10)], tombstones: ["gone": 7], remote: [:], full: true)
        XCTAssertEqual(full.pushEntries.map(\.id), ["a"])
        XCTAssertEqual(full.pushTombstones, [Tombstone(id: "gone", updated: 7)])
    }

    func testUnreadableRemoteIsLeftAlone() {
        XCTAssertEqual(SyncPlan.make(local: [e("a", 20)], tombstones: [:], remote: ["a": doc(20, nil), "b": doc(9, nil)], full: true), SyncPlan())
        XCTAssertEqual(SyncPlan.make(local: [e("a", 30)], tombstones: [:], remote: ["a": doc(20, nil)], full: true).pushEntries.map(\.id), ["a"])
    }

    func testSamplesNeverReplaceOrBringBackEntries() {
        let samples = Content.seed()
        XCTAssertTrue(samples.allSatisfy(isSample))
        // s1 was edited, s2 deleted, s3 deleted before markers existed; the rest are as they came.
        var remote: [String: RemoteDoc] = [:]
        for s in samples where s.id != "s3" { remote[s.id] = doc(0, s) }
        remote["s1"] = doc(500, e("s1", 500, body: "My own words"))
        remote["s2"] = doc(600, nil, deleted: true)
        let p = SyncPlan.make(local: samples, tombstones: [:], remote: remote, full: true)
        XCTAssertEqual(p.upserts.map(\.body), ["My own words"])
        XCTAssertEqual(p.deletes, [Tombstone(id: "s2", updated: 600)])
        XCTAssertEqual(p.drops, ["s3"])
        XCTAssertEqual(p.pushEntries, [])
        // On a new account they are synced like anything else.
        XCTAssertEqual(SyncPlan.make(local: samples, tombstones: [:], remote: [:], full: true).pushEntries.count, samples.count)
    }

    func testMissingUpdatedFallsBackToCreated() {
        XCTAssertEqual(updatedAt(e("a", nil)), 1)
    }
}

final class SyncCryptoTests: XCTestCase {
    // The desktop app's tests check this exact vector, so both apps produce the same bytes.
    func testSharedCrossPlatformVector() throws {
        let salt = Data((1...16).map { UInt8($0) })
        let nonce = Data((0..<12).map { UInt8(0xA0 + $0) })
        let raw = try SyncCrypto.deriveKey("correct horse battery", salt: salt)
        XCTAssertEqual(raw.map { String(format: "%02x", $0) }.joined(), "2e7cecab317547072441ba3a11f656e8e5d5c659ae2b1c27bef4dc3c8d2374dc")
        let key = SymmetricKey(data: raw)
        let blob = try SyncCrypto.seal(#"{"id":"e1","title":"Café ☾"}"#, key: key, nonce: nonce)
        XCTAssertEqual(blob, "oKGio6Slpqeoqaqr/POsLXRifzIimyeZtV+xQtGNyWBPRKuIrwzv53LUFZg7blEZlN0/e9G3xRxlBF0=")
        XCTAssertEqual(try SyncCrypto.open(blob, key: key), #"{"id":"e1","title":"Café ☾"}"#)
    }

    func testWrongKeyFails() throws {
        let salt = SyncCrypto.randomBytes(16)
        let right = SymmetricKey(data: try SyncCrypto.deriveKey("hunter2", salt: salt, iterations: 1000))
        let wrong = SymmetricKey(data: try SyncCrypto.deriveKey("hunter3", salt: salt, iterations: 1000))
        let check = try SyncCrypto.seal(SyncCrypto.checkText, key: right)
        XCTAssertTrue(SyncCrypto.verify(right, check: check))
        XCTAssertFalse(SyncCrypto.verify(wrong, check: check))
    }
}

@MainActor
final class StoreSyncTests: XCTestCase {
    private var dir: URL!
    override func setUp() { super.setUp(); dir = FileManager.default.temporaryDirectory.appendingPathComponent("margin-sync-" + UUID().uuidString) }
    override func tearDown() { try? FileManager.default.removeItem(at: dir); super.tearDown() }

    func testDeleteLeavesMarker() {
        let store = Store(directory: dir)
        store.delete("s2")
        XCTAssertNotNil(store.tombstones["s2"])
        XCTAssertNotNil(Store(directory: dir).tombstones["s2"], "markers are saved")
    }

    func testDeletedSamplesStayDeleted() {
        let store = Store(directory: dir)
        for e in store.entries { store.delete(e.id) }
        store.saveNow()
        XCTAssertEqual(Store(directory: dir).entries, [])
    }

    func testOnlyUntouchedOlderSamplesGetTimeZero() throws {
        var old = Content.seed().map { e in var e = e; e.updated = nil; return e }
        old[1].body += " And a line of my own."
        old[2].updated = 700
        old[3].pinned = true
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try JSONEncoder().encode(old).write(to: dir.appendingPathComponent("entries.json"))
        let store = Store(directory: dir)
        XCTAssertEqual(store.entry("s1")?.updated, 0)
        XCTAssertNil(store.entry("s2")?.updated)
        XCTAssertEqual(store.entry("s3")?.updated, 700)
        XCTAssertNil(store.entry("s4")?.updated)
    }

    func testDroppedSamplesLeaveNoMarker() {
        let store = Store(directory: dir)
        var plan = SyncPlan()
        plan.drops = ["s3"]
        store.applyRemote(plan)
        XCTAssertNil(store.entry("s3"))
        XCTAssertNil(store.tombstones["s3"])
    }

    func testApplyRemoteKeepsOverwrittenVersionAndCover() {
        let store = Store(directory: dir)
        let mine = store.entry("s1")!
        var theirs = mine
        theirs.body = "Changed on the Mac"
        theirs.updated = updatedAt(mine) + 1000
        theirs.cover = nil
        theirs.coverNotSynced = true
        var plan = SyncPlan()
        plan.upserts = [theirs]
        plan.overwritten = [mine]
        plan.deletes = [Tombstone(id: "s2", updated: 99)]
        store.applyRemote(plan)
        XCTAssertEqual(store.entry("s1")?.body, "Changed on the Mac")
        XCTAssertEqual(store.entry("s1")?.cover, mine.cover, "a cover too big to sync stays")
        XCTAssertNil(store.entry("s1")?.coverNotSynced)
        XCTAssertEqual(store.versions("s1").last?.body, mine.body)
        XCTAssertNil(store.entry("s2"))
        XCTAssertEqual(store.tombstones["s2"], 99)
    }
}
