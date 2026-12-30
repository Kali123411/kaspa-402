// /predict's pure helpers: what a market's state is called on the page, and what a stake may be.
import test from 'node:test';
import assert from 'node:assert/strict';
import { phase, parseStake, question, fromNow, shown, congestion, betAllowance, isBetCoin, KAS, gate, reason } from '../lib/predict/api.mjs';

const market = (over) => ({ status: 0, betting_ends_daa: 10_000, start_daa: 10_100, end_daa: 16_100, decided_daa: null, refundable: false, threshold_micro_usd: 26_600, ...over });

test('a market takes bets only until the relay stops, 300 DAA before betting ends', () => {
  assert.deepEqual([phase(market(), 9_000).key, phase(market(), 9_700).key], ['open', 'open']);
  assert.equal(phase(market(), 9_701).key, 'closing');
  assert.equal(phase(market(), 9_701).bets, false);
  assert.equal(phase(market(), 10_001).text, 'betting ended; the window is running');
  assert.equal(phase(market(), 16_200).text, 'betting ended; awaiting the price');
});
test('resolved, refunded and paid are said only 100 DAA deep', () => {
  const m = market({ status: 1, decided_daa: 20_000 });
  assert.equal(phase(m, 20_050).text, 'resolving · awaiting confirmation (expected: above)');
  assert.equal(phase(m, 20_099).key, 'confirming');
  assert.equal(phase(m, 20_100).text, 'resolved: above');
  assert.equal(phase(market({ status: 2, decided_daa: 20_000 }), 20_100).text, 'resolved: below');
  assert.equal(phase(market({ status: 3, decided_daa: 20_000 }), 20_050).text, 'refunding · awaiting confirmation (expected: refund)');
  assert.equal(phase(market({ status: 3, decided_daa: 20_000 }), 20_200).text, 'refunded');
  // a reorg that removes the resolve brings the market back as open: the page shows that state again
  assert.equal(phase(market({ status: 0 }), 20_050).key, 'closed');
});
test('the refund button comes from the page\u2019s own reading of the deadline, not from the gate\u2019s flag', () => {
  const own = (state) => market({ cell: { state } });
  assert.equal(phase(own({ status: 0, refund_after: 50_000 }), 49_999).key, 'closed');
  assert.equal(phase(own({ status: 0, refund_after: 50_000 }), 50_000).key, 'refundable');
  // the gate says refundable, the market's own state does not: no button
  assert.equal(phase({ ...own({ status: 0, refund_after: 50_000 }), refundable: true }, 20_000).key, 'closed');
  // the gate says nothing, the market's own state says the deadline has passed: the button is there
  assert.equal(phase({ ...own({ status: 0, refund_after: 50_000 }), refundable: false }, 60_000).key, 'refundable');
  assert.equal(phase(market({ refundable: true }), 60_000).key, 'closed', 'without a checked state there is nothing to read');
});
test('a stake is 1 to 10 KAS in steps of 0.001, inside the cap', () => {
  assert.equal(parseStake('1').sompi, KAS);
  assert.equal(parseStake('2.125').sompi, 212_500_000);
  for (const bad of ['0.5', '11', '1.0001', 'abc', '', '-1', '1e3']) assert.ok(parseStake(bad).error, bad);
  assert.match(parseStake('5', 4 * KAS).error, /cap has no room/);
});
test('wording', () => {
  assert.equal(question(market()), 'KAS/USD at or above $0.0266 over the ten minutes from DAA 10100');
  assert.equal(fromNow(10_600, 10_000), 'in 60 s');
  assert.equal(fromNow(46_000, 10_000), 'in 60 min');
  assert.equal(fromNow(9_500, 10_000), '50 s ago');
});
test('the bet allowance follows the keeper’s figure up to the contract’s ceiling, and never goes under the usual one', () => {
  const at = (least) => ({ keeper: { fees: { relay_min_allowance: least } } });
  const [usual, ceiling] = [6_000_000, 10_000_000];
  // a quiet network, a gate that says nothing, an older keeper: the usual allowance
  for (const status of [at(5_850_000), at(6_000_000), undefined, {}, { keeper: {} }, at(null), at('7000000')]) assert.equal(betAllowance(status, usual, ceiling), usual);
  // 110 sompi per gram: a sweep costs 0.0643 KAS; the coin carries 0.065
  assert.equal(betAllowance(at(6_430_000), usual, ceiling), 6_500_000);
  assert.equal(betAllowance(at(6_500_000), usual, ceiling), 6_500_000);
  assert.equal(betAllowance(at(6_500_001), usual, ceiling), 6_600_000);
  // 171 per gram is the last the ceiling pays; above it the allowance stays at the ceiling and the relay is off
  assert.equal(betAllowance(at(9_968_000), usual, ceiling), 10_000_000);
  assert.equal(betAllowance(at(134_030_000), usual, ceiling), 10_000_000);
  assert.deepEqual(congestion({ keeper: { fees: { floor: 100, estimate: { priority: 2310 }, relay_min_allowance: 134_030_000 } } }, betAllowance(at(134_030_000), usual, ceiling)).relayOff, { allowance: 10_000_000, cost: 134_030_000 });
  assert.equal(congestion({ keeper: { fees: { floor: 100, estimate: { priority: 110 }, relay_min_allowance: 6_430_000 } } }, betAllowance(at(6_430_000), usual, ceiling)).relayOff, null);
  // a client module that names no ceiling (an older one) keeps the usual allowance
  assert.equal(betAllowance(at(6_430_000), usual, undefined), usual);
  // what counts as a bet coin in the wallet: a stake of 1 to 10 KAS in 0.001 steps, 1 KAS, and an allowance in the range
  assert.ok(isBetCoin(206_000_000, usual, ceiling) && isBetCoin(210_000_000, usual, ceiling) && isBetCoin(1_110_000_000, usual, ceiling));
  assert.ok(!isBetCoin(205_900_000, usual, ceiling) && !isBetCoin(1_110_100_000, usual, ceiling) && !isBetCoin(206_050_000, usual, ceiling));
});
test('markets that fail the local check are not shown', () => {
  const list = [{ id: 'a' }, { id: 'b' }];
  assert.deepEqual(shown(list, (m) => (m.id === 'b' ? ['its fee terms are not the pinned factory’s'] : [])), [{ id: 'a' }]);
});
test('a full network: what the page says comes from the keeper’s report, and a quiet one says nothing', () => {
  const quiet = { keeper: { state: 'running', conditions: [], fees: { floor: 100, estimate: { priority: 100, normal: 100 }, relay_min_allowance: 5_850_000 } } };
  assert.deepEqual(congestion(quiet, 6_000_000), { absent: null, busy: false, times: 1, relayOff: null, noMarket: false, alarms: [] });
  // a gate that has heard nothing of fees (an older keeper, or none) makes no claim
  assert.deepEqual(congestion({ keeper: { state: 'unknown' } }, 6_000_000), { absent: 'the keeper has not reported to the gate', busy: false, times: null, relayOff: null, noMarket: false, alarms: [] });
  assert.deepEqual(congestion(undefined, 6_000_000).busy, false);
  // 2026-12-04, 11:16 UTC: 2 310 sompi per gram
  const full = { keeper: { state: 'running', fees: { floor: 100, estimate: { priority: 2310, normal: 2310 }, relay_min_allowance: 134_030_000 },
    conditions: [
      { name: 'transaction_pending', level: 'alarm', detail: 'the open for event 480 has been pending for 6000 DAA (about 10 min) at 100 sompi per gram' },
      { name: 'fee_above_cap', level: 'warn', detail: 'the normal estimate of 2310 sompi per gram is above the cap of 1000 for opens' }] } };
  const now = congestion(full, 6_000_000);
  assert.equal(now.busy, true);
  assert.equal(now.times, 23.1);
  assert.deepEqual(now.relayOff, { allowance: 6_000_000, cost: 134_030_000 });
  assert.equal(now.noMarket, true, 'the pending open is why no market is open');
  assert.deepEqual(now.alarms, ['the open for event 480 has been pending for 6000 DAA (about 10 min) at 100 sompi per gram'], 'alarms only, not warnings');
  // an allowance that pays is not turned away
  assert.equal(congestion(quiet, 5_850_000).relayOff, null);
  assert.deepEqual(congestion(quiet, 5_849_999).relayOff, { allowance: 5_849_999, cost: 5_850_000 });
  // a keeper the gate has stopped hearing from
  assert.equal(congestion({ keeper: { state: 'absent', why: 'the keeper has not reported to the gate for 120 s' } }, 6_000_000).absent, 'the keeper has not reported to the gate for 120 s');
});

// 2026-12-13: the page refused the owner's bet and showed no reason; one coin lookup was answered 503.
test('a refusal always has a reason in words, whatever was thrown', () => {
  assert.equal(reason(new Error('the wallet does not hold enough')), 'the wallet does not hold enough');
  assert.equal(reason('User rejected the request'), 'User rejected the request', 'an extension may reject with a bare string');
  assert.equal(reason({ code: 4001, message: 'User reject' }), 'User reject');
  assert.equal(reason({ code: -32603 }), '{"code":-32603}');
  for (const nothing of [undefined, null, '', {}, new Error('')]) assert.equal(reason(nothing), 'no reason was given');
});
test('a failed lookup is asked once more before it is shown; a POST and a refusal are not repeated', async () => {
  const answers = (list) => { const calls = []; return { calls, fetcher: async (url, init) => { calls.push(init?.method || 'GET'); const a = list.shift(); if (a === 'down') throw new TypeError('fetch failed'); return { status: a[0], json: async () => a[1] }; } }; };
  let f = answers([[503, { error: 'node unavailable' }], [200, { coins: [] }]]);
  assert.deepEqual(await gate('http://g', '/v1/coins', undefined, { fetcher: f.fetcher, wait: 0 }), { code: 200, body: { coins: [] }, retried: true });
  assert.equal(f.calls.length, 2);
  f = answers([[503, { error: 'node unavailable' }], [503, { error: 'node unavailable' }]]);
  assert.deepEqual(await gate('http://g', '/v1/coins', undefined, { fetcher: f.fetcher, wait: 0 }), { code: 503, body: { error: 'node unavailable (asked twice)' }, retried: true });
  f = answers(['down', [200, { ok: 1 }]]);
  assert.equal((await gate('http://g', '/v1/status', undefined, { fetcher: f.fetcher, wait: 0 })).code, 200);
  f = answers([[429, { error: 'too many requests from this client; wait a minute' }]]);
  assert.deepEqual(await gate('http://g', '/v1/coins', undefined, { fetcher: f.fetcher, wait: 0 }), { code: 429, body: { error: 'too many requests from this client; wait a minute' } });
  assert.equal(f.calls.length, 1, 'a refusal is an answer');
  f = answers([[503, { error: 'node unavailable' }]]);
  assert.equal((await gate('http://g', '/v1/tx', { a: 1 }, { fetcher: f.fetcher, wait: 0 })).code, 503);
  assert.deepEqual(f.calls, ['POST'], 'a transaction or a bet is never sent twice by the page');
});

// owner, 2026-12-30: the estimate before Place bet uses the deployed contract's own sums
// (kaspa-predict contracts/predict_mock_price.ag: settle, prize = losing − losing·fee/10000; a winner gets
// stake + (stake/STAKE_UNIT)·prize/winning_units, both rounded down; resolve: a side with no stake cannot win)
test('the estimate matches what the chain paid', async () => {
  const { estimate, KAS: K } = await import('../lib/predict/api.mjs');
  const m = (a, b) => ({ above_committed: a, above_pending: 0, below_committed: b, below_pending: 0 });
  // window 2352 (TN10, 2026-12-28): 1 above, 1 below, above won, paid 1.98 KAS to the 1 KAS above position
  assert.equal(estimate(m(0, K), 0, K, 200).ifWin, 198_000_000);
  // window 2370: 3 above, 1 below, below won, paid 3.94 KAS to the 1 KAS below position
  assert.equal(estimate(m(3 * K, 0), 1, K, 200).ifWin, 394_000_000);
  // window 2652: only above; each 1 KAS position got its stake back (2.00 KAS with the deposit)
  const empty = estimate(m(K, 0), 0, K, 200);
  assert.deepEqual([empty.ifWin, empty.ifLose, empty.otherEmpty, empty.fee], [K, K, true, 0]);
  // pending stakes count; rounding is down, to the sompi
  assert.equal(estimate({ above_committed: K, above_pending: K, below_committed: 0, below_pending: 100_000_000 }, 1, 333_000_000, 200).ifWin, 333_000_000 + Math.floor((3330 * (200_000_000 - 4_000_000)) / 4330));
  assert.equal(estimate(m(K, K), 0, K, 200).ifLose, 0, 'a loser gets nothing from the market');
});
test('local times, the plain question and when the line was set', async () => {
  const { clockOf, plainQuestion, lineSetDaa } = await import('../lib/predict/api.mjs');
  const now = Date.UTC(2026, 11, 30, 4, 0, 0);
  assert.equal(clockOf(1600, 1000, now).getTime(), now + 60_000, 'ten DAA a second');
  const q = plainQuestion({ start_daa: 11_200, threshold_micro_usd: 21_300 }, 1000, now);
  assert.match(q, /^Will KAS’s price over .+–.+ \(your time\) be at or above \$0\.0213\?$/);
  // the opening's DAA is known only while the market's last transaction is its opening
  assert.equal(lineSetDaa({ opened_by: 'a', last_tx: 'a', accepted_daa: 5 }), 5);
  assert.equal(lineSetDaa({ opened_by: 'a', last_tx: 'b', accepted_daa: 5 }), null);
  assert.equal(lineSetDaa({}), null);
});
