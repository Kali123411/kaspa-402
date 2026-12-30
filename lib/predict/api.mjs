// What /predict computes from the gate's answers. Pure functions: tests/predict-lib.test.mjs.
export const DISPLAY_DEPTH_DAA = 100;   // docs/SPEC.md §4.8: depth before "resolved" or "paid" is shown
export const RELAY_CUTOFF_DAA = 300;    // the relay stops this long before betting ends
export const DAA_PER_SECOND = 10;
export const KAS = 100_000_000;
export const MAX_BET = 10 * KAS;        // this release's largest bet (the page and the relay; not the contract)
export const MIN_BET = KAS;
export const STAKE_UNIT = 100_000;

export const kas = (sompi) => `${(sompi / KAS).toLocaleString('en-US', { maximumFractionDigits: 4 })} KAS`;
export const usd = (micro) => `$${(micro / 1e6).toFixed(4)}`;
export const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** how far a DAA score is from now, in words; the chain runs at about ten a second */
export function fromNow(daa, nowDaa) {
  const s = Math.round(Math.abs(daa - nowDaa) / DAA_PER_SECOND);
  const text = s < 90 ? `${s} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`;
  return daa >= nowDaa ? `in ${text}` : `${text} ago`;
}
/** the market's question in words */
export function question(m) {
  return `KAS/USD at or above ${usd(m.threshold_micro_usd)} over the ten minutes from DAA ${m.start_daa}`;
}
/** the browser's clock time of a DAA score, from the chain's rate of about ten a second (an estimate) */
export function clockOf(daa, nowDaa, now = Date.now()) {
  return new Date(now + ((daa - nowDaa) / DAA_PER_SECOND) * 1000);
}
/** "14:18" in the browser's own time zone and its own way of writing the time */
export const clock = (daa, nowDaa, now) => clockOf(daa, nowDaa, now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
/** the market's question in plain words, in the browser's local time (owner, 2026-12-30); the DAA numbers and the full
 *  price rule are under Details */
export function plainQuestion(m, nowDaa, now) {
  return `Will KAS’s price over ${clock(m.start_daa, nowDaa, now)}–${clock(m.start_daa + WINDOW_DAA, nowDaa, now)} (your time) be at or above ${usd(m.threshold_micro_usd)}?`;
}
/** The DAA at which the market's line (threshold) was set, when the gate's record shows it: the keeper sets the line
 *  in the opening transaction, and `accepted_daa` is the acceptance of the market's last transaction, which is the
 *  opening only while `last_tx` is `opened_by` (kaspa-predict harness/src/service/index.rs:287, 394-397). After the
 *  first bet the page cannot tell: null. */
export const lineSetDaa = (m) => (m.opened_by && m.opened_by === m.last_tx && Number.isInteger(m.accepted_daa) ? m.accepted_daa : null);
export const WINDOW_DAA = 6_000;
/**
 * What a bet would get back at settle if the pools stay as they are now: the deployed contract's own sums
 * (kaspa-predict contracts/predict_mock_price.ag, settle: prize = losing − losing·fee_bps/10000, rounded down;
 * a winner gets stake + (stake/STAKE_UNIT)·prize/winning_units, rounded down; resolve: a side with no stake cannot
 * win, the market refunds every stake instead). Pending stakes count: on an open market they are on time. Late
 * stakes take no part. The Position's own 1 KAS is separate and comes back either way. BigInt: no rounding drift.
 */
export function estimate(m, side, stake, feeBps) {
  const s = BigInt(stake);
  const above = BigInt(m.above_committed + m.above_pending) + (side === 0 ? s : 0n);
  const below = BigInt(m.below_committed + m.below_pending) + (side === 1 ? s : 0n);
  const mine = side === 0 ? above : below;
  const other = side === 0 ? below : above;
  const unit = BigInt(STAKE_UNIT);
  const prize = other - (other * BigInt(feeBps)) / 10000n;
  const fee = other - prize;
  const ifWin = s + ((s / unit) * prize) / (mine / unit);
  // the other side empty: if this side wins its prize is nothing; if the price goes the other way, that side has
  // no stake, so the market refunds: the stake comes back either way
  const ifLose = other === 0n ? s : 0n;
  return { ifWin: Number(ifWin), ifLose: Number(ifLose), fee: Number(fee), otherEmpty: other === 0n, mine: Number(mine), other: Number(other) };
}
/** A stake typed by the user, in sompi, or the reason it is not one. */
export function parseStake(text, room) {
  if (!/^\d+(\.\d{1,3})?$/.test(String(text).trim())) return { error: 'a stake is a number of KAS with at most three decimals' };
  const sompi = Math.round(Number(text) * KAS);
  if (sompi < MIN_BET) return { error: 'the smallest bet is 1 KAS' };
  if (sompi > MAX_BET) return { error: 'the largest bet in this release is 10 KAS' };
  if (sompi % STAKE_UNIT !== 0) return { error: 'a stake is a multiple of 0.001 KAS' };
  if (room != null && sompi > room) return { error: 'the market’s cap has no room for this stake' };
  return { sompi };
}
/**
 * Where a market stands for display. "resolved" and "refunded" are said only at depth; before that the page says
 * what it expects and that it awaits confirmation. A market past its close takes no bet.
 */
export function phase(m, nowDaa) {
  const decided = m.status !== 0;
  if (decided) {
    const deep = m.decided_daa != null && nowDaa - m.decided_daa >= DISPLAY_DEPTH_DAA;
    const what = m.status === 1 ? 'above' : m.status === 2 ? 'below' : 'refund';
    return { key: deep ? (what === 'refund' ? 'refunded' : 'resolved') : 'confirming', outcome: what, bets: false, text: deep ? (what === 'refund' ? 'refunded' : `resolved: ${what}`) : `${what === 'refund' ? 'refunding' : 'resolving'} · awaiting confirmation (expected: ${what})` };
  }
  // from the page's own reading of the deadline: the state the client module checked against the pinned script,
  // not a flag of the gate's (owner, 2026-12-01)
  if (refundable(m, nowDaa)) return { key: 'refundable', bets: false, text: 'past its refund deadline: anyone may refund it' };
  if (nowDaa > m.betting_ends_daa) return { key: 'closed', bets: false, text: nowDaa < m.end_daa ? 'betting ended; the window is running' : 'betting ended; awaiting the price' };
  if (nowDaa > m.betting_ends_daa - RELAY_CUTOFF_DAA) return { key: 'closing', bets: false, text: 'closing: no more bets' };
  return { key: 'open', bets: true, text: `open; betting ends ${fromNow(m.betting_ends_daa, nowDaa)}` };
}
/** Still open past its refund deadline, by the market's own state as this page checked it. */
export function refundable(m, nowDaa) {
  const own = m.cell?.state;
  return !!own && own.status === 0 && Number.isInteger(own.refund_after) && nowDaa >= own.refund_after;
}
/** A market from the gate may be shown only with the pinned build's id and no problem from the local check. */
export function shown(markets, problemsOf) {
  return markets.map((m) => ({ m, problems: problemsOf(m) })).filter((x) => x.problems.length === 0).map((x) => x.m);
}
/**
 * What a full network means for this page, from the keeper's own report in the gate's status (kaspa-predict
 * docs/CONGESTION.md §7). `allowance`: what a bet coin made here carries for its sweep's fee.
 */
export function congestion(status, allowance) {
  const keeper = status?.keeper || {};
  const fees = keeper.fees || null;
  const floor = fees?.floor || 100;
  const priority = fees?.estimate?.priority ?? null;
  const times = priority == null ? null : Math.round((priority / floor) * 10) / 10;
  const conditions = Array.isArray(keeper.conditions) ? keeper.conditions : [];
  const alarms = conditions.filter((c) => c.level === 'alarm');
  const least = fees?.relay_min_allowance ?? null;
  const opening = conditions.some((c) => c.name === 'no_market_open' || c.name === 'open_held_back' || (c.name === 'transaction_pending' && /^the open /.test(c.detail || '')));
  return {
    // a keeper the gate hears nothing from: between two runs (owner, 2026-12-15), or down. 'unknown' is the same
    // after a restart of the gate: no report yet
    absent: keeper.state === 'absent' || keeper.state === 'unknown' ? (keeper.why || 'the keeper has not reported to the gate') : null,
    busy: times != null && times > 1,
    times,
    relayOff: least != null && allowance > 0 && allowance < least ? { allowance, cost: least } : null,
    noMarket: opening,
    alarms: alarms.map((c) => c.detail),
  };
}
/**
 * The fee allowance a bet coin made now carries (owner, 2026-12-11): the usual one, or, when the keeper reports
 * that a sweep costs more, that cost rounded up to 0.001 KAS, and never above the ceiling the contract sets.
 * `usual` and `ceiling` are the client module's own figures.
 */
export function betAllowance(status, usual, ceiling) {
  const least = status?.keeper?.fees?.relay_min_allowance;
  if (!Number.isFinite(least) || least <= usual) return usual;
  return Math.min(Math.ceil(least / STAKE_UNIT) * STAKE_UNIT, Math.max(ceiling || 0, usual));
}
/** A coin of the wallet's that has the value of a bet coin: a stake, 1 KAS, and an allowance between the two. The
 *  amount's shape only: a settle payout can have the same amount, so the page offers a cancel only on the coins it
 *  made itself (./betcoins.mjs; owner, 2026-12-30). */
export function isBetCoin(amount, usual, ceiling) {
  return amount % STAKE_UNIT === 0 && amount >= MIN_BET + KAS + usual && amount <= MAX_BET + KAS + Math.max(ceiling || 0, usual);
}
/** the wallet's coins that are not exact bet coins of `stake`, largest first: what pays a fee */
export function spendable(coins) {
  return [...coins].sort((a, b) => b.coin.utxo.amount - a.coin.utxo.amount);
}
/** what went wrong, in words, whatever was thrown: an extension may reject with a string or a bare object */
export function reason(e) {
  let text = '';
  if (typeof e === 'string') text = e;
  else if (e != null) {
    text = e.message || e.error || e.reason || '';
    if (typeof text !== 'string') text = '';
    if (!text) { try { text = JSON.stringify(e); } catch { text = String(e); } }
  }
  text = String(text || '').trim();
  return text && text !== '{}' ? text : 'no reason was given';
}
/** a lookup that may be asked once more: the gate was not reached, did not answer in time, or said 5xx */
export const worthRetrying = (code, body) => body === undefined && (code === 0 || code >= 500);
export const RETRY_AFTER_MS = 800;
async function once(base, path, body, fetcher) {
  const control = new AbortController();
  const timer = setTimeout(() => control.abort(), 10_000);
  try {
    const answer = await fetcher(`${base}${path}`, body === undefined ? { signal: control.signal } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: control.signal });
    let json = null;
    try { json = await answer.json(); } catch { /* no body */ }
    return { code: answer.status, body: json };
  } catch (e) {
    return { code: 0, body: { error: e.name === 'AbortError' ? 'the gate did not answer in time' : 'the gate cannot be reached' } };
  } finally {
    clearTimeout(timer);
  }
}
/**
 * A small client for the gate: one JSON request, with a time limit. A lookup (GET) that fails as above is asked
 * once more after a moment, and only then is the failure shown (a single 503 on a coin lookup, 2026-12-13, never
 * explained). A POST is never repeated here, and a refusal (4xx) is an answer.
 */
export async function gate(base, path, body, { fetcher = fetch, wait = RETRY_AFTER_MS } = {}) {
  const first = await once(base, path, body, fetcher);
  if (!worthRetrying(first.code, body)) return first;
  await new Promise((r) => setTimeout(r, wait));
  const second = await once(base, path, body, fetcher);
  return second.code === 200 ? { ...second, retried: true } : { ...second, retried: true, body: { ...(second.body || {}), error: `${second.body?.error || `the gate answered ${second.code}`} (asked twice)` } };
}
