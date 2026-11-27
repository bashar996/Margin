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
