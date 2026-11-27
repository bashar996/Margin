import CommonCrypto
import CryptoKit
import Foundation
import Security

/// Same format as the desktop app (src/syncCore.js): PBKDF2-HMAC-SHA256 → 32-byte key,
/// AES-256-GCM, stored as base64(nonce[12] || ciphertext || tag[16]).
enum SyncCrypto {
    static let iterations = 310_000
    static let checkText = "margin-sync-v1"

    enum Failure: LocalizedError {
        case keyDerivation, badData
        var errorDescription: String? { self == .keyDerivation ? "Couldn’t derive the encryption key." : "This data couldn’t be read." }
    }

    static func deriveKey(_ passphrase: String, salt: Data, iterations: Int = iterations) throws -> Data {
        let password = Array(passphrase.precomposedStringWithCanonicalMapping.utf8).map { CChar(bitPattern: $0) }
        var out = [UInt8](repeating: 0, count: 32)
        let status = salt.withUnsafeBytes { (s: UnsafeRawBufferPointer) -> Int32 in
            CCKeyDerivationPBKDF(
                CCPBKDFAlgorithm(kCCPBKDF2), password, password.count,
                s.bindMemory(to: UInt8.self).baseAddress, salt.count,
                CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256), UInt32(iterations),
                &out, out.count)
        }
        guard status == Int32(kCCSuccess) else { throw Failure.keyDerivation }
        return Data(out)
    }

    static func seal(_ text: String, key: SymmetricKey, nonce: Data? = nil) throws -> String {
        let n = try nonce.map { try AES.GCM.Nonce(data: $0) } ?? AES.GCM.Nonce()
        let box = try AES.GCM.seal(Data(text.utf8), using: key, nonce: n)
        guard let combined = box.combined else { throw Failure.badData }
        return combined.base64EncodedString()
    }

    static func open(_ blob: String, key: SymmetricKey) throws -> String {
        guard let data = Data(base64Encoded: blob) else { throw Failure.badData }
        let plain = try AES.GCM.open(AES.GCM.SealedBox(combined: data), using: key)
        return String(decoding: plain, as: UTF8.self)
    }

    /// True when `key` decrypts the account's check value, i.e. the passphrase was right.
    static func verify(_ key: SymmetricKey, check: String) -> Bool {
        (try? open(check, key: key)) == checkText
    }

    static func randomBytes(_ n: Int) -> Data {
        var b = [UInt8](repeating: 0, count: n)
        _ = SecRandomCopyBytes(kSecRandomDefault, n, &b)
        return Data(b)
    }
}

/// The derived key, per account, in the iOS Keychain.
enum Keychain {
    private static let service = "app.margin.sync"

    private static func query(_ account: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account]
    }

    static func set(_ data: Data, account: String) {
        delete(account)
        var q = query(account)
        q[kSecValueData as String] = data
        q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(q as CFDictionary, nil)
    }

    static func get(_ account: String) -> Data? {
        var q = query(account)
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &item) == errSecSuccess else { return nil }
        return item as? Data
    }

    static func delete(_ account: String) {
        SecItemDelete(query(account) as CFDictionary)
    }
}
