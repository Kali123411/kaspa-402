// The bet coins /predict made, remembered in this browser, and the coins that only have a bet coin's amount
// (owner, 2026-12-30: the page offered "Cancel" on a 2.98 KAS settle payout and spent it back to the same wallet).
import test from 'node:test';
import assert from 'node:assert/strict';
import { BETCOINS_KEY, CANCEL_FEE, FRESH_MS, load, remember, prune, held, signedForRelay, mayBeBetCoins } from '../lib/predict/betcoins.mjs';

const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
const T = (c) => c.repeat(64);
const coin = (txid, index, amount, extra = {}) => ({ outpoint: { transactionId: txid, index }, utxo: { amount, blockDaaScore: 1, covenantId: null, isCoinbase: false, scriptPublicKey: '00', ...extra } });
const listed = (c) => ({ outpoint: `(${c.outpoint.transactionId}, ${c.outpoint.index})`, entry: { amount: c.utxo.amount }, coin: c });
const ADDR = 'kaspatest:qq';
const usual = 6_000_000, ceiling = 10_000_000;

test('a bet coin the page made is remembered per wallet, with its market and side, and listed while it is there', () => {
  const s = memory();
  const c = coin(T('a'), 0, 206_000_000);
  remember(s, ADDR, c, { market: 'm1', side: 1, stake: 100_000_000, how: 'sweep' }, 1000);
  remember(s, 'kaspatest:other', coin(T('b'), 0, 206_000_000), { market: 'm2', side: 0, stake: 100_000_000, how: 'relay', relayed: 7 }, 1000);
  assert.ok(s.m.has(BETCOINS_KEY));
  const r = load(s, ADDR);
  assert.deepEqual(r, [{ txid: T('a'), index: 0, amount: 206_000_000, market: 'm1', side: 1, stake: 100_000_000, how: 'sweep', madeAt: 1000 }]);
  assert.equal(load(s, 'kaspatest:other')[0].relayed, 7);
  assert.deepEqual(held(r, [listed(c), listed(coin(T('c'), 1, 298_000_000))]).map((x) => x.record.market), ['m1']);
  // the same coin again replaces its record
  remember(s, ADDR, c, { market: 'm1', side: 1, stake: 100_000_000, how: 'relay', relayed: 3 }, 2000);
  assert.equal(load(s, ADDR).length, 1);
  assert.ok(signedForRelay(load(s, ADDR), c));
  assert.ok(!signedForRelay(load(s, ADDR), coin(T('a'), 1, 206_000_000)));
});

test('a record is let go once its coin is spent, but not while a coin just made may not be listed yet', () => {
  const s = memory();
  remember(s, ADDR, coin(T('a'), 0, 206_000_000), { market: 'm', side: 0, stake: 100_000_000, how: 'sweep' }, 0);
  assert.equal(prune(s, ADDR, [], FRESH_MS - 1).length, 1);
  assert.equal(prune(s, ADDR, [], FRESH_MS).length, 0);
  assert.equal(s.getItem(BETCOINS_KEY), '{}');
});

test('coins of a bet coin’s amount the page does not remember are listed apart; payouts, covenant coins and odd amounts are not', () => {
  const settle = T('5');   // the settle that paid this wallet: its txid is in the wallet's paid positions
  const coins = [
    coin(T('1'), 0, 206_000_000),                       // a 1 KAS bet coin made elsewhere, or its record lost: listed
    coin(settle, 2, 298_000_000),                       // 1.98 KAS payout + the Position's 1 KAS: a settle's output, not listed
    coin(T('2'), 0, 297_787_400),                       // the coin the mistaken cancel of 2026-12-30 made: not a bet coin's amount
    coin(T('3'), 0, 206_000_000, { covenantId: T('9') }), // a covenant's coin
    coin(T('4'), 0, 206_000_000, { isCoinbase: true }),
    coin(T('6'), 0, 100_000_000),                       // the Position's 1 KAS given back
    coin(T('7'), 1, 172_367_374_331_265),               // change
  ].map(listed);
  const records = [{ txid: T('8'), index: 0, amount: 206_000_000, market: 'm', side: 0, stake: 1, how: 'sweep', madeAt: 0 }];
  assert.deepEqual(mayBeBetCoins(coins, records, [settle], usual, ceiling).map((c) => c.coin.outpoint.transactionId), [T('1')]);
  // one the page remembers is in its own list, not this one
  const mine = [{ ...records[0], txid: T('1') }];
  assert.deepEqual(mayBeBetCoins(coins, mine, [settle], usual, ceiling), []);
  // with browser data cleared (no record at all), the same coin is still listed
  assert.equal(mayBeBetCoins(coins, [], [settle], usual, ceiling).length, 1);
});

test('a cancel costs what the client module charges for one coin in and one out', () => {
  assert.equal(CANCEL_FEE, 1626 * 100 + 50_000);
  // the cancel of 2026-12-30 on TN10 (e9247d83…7436) spent a 2.98 KAS coin and made one of 2.977874 KAS
  assert.equal(CANCEL_FEE, 298_000_000 - 297_787_400);
});
