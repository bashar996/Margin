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

## Tests

Press **⌘U** in Xcode. The tests cover the Markdown helpers, the editing rules (lists, checklists, the format bar), the entry list logic, saving and loading (including reading files written by the desktop app), the text styling, Markdown/PDF export, and the sync merge rules and encryption (including a test vector shared with the desktop app's tests, so both apps are known to encrypt identically).

## How it's built

- `Margin/Core/`: plain-Swift logic shared by everything (the entry model, sample entries, Markdown helpers, editing rules in `TextOps`).
- `Margin/Store/Store.swift`: loads and saves `entries.json`, `settings.json`, `days.json` and `meta.json` in the app's Application Support folder.
- `Margin/Editor/`: the writing view. It's a TextKit 1 `UITextView` over the Markdown text: `MarkdownStyler` styles it, `MarginLayoutManager` hides the syntax and draws bullets, checkboxes and dividers, `FormatBar` is the bar above the keyboard.
- `Margin/Views/`: the entry list, the editor page and Settings.
- `Margin/Export/`: Markdown and PDF export for the share sheet.
- `Margin/Sync/`: Firebase sync (`SyncService`), encryption and the Keychain (`SyncCrypto`). The merge rules are in `Margin/Core/SyncPlan.swift`.
- `Margin/Resources/Fonts/`: Instrument Serif, Instrument Sans and Newsreader (SIL Open Font License, see `Fonts-OFL.txt`).

The project uses Xcode 16's folder-synced groups: any file added under `Margin/` or `MarginTests/` is picked up automatically.

## Known gaps

- **The iPhone UI doesn't match the Claude Design reference closely yet.** It works and is acceptable for now; a design-fidelity pass against `project/Margin v2.dc.html` is still to do.
- Not on iPhone yet: `[[` links and "Mentioned in", version history, the streak calendar, icons and covers, ambient sounds.
