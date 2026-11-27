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
        let ink = Color(uiColor: palette.ink), ink3 = Color(uiColor: palette.ink3), accent = Color(uiColor: palette.accent)
        VStack(alignment: .leading, spacing: 12) {
            Text("SYNC").font(.margin(Fonts.ui, 11)).tracking(0.9).foregroundStyle(ink3)

            switch sync.state {
            case .unavailable:
                note("Sync isn’t set up in this build yet (see “Sync” in ios/README.md).")

            case .signedOut, .signingIn:
                note("Keep your entries in step on your iPhone and Mac. They’re encrypted with a passphrase before they leave this device.")
                Button { Task { await sync.signIn() } } label: {
                    primaryLabel(sync.state == .signingIn ? "Signing in…" : "Sign in with Google")
                }
                .disabled(sync.state == .signingIn)
                if let e = sync.error { Text(e).font(.margin(Fonts.ui, 12.5)).foregroundStyle(accent) }

            case .needsPassphrase, .locked:
                let isNew = sync.state == .needsPassphrase
                Text("Signed in as \(sync.email ?? "")").font(.margin(Fonts.ui, 15, weight: .medium)).foregroundStyle(ink)
                note(isNew
                     ? "Choose a sync passphrase. You’ll enter it once on each device. If you forget it, the synced copy can’t be read — your entries on this iPhone stay safe."
                     : "Enter the sync passphrase you chose on your other device.")
                SecureField("Passphrase", text: $pass1).textContentType(isNew ? .newPassword : .password).modifier(FieldStyle(palette: palette))
                if isNew { SecureField("Repeat passphrase", text: $pass2).textContentType(.newPassword).modifier(FieldStyle(palette: palette)) }
                if let passError { Text(passError).font(.margin(Fonts.ui, 12.5)).foregroundStyle(accent) }
                HStack(spacing: 18) {
                    Button { submit(isNew) } label: { primaryLabel(busy ? "One moment…" : isNew ? "Turn on sync" : "Unlock") }
                        .disabled(busy)
                    signOutButton
                }

            case .syncing:
                note("Syncing with \(sync.email ?? "your account")…")

            case .ready:
                HStack(alignment: .center) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text("Syncing as \(sync.email ?? "")").font(.margin(Fonts.ui, 15, weight: .medium)).foregroundStyle(ink)
                        Text(sync.error ?? sync.lastSync.map { "Up to date · " + $0.formatted(date: .omitted, time: .shortened) } ?? "")
                            .font(.margin(Fonts.ui, 12.5)).foregroundStyle(sync.error == nil ? ink3 : accent)
                    }
                    Spacer()
                    signOutButton
                }

            case .failed:
                Text(sync.error ?? "Sync stopped.").font(.margin(Fonts.ui, 12.5)).foregroundStyle(accent)
                HStack(spacing: 18) {
                    Button { Task { await sync.retry() } } label: { primaryLabel("Try again") }
                    signOutButton
                }
            }
        }
    }

    private func note(_ s: String) -> some View {
        Text(s).font(.margin(Fonts.ui, 13)).foregroundStyle(Color(uiColor: palette.ink3)).fixedSize(horizontal: false, vertical: true)
    }

    private func primaryLabel(_ s: String) -> some View {
        Text(s)
            .font(.margin(Fonts.ui, 14, weight: .medium))
            .foregroundStyle(Color(uiColor: palette.paper))
            .padding(.horizontal, 16)
            .frame(height: 38)
            .background(RoundedRectangle(cornerRadius: 9).fill(Color(uiColor: palette.ink)))
    }

    private var signOutButton: some View {
        Button("Sign out") { sync.signOut() }
            .font(.margin(Fonts.ui, 13.5))
            .foregroundStyle(Color(uiColor: palette.ink3))
    }

    private func submit(_ isNew: Bool) {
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

private struct FieldStyle: ViewModifier {
    let palette: Palette
    func body(content: Content) -> some View {
        content
            .font(.margin(Fonts.ui, 15))
            .padding(.horizontal, 12)
            .frame(height: 42)
            .background(RoundedRectangle(cornerRadius: 9).fill(Color(uiColor: palette.hover)))
            .autocorrectionDisabled()
            .textInputAutocapitalization(.never)
    }
}
