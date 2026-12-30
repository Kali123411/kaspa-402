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

test('the page’s own wallet: no recovery said before it is made, the passphrase twice, a backup, and starting over keeps the old one (owner, 2026-12-30)', () => {
  assert.equal(copy.NO_RECOVERY, 'The passphrase cannot be recovered: no server holds the key or the passphrase, and nobody can reset it. Forget it and this wallet, its test KAS and its positions cannot be used again. The wallet file you can export is sealed with the same passphrase: it keeps the wallet if this browser’s data is cleared, not if the passphrase is forgotten.');
  assert.equal(copy.SHARED_WALLET, 'This is the site’s one testnet-10 wallet in this browser: /kusd/app and /market use the same one.');
  assert.equal(copy.BACKUP_NOW, 'Back up this wallet now: export its file and keep it with the passphrase. Either page, this one or /kusd/app, can open the file again.');
  assert.match(copy.START_OVER, /^A new wallet replaces this one here, on \/kusd\/app and on \/market\. .*It is not deleted: its sealed copy is kept in this browser under “Earlier wallets”, where you can export it or make it the current wallet again\.$/);
  assert.match(copy.START_OVER, /the 1 KAS each Position holds/);
  // the stored wallet is the site's one, read and written only through the store
  assert.match(page, /import \{ current, retire, setCurrent, readWalletFile, downloadWalletFile, WALLET_FILE \} from '\.\.\/lib\/kusd\/app\/wallet-store\.mjs'/);
  assert.ok(page.includes('const stored = () => { try { return current(window.localStorage); } catch { return null; } };'));
  assert.doesNotMatch(page, /localStorage\.(setItem|removeItem|getItem)/, 'no storage call past the store');
  // before the wallet is made: the warning, then two passphrases that must match, then the button
  const w = page.slice(page.indexOf('function Wallet('), page.indexOf('function Extensions('));
  assert.ok(w.indexOf('{NO_RECOVERY}') > 0 && w.indexOf('{NO_RECOVERY}') < w.indexOf("'Make the wallet'"), 'the warning comes before the button');
  assert.ok(w.includes('placeholder="the same passphrase again"') && w.includes("if (pass !== again) throw new Error('the two passphrases differ');"));
  assert.ok(w.includes('disabled={busy || !p.ready || pass.length < 8 || pass !== again}'));
  // export and restore, and the backup offered right after the wallet is made
  for (const said of ['>Export wallet file<', "['file', 'Open wallet file']", 'readWalletFile(await file.text())', '{!session.external && made && <p className={notice}>{BACKUP_NOW}</p>}']) assert.ok(w.includes(said), said);
  // the unlock screen: start a new wallet, with the old one's file offered first and its sealed copy kept
  for (const said of ['>Start a new wallet<', '{START_OVER}', '>Export its file first<', '>Put it aside and start a new wallet<', 'retire(window.localStorage)', '<EarlierWallets']) assert.ok(w.includes(said), said);
});

test('sweeping a bet of your own is two clicks, and a cancel is offered in between (owner, 2026-12-30)', () => {
  // the first click makes the bet coin and stops; the sweep is its own action, with the coin it is given
  assert.ok(page.includes("onClick={() => act('prepare')}>Sweep it myself instead</button>"));
  assert.doesNotMatch(page, /act\('sweep'\)/);
  const prepare = hook.slice(hook.indexOf('prepare: async'), hook.indexOf('sweepCoin: async'));
  assert.ok(prepare.includes('await betCoin(stake, say, allowance)') && !/submit\(|sign_bet|self_sweep|sweep_signed/.test(prepare), 'making the coin sends nothing else');
  assert.ok(hook.includes('sweepCoin: async (id, side, stake, coin, say) => {'));
  assert.ok(page.includes('>Sweep it into this market</button>') && page.includes("onClick={() => finish('cancel')}>Cancel: back to the wallet</button>"));
  assert.equal(copy.sweepReadyText('2.06 KAS', '1 KAS', '0.06 KAS'), 'The bet coin is made: 2.06 KAS, the stake of 1 KAS, 1 KAS held by the Position and given back when it is settled, and a fee allowance of 0.06 KAS. Nothing is signed yet and the coin is still in your wallet: sweep it into this market, or cancel to take it back.');
});

test('bet coins: the page’s own, and apart from them the coins that only have a bet coin’s amount; what a cancel does is said by each (owner, 2026-12-30)', () => {
  assert.doesNotMatch(page, /isBetCoin/, 'an amount alone does not make a coin the page’s bet coin');
  assert.ok(page.includes('const maybe = mayBeBetCoins(p.coins, p.records, p.mine.paid.map((x) => x.paid.txid), usual, ceiling);'), 'the wallet’s settle payouts are left out');
  assert.equal(copy.MAYBE_BET_COINS, 'May be an unswept bet coin');
  assert.equal(copy.MAYBE_BET_COIN_TEXT, 'These coins have the exact amount of a bet coin, and this page has no record of making them: it keeps that record in this browser only. Each could be a bet coin not yet swept, or an ordinary coin or a payout of the same amount. The gate cannot say whether a coin carries a relayed bet.');
  assert.equal(copy.cancelText('0.002126 KAS'), 'Cancelling sends the coin back to this same wallet as a new coin, for the network fee of 0.002126 KAS. If it carries a signed bet, nobody can sweep that bet any more.');
  assert.equal(copy.RELAYED_WAITING, 'relayed, waiting for the sweep');
  // every place with a Cancel button says what it does and costs
  const cancels = page.split('>Cancel: back to the wallet</button>').length - 1;
  assert.equal(cancels, 3);
  assert.equal(page.split('{cancelText(cancelFee)}').length - 1, 3);
  assert.ok(page.includes('const cancelFee = `${CANCEL_FEE / KAS} KAS`;'));
  // the relay's word on a relayed bet comes from the gate, by the bet's number
  assert.ok(hook.includes('gate(GATE_URL, `/v1/bets/${n}`)'));
  assert.ok(hook.includes("note(coin, { market: id, side, stake, how: 'relay', relayed: queued.body.id });"));
});
