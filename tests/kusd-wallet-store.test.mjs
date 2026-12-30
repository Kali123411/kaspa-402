// The site's one TN10 wallet as stored: a wallet stored before this change still unlocks, and a wallet that is
// replaced is put aside, never deleted (owner, 2026-12-30).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { sealSecret, openSecret } from '../lib/kusd/app/keystore.mjs';
import { WALLET_KEY, RETIRED_KEY, WALLET_FILE, current, retired, retire, setCurrent, restore, readWalletFile, walletFileText } from '../lib/kusd/app/wallet-store.mjs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
};
const SECRET = '01'.repeat(32);
const OTHER = '02'.repeat(32);

test('the keys and file name are the ones the site has always used', () => {
  assert.equal(WALLET_KEY, 'kusd.wallet.v1');
  assert.equal(RETIRED_KEY, 'kusd.wallet.retired.v1');
  assert.equal(WALLET_FILE, 'kusd-wallet-tn10.json');
});

test('a wallet stored the old way (sealSecret, JSON under kusd.wallet.v1) still unlocks', async () => {
  const blob = await sealSecret(SECRET, 'correct horse');
  const s = memory({ 'kusd.wallet.v1': JSON.stringify(blob) });
  assert.deepEqual(current(s), blob);
  assert.equal(await openSecret(current(s), 'correct horse'), SECRET);
  await assert.rejects(openSecret(current(s), 'wrong horse!'), /wrong passphrase/);
  // a file exported by the kUSD app before this change is read the same way, and the export format is unchanged
  assert.deepEqual(readWalletFile(JSON.stringify(blob, null, 2)), blob);
  assert.equal(walletFileText(blob), JSON.stringify(blob, null, 2));
});

test('starting over puts the old wallet aside: its sealed copy stays and still opens', async () => {
  const old = await sealSecret(SECRET, 'correct horse');
  const s = memory({ 'kusd.wallet.v1': JSON.stringify(old) });
  retire(s, Date.UTC(2026, 11, 30, 3, 0));
  assert.equal(current(s), null);
  assert.equal(retired(s).length, 1);
  assert.equal(retired(s)[0].retiredAt, '2026-12-30T03:00:00.000Z');
  assert.equal(await openSecret(retired(s)[0].blob, 'correct horse'), SECRET);
  retire(s);   // nothing current: nothing to do
  assert.equal(retired(s).length, 1);
});

test('a new wallet never overwrites the current one: the old one is put aside first', async () => {
  const old = await sealSecret(SECRET, 'correct horse');
  const fresh = await sealSecret(OTHER, 'battery staple');
  const s = memory({ 'kusd.wallet.v1': JSON.stringify(old) });
  setCurrent(s, fresh);
  assert.deepEqual(current(s), fresh);
  assert.deepEqual(retired(s).map((e) => e.blob), [old]);
  setCurrent(s, fresh);   // the same wallet again: nothing is duplicated
  assert.equal(retired(s).length, 1);
});

test('an earlier wallet can be made current again, and the current one takes its place aside', async () => {
  const a = await sealSecret(SECRET, 'correct horse');
  const b = await sealSecret(OTHER, 'battery staple');
  const s = memory({ 'kusd.wallet.v1': JSON.stringify(a) });
  setCurrent(s, b);
  restore(s, 0);
  assert.deepEqual(current(s), a);
  assert.deepEqual(retired(s).map((e) => e.blob), [b]);
  assert.throws(() => restore(s, 5), /no such earlier wallet/);
});

test('if the old copy cannot be kept, nothing is removed', async () => {
  const old = await sealSecret(SECRET, 'correct horse');
  const s = memory({ 'kusd.wallet.v1': JSON.stringify(old) });
  const full = { ...s, setItem: (k, v) => { if (k === RETIRED_KEY) throw new Error('QuotaExceededError'); s.setItem(k, v); } };
  assert.throws(() => retire(full), /QuotaExceededError/);
  assert.deepEqual(current(s), old);
  assert.throws(() => setCurrent(full, { ...old, ct: 'AAAA' }), /QuotaExceededError/);
  assert.deepEqual(current(s), old);
});

test('a file that is not a sealed wallet is refused in words', () => {
  for (const text of ['', 'not json', '{}', JSON.stringify({ v: 1, ct: 'x' }), JSON.stringify({ v: 2, kdf: 'PBKDF2-SHA256', salt: 'a', iv: 'b', ct: 'c' })]) {
    assert.throws(() => readWalletFile(text), /that file is not a kUSD wallet file/, text);
  }
  assert.throws(() => setCurrent(memory(), { v: 1 }), /not a sealed wallet/);
});

test('no page deletes the stored wallet any more: every replacement goes through the store', () => {
  const root = new URL('../', import.meta.url);
  const walk = (dir) => readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap((e) => {
    if (['node_modules', '.next', '.git', 'tests'].includes(e.name)) return [];
    return e.isDirectory() ? walk(`${dir}${e.name}/`) : [`${dir}${e.name}`];
  });
  const files = [...walk('pages/'), ...walk('components/'), ...walk('lib/')].filter((f) => /\.(js|jsx|mjs)$/.test(f) && !/wasm/.test(f));
  // the store itself lets the current wallet go only in retire(), after the copy is written and read back (tested above)
  assert.ok(files.includes('lib/kusd/app/wallet-store.mjs') && files.includes('pages/predict.js'), 'the walk sees the store and the pages');
  for (const f of files.filter((x) => x !== 'lib/kusd/app/wallet-store.mjs')) {
    const src = read(f);
    assert.doesNotMatch(src, /writeStored\(WALLET_KEY, null\)|removeItem\(WALLET_KEY\)|removeItem\('kusd\.wallet\.v1'\)/, f);
    assert.doesNotMatch(src, /(setItem|writeStored)\((WALLET_KEY|'kusd\.wallet\.v1')/, `${f} writes the wallet past the store`);
  }
  assert.match(read('components/kusd/app/WalletTab.jsx'), /retire\(window\.localStorage\)/);
  assert.match(read('components/kusd/market/AgentConsole.jsx'), /retire\(window\.localStorage\)/);
  assert.match(read('pages/predict.js'), /retire\(window\.localStorage\)/);
});
