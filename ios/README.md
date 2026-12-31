# Margin for iPhone

A native SwiftUI version of Margin. Entries are stored as Markdown in the same JSON format as the desktop app, so the two can sync later.

## Run it on your iPhone

Needs Xcode 16 or later and iOS 17 or later on the phone.

1. Open `ios/Margin.xcodeproj` in Xcode.
2. Click the blue **Margin** project at the top of the file list, then the **Margin** target, then **Signing & Capabilities**. Under **Team**, choose your Apple ID (add it via *Add an Account…* if it isn't listed).
   If Xcode says the bundle identifier is taken, change `app.margin.journal` to something unique, e.g. `com.yourname.margin`.
3. Plug in your iPhone (or pick it from the device menu at the top of the window), then press **⌘R**.
4. The first time, the iPhone will refuse to open an app from an unknown developer: go to **Settings → General → VPN & Device Management**, tap your Apple ID and choose **Trust**. On iOS 16+ you may also need to turn on **Settings → Privacy & Security → Developer Mode**.

With a free Apple ID the app stops opening after 7 days; plug the phone in and press ⌘R again to renew it. A paid Apple Developer membership removes that limit.

To try it without a phone, pick an iPhone simulator from the device menu and press ⌘R.

## Sync

To turn on sync, follow **Sync (Firebase)** in the main [README](../README.md): you'll add `GoogleService-Info.plist` to `ios/Margin/` and put its `REVERSED_CLIENT_ID` in `ios/Config/Info.plist`. Without those files the app still builds and runs; Settings just says sync isn't set up. The first build after this change downloads the Firebase and Google Sign-In packages, which takes a few minutes.

When a new passphrase is set on the Mac, sync here locks and Settings asks for the new one. Edits made meanwhile stay on the phone and go out once it's typed. See “A new passphrase” and “Trying sync with the emulator” in the main README.

## Tests

Press **⌘U** in Xcode. The tests cover the Markdown helpers, the editing rules (lists, checklists, the format bar), the entry list logic, saving and loading (including reading files written by the desktop app), the text styling, Markdown/PDF export, and the sync merge rules and encryption (including a test vector shared with the desktop app's tests, so both apps are known to encrypt identically).

## How it's built

- `Margin/Core/`: plain-Swift logic shared by everything (the entry model, sample entries, Markdown helpers, editing rules in `TextOps`).
- `Margin/Store/Store.swift`: loads and saves `entries.json`, `settings.json`, `days.json` and `meta.json` in the app's Application Support folder.
- `Margin/Editor/`: the writing view. It's a TextKit 1 `UITextView` over the Markdown text: `MarkdownStyler` styles it, `MarginLayoutManager` hides the syntax and draws bullets, checkboxes, dividers and the panels behind code blocks and callouts. `FormatPanel` is the panel that Aa in the rail opens; it takes the keyboard's place (it is the text view's `inputView`), so the caret and selection stay put.
  - Blocks that span lines (code, callouts, tables) are read by `Core/MarkdownDoc`, the way the desktop parser reads them. The editing rules for them are in `Core/TextOps`.
  - A table stays Markdown in the body. In the editor its lines are hidden and squeezed, the first one left as tall as the table, and a `TableOverlay` (a SwiftUI grid of text fields) is laid over that space. Editing a cell rewrites the table's Markdown. In the text a table can only be removed whole.
- `Margin/Views/`: the layout from the Margin Duo design (`design_handoff_margin/Margin Duo.dc.html`).
  - `AppShell`: list and entry, plus `Nav` (where you are) and `EditorBridge` (how the rail reaches the editor). Under 700 pt wide it shows one pane at a time; from 700 pt the list (320 pt) sits beside the entry. It follows the width it is given, not the device, so it covers a folded and an unfolded display and an iPad.
  - `RailView`: the 60 pt rail on the right edge. Back or Close, list toggle, Entry details and Settings at the top; Undo, Redo and Aa in the middle; New entry and the Entries, Look back and Search tabs at the bottom.
  - `LibraryView`, `LookBackView`, `SearchView`: the three tabs. `EditorView`: the page. `EntrySheets`: Entry details, History and the sheet they and Settings appear in (a sheet when narrow, the left column when wide).
- `Margin/Theme/`: colours (`Palette`), fonts, shared styles (`Styles`), covers and icons (`Cover`).
- `Margin/Export/`: Markdown and PDF export for the share sheet.
- `Margin/Sync/`: Firebase sync (`SyncService`), encryption and the Keychain (`SyncCrypto`). The merge rules are in `Margin/Core/SyncPlan.swift`.
- `Margin/Resources/Fonts/`: Instrument Serif, Instrument Sans and Newsreader (SIL Open Font License, see `Fonts-OFL.txt`).

The project uses Xcode 16's folder-synced groups: any file added under `Margin/` or `MarginTests/` is picked up automatically.

## Known gaps

- **Written without being built.** The first pass (navigation, rail, tabs, sheets, format panel) has run on a device. The second (text size, nested lists, callouts, code blocks, tables, underline) had not been compiled when this was written. Run the tests (⌘U): `MarkdownDocTests` and `BlockEditingTests` cover the new rules.
- Table cells are plain text: bold, links and line breaks inside a cell show as their Markdown. A table with many columns gets narrow on a phone; it does not scroll sideways.
- The format panel doesn't show which text styles are on at the caret.
- Not on iPhone yet: `[[` links and "Linked from", the outline in Entry details, the word count under the entry, the slash menu, ambient sounds.
- The format panel is as wide as the keyboard it replaces. Its controls sit under the entry and the strips either side are painted to continue the list and the rail.
- Where the system keeps the clock and status in a strip down the trailing edge (the unfolded iPhone Duo), the rail moves into that strip and starts 104 pt down (`AppShell.statusClearance`). That figure was read off one screenshot. The folded Duo reports no strip, only an occluded region in the corner (iOS 27.1 and later); the rail starts below it (`AppShell.occlusion`).
- Text size scales type only. Controls keep their 44 pt targets.
