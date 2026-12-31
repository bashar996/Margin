// Firebase sync for the desktop app: Google sign-in, passphrase encryption and two-way
// merging of entries. The merge rules live in syncCore.js; the app stays the source of truth
// and works the same offline — sync just reconciles with Firestore whenever it can.
//
// Every write happens in a transaction that first checks the account's check value, so a device
// that still has an old key can never write with it. Transactions also never queue offline:
// what didn't go out is sent from the local entries once the connection is back.
import { initializeApp } from 'firebase/app';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, connectAuthEmulator, GoogleAuthProvider, signInWithCredential, signOut, onAuthStateChanged } from 'firebase/auth';
import { initializeFirestore, connectFirestoreEmulator, memoryLocalCache, doc, collection, getDocFromServer, getDocsFromServer, onSnapshot, runTransaction } from 'firebase/firestore';
import { plan, updatedAt, commitSize, MAX_COMMIT, ITERATIONS, CHECK_TEXT, deriveKeyBytes, importKey, seal, open, verifyKey, randomBytes, toBase64, fromBase64 } from './syncCore.js';

// config/firebase.desktop.json is local only (see config/firebase.desktop.example.json).
const found = import.meta.glob('../config/firebase.desktop.json', { eager: true, import: 'default' });
export const syncConfig = Object.values(found)[0] || null;

// Firestore documents must stay under 1 MB; an entry with a large uploaded cover syncs without it.
const MAX_DATA = 900000;
const RETRY = 30000;
// How long to wait for the server before a passphrase change shows "Waiting for an answer".
const ANSWER = 45000;

// Answers that prove the server turned a commit down. Anything else may mean the answer got lost.
const REFUSED = ['aborted', 'already-exists', 'failed-precondition', 'invalid-argument', 'not-found', 'out-of-range', 'permission-denied', 'resource-exhausted', 'unauthenticated'];
const isOffline = e => !!e && ['unavailable', 'deadline-exceeded', 'auth/network-request-failed'].includes(e.code);
const message = e => isOffline(e) ? 'No connection. Margin tries again when you’re online.' : (e && e.message ? e.message : String(e)).replace(/^Firebase: /, '');

/** The account's passphrase is no longer the one this device's key came from. */
class PassphraseChanged extends Error {}
/** A passphrase change that ended before anything was sent. `reason` picks the wording in Settings. */
class Stopped extends Error { constructor(reason, extra) { super(reason); this.reason = reason; Object.assign(this, extra); } }

const timeout = (promise, ms, onTimeout) => new Promise((res, rej) => {
  const t = setTimeout(() => { if (onTimeout) onTimeout(); rej(Object.assign(new Error('No answer'), { code: 'deadline-exceeded' })); }, ms);
  promise.then(v => { clearTimeout(t); res(v); }, e => { clearTimeout(t); rej(e); });
});

export class Sync {
  /**
   * @param bridge     window.margin (Google sign-in and key storage in the main process)
   * @param getLocal   () => ({ entries, tombstones }) — the app's current data
   * @param apply      (plan) => void — the app applies remote upserts/deletes and keeps overwritten versions
   * @param onChange   (status) => void
   * @param flush      async () => void — saves edits still waiting to be written to disk
   * @param config     the contents of config/firebase.desktop.json
   * @param options    { name, auth, transaction, answer } — used by the tests
   */
  constructor({ bridge, getLocal, apply, onChange, flush = async () => {}, config = syncConfig, options = {} }) {
    Object.assign(this, { bridge, getLocal, apply, onChange, flush, config });
    this.transaction = options.transaction || runTransaction;
    this.answer = options.answer || ANSWER;
    // `change` describes a passphrase change: { step: 'locking' | 'done' | 'failed' | 'waiting', done, total, reason }
    this.status = { state: 'unavailable', email: null, error: null, lastSync: null, unreadable: 0, changedElsewhere: false, change: null };
    this.synced = new Map(); // id -> `updated` the server has
    this.queue = Promise.resolve(); // writes and merges, one after the other
    this.run = 0; // goes up whenever syncing stops, so late answers from before are ignored
    if (!config || !bridge) return;
    this.app = initializeApp(config.firebase, options.name);
    this.auth = initializeAuth(this.app, options.auth || { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
    this.db = initializeFirestore(this.app, { localCache: memoryLocalCache() });
    if (config.emulator) { // made-up data on this computer; see "Trying sync with the emulator" in the README
      connectAuthEmulator(this.auth, 'http://' + config.emulator.auth, { disableWarnings: true });
      const [host, port] = config.emulator.firestore.split(':');
      connectFirestoreEmulator(this.db, host, Number(port));
    }
    this.set({ state: 'signedOut' });
    onAuthStateChanged(this.auth, user => this.onUser(user));
    if (typeof window !== 'undefined') window.addEventListener('online', () => this.wake());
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
      const { idToken, accessToken } = this.config.emulator
        ? { idToken: JSON.stringify({ sub: 'made-up', email: 'you@example.com', email_verified: true }) }
        : await this.bridge.googleSignIn(this.config.googleDesktopClient);
      await signInWithCredential(this.auth, GoogleAuthProvider.credential(idToken, accessToken));
    } catch (e) {
      this.set({ state: 'signedOut', error: message(e) });
    }
  }

  async signOut() {
    // Both keys stay until a passphrase change is settled.
    if (this.changing || this.status.state === 'waiting') return;
    const uid = this.user && this.user.uid;
    this.stop();
    if (uid) await this.bridge.clearSyncKey(uid);
    await signOut(this.auth);
  }

  async onUser(user) {
    this.stop();
    const run = this.run;
    this.user = user; this.key = null; this.synced.clear();
    if (!user) return this.set({ state: 'signedOut', email: null, lastSync: null, unreadable: 0, changedElsewhere: false, change: null });
    this.set({ state: 'syncing', email: user.email, error: null });
    try {
      const pending = await this.bridge.getPendingKey(user.uid);
      if (run !== this.run) return;
      if (pending) {
        this.set({ state: 'waiting', change: { step: 'waiting', total: pending.total } });
        return this.checkAnswer();
      }
      if (this.status.change?.step === 'waiting') this.set({ change: null });
      const ok = await this.loadKey();
      if (run !== this.run) return;
      if (ok) return this.start();
      this.set({ state: this.crypto ? 'locked' : 'needsPassphrase' });
    } catch (e) {
      if (run === this.run) this.fail(e);
    }
  }

  /** Reads the account's check value and this device's key. True when they belong together. */
  async loadKey() {
    const uid = this.user.uid;
    const meta = await getDocFromServer(this.cryptoDoc());
    const crypto = meta.exists() ? meta.data() : null;
    const stored = await this.bridge.getSyncKey(uid);
    const key = stored && crypto ? await importKey(fromBase64(stored)) : null;
    const ok = !!key && await verifyKey(key, crypto.check);
    if (this.user && this.user.uid === uid) { this.crypto = crypto; this.key = ok ? key : null; }
    return ok;
  }

  retry() { return this.status.state === 'waiting' ? this.checkAnswer() : this.onUser(this.user); }

  /** The connection may be back: pick up whatever is unfinished. */
  wake() {
    clearTimeout(this.timer);
    if (!this.user || this.changing) return;
    if (this.status.state === 'waiting') this.checkAnswer();
    else if (this.status.state === 'error') this.onUser(this.user);
    else this.pushLocal();
  }
  wakeLater() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.wake(), RETRY);
    if (this.timer.unref) this.timer.unref();
  }

  fail(e) {
    if (e instanceof PassphraseChanged) return this.lock();
    this.set({ state: 'error', error: message(e) });
    if (isOffline(e)) this.wakeLater();
  }

  /** The passphrase was changed on another device: drop the old key and ask for the new one. */
  async lock() {
    if (!this.user) return;
    const uid = this.user.uid;
    this.stop();
    this.key = null;
    this.set({ state: 'locked', changedElsewhere: true, error: null, change: null });
    await this.bridge.clearSyncKey(uid);
  }

  /** First device on this account: choose the passphrase. */
  async createPassphrase(passphrase) {
    const { raw, key, crypto } = await this.newKey(passphrase);
    const taken = await runTransaction(this.db, async tx => {
      const latest = await tx.get(this.cryptoDoc());
      if (latest.exists()) return latest.data();
      tx.set(this.cryptoDoc(), crypto);
      return null;
    }).catch(e => { throw new Error(message(e)); });
    if (taken && taken.check !== crypto.check) {
      this.crypto = taken;
      this.set({ state: 'locked' });
      throw new Error('A passphrase was just set on another device. Enter that one.');
    }
    await this.bridge.setSyncKey(this.user.uid, toBase64(raw));
    this.crypto = crypto;
    this.key = key;
    await this.start();
  }

  async newKey(passphrase) {
    const salt = randomBytes(16);
    const raw = await deriveKeyBytes(passphrase, salt, ITERATIONS);
    const key = await importKey(raw);
    return { raw, key, crypto: { v: 1, salt: toBase64(salt), iterations: ITERATIONS, check: await seal(key, CHECK_TEXT) } };
  }

  /** Another device already set the passphrase: enter it here. */
  async unlock(passphrase) {
    // It may have changed again since this device last looked.
    const meta = await getDocFromServer(this.cryptoDoc()).catch(e => { throw new Error(message(e)); });
    if (!meta.exists()) { this.crypto = null; return this.set({ state: 'needsPassphrase', changedElsewhere: false }); }
    this.crypto = meta.data();
    const raw = await deriveKeyBytes(passphrase, fromBase64(this.crypto.salt), this.crypto.iterations || ITERATIONS);
    const key = await importKey(raw);
    if (!(await verifyKey(key, this.crypto.check))) throw new Error('That passphrase doesn’t match the one used on your other devices.');
    await this.bridge.setSyncKey(this.user.uid, toBase64(raw));
    this.key = key;
    this.set({ changedElsewhere: false });
    await this.start();
  }

  // ---------- a new passphrase ----------

  /**
   * Locks every entry on the server with a key from a new passphrase. The old passphrase isn't needed:
   * this device holds the old key. The salt, the check value and all entries change in one transaction.
   * Never throws; the outcome is in `status.change`.
   */
  async setPassphrase(passphrase) {
    if (this.changing || !this.user || ['waiting', 'locked', 'needsPassphrase'].includes(this.status.state)) return;
    this.changing = this.paused = true;
    clearTimeout(this.timer);
    this.stop(); // normal syncing pauses; edits are kept here and go out afterwards
    let total = null, sent = false, committed = false, abandoned = false;
    const uid = this.user.uid;
    const show = change => this.set({ change: { total, ...change } });
    show({ step: 'locking', done: 0 });
    try {
      await timeout(this.queue, this.answer);
      await this.flush();
      try { await this.bridge.saveCopy(); } catch { throw new Stopped('copy'); }
      if (!(await timeout(this.loadKey(), this.answer))) throw new PassphraseChanged();
      const oldKey = this.key, oldCheck = this.crypto.check;

      // Everything on the server, read with the current key and locked again with the new one.
      const docs = (await timeout(getDocsFromServer(this.entries()), this.answer)).docs;
      const live = docs.filter(d => !d.data().deleted);
      total = live.length;
      show({ step: 'locking', done: 0 });
      const next = await this.newKey(passphrase);
      const resealed = new Map();
      let unreadable = 0;
      for (const d of live) {
        const data = await this.reseal(d.data().data, oldKey, next.key);
        if (data) resealed.set(d.id, data); else unreadable++;
        if (!unreadable) show({ step: 'locking', done: resealed.size });
      }
      if (unreadable) throw new Stopped('unreadable', { count: unreadable });

      const size = commitSize([
        [this.cryptoDoc().path, next.crypto],
        ...docs.map(d => [d.ref.path, resealed.has(d.id) ? { data: resealed.get(d.id) } : {}]),
      ]);
      if (size > MAX_COMMIT) throw new Stopped('tooBig', { size });

      // From here the new key is on this Mac too, so an answer that gets lost can't lock anyone out.
      try { await this.bridge.setPendingKey(uid, { key: toBase64(next.raw), check: next.crypto.check, oldCheck, total }); } catch { throw new Stopped('key'); }

      await timeout(this.transaction(this.db, async tx => {
        const meta = await tx.get(this.cryptoDoc());
        if (!meta.exists() || meta.data().check !== oldCheck) throw new PassphraseChanged();
        const now = await Promise.all(docs.map(d => tx.get(d.ref)));
        now.forEach((n, i) => {
          const was = docs[i].data(), is = n.data();
          if (!is || is.updated !== was.updated || is.data !== was.data || !!is.deleted !== !!was.deleted) throw new Stopped('edited');
        });
        if (abandoned) throw new Stopped('offline');
        tx.set(this.cryptoDoc(), next.crypto);
        for (const d of live) tx.update(d.ref, { data: resealed.get(d.id) }); // `updated` stays as it was
        sent = true;
      }, { maxAttempts: 1 }), this.answer, () => { abandoned = true; });
      committed = true;

      await this.finishChange(total);
    } catch (e) {
      if (!this.user || this.user.uid !== uid) return; // signed out meanwhile; settled at the next sign-in
      if (committed || (sent && !REFUSED.includes(e.code))) {
        // It went through, or may have. Both keys stay until the server shows which one won.
        this.set({ state: 'waiting', error: null, change: { step: 'waiting', total } });
        this.wakeLater();
        return;
      }
      await this.bridge.clearPendingKey(uid).catch(() => {});
      if (e instanceof PassphraseChanged) return await this.lock();
      const reason = e.reason || (isOffline(e) ? 'offline' : e.code === 'aborted' || e.code === 'failed-precondition' ? 'edited' : 'other');
      show({ step: 'failed', reason, count: e.count, size: e.size });
      if (this.key) this.start(); else this.fail(e);
    } finally {
      this.changing = false;
    }
  }

  /** The same text under another key, checked by reading it back. Null when `from` can't read it. */
  async reseal(data, from, to) {
    let text;
    try { text = await open(from, data); JSON.parse(text); } catch { return null; }
    const out = await seal(to, text);
    if ((await open(to, out)) !== text) throw new Stopped('other');
    return out;
  }

  /** Asks the server which passphrase won after an answer got lost. */
  async checkAnswer() {
    if (this.checking || !this.user) return;
    this.checking = true;
    clearTimeout(this.timer);
    const user = this.user, uid = user.uid;
    const current = () => this.user && this.user.uid === uid;
    this.set({ change: { ...this.status.change, step: 'waiting', checking: true } });
    try {
      const pending = await this.bridge.getPendingKey(uid);
      if (!pending) { this.checking = false; return current() && this.onUser(user); }
      const won = await timeout(runTransaction(this.db, async tx => {
        const meta = await tx.get(this.cryptoDoc());
        const check = meta.exists() ? meta.data().check : null;
        if (check === pending.check) return 'new';
        if (check !== pending.oldCheck) return 'other';
        // Still the old one, but the change could be on its way. Touching the document makes a late
        // arrival fail, because it was conditional on the document being as it was.
        tx.update(this.cryptoDoc(), { settled: toBase64(randomBytes(9)) });
        return 'old';
      }), this.answer);
      if (!current()) return;
      if (won === 'new') await this.finishChange(pending.total);
      else {
        await this.bridge.clearPendingKey(uid);
        if (won === 'other') return await this.lock();
        const stored = await this.bridge.getSyncKey(uid);
        this.key = stored ? await importKey(fromBase64(stored)) : null;
        this.crypto = { check: pending.oldCheck };
        if (!this.key || !(await verifyKey(this.key, pending.oldCheck))) return await this.lock();
        this.set({ state: 'syncing', change: { step: 'failed', reason: 'offline', total: pending.total } });
        await this.start();
      }
    } catch {
      if (current()) { this.set({ state: 'waiting', change: { ...this.status.change, step: 'waiting', checking: false } }); this.wakeLater(); }
    } finally {
      this.checking = false;
    }
  }

  /** The server has the new check value: make sure every entry can be read, then drop the old key. */
  async finishChange(total) {
    const uid = this.user.uid;
    const pending = await this.bridge.getPendingKey(uid);
    const stored = await this.bridge.getSyncKey(uid);
    const newKey = await importKey(fromBase64(pending.key));
    const oldKey = stored ? await importKey(fromBase64(stored)) : null;
    if (oldKey) await this.sweep(oldKey, newKey, pending.check);
    await this.bridge.setSyncKey(uid, pending.key);
    await this.bridge.clearPendingKey(uid);
    this.key = newKey;
    this.crypto = { check: pending.check }; // the salt is read again when it's needed (unlock)
    this.set({ state: 'syncing', error: null, change: { step: 'done', total } });
    await this.start();
  }

  /** Another device may have added an entry with the old key moments before the change: lock those again too. */
  async sweep(oldKey, newKey, check) {
    for (const d of (await getDocsFromServer(this.entries())).docs) {
      const x = d.data();
      if (x.deleted || !x.data || (await open(newKey, x.data).catch(() => null)) !== null) continue;
      const data = await this.reseal(x.data, oldKey, newKey);
      if (!data) continue; // neither key reads it; syncing reports it
      await runTransaction(this.db, async tx => {
        const meta = await tx.get(this.cryptoDoc()), now = await tx.get(d.ref);
        if (!meta.exists() || meta.data().check !== check) throw new PassphraseChanged();
        if (now.exists() && now.data().data === x.data) tx.update(d.ref, { data });
      });
    }
  }

  dismissChange() { if (['done', 'failed'].includes(this.status.change?.step)) this.set({ change: null }); }

  // ---------- syncing ----------

  async start() {
    this.stop();
    this.paused = false;
    const run = this.run;
    this.set({ state: 'syncing', error: null });
    try {
      const snap = await getDocsFromServer(this.entries());
      const remote = await this.decode(snap.docs);
      if (run !== this.run) return;
      await this.enqueue(() => run === this.run && this.reconcile(remote, true));
      if (run !== this.run) return;
      const failed = e => { if (run === this.run) this.fail(e); };
      const unsubEntries = onSnapshot(this.entries(), s => {
        const docs = s.docChanges().filter(c => c.type !== 'removed' && !c.doc.metadata.hasPendingWrites).map(c => c.doc);
        if (docs.length) this.enqueue(async () => {
          if (run !== this.run) return;
          const changed = await this.decode(docs);
          if (run === this.run) await this.reconcile(changed, false);
        }).catch(e => { if (run === this.run) this.problem(e); });
      }, failed);
      const unsubCrypto = onSnapshot(this.cryptoDoc(), s => {
        if (run !== this.run || s.metadata.fromCache) return;
        if (!s.exists()) this.onUser(this.user);
        else if (s.data().check !== this.crypto.check) this.lock();
      }, failed);
      this.unsub = () => { unsubEntries(); unsubCrypto(); };
      this.set({ state: 'ready', lastSync: Date.now(), unreadable: [...remote.values()].filter(r => !r.deleted && !r.entry).length });
    } catch (e) {
      if (run === this.run) this.fail(e);
    }
  }

  stop() {
    this.run++;
    if (this.unsub) { this.unsub(); this.unsub = null; }
  }

  /** Runs `job` after the ones before it. The queue goes on when a job fails. */
  enqueue(job) {
    const p = this.queue.then(job);
    this.queue = p.catch(() => {});
    return p;
  }

  /** Something didn't go out. It is still here, and goes out with the next push. */
  problem(e) {
    if (e instanceof PassphraseChanged) return this.lock();
    this.set({ error: message(e) });
    if (isOffline(e)) this.wakeLater();
  }

  async decode(docs) {
    const out = new Map();
    for (const d of docs) {
      const x = d.data();
      let entry = null;
      if (!x.deleted && x.data) {
        try { entry = JSON.parse(await open(this.key, x.data)); } catch {} // not readable with this key: left alone
      }
      out.set(d.id, { updated: x.updated, deleted: !!x.deleted, entry });
    }
    return out;
  }

  async reconcile(remote, full) {
    const { entries, tombstones } = this.getLocal();
    const p = plan(entries, tombstones, remote, { full });
    for (const [id, r] of remote) this.synced.set(id, r.updated);
    if (p.upserts.length || p.deletes.length || p.drops) this.apply(p);
    await this.write(p.pushEntries, p.pushTombstones);
    this.set({ lastSync: Date.now() });
  }

  /** Pushes entries and deletions changed here since they were last synced. Called after each local save. */
  pushLocal() {
    // Paused while the passphrase changes; the full sync that follows picks up whatever was edited meanwhile.
    if (this.status.state !== 'ready' || !this.key || this.paused) return;
    const run = this.run;
    this.enqueue(async () => {
      if (run !== this.run) return;
      const { entries, tombstones } = this.getLocal();
      const newer = (id, t) => t > (this.synced.get(id) ?? -Infinity);
      const es = entries.filter(e => newer(e.id, updatedAt(e)));
      const ts = Object.entries(tombstones).filter(([id, t]) => newer(id, t)).map(([id, updated]) => ({ id, updated }));
      await this.write(es, ts);
      if (run === this.run) this.set({ lastSync: Date.now(), error: null });
    }).catch(e => { if (run === this.run) this.problem(e); });
  }

  async write(entries, tombstones) {
    if (!entries.length && !tombstones.length) return;
    const key = this.key, check = this.crypto.check;
    const docs = [];
    for (const e of entries) {
      let data = await seal(key, JSON.stringify(e));
      if (data.length > MAX_DATA && e.cover) data = await seal(key, JSON.stringify({ ...e, cover: undefined, coverNotSynced: true }));
      docs.push([doc(this.entries(), e.id), { updated: updatedAt(e), deleted: false, data }]);
    }
    for (const t of tombstones) docs.push([doc(this.entries(), t.id), { updated: t.updated, deleted: true, data: null }]);
    while (docs.length) {
      const part = [docs.shift()];
      let size = commitSize([[part[0][0].path, part[0][1]]]);
      while (docs.length && part.length < 400) {
        size += commitSize([[docs[0][0].path, docs[0][1]]]);
        if (size > MAX_COMMIT) break;
        part.push(docs.shift());
      }
      await runTransaction(this.db, async tx => {
        const meta = await tx.get(this.cryptoDoc());
        if (!meta.exists() || meta.data().check !== check) throw new PassphraseChanged();
        for (const [ref, d] of part) tx.set(ref, d);
      });
      for (const [ref, d] of part) this.synced.set(ref.id, d.updated);
    }
  }
}
