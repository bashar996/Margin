// Firebase sync for the desktop app: Google sign-in, passphrase encryption and two-way
// merging of entries. The merge rules live in syncCore.js; the app stays the source of truth
// and works the same offline — sync just reconciles with Firestore whenever it can.
import { initializeApp } from 'firebase/app';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, GoogleAuthProvider, signInWithCredential, signOut, onAuthStateChanged } from 'firebase/auth';
import { initializeFirestore, memoryLocalCache, doc, collection, getDoc, getDocs, setDoc, onSnapshot, writeBatch } from 'firebase/firestore';
import { plan, updatedAt, ITERATIONS, CHECK_TEXT, deriveKeyBytes, importKey, seal, open, verifyKey, randomBytes, toBase64, fromBase64 } from './syncCore.js';

// config/firebase.desktop.json is local only (see config/firebase.desktop.example.json).
const found = import.meta.glob('../config/firebase.desktop.json', { eager: true, import: 'default' });
export const syncConfig = Object.values(found)[0] || null;

// Firestore documents must stay under 1 MB; an entry with a large uploaded cover syncs without it.
const MAX_DATA = 900000;
const message = e => (e && e.message ? e.message : String(e)).replace(/^Firebase: /, '');

export class Sync {
  /**
   * @param bridge     window.margin (Google sign-in and key storage in the main process)
   * @param getLocal   () => ({ entries, tombstones }) — the app's current data
   * @param apply      (plan) => void — the app applies remote upserts/deletes and keeps overwritten versions
   * @param onChange   (status) => void
   */
  constructor({ bridge, getLocal, apply, onChange }) {
    Object.assign(this, { bridge, getLocal, apply, onChange });
    this.status = { state: 'unavailable', email: null, error: null, lastSync: null };
    this.synced = new Map(); // id -> `updated` the server has
    if (!syncConfig || !bridge) return;
    this.app = initializeApp(syncConfig.firebase);
    this.auth = initializeAuth(this.app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
    this.db = initializeFirestore(this.app, { localCache: memoryLocalCache() });
    this.set({ state: 'signedOut' });
    onAuthStateChanged(this.auth, user => this.onUser(user));
  }

  set(patch) {
    this.status = { ...this.status, ...patch };
    this.onChange(this.status);
  }

  entries() { return collection(this.db, 'users', this.user.uid, 'entries'); }
  cryptoDoc() { return doc(this.db, 'users', this.user.uid, 'meta', 'crypto'); }

  // ---------- account ----------

  async signIn() {
    this.set({ state: 'signingIn', error: null });
    try {
      const { idToken, accessToken } = await this.bridge.googleSignIn(syncConfig.googleDesktopClient);
      await signInWithCredential(this.auth, GoogleAuthProvider.credential(idToken, accessToken));
    } catch (e) {
      this.set({ state: 'signedOut', error: message(e) });
    }
  }

  async signOut() {
    const uid = this.user && this.user.uid;
    this.stop();
    if (uid) await this.bridge.clearSyncKey(uid);
    await signOut(this.auth);
  }

  async onUser(user) {
    this.stop();
    this.user = user; this.key = null; this.synced.clear();
    if (!user) return this.set({ state: 'signedOut', email: null, lastSync: null });
    this.set({ state: 'syncing', email: user.email, error: null });
    try {
      const meta = await getDoc(this.cryptoDoc());
      this.crypto = meta.exists() ? meta.data() : null;
      const stored = await this.bridge.getSyncKey(user.uid);
      if (stored && this.crypto) {
        const key = await importKey(fromBase64(stored));
        if (await verifyKey(key, this.crypto.check)) { this.key = key; return this.start(); }
      }
      this.set({ state: this.crypto ? 'locked' : 'needsPassphrase' });
    } catch (e) {
      this.set({ state: 'error', error: message(e) });
    }
  }

  /** First device on this account: choose the passphrase. */
  async createPassphrase(passphrase) {
    const latest = await getDoc(this.cryptoDoc());
    if (latest.exists()) {
      this.crypto = latest.data();
      this.set({ state: 'locked' });
      throw new Error('A passphrase was just set on another device. Enter that one.');
    }
    const salt = randomBytes(16);
    const raw = await deriveKeyBytes(passphrase, salt, ITERATIONS);
    const key = await importKey(raw);
    this.crypto = { v: 1, salt: toBase64(salt), iterations: ITERATIONS, check: await seal(key, CHECK_TEXT) };
    await setDoc(this.cryptoDoc(), this.crypto);
    await this.bridge.setSyncKey(this.user.uid, toBase64(raw));
    this.key = key;
    await this.start();
  }

  /** Another device already set the passphrase: enter it here. */
  async unlock(passphrase) {
    const raw = await deriveKeyBytes(passphrase, fromBase64(this.crypto.salt), this.crypto.iterations || ITERATIONS);
    const key = await importKey(raw);
    if (!(await verifyKey(key, this.crypto.check))) throw new Error('That passphrase doesn’t match the one used on your other devices.');
    await this.bridge.setSyncKey(this.user.uid, toBase64(raw));
    this.key = key;
    await this.start();
  }

  // ---------- syncing ----------

  async start() {
    this.set({ state: 'syncing', error: null });
    try {
      const snap = await getDocs(this.entries());
      await this.reconcile(await this.decode(snap.docs), true);
      this.unsub = onSnapshot(this.entries(), s => {
        const docs = s.docChanges().filter(c => c.type !== 'removed' && !c.doc.metadata.hasPendingWrites).map(c => c.doc);
        if (docs.length) this.decode(docs).then(r => this.reconcile(r, false)).catch(e => this.set({ error: message(e) }));
      }, e => this.set({ state: 'error', error: message(e) }));
      this.set({ state: 'ready', lastSync: Date.now() });
    } catch (e) {
      this.set({ state: 'error', error: message(e) });
    }
  }

  stop() {
    if (this.unsub) { this.unsub(); this.unsub = null; }
  }

  async decode(docs) {
    const out = new Map();
    for (const d of docs) {
      const x = d.data();
      let entry = null;
      if (!x.deleted && x.data) {
        try { entry = JSON.parse(await open(this.key, x.data)); } catch { continue; } // not readable with this key
      }
      out.set(d.id, { updated: x.updated, deleted: !!x.deleted, entry });
    }
    return out;
  }

  async reconcile(remote, full) {
    const { entries, tombstones } = this.getLocal();
    const p = plan(entries, tombstones, remote, { full });
    for (const [id, r] of remote) this.synced.set(id, r.updated);
    if (p.upserts.length || p.deletes.length) this.apply(p);
    await this.write(p.pushEntries, p.pushTombstones);
    this.set({ lastSync: Date.now() });
  }

  /** Pushes entries and deletions changed here since they were last synced. Called after each local save. */
  pushLocal() {
    if (this.status.state !== 'ready' || !this.key) return;
    const { entries, tombstones } = this.getLocal();
    const newer = (id, t) => t > (this.synced.get(id) ?? -Infinity);
    const es = entries.filter(e => newer(e.id, updatedAt(e)));
    const ts = Object.entries(tombstones).filter(([id, t]) => newer(id, t)).map(([id, updated]) => ({ id, updated }));
    this.write(es, ts).then(() => this.set({ lastSync: Date.now() }), e => this.set({ error: message(e) }));
  }

  async write(entries, tombstones) {
    if (!entries.length && !tombstones.length) return;
    const docs = [];
    for (const e of entries) {
      let data = await seal(this.key, JSON.stringify(e));
      if (data.length > MAX_DATA && e.cover) data = await seal(this.key, JSON.stringify({ ...e, cover: undefined, coverNotSynced: true }));
      docs.push([e.id, { updated: updatedAt(e), deleted: false, data }]);
    }
    for (const t of tombstones) docs.push([t.id, { updated: t.updated, deleted: true, data: null }]);
    for (const [id, d] of docs) this.synced.set(id, d.updated);
    // Writes queue while offline and go out when the connection returns.
    for (let i = 0; i < docs.length; i += 400) {
      const batch = writeBatch(this.db);
      for (const [id, d] of docs.slice(i, i + 400)) batch.set(doc(this.entries(), id), d);
      await batch.commit();
    }
  }
}
