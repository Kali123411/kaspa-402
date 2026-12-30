// The site's one TN10 wallet in this browser, as stored: the passphrase-sealed blob (keystore.mjs) under WALLET_KEY,
// shared by every page that has a browser wallet. A wallet that is replaced is never deleted: its sealed copy moves
// to the list under RETIRED_KEY, from where it can be exported or made current again (owner, 2026-12-30).
// `storage` is window.localStorage or anything with getItem/setItem/removeItem; a write that fails throws, and
// nothing is removed before the copy that keeps it has been written.
export const WALLET_KEY = 'kusd.wallet.v1';
export const RETIRED_KEY = 'kusd.wallet.retired.v1';
export const WALLET_FILE = 'kusd-wallet-tn10.json';

/** a sealed wallet blob of the keystore's format (the ciphertext is checked when it is opened) */
export const isSealed = (blob) => blob?.v === 1 && blob.kdf === 'PBKDF2-SHA256' && typeof blob.ct === 'string' && blob.ct.length > 0
  && typeof blob.salt === 'string' && typeof blob.iv === 'string';

const parse = (text) => { try { return JSON.parse(text); } catch { return null; } };

/** the current sealed wallet, or null */
export function current(storage) {
  const blob = parse(storage.getItem(WALLET_KEY));
  return isSealed(blob) ? blob : null;
}

/** the wallets put aside, oldest first: [{ blob, retiredAt }] */
export function retired(storage) {
  const list = parse(storage.getItem(RETIRED_KEY));
  return Array.isArray(list) ? list.filter((e) => isSealed(e?.blob)) : [];
}

const same = (a, b) => a.ct === b.ct && a.iv === b.iv;

function keepAside(storage, blob, now) {
  const list = retired(storage);
  if (!list.some((e) => same(e.blob, blob))) list.push({ blob, retiredAt: new Date(now).toISOString() });
  storage.setItem(RETIRED_KEY, JSON.stringify(list));
  // read back: the copy must be there before the current wallet is let go
  if (!retired(storage).some((e) => same(e.blob, blob))) throw new Error('the old wallet could not be kept in this browser; nothing was changed');
}

/** Put the current wallet aside: its sealed copy is kept, and no wallet is current. */
export function retire(storage, now = Date.now()) {
  const blob = current(storage);
  if (!blob) return;
  keepAside(storage, blob, now);
  storage.removeItem(WALLET_KEY);
}

/** Make `blob` the current wallet. A different current wallet is put aside first, never overwritten. */
export function setCurrent(storage, blob, now = Date.now()) {
  if (!isSealed(blob)) throw new Error('that is not a sealed wallet');
  const old = current(storage);
  if (old && !same(old, blob)) keepAside(storage, old, now);
  storage.setItem(WALLET_KEY, JSON.stringify(blob));
}

/** Make the wallet put aside at `index` current again; the current one, if any, is put aside in its place. */
export function restore(storage, index, now = Date.now()) {
  const list = retired(storage);
  const entry = list[index];
  if (!entry) throw new Error('no such earlier wallet');
  setCurrent(storage, entry.blob, now);
  const rest = retired(storage).filter((e) => !same(e.blob, entry.blob));
  storage.setItem(RETIRED_KEY, JSON.stringify(rest));
}

/** the text of a wallet file: the sealed blob as the kUSD app has always exported it */
export const walletFileText = (blob) => JSON.stringify(blob, null, 2);

/** a wallet file's sealed blob, or an error in words */
export function readWalletFile(text) {
  const blob = parse(text);
  if (!isSealed(blob)) throw new Error('that file is not a kUSD wallet file');
  return blob;
}

/** hand the browser a wallet file to save */
export function downloadWalletFile(blob, doc = globalThis.document) {
  const url = URL.createObjectURL(new Blob([walletFileText(blob)], { type: 'application/json' }));
  const a = Object.assign(doc.createElement('a'), { href: url, download: WALLET_FILE });
  a.click();
  URL.revokeObjectURL(url);
}
