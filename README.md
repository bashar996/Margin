# Margin

A quiet desktop app for writing down reflections, ideas and aspirations, built with Electron and React from the Claude Design prototypes in `project/`.

```sh
npm install
npm run dev     # Vite + Electron with hot reload
npm start       # build, then run the built app
npm run dist    # package the app into release/
npm run web     # renderer only, in a browser (saves to localStorage)
npm test        # editor, sync logic and encryption tests
npm run test:sync  # passphrase changes against the Firebase emulator (made-up data; needs Java 21)
```

- `electron/main.cjs`: window, app menu (⌘N new entry, ⌘P quick switcher, ⌘, settings, ⌘. focus mode), storage and export (Markdown, and real PDFs via `printToPDF`). Data lives in the user data folder (macOS: `~/Library/Application Support/Margin`) as `entries.json`, `settings.json`, `history.json` (version history), `days.json` (days written) and `meta.json`.
- `electron/preload.cjs`: the small `window.margin` bridge the renderer uses.
- `src/App.jsx`: the whole interface. `src/markdown.js` converts between stored Markdown and the formatted editor. `src/sound.js` generates the ambient sounds.
- Fonts (Instrument Serif, Instrument Sans, Newsreader) are bundled, so the app works offline.

## Sync (Firebase)

Both apps sync entries through Firebase: you sign in with Google, choose a passphrase on the first device, and enter it once on each other device. Entries are encrypted on the device (AES-256-GCM, key derived from the passphrase with PBKDF2-SHA256, 310,000 rounds) before they're uploaded; the server only sees each entry's id, when it last changed and whether it was deleted. The newest change wins, and the version it replaces is kept in that entry's version history.

The Firebase settings are kept out of git because this repository is public. One-time setup (about 10 minutes):

1. **Create the project.** Go to <https://console.firebase.google.com>, click **Create a project**, name it (e.g. "Margin"). Google Analytics isn't needed.
2. **Turn on Google sign-in.** In the project: **Build → Authentication → Get started → Sign-in method → Google → Enable**, choose your support email, **Save**.
3. **Create the database.** **Build → Firestore Database → Create database**, pick a location near you, start in **production mode**. Then open the **Rules** tab, replace everything with the contents of [`firestore.rules`](firestore.rules) and click **Publish**.
4. **iPhone app.** **Project settings** (gear icon) → **Your apps → Add app → iOS**. Bundle ID: `app.margin.journal` (or the one you set in Xcode). Download **GoogleService-Info.plist** and put it in `ios/Margin/`. Open it, copy the value of `REVERSED_CLIENT_ID`, and paste it over `com.googleusercontent.apps.REPLACE-WITH-YOUR-REVERSED-CLIENT-ID` in `ios/Config/Info.plist`.
5. **Mac app — Firebase.** **Project settings → Your apps → Add app → Web** (no hosting). Copy `apiKey`, `authDomain`, `projectId` and `appId` from the config it shows into a new file `config/firebase.desktop.json`, using [`config/firebase.desktop.example.json`](config/firebase.desktop.example.json) as the template.
6. **Mac app — Google sign-in.** Open <https://console.cloud.google.com/apis/credentials> and select the same project at the top. **Create credentials → OAuth client ID → Application type: Desktop app**, name it "Margin Mac", **Create**. Copy the **Client ID** and **Client secret** into `googleDesktopClient` in `config/firebase.desktop.json`. (If Google asks you to configure the consent screen first: External, app name "Margin", your email, and add yourself as a test user.)
7. **Rebuild.** Mac: `npm run dist` (the settings are built into the app). iPhone: build and run from Xcode. Then **Settings → Sync → Sign in with Google** on each device.

### A new passphrase

**Settings → Sync → Set a new passphrase** on the Mac works while sync is on and this Mac holds the key; the old passphrase isn't needed. The Mac:

1. pauses syncing and saves a copy of `entries.json`, `settings.json`, `history.json`, `days.json` and `meta.json` in `~/Library/Application Support/Margin Copies/<date>` (no sync keys or sign-in; old copies are never removed);
2. reads every entry from the server, and stops if one can't be read or if together they're over 9 MB (Firestore takes 10 MiB in one transaction);
3. changes the salt, the check value and every entry in one transaction, which fails if anything changed since it was read. Entries keep their updated time, and deletion markers aren't touched.

If the server's answer gets lost, both keys stay on the Mac, also after a restart, until the server shows which one won. The passphrase itself is never saved or logged.

Every write from either app checks the account's check value first, so a device with an old key locks and asks for the new passphrase. **Versions of the apps from before this change don't check**, so update every device before setting a new passphrase.

### Trying sync with the emulator

Never test on real entries. Start the emulator with `npx firebase-tools@15 emulators:start --project demo-margin`, and put this in `config/firebase.desktop.json` (keep your real file somewhere else meanwhile):

```json
{ "firebase": { "apiKey": "made-up", "projectId": "demo-margin", "appId": "1:1:web:1" },
  "emulator": { "auth": "127.0.0.1:9199", "firestore": "127.0.0.1:8180" } }
```

Then `npx vite build && MARGIN_DATA_DIR=/tmp/margin-test npx electron .` runs Margin with its own data folder and without your keychain. Sign in with Google signs in as a made-up person. For the iPhone app, set the environment variable `MARGIN_EMULATOR=127.0.0.1` in the Xcode scheme (Debug builds, simulator).

---

# CODING AGENTS: READ THIS FIRST

This is a **handoff bundle** from Claude Design (claude.ai/design).

A user mocked up designs in HTML/CSS/JS using an AI design tool, then exported this bundle so a coding agent can implement the designs for real.

## What you should do — IMPORTANT

**Read the chat transcripts first.** There are 1 chat transcript(s) in `chats/`. The transcripts show the full back-and-forth between the user and the design assistant — they tell you **what the user actually wants** and **where they landed** after iterating. Don't skip them. The final HTML files are the output, but the chat is where the intent lives.

**Read `project/Margin.dc.html` in full.** The user had this file open when they triggered the handoff, so it's almost certainly the primary design they want built. Read it top to bottom — don't skim. Then **follow its imports**: open every file it pulls in (shared components, CSS, scripts) so you understand how the pieces fit together before you start implementing.

**If anything is ambiguous, ask the user to confirm before you start implementing.** It's much cheaper to clarify scope up front than to build the wrong thing.

## About the design files

The design medium is **HTML/CSS/JS** — these are prototypes, not production code. Your job is to **recreate them pixel-perfectly** in whatever technology makes sense for the target codebase (React, Vue, native, whatever fits). Match the visual output; don't copy the prototype's internal structure unless it happens to fit.

**Don't render these files in a browser or take screenshots unless the user asks you to.** Everything you need — dimensions, colors, layout rules — is spelled out in the source. Read the HTML and CSS directly; a screenshot won't tell you anything they don't.

## Bundle contents

- `README.md` — this file
- `chats/` — conversation transcripts (read these!)
- `project/` — the `Margin: Reflections app` project files (HTML prototypes, assets, components)
