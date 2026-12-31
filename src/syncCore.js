// Pure sync logic shared by the desktop app and its tests. The iPhone app implements
// the same rules (ios/Margin/Core/SyncPlan.swift, ios/Margin/Sync/SyncCrypto.swift).
//
// Firestore layout:  users/{uid}/meta/crypto      { v, salt, iterations, check }
//                    users/{uid}/entries/{id}     { updated, deleted, data }
// `data` is the entry as JSON, encrypted: base64(nonce[12] || ciphertext || tag[16]), AES-256-GCM.
// The key is PBKDF2-HMAC-SHA256(passphrase, salt, iterations) — 32 bytes.

export const ITERATIONS = 310000;
export const CHECK_TEXT = 'margin-sync-v1';

/** When an entry last changed. Entries written before sync existed fall back to `created`. */
export const updatedAt = e => e.updated ?? e.created ?? 0;

/** An untouched sample entry. Samples carry time 0, so anything a person did to one is always newer. */
export const isSample = e => e.updated === 0;

const contentOf = e => JSON.stringify([e.title, e.body, e.kind, e.horizon, e.icon, e.cover, !!e.pinned, !!e.archived]);

/**
 * Decides what to do with each entry given the local entries, local deletion markers and remote docs.
 * `remote` maps id -> { updated, deleted, entry } (entry already decrypted, absent for deletions).
 * With `full`, local entries and markers missing from `remote` are pushed too (first sync after sign-in);
 * otherwise only the ids in `remote` are considered (live updates).
 * The most recent change wins; a local version that loses is returned in `overwritten`
 * so it can be kept in version history.
 * A remote doc this key can't read has no `entry`: it is left alone unless the local version is newer.
 * An untouched sample the account doesn't have is listed in `drops` (removed here, no marker) and not
 * pushed: it may have been deleted elsewhere before deletion markers existed.
 */
export function plan(localEntries, tombstones, remote, { full = false } = {}) {
  const local = new Map(localEntries.map(e => [e.id, e]));
  const ids = new Set(remote.keys());
  if (full) { for (const id of local.keys()) ids.add(id); for (const id of Object.keys(tombstones)) ids.add(id); }
  const out = { upserts: [], deletes: [], pushEntries: [], pushTombstones: [], overwritten: [] };
  const drops = [];
  for (const id of ids) {
    const L = local.get(id), T = tombstones[id], R = remote.get(id);
    const localTime = L ? updatedAt(L) : T ?? -Infinity;
    if (!R) {
      if (L && isSample(L) && remote.size) drops.push(id);
      else if (L) out.pushEntries.push(L);
      else if (T != null) out.pushTombstones.push({ id, updated: T });
      continue;
    }
    if (R.updated > localTime) {
      if (R.deleted) { if (L) out.deletes.push({ id, updated: R.updated }); }
      else if (R.entry) {
        out.upserts.push(R.entry);
        if (L && contentOf(L) !== contentOf(R.entry)) out.overwritten.push(L);
      }
    } else if (R.updated < localTime) {
      if (L) out.pushEntries.push(L);
      else if (T != null && !R.deleted) out.pushTombstones.push({ id, updated: T });
    }
  }
  if (drops.length) out.drops = drops;
  return out;
}

// ---------- size of a commit ----------

// Google's pages disagree: 10 MiB per transaction (Transactions guide) and 18 MiB per request
// (Quotas page), both read on 31 December 2026. This stays under the lower one, with room to spare.
export const MAX_COMMIT = 9 * 1024 * 1024;

/**
 * Bytes a commit takes on the wire, rounded up. `docs` are [path, fields] pairs. Each document also
 * counts for its name, precondition and index entries (an indexed string counts at most 1500 bytes, twice).
 */
export function commitSize(docs) {
  let n = 0;
  for (const [path, fields] of docs) n += enc.encode(JSON.stringify(fields)).length + 3 * path.length + 4096;
  return n;
}

// ---------- encryption (WebCrypto: works in the Electron renderer and in Node) ----------

const enc = new TextEncoder(), dec = new TextDecoder();

export function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromBase64(b64) {
  const s = atob(b64), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export const randomBytes = n => crypto.getRandomValues(new Uint8Array(n));

/** Raw 32-byte key from a passphrase. */
export async function deriveKeyBytes(passphrase, salt, iterations = ITERATIONS) {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, 256);
  return new Uint8Array(bits);
}

export const importKey = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

export async function seal(key, text, nonce = randomBytes(12)) {
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, enc.encode(text)));
  const out = new Uint8Array(12 + ct.length);
  out.set(nonce, 0); out.set(ct, 12);
  return toBase64(out);
}

export async function open(key, blob) {
  const b = fromBase64(blob);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, key, b.subarray(12));
  return dec.decode(pt);
}

/** True when `key` decrypts the account's check value, i.e. the passphrase was right. */
export async function verifyKey(key, check) {
  try { return (await open(key, check)) === CHECK_TEXT; } catch { return false; }
}
