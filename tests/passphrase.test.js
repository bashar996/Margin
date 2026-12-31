// A new passphrase, end to end: the real Sync class against the Firebase emulator with this
// repository's firestore.rules and made-up entries. Run with `npm run test:sync`; skipped without the emulator.
import { afterAll, describe, expect, it } from 'vitest';
import { GoogleAuthProvider, inMemoryPersistence, signInWithCredential } from 'firebase/auth';
import { deleteDoc, disableNetwork, doc, getDocFromServer, getDocsFromServer, runTransaction, setDoc, updateDoc } from 'firebase/firestore';
import { deleteApp } from 'firebase/app';
import { Sync } from '../src/sync.js';
import { fromBase64, importKey, open, seal, deriveKeyBytes } from '../src/syncCore.js';
import { seed } from '../src/content.js';

const on = !!process.env.FIRESTORE_EMULATOR_HOST;
const config = {
  firebase: { apiKey: 'made-up', projectId: 'demo-margin', appId: '1:1:web:1' },
  emulator: { auth: process.env.FIREBASE_AUTH_EMULATOR_HOST, firestore: process.env.FIRESTORE_EMULATOR_HOST },
};
const OLD = 'the old words', NEW = 'the brand new words';
const until = async (what, fn, ms = 20000) => {
  const end = Date.now() + ms;
  for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error('Never happened: ' + what); await new Promise(r => setTimeout(r, 25)); }
};
const entry = (id, updated, body = 'Text of ' + id) => ({ id, kind: 'idea', created: 1000, updated, title: id, body });
const lost = () => Object.assign(new Error('answer lost'), { code: 'unavailable' });

const run = 'run' + Date.now() + '-'; // accounts of its own each time, so the emulator can stay up
let n = 0, open_ = [];
/** A computer: its disk (keys, copies) outlives an app that is closed and opened again. */
const machine = (entries = [], tombstones = {}) => ({ keys: {}, pending: {}, copies: 0, log: [], data: { entries, tombstones } });
async function launch(m, sub, options = {}) {
  const bridge = {
    getSyncKey: async u => m.keys[u] ?? null, setSyncKey: async (u, k) => { m.keys[u] = k; }, clearSyncKey: async u => { delete m.keys[u]; },
    getPendingKey: async u => m.pending[u] ?? null, setPendingKey: async (u, p) => { m.pending[u] = p; m.log.push('pending'); }, clearPendingKey: async u => { delete m.pending[u]; },
    saveCopy: async () => { if (m.copyFails) throw new Error('disk full'); m.copies++; m.log.push('copy'); return 'copy'; },
  };
  const steps = [];
  const s = new Sync({
    bridge, config, getLocal: () => m.data,
    apply: p => {
      const by = new Map(m.data.entries.map(e => [e.id, e])), t = { ...m.data.tombstones };
      for (const e of p.upserts) { by.set(e.id, e); delete t[e.id]; }
      for (const d of p.deletes) { by.delete(d.id); t[d.id] = d.updated; }
      for (const id of p.drops || []) by.delete(id);
      m.data = { entries: [...by.values()], tombstones: t };
    },
    onChange: st => { if (st.change) steps.push(st.change.step); },
    options: { name: 'app' + ++n, auth: { persistence: inMemoryPersistence }, ...options },
  });
  open_.push(s);
  s.steps = steps;
  s.quit = async () => { s.stop(); clearTimeout(s.timer); s.onChange = () => {}; open_ = open_.filter(x => x !== s); await deleteApp(s.app); };
  await signInWithCredential(s.auth, GoogleAuthProvider.credential(JSON.stringify({ sub, email: sub + '@example.com', email_verified: true })));
  await until('settled after sign-in', () => !['signedOut', 'syncing'].includes(s.status.state));
  return s;
}
/** A first computer with sync on and the old passphrase. */
async function mac(entries, tombstones, options) {
  const sub = run + ++n, m = machine(entries, tombstones), s = await launch(m, sub, options);
  expect(s.status.state).toBe('needsPassphrase');
  await s.createPassphrase(OLD);
  expect(s.status.state).toBe('ready');
  return { sub, m, s, uid: s.user.uid };
}
const server = async s => ({
  crypto: (await getDocFromServer(s.cryptoDoc())).data(),
  docs: Object.fromEntries((await getDocsFromServer(s.entries())).docs.map(d => [d.id, d.data()])),
});
const readAll = async (state, passphrase) => {
  const key = await importKey(await deriveKeyBytes(passphrase, fromBase64(state.crypto.salt), state.crypto.iterations));
  const out = {};
  for (const [id, d] of Object.entries(state.docs)) if (!d.deleted) out[id] = JSON.parse(await open(key, d.data));
  return out;
};
const same = (a, b) => { const { settled: _a, ...x } = a.crypto, { settled: _b, ...y } = b.crypto; expect(x).toEqual(y); expect(a.docs).toEqual(b.docs); };

afterAll(async () => { for (const s of [...open_]) await s.quit(); });

describe.runIf(on).concurrent('a new passphrase', { timeout: 60000 }, () => {
  it('switches the salt, the check value and every entry, and nothing else', async () => {
    const { m, s, uid } = await mac([entry('a', 10), entry('b', 20), entry('c', 30)], { gone: 15 });
    const before = await server(s), oldKey = m.keys[uid];
    await s.setPassphrase(NEW);
    const after = await server(s);
    expect(s.status.state).toBe('ready');
    expect(s.status.change).toMatchObject({ step: 'done', total: 3 });
    expect(m.log).toEqual(['copy', 'pending']);
    expect(after.crypto.salt).not.toBe(before.crypto.salt);
    expect(after.crypto.check).not.toBe(before.crypto.check);
    expect((await readAll(after, NEW)).b.body).toBe('Text of b');
    await expect(readAll(after, OLD)).rejects.toThrow();
    for (const id of ['a', 'b', 'c']) expect(after.docs[id].updated).toBe(before.docs[id].updated);
    expect(after.docs.gone).toEqual(before.docs.gone);
    expect(m.keys[uid]).not.toBe(oldKey);
    expect(m.pending[uid]).toBeUndefined();
    expect(JSON.stringify([m.keys, m.pending, after])).not.toContain(NEW);
    // Syncing goes on with the new key.
    m.data.entries[0] = entry('a', 99, 'Changed later');
    s.pushLocal();
    await until('the edit is on the server', async () => (await server(s)).docs.a.updated === 99);
    expect((await readAll(await server(s), NEW)).a.body).toBe('Changed later');
  });

  it('sends edits made while it runs, afterwards', async () => {
    let x;
    x = await mac([entry('a', 10)], {}, {
      transaction: async (...t) => { x.m.data.entries = [entry('a', 77, 'Typed meanwhile')]; x.s.pushLocal(); return runTransaction(...t); },
    });
    const { m, s } = x;
    await s.setPassphrase(NEW);
    await until('the edit goes out', async () => (await server(s)).docs.a.updated === 77);
    expect((await readAll(await server(s), NEW)).a.body).toBe('Typed meanwhile');
    expect(m.data.entries[0].body).toBe('Typed meanwhile');
  });

  it('changes nothing when an entry can’t be read', async () => {
    const { m, s, uid } = await mac([entry('a', 10), entry('b', 20)]);
    const stranger = await importKey(new Uint8Array(32).fill(7));
    await setDoc(doc(s.entries(), 'odd'), { updated: 5, deleted: false, data: await seal(stranger, '{}') });
    const before = await server(s), key = m.keys[uid];
    await s.setPassphrase(NEW);
    expect(s.status.change).toMatchObject({ step: 'failed', reason: 'unreadable', count: 1, total: 3 });
    same(await server(s), before);
    expect(m.keys[uid]).toBe(key);
    expect(m.log).toEqual(['copy']);
    await until('syncing resumes', () => s.status.state === 'ready');
  });

  it('changes nothing when the copy can’t be saved', async () => {
    const { m, s } = await mac([entry('a', 10)]);
    const before = await server(s);
    m.copyFails = true;
    await s.setPassphrase(NEW);
    expect(s.status.change).toMatchObject({ step: 'failed', reason: 'copy' });
    same(await server(s), before);
  });

  it('changes nothing offline', async () => {
    const { m, s, uid, sub } = await mac([entry('a', 10)]);
    const key = m.keys[uid], other = await launch(machine(), sub), before = await server(other);
    await disableNetwork(s.db);
    await s.setPassphrase(NEW);
    expect(s.status.change).toMatchObject({ step: 'failed', reason: 'offline' });
    same(await server(other), before);
    expect(m.keys[uid]).toBe(key);
    expect(m.pending[uid]).toBeUndefined();
  });

  it('changes nothing when it is refused, or another device saved in between', async () => {
    let cur;
    for (const [transaction, reason] of [
      [async () => { throw Object.assign(new Error('no'), { code: 'permission-denied' }); }, 'other'],
      [async (db, fn, o) => { await updateDoc(doc(cur.entries(), 'a'), { updated: 11 }); return runTransaction(db, fn, o); }, 'edited'],
    ]) {
      let made = false;
      const x = await mac([entry('a', 10), entry('b', 20)], {}, { transaction: (...a) => { made = true; return transaction(...a); } });
      cur = x.s;
      await x.s.setPassphrase(NEW);
      expect(made).toBe(true);
      expect(x.s.status.change).toMatchObject({ step: 'failed', reason });
      expect(Object.keys(await readAll(await server(x.s), OLD))).toEqual(['a', 'b']);
      expect(x.m.pending[x.uid]).toBeUndefined();
    }
  });

  it('stops calmly when the entries are too big, and manages just under the limit', async () => {
    const big = i => entry('big' + i, 10 + i, 'x'.repeat(640000));
    const { m, s } = await mac(Array.from({ length: 9 }, (_, i) => big(i)));
    await s.setPassphrase(NEW);
    expect(s.status.change).toMatchObject({ step: 'done', total: 9 });
    await until('ready again', () => s.status.state === 'ready');
    m.data.entries = [...m.data.entries, ...[9, 10, 11, 12].map(big)];
    s.pushLocal();
    await s.queue; await new Promise(r => setTimeout(r));
    expect(s.status).toMatchObject({ state: 'ready', error: null });
    await until('all 13 are on the server', async () => Object.keys((await server(s)).docs).length === 13);
    const before = await server(s);
    await s.setPassphrase('and another one');
    expect(s.status.change).toMatchObject({ step: 'failed', reason: 'tooBig', total: 13 });
    expect(s.status.change.size).toBeGreaterThan(9 * 1024 * 1024);
    same(await server(s), before);
  });

  it('keeps both keys when the answer is lost, also after a restart, until the server shows the new one won', async () => {
    const { m, s, uid, sub } = await mac([entry('a', 10), entry('b', 20)], {}, { transaction: async (...x) => { await runTransaction(...x); throw lost(); } });
    const old = m.keys[uid];
    await s.setPassphrase(NEW);
    expect(s.status.state).toBe('waiting');
    expect(s.status.change).toMatchObject({ step: 'waiting', total: 2 });
    expect(m.keys[uid]).toBe(old);
    expect(m.pending[uid].key).not.toBe(old);
    expect(JSON.stringify(m)).not.toContain(NEW);
    m.data.entries[0] = entry('a', 50, 'Written while waiting');
    s.pushLocal(); await s.queue;
    expect((await server(s)).docs.a.updated).toBe(10); // nothing goes out meanwhile
    await s.signOut();
    expect(m.keys[uid]).toBe(old); // signing out can't drop a key either
    await s.quit();

    const again = await launch(m, sub);
    await until('settled', () => again.status.state === 'ready');
    expect(again.status.change).toMatchObject({ step: 'done', total: 2 });
    expect(m.pending[uid]).toBeUndefined();
    expect(m.keys[uid]).not.toBe(old);
    const all = await readAll(await server(again), NEW);
    expect(all.a.body).toBe('Written while waiting');
    expect(all.b.body).toBe('Text of b');
  });

  it('goes back to the old key when the server shows it never arrived', async () => {
    const { m, s, uid } = await mac([entry('a', 10)], {}, {
      // Everything is prepared, then the request never leaves.
      transaction: async (db, fn) => { await runTransaction(db, async tx => { await fn({ get: r => tx.get(r), set() {}, update() {} }); }); throw lost(); },
    });
    const old = m.keys[uid], before = await server(s);
    await s.setPassphrase(NEW);
    expect(s.status.state).toBe('waiting');
    await s.checkAnswer();
    expect(s.status.change).toMatchObject({ step: 'failed', reason: 'offline' });
    expect(s.status.state).toBe('ready');
    expect(m.keys[uid]).toBe(old);
    expect(m.pending[uid]).toBeUndefined();
    same(await server(s), before);
  });

  it('stays waiting while the server can’t be reached', async () => {
    const { m, s, uid } = await mac([entry('a', 10)], {}, { transaction: async (...x) => { await runTransaction(...x); throw lost(); } });
    await s.setPassphrase(NEW);
    const real = s.db; s.db = null; // every request fails
    await s.checkAnswer();
    expect(s.status.state).toBe('waiting');
    expect(m.keys[uid] && m.pending[uid]).toBeTruthy();
    s.db = real;
    await s.checkAnswer();
    expect(s.status.change).toMatchObject({ step: 'done' });
  });

  it('never goes back once the server has it, even when a later step fails', async () => {
    const { m, s, uid } = await mac([entry('a', 10)]);
    const sweep = s.sweep;
    s.sweep = async () => { throw Object.assign(new Error('no'), { code: 'permission-denied' }); };
    await s.setPassphrase(NEW);
    expect(s.status.state).toBe('waiting');
    expect(m.pending[uid]).toBeTruthy();
    s.sweep = sweep;
    await s.checkAnswer();
    expect(s.status.change).toMatchObject({ step: 'done' });
  });

  it('locks again an entry another device added at the last moment with the old key', async () => {
    let x;
    x = await mac([entry('a', 10)], {}, {
      transaction: async (...t) => {
        await setDoc(doc(x.s.entries(), 'late'), { updated: 40, deleted: false, data: await seal(await importKey(fromBase64(x.m.keys[x.uid])), JSON.stringify(entry('late', 40))) });
        return runTransaction(...t);
      },
    });
    await x.s.setPassphrase(NEW);
    expect(x.s.status.change).toMatchObject({ step: 'done' });
    expect((await readAll(await server(x.s), NEW)).late.body).toBe('Text of late');
    await until('it is here too', () => x.m.data.entries.some(e => e.id === 'late'));
  });

  it('locks a device that still has the old key, and never writes with it', async () => {
    const { s, sub } = await mac([entry('a', 10)]);
    const m2 = machine(), other = await launch(m2, sub);
    expect(other.status.state).toBe('locked');
    await other.unlock(OLD);
    expect(m2.data.entries.map(e => e.id)).toEqual(['a']);
    other.unsub(); other.unsub = null; // it hasn't heard about the change yet
    await s.setPassphrase(NEW);
    m2.data.entries = [entry('a', 60, 'Edited with the old key'), entry('fresh', 61)];
    const before = await server(s);
    other.pushLocal();
    await until('it locks', () => other.status.state === 'locked');
    expect(other.status.changedElsewhere).toBe(true);
    expect(m2.keys).toEqual({});
    same(await server(s), before);
    await expect(other.unlock(OLD)).rejects.toThrow('doesn’t match');
    await other.unlock(NEW);
    expect(other.status.state).toBe('ready');
    const all = await readAll(await server(s), NEW);
    expect(all.a.body).toBe('Edited with the old key'); // the edit wasn't lost; it went out with the new key
    expect(all.fresh).toBeTruthy();
  });

  it('locks an open device as soon as the passphrase changes', async () => {
    const { s, sub } = await mac([entry('a', 10)]);
    const other = await launch(machine(), sub);
    await other.unlock(OLD);
    await s.setPassphrase(NEW);
    await until('it locks by itself', () => other.status.state === 'locked');
  });

  it('never lets samples on a fresh install replace or bring back entries', async () => {
    const mine = seed().filter(e => !['s4', 's5'].includes(e.id)).map(e => e.id === 's1' ? { ...e, updated: 500, body: 'My own words' } : e);
    const { s, sub } = await mac(mine, { s4: 600 }); // s5 was deleted before deletion markers existed
    const phone = machine(seed()), p = await launch(phone, sub);
    await p.unlock(OLD);
    await p.queue;
    const ids = phone.data.entries.map(e => e.id).sort();
    expect(ids).toEqual(mine.map(e => e.id).sort());
    expect(phone.data.entries.find(e => e.id === 's1').body).toBe('My own words');
    const state = await server(s);
    expect(state.docs.s4).toMatchObject({ deleted: true, updated: 600 });
    expect(state.docs.s5).toBeUndefined();
    expect((await readAll(state, OLD)).s1.body).toBe('My own words');
  });

  it('allows only the account itself (firestore.rules)', async () => {
    const { s, uid } = await mac([entry('a', 10)]);
    const { s: stranger } = await mac([]);
    const refs = [doc(stranger.db, 'users', uid, 'meta', 'crypto'), doc(stranger.db, 'users', uid, 'entries', 'a')];
    for (const r of refs) {
      await expect(getDocFromServer(r)).rejects.toMatchObject({ code: 'permission-denied' });
      await expect(setDoc(r, { x: 1 })).rejects.toMatchObject({ code: 'permission-denied' });
      await expect(deleteDoc(r)).rejects.toMatchObject({ code: 'permission-denied' });
    }
    expect(Object.keys((await server(s)).docs)).toEqual(['a']);
  });
});
