import { describe, expect, it } from 'vitest';
import { plan, isSample, commitSize, MAX_COMMIT, updatedAt, deriveKeyBytes, importKey, seal, open, verifyKey, randomBytes, CHECK_TEXT } from '../src/syncCore.js';
import { seed, settleSamples } from '../src/content.js';

const e = (id, updated, extra = {}) => ({ id, kind: 'idea', created: 1, title: id, body: '', updated, ...extra });
const doc = (updated, entry, deleted = false) => ({ updated, deleted, entry });

describe('plan', () => {
  it('takes newer remote versions and keeps the overwritten local one', () => {
    const local = [e('a', 10, { body: 'mine' })];
    const p = plan(local, {}, new Map([['a', doc(20, e('a', 20, { body: 'theirs' }))]]));
    expect(p.upserts.map(x => x.body)).toEqual(['theirs']);
    expect(p.overwritten.map(x => x.body)).toEqual(['mine']);
    expect(p.pushEntries).toEqual([]);
  });

  it('does not keep a history copy when only the timestamp differs', () => {
    const p = plan([e('a', 10)], {}, new Map([['a', doc(20, e('a', 20))]]));
    expect(p.upserts).toHaveLength(1);
    expect(p.overwritten).toEqual([]);
  });

  it('pushes newer local versions and ignores equal ones', () => {
    const local = [e('a', 30), e('b', 5)];
    const p = plan(local, {}, new Map([['a', doc(20, e('a', 20))], ['b', doc(5, e('b', 5))]]));
    expect(p.pushEntries.map(x => x.id)).toEqual(['a']);
    expect(p.upserts).toEqual([]);
  });

  it('applies newer remote deletions and ignores older ones', () => {
    expect(plan([e('a', 10)], {}, new Map([['a', doc(20, null, true)]])).deletes).toEqual([{ id: 'a', updated: 20 }]);
    const older = plan([e('a', 30)], {}, new Map([['a', doc(20, null, true)]]));
    expect(older.deletes).toEqual([]);
    expect(older.pushEntries.map(x => x.id)).toEqual(['a']);
  });

  it('does not bring back an entry deleted here after the remote edit', () => {
    const p = plan([], { a: 50 }, new Map([['a', doc(40, e('a', 40))]]));
    expect(p.upserts).toEqual([]);
    expect(p.pushTombstones).toEqual([{ id: 'a', updated: 50 }]);
  });

  it('restores an entry edited elsewhere after it was deleted here', () => {
    const p = plan([], { a: 50 }, new Map([['a', doc(60, e('a', 60))]]));
    expect(p.upserts.map(x => x.id)).toEqual(['a']);
  });

  it('pushes local-only entries and markers only on a full sync', () => {
    const local = [e('a', 10)], tombs = { gone: 7 };
    expect(plan(local, tombs, new Map())).toEqual({ upserts: [], deletes: [], pushEntries: [], pushTombstones: [], overwritten: [] });
    const full = plan(local, tombs, new Map(), { full: true });
    expect(full.pushEntries.map(x => x.id)).toEqual(['a']);
    expect(full.pushTombstones).toEqual([{ id: 'gone', updated: 7 }]);
  });

  it('treats entries without `updated` as last changed when created', () => {
    expect(updatedAt({ created: 5 })).toBe(5);
    const p = plan([{ id: 'a', created: 5, title: '', body: '' }], {}, new Map([['a', doc(4, e('a', 4))]]));
    expect(p.pushEntries).toHaveLength(1);
  });
});

describe('encryption', () => {
  it('round-trips and rejects the wrong key', async () => {
    const salt = randomBytes(16);
    const key = await importKey(await deriveKeyBytes('hunter2', salt, 1000));
    const blob = await seal(key, 'Café ☾ — entry');
    expect(await open(key, blob)).toBe('Café ☾ — entry');
    const wrong = await importKey(await deriveKeyBytes('hunter3', salt, 1000));
    await expect(open(wrong, blob)).rejects.toThrow();
    expect(await verifyKey(key, await seal(key, CHECK_TEXT))).toBe(true);
    expect(await verifyKey(wrong, await seal(key, CHECK_TEXT))).toBe(false);
  });

  // The iPhone app's tests check this exact vector, so both apps must produce the same bytes.
  it('matches the shared cross-platform test vector', async () => {
    const salt = new Uint8Array(16).map((_, i) => i + 1), nonce = new Uint8Array(12).map((_, i) => 0xa0 + i);
    const raw = await deriveKeyBytes('correct horse battery', salt);
    expect(Buffer.from(raw).toString('hex')).toBe('2e7cecab317547072441ba3a11f656e8e5d5c659ae2b1c27bef4dc3c8d2374dc');
    const blob = await seal(await importKey(raw), '{"id":"e1","title":"Café ☾"}', nonce);
    expect(blob).toBe('oKGio6Slpqeoqaqr/POsLXRifzIimyeZtV+xQtGNyWBPRKuIrwzv53LUFZg7blEZlN0/e9G3xRxlBF0=');
  });
});

describe('sample entries', () => {
  const samples = seed();
  const at = (e, updated) => ({ ...e, updated });
  it('come with an updated time of 0', () => {
    expect(samples.every(e => e.updated === 0 && isSample(e))).toBe(true);
  });
  it('never replace or bring back entries on an account that has any', () => {
    const remote = new Map(samples.filter(e => e.id !== 's3').map(e => [e.id, { updated: 0, deleted: false, entry: e }]));
    remote.set('s1', { updated: 500, deleted: false, entry: at({ ...samples[0], body: 'My own words' }, 500) });
    remote.set('s2', { updated: 600, deleted: true, entry: null });
    const p = plan(samples, {}, remote, { full: true });
    expect(p.upserts.map(e => e.body)).toEqual(['My own words']);
    expect(p.deletes).toEqual([{ id: 's2', updated: 600 }]);
    expect(p.drops).toEqual(['s3']);
    expect(p.pushEntries).toEqual([]);
  });
  it('are synced like anything else on a new account, and once edited', () => {
    expect(plan(samples, {}, new Map(), { full: true }).pushEntries).toHaveLength(samples.length);
    const edited = at(samples[2], 700), other = { updated: 1, deleted: false, entry: { id: 'x' } };
    expect(plan([edited], {}, new Map([['x', other]]), { full: true }).pushEntries).toEqual([edited]);
  });
  it('from an older version get time 0 only while they are as they came', () => {
    const old = samples.map(({ updated, ...e }) => e);
    old[1] = { ...old[1], body: old[1].body + ' More.' };
    old[2] = { ...old[2], updated: 700 };
    const out = settleSamples(old);
    expect(out[0].updated).toBe(0);
    expect(out[1].updated).toBeUndefined();
    expect(out[2].updated).toBe(700);
  });
});

describe('commitSize', () => {
  it('is never under what the documents take', () => {
    const doc = ['users/u/entries/é', { updated: 1, deleted: false, data: 'x'.repeat(5000) }];
    expect(commitSize([doc])).toBeGreaterThan(5000);
    expect(commitSize([doc, doc])).toBe(2 * commitSize([doc]));
    expect(MAX_COMMIT).toBeLessThan(10 * 1024 * 1024);
  });
});
