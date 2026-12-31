import SwiftUI

/// The Sync section of Settings: sign in with Google, set or enter the passphrase, see status.
struct SyncSettingsView: View {
    @Environment(SyncService.self) private var sync
    @Environment(\.palette) private var palette
    @State private var pass1 = ""
    @State private var pass2 = ""
    @State private var passError: String?
    @State private var busy = false

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Sync").marginLabel(palette)

            switch sync.state {
            case .unavailable:
                note("Sync isn’t set up in this build yet (see “Sync” in ios/README.md).")

            case .signedOut, .signingIn:
                title("Bring your entries here", 34)
                EntryTiles(total: 16, done: 0).accessibilityHidden(true)
                Button { Task { await sync.signIn() } } label: {
                    primaryLabel(sync.state == .signingIn ? "Signing in…" : "Sign in with Google")
                }
                .buttonStyle(.plain)
                .disabled(sync.state == .signingIn)
                if let e = sync.error { problem(e) }

            case .needsPassphrase, .locked:
                let isNew = sync.state == .needsPassphrase
                line("Signed in as \(sync.email ?? "")")
                title(isNew ? "Choose a sync passphrase" : "Type the passphrase you set on your Mac", 29)
                if isNew {
                    note("You’ll enter it once on each device. If you forget it, the synced copy can’t be read — your entries on this iPhone stay safe.")
                }
                PassphraseField(label: "Passphrase", text: $pass1) { submit(isNew) }
                if isNew { PassphraseField(label: "Repeat passphrase", text: $pass2) { submit(isNew) } }
                if let passError { problem(passError) }
                HStack(spacing: 18) {
                    Button { submit(isNew) } label: { primaryLabel(busy ? "One moment…" : isNew ? "Turn on sync" : "Unlock") }
                        .buttonStyle(.plain)
                        .disabled(busy)
                    signOutButton
                }

            case .syncing:
                note("Syncing with \(sync.email ?? "your account")…")

            case .ready:
                if let n = sync.arrived {
                    let total = n + sync.unreadable
                    HStack(spacing: 14) {
                        Image(systemName: "checkmark")
                            .font(.system(size: 20, weight: .semibold))
                            .foregroundStyle(.white)
                            .frame(width: 48, height: 48)
                            .background(Circle().fill(EntryTiles.green))
                            .accessibilityHidden(true)
                        VStack(alignment: .leading, spacing: 0) {
                            title(sync.unreadable > 0 ? "\(n) of \(total) are here" : n == 1 ? "Your entry is here" : "All \(n) are here", 30)
                            note("Syncing as \(sync.email ?? "")")
                        }
                    }
                    EntryTiles(total: total, done: n)
                    if let e = trouble { problem(e) }
                } else {
                    HStack(alignment: .center) {
                        VStack(alignment: .leading, spacing: 3) {
                            line("Syncing as \(sync.email ?? "")")
                            note(trouble ?? sync.lastSync.map { "Up to date · " + $0.formatted(date: .omitted, time: .shortened) } ?? "")
                        }
                        Spacer()
                        signOutButton
                    }
                }

            case .failed:
                problem(sync.error ?? "Sync stopped.")
                HStack(spacing: 18) {
                    Button { Task { await sync.retry() } } label: { primaryLabel("Try again") }.buttonStyle(.plain)
                    signOutButton
                }
            }
        }
        // The next visit shows the ordinary status, and nothing typed is kept.
        .onDisappear { sync.arrived = nil; pass1 = ""; pass2 = ""; passError = nil }
    }

    private var trouble: String? {
        if let e = sync.error { return e }
        let n = sync.unreadable
        return n == 0 ? nil : (n == 1 ? "One synced entry" : "\(n) synced entries") + " can’t be read with this passphrase. Nothing was changed."
    }

    private func title(_ s: String, _ size: CGFloat) -> some View {
        Text(s).font(.margin(Fonts.display, size)).foregroundStyle(palette.ink.color)
            .fixedSize(horizontal: false, vertical: true)
            .accessibilityAddTraits(.isHeader)
    }

    private func line(_ s: String) -> some View {
        Text(s).font(.margin(Fonts.ui, 15, weight: .medium)).foregroundStyle(palette.ink.color)
    }

    private func note(_ s: String) -> some View {
        Text(s).font(.margin(Fonts.ui, 14)).foregroundStyle(palette.ink2.color).fixedSize(horizontal: false, vertical: true)
    }

    private func problem(_ s: String) -> some View {
        Text(s).font(.margin(Fonts.ui, 14)).foregroundStyle(palette.accentInk.color).fixedSize(horizontal: false, vertical: true)
    }

    private func primaryLabel(_ s: String) -> some View {
        Text(s)
            .font(.margin(Fonts.ui, 16, weight: .medium))
            .foregroundStyle(palette.paper.color)
            .lineLimit(1)
            .padding(.horizontal, 20)
            .frame(height: 46)
            .background(RoundedRectangle(cornerRadius: 11, style: .continuous).fill(palette.ink.color))
    }

    private var signOutButton: some View {
        Button { sync.signOut() } label: {
            Text("Sign out")
                .font(.margin(Fonts.ui, 15))
                .foregroundStyle(palette.ink2.color)
                .fixedSize()
                .frame(minHeight: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    private func submit(_ isNew: Bool) {
        guard !busy else { return }
        if isNew && pass1.count < 8 { passError = "Use at least 8 characters."; return }
        if isNew && pass1 != pass2 { passError = "The two passphrases don’t match."; return }
        guard !pass1.isEmpty else { return }
        busy = true
        passError = nil
        Task {
            do {
                if isNew { try await sync.createPassphrase(pass1) } else { try await sync.unlock(pass1) }
                pass1 = ""; pass2 = ""
            } catch {
                passError = error.localizedDescription
            }
            busy = false
        }
    }
}

/// A passphrase field with an eye to show what was typed.
private struct PassphraseField: View {
    let label: String
    @Binding var text: String
    var onSubmit: () -> Void
    @Environment(\.palette) private var palette
    @State private var shown = false
    @FocusState private var focus: Bool?

    var body: some View {
        HStack(spacing: 0) {
            Group {
                if shown { TextField(label, text: $text).focused($focus, equals: true) }
                else { SecureField(label, text: $text).focused($focus, equals: false) }
            }
            // iOS offers to save what is typed in a hidden field, and the passphrase must never be saved.
            // It makes no such offer for a one-time code.
            .textContentType(.oneTimeCode)
            .accessibilityLabel(label)
            .submitLabel(.go)
            .onSubmit(onSubmit)
            .font(.margin(Fonts.ui, 16))
            .foregroundStyle(palette.ink.color)
            .autocorrectionDisabled()
            .textInputAutocapitalization(.never)
            .padding(.leading, 12)
            .frame(height: 48)

            Button {
                let typing = focus != nil
                shown.toggle()
                if typing { focus = shown }
            } label: {
                Image(systemName: shown ? "eye.slash" : "eye")
                    .font(.system(size: 17))
                    .foregroundStyle(palette.ink2.color)
                    .frame(width: 48, height: 48)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(shown ? "Hide passphrase" : "Show passphrase")
        }
        .background(RoundedRectangle(cornerRadius: 11, style: .continuous).fill(palette.hover.color))
        .overlay(
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .strokeBorder(palette.accent.color, lineWidth: 2)
                .padding(-3)
                .opacity(focus == nil ? 0 : 1)
        )
    }
}

/// One small page per entry, ticked once it is here. Eight to a row, smaller where the column is narrow.
private struct EntryTiles: View {
    let total: Int
    let done: Int
    @Environment(\.palette) private var palette

    static let green = Color(uiColor: UIColor(hex: 0x4F6B45))
    private static let most = 64

    var body: some View {
        let n = min(total, Self.most), on = total == 0 ? 0 : n * done / total
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(maximum: 33), spacing: 9), count: 8), alignment: .leading, spacing: 9) {
            ForEach(0..<n, id: \.self) { i in page(i < on) }
        }
        .frame(maxWidth: 8 * 33 + 7 * 9, alignment: .leading)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(done) of \(total) entries")
    }

    private func page(_ ticked: Bool) -> some View {
        RoundedRectangle(cornerRadius: 6, style: .continuous)
            .fill(ticked ? Self.green : palette.raised.color)
            .overlay(RoundedRectangle(cornerRadius: 6, style: .continuous).strokeBorder(ticked ? Self.green : palette.ink.color.opacity(0.22), lineWidth: 1))
            .aspectRatio(33 / 42, contentMode: .fit)
            .overlay {
                if ticked {
                    Image(systemName: "checkmark").font(.system(size: 14, weight: .bold)).foregroundStyle(.white)
                } else {
                    VStack(spacing: 4.5) {
                        ForEach([18, 13.5, 16.5], id: \.self) { w in
                            Capsule().fill(palette.ink.color.opacity(0.24)).frame(width: w, height: 2.25)
                        }
                    }
                }
            }
    }
}
