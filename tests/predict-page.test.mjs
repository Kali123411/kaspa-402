// /predict (tester release): the words that must be there, the words that must not, and what the page may load.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as copy from '../lib/predict/copy.mjs';
import { MARKET_BUILD, PINNED, WASM_SOURCE } from '../lib/predict/pins.mjs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const page = read('pages/predict.js');
const hook = read('components/predict/usePredict.js');
const words = read('lib/predict/copy.mjs');

test('the testnet disclaimers are the shared ones, verbatim, and the fixture line is on every market', () => {
  assert.match(read('lib/story.js'), /research: 'TN10 testnet research software\. Not audited\. Not a product\. Not for real value\.'/);
  assert.match(read('lib/story.js'), /advice: 'Not financial advice\.'/);
  assert.match(page, /import \{ DISCLAIMERS, LINKS \} from '\.\.\/lib\/story'/);
  assert.ok(page.split('{DISCLAIMERS.research} {DISCLAIMERS.advice}').length >= 3, 'in the margin note and in the notice under the heading');
  assert.equal(copy.FIXTURE, 'TEST FIXTURE — prices signed by a test key, not a real oracle');
  assert.equal(copy.TRUST, 'test fixture: one test key decides');
  // the open-markets table, the bet form, the positions table and the other-markets table each carry it
  assert.ok(page.split('{FIXTURE}').length - 1 >= 5, 'the fixture line on every market row and view');
});
test('the terms are shown before a bet is signed, and the late and refund rules in the approved words', () => {
  assert.equal(copy.FEE_RULE, '2 % of the losing side’s stakes; your stake is never charged');
  assert.equal(copy.BOUNTY_RULE, 'paid out of the fee, not out of stakes');
  for (const field of ["['fee', FEE_RULE", "['opening fee'", "['fee recipient'", "['caller bounties'", "['betting ends'", "['late bets', LATE_RULE"]) assert.ok(page.includes(field), field);
  assert.ok(page.indexOf("['fee', FEE_RULE") < page.indexOf('Sign and hand to the relay'), 'the terms come before the button');
  assert.equal(copy.lateText(5, 4), 'This bet was accepted at DAA 5, after betting ended at DAA 4. A late bet takes no part in the result. You get your stake back in full, whichever side won.');
  assert.ok(page.includes('Refund this market') && page.includes('{REFUND_RULE}'));
  // the refund button is decided by the page's own reading of the market's checked state
  assert.doesNotMatch(page + hook + read('lib/predict/api.mjs').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n'), /\.refundable\b/);
});
test('a full network is said in fixed words, with the keeper’s figures', () => {
  assert.equal(copy.busyText(23.1), 'The network is busy: it asks about 23.1 times the usual fee. Transactions take longer than usual.');
  assert.equal(copy.relayOffText('0.06 KAS', '1.3403 KAS'), 'The relay cannot place bets now: a bet carries a fee allowance of 0.06 KAS and a sweep costs about 1.3403 KAS. A sweep of your own from this page is paid from the same allowance and would wait as well. Nothing leaves a wallet for a bet that is not placed.');
  assert.equal(copy.NO_MARKET, 'No market is open: the operator’s opening transaction is waiting for the network.');
  assert.equal(copy.awaitingText(52_100, 'in 55 min'), 'The result is waiting for the price. If it is not in by DAA 52100 (in 55 min), anyone may refund the market: every stake is then given back and nothing is decided.');
  assert.equal(copy.absentText('the keeper has not reported to the gate for 120 s'), 'Markets are paused: the operator’s keeper is not running (the keeper has not reported to the gate for 120 s). This test runs in week-long stretches, with pauses between them. While it is paused no market opens, no price is published and the relay places no bets. Stakes already in markets are safe; you can still settle and refund yourself.');
  for (const used of ['{busyText(full.times)}', 'relayOffText(kas(full.relayOff.allowance), kas(full.relayOff.cost))', '{NO_MARKET}', 'awaitingText(deadline, fromNow(deadline, p.daa))', '{absentText(full.absent)}']) assert.ok(page.includes(used), used);
  // a busy network: the allowance follows the fee up to the contract's ceiling, the page says so, and the figure it
  // shows is the one the bet coin is made with (owner, 2026-12-11)
  assert.equal(copy.dearAllowanceText('0.06 KAS', '0.1 KAS'), 'The network asks more than the usual fee, so this bet carries a larger fee allowance than the usual 0.06 KAS. It is never above 0.1 KAS, and all of it is spent on the sweep, whatever the sweep costs.');
  assert.ok(page.includes('const allowance = betAllowance(p.status, usual, ceiling);'));
  assert.ok(page.includes('and a fee allowance of {kas(allowance)}.') && page.includes('{allowance > usual && `${dearAllowanceText(kas(usual), kas(ceiling))} `}'));
  assert.ok(page.includes('p.actions[how](market.id, side, stake.sompi, setProgress, allowance)'), 'the allowance shown is the allowance used');
  assert.ok(hook.includes("const value = stake + 100_000_000 + allowance;") && hook.includes("ask({ do: 'bet_coin', secret, coin: all[0], stake, allowance })"));
  // the relay's button is off when the relay would refuse the bet
  assert.ok(page.includes('disabled={!stake.sompi || !!progress || !!full.relayOff || !!full.absent}>Sign and hand to the relay'));
});
test('no claim about what a bet pays, and no usage figures', () => {
  const banned = /\b(yield|APY|APR|profit|profits|earn|earns|earnings|returns?|guaranteed|guarantee|volume|bets placed|users|winnings|jackpot|risk-free)\b/i;
  // the fixed words are prose only: the full list. The page and the hook are code: the JavaScript keyword is taken
  // out first, and every other form stays banned
  assert.doesNotMatch(words, banned, 'lib/predict/copy.mjs');
  for (const [name, text] of [['pages/predict.js', page], ['components/predict/usePredict.js', hook]]) {
    const code = text.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n').replace(/\breturn(?=[\s;(])/g, '');
    assert.doesNotMatch(code, banned, name);
  }
});
test('it follows the site: the shared wallet session, the Ledger grammar, one filled button, k402 in the title', () => {
  assert.match(page, /useWalletSession\(p\)/);
  assert.doesNotMatch(page, /IDLE_LOCK_MS|setInterval\(check/);
  assert.match(page, /from '\.\.\/components\/Ledger'/);
  assert.match(page, /<title>Prediction market \(testnet\) — k402<\/title>/);
  assert.equal(page.split('className={primary}').length - 1, 1, 'one filled accent button: signing the bet');
  assert.doesNotMatch(page + hook, /lucide-react|framer-motion|rounded-(2xl|xl|lg|md)|animate-spin|<footer/);
  assert.match(page, /'kusd\.wallet\.v1'/, 'the site’s one TN10 wallet');
});
test('the page reaches only the gate, the faucet link and its own module; the key goes nowhere', () => {
  const hosts = [...(page + hook).matchAll(/https?:\/\/[^\s'"`)]+/g)].map((m) => m[0]);
  assert.deepEqual(hosts, [], 'no host is written into the page: the gate comes from the build’s configuration, the faucet from lib/story.js');
  assert.match(hook, /process\.env\.NEXT_PUBLIC_PREDICT_GATE \|\| ''/);
  assert.doesNotMatch(page + hook, /<script src=|googletagmanager|analytics|sentry/i);
  // the secret appears only in requests to the client module, never in a request to the gate
  for (const line of hook.split('\n').filter((l) => /gate\(GATE_URL/.test(l))) assert.doesNotMatch(line, /secret/, line);
});
test('the client module is the pinned one', () => {
  const sha = (f) => createHash('sha256').update(readFileSync(new URL(`../public/predict-wasm/${f}`, import.meta.url))).digest('hex');
  for (const f of ['predict_client_wasm_bg.wasm', 'predict_client_wasm.js']) assert.equal(sha(f), WASM_SOURCE.sha256[f], f);
  assert.match(WASM_SOURCE.commit, /^[0-9a-f]{40}$/);
  assert.equal(MARKET_BUILD, 'd76b28d95cab7ae03e31a310f6362b07579be6f4bbe94e0daecbf14b98603342');
  assert.match(hook, /version\.market_build !== MARKET_BUILD/);
  assert.equal(PINNED.factory.source, PINNED.oracle_id, 'the pinned factory names the pinned oracle');
  assert.deepEqual([PINNED.factory.terms.fee_bps, PINNED.factory.terms.open_fee, PINNED.factory.cap, PINNED.factory.refund_window], [200, 100_000_000, 10_000_000_000, 216_000]);
});

test('a bet that cannot be placed says why, by the button (owner, 2026-12-15)', () => {
  // whatever is thrown becomes words: nothing can fail without a line on the page
  assert.ok(page.includes('setResult({ error: reason(e) })') && page.includes('{result?.error && <p className={notice}>Not sent: {result.error}</p>}'));
  assert.doesNotMatch(page, /e\.message|e\?\.message/, 'no raw .message of a thrown value on the page');
  // each thing that turns the relay's button off has its sentence inside the form
  const form = page.slice(page.indexOf('<form className="max-w-[60ch] space-y-3"'), page.indexOf('</form>', page.indexOf('<form className="max-w-[60ch] space-y-3"')));
  for (const said of ['relayOffText(', '{relayAbsentText(full.absent)}', '{gateAwayText(p.status.unreachable)}', '{gateRefusedText(p.status.refused)}', '{stake.error}', '{progress}']) assert.ok(form.includes(said), said);
  assert.equal(copy.relayAbsentText('x'), 'The relay cannot place this bet now: markets are paused (x). “Sweep it myself” still works.');
  assert.match(copy.gateRefusedText('too many requests'), /several tabs\. Nothing has left your wallet\.$/);
});

test('a hidden tab does not poll the gate (240 reads a minute per client; a tab asks 80)', () => {
  assert.ok(hook.includes("if (typeof document !== 'undefined' && document.hidden) return;"));
  assert.ok(hook.includes("document.addEventListener('visibilitychange', back)"));
  assert.match(hook, /const POLL_MS = 3000;/);
});

test('for invited testers only: not indexed, not linked, in no llms file; the page says where to report and how the test runs', () => {
  // owner, 2026-12-15 (kaspa-predict docs/TESTER-READINESS.md D4, E2, E3, E5, C9)
  assert.ok(page.includes('<meta name="robots" content="noindex, nofollow" />'));
  const config = read('next.config.js');
  assert.ok(config.includes("const noindex = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }];") && config.includes("{ source: '/predict', headers: noindex }, { source: '/predict/:path*', headers: noindex }"));
  // nothing outside the page's own files names its address: no nav link, no catalog entry, no llms line, no sitemap
  const root = new URL('../', import.meta.url);
  const own = /^(pages\/predict\.js|lib\/predict\/|components\/predict\/|public\/predict-wasm\/|scripts\/predict-|tests\/|next\.config\.js$|package(-lock)?\.json$)/;
  const walk = (dir) => readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap((e) => {
    if (['node_modules', '.next', '.git', '.vercel'].includes(e.name)) return [];
    return e.isDirectory() ? walk(`${dir}${e.name}/`) : [`${dir}${e.name}`];
  });
  const files = walk('').filter((f) => /\.(js|mjs|jsx|json|txt|md|xml|html)$/.test(f) && !own.test(f));
  assert.ok(files.includes('pages/api/llms.js') && files.includes('lib/story.js') && files.length > 50, 'the walk sees the site');
  for (const file of files) assert.doesNotMatch(read(file), /((^|["'`(\s])|kaspa-402\.org)\/predict\b(?![-.\w])/m, `${file} names /predict`);
  assert.ok(!files.some((f) => /sitemap/i.test(f)), 'the site has no sitemap; one added later must leave /predict out, and this test must then check it');
  assert.equal(copy.RUNS, 'This test runs in week-long stretches, with pauses between them.');
  assert.equal(copy.REPORT, 'Found a problem? Report it in the testers’ channel (the link is in your invitation): the exact line this page showed, what you did, and the time.');
  assert.equal(copy.WALLETS, 'Tested with KasWare in Brave or Chrome, and with this page’s own wallet.');
  assert.equal(copy.TEST_KAS, 'Invited testers get 20 test KAS from us: post your testnet-10 address in the testers’ channel.');
  // the channel's invitation is in no file of the site, the page's own files and these tests included (owner, 2026-12-17)
  const all = walk('').filter((f) => /\.(js|mjs|jsx|ts|tsx|json|txt|md|xml|html|css|sh|ya?ml)$/.test(f));
  assert.ok(all.includes('pages/predict.js') && all.includes('lib/predict/copy.mjs') && all.includes('tests/predict-page.test.mjs') && all.length > files.length, 'this walk sees the page too');
  for (const file of all) assert.doesNotMatch(read(file), /discord\.gg|discord(app)?\.com\/invite/i, `${file} holds a Discord invitation`);
  for (const used of ['{RUNS} {REPORT}', '{WALLETS}', '{TEST_KAS}']) assert.ok(page.includes(used), used);
});
