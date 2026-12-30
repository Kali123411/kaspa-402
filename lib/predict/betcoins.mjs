// The bet coins this page made, per wallet address, in this browser: listed with their market and side, for a sweep
// or a cancel. A coin's amount alone says little: a settle payout can have a bet coin's amount (owner, 2026-12-30:
// the page offered "Cancel" on a 2.98 KAS payout coin, and spent it back to the same wallet). Coins of a bet coin's
// amount that the page has no record of are still listed, apart, as ones that may be an unswept bet coin (a record
// is lost with the browser's data): mayBeBetCoins.
// A record: { txid, index, amount, market, side, stake, how: 'relay' | 'sweep', relayed?: the relay's number, madeAt }.
import { isBetCoin } from './api.mjs';

export const BETCOINS_KEY = 'predict.betcoins.v1';
// What a cancel costs: the client module prices a transaction at 100 sompi a gram plus 0.0005 KAS, and a cancel
// (one coin in, one out) weighs 1626 grams: 0.002126 KAS, as the cancel of 2026-12-30 on TN10 paid.
export const CANCEL_FEE = 212_600;
// a coin just made may not be in the gate's answer yet: its record is kept this long even if the coin is not seen
export const FRESH_MS = 3 * 60 * 1000;

const parse = (text) => { try { return JSON.parse(text); } catch { return null; } };
const all = (storage) => { const v = parse(storage.getItem(BETCOINS_KEY)); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
const keyOf = (txid, index) => `${txid}:${index}`;
const coinKey = (c) => keyOf(c.coin.outpoint.transactionId, c.coin.outpoint.index);

/** the records of `address` */
export function load(storage, address) {
  const list = all(storage)[address];
  return Array.isArray(list) ? list.filter((r) => r && /^[0-9a-f]{64}$/.test(r.txid) && Number.isInteger(r.index)) : [];
}

function save(storage, address, list) {
  const every = all(storage);
  if (list.length) every[address] = list; else delete every[address];
  storage.setItem(BETCOINS_KEY, JSON.stringify(every));
}

/** remember a bet coin this page made (or picked) for `market`; the same coin again replaces its record */
export function remember(storage, address, coin, { market, side, stake, how, relayed }, now = Date.now()) {
  const record = { txid: coin.outpoint.transactionId, index: coin.outpoint.index, amount: coin.utxo.amount, market, side, stake, how, madeAt: now };
  if (Number.isInteger(relayed)) record.relayed = relayed;
  const list = load(storage, address).filter((r) => keyOf(r.txid, r.index) !== keyOf(record.txid, record.index));
  save(storage, address, [...list, record]);
  return record;
}

/** forget the records whose coin is no longer the wallet's (swept, cancelled or spent), once past FRESH_MS */
export function prune(storage, address, coins, now = Date.now()) {
  const have = new Set(coins.map(coinKey));
  const list = load(storage, address);
  const kept = list.filter((r) => have.has(keyOf(r.txid, r.index)) || now - r.madeAt < FRESH_MS);
  if (kept.length !== list.length) save(storage, address, kept);
  return kept;
}

/** the wallet's coins (as the gate lists them) that are bet coins this page made: [{ record, coin }] */
export function held(records, coins) {
  const byKey = new Map(coins.map((c) => [coinKey(c), c]));
  return records.flatMap((r) => (byKey.has(keyOf(r.txid, r.index)) ? [{ record: r, coin: byKey.get(keyOf(r.txid, r.index)) }] : []));
}

/** is this coin (an SDK-shaped {outpoint, utxo}) one the relay may hold a signed bet for? Such a coin is not reused */
export const signedForRelay = (records, coin) => records.some((r) => r.how === 'relay' && r.txid === coin.outpoint.transactionId && r.index === coin.outpoint.index);

/**
 * The wallet's coins that may be an unswept bet coin although this page has no record of them: a plain coin (not a
 * covenant's, not a coinbase) with a bet coin's amount, not one the page remembers, and not made by a settle or
 * refund that paid this wallet (`paidTxids`: the transactions of the wallet's paid positions, from the gate).
 */
export function mayBeBetCoins(coins, records, paidTxids, usual, ceiling) {
  const mine = new Set(records.map((r) => keyOf(r.txid, r.index)));
  const paid = new Set(paidTxids);
  return coins.filter((c) => {
    const { outpoint, utxo } = c.coin;
    return !mine.has(coinKey(c)) && !paid.has(outpoint.transactionId) && utxo.covenantId == null && !utxo.isCoinbase && isBetCoin(utxo.amount, usual, ceiling);
  });
}
