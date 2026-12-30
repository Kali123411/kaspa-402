// /predict: the tester release of the prediction market (TEST FIXTURE, testnet-10 only). Every transaction is built
// and signed in this browser by the client module; the gate reads the chain and submits. The wallet is the site's
// own session (the same sealed key as /kusd/app). Fixed words: lib/predict/copy.mjs; guardrails: tests/predict-page.test.mjs.
import Head from 'next/head';
import { useEffect, useState } from 'react';
import { DISCLAIMERS, LINKS } from '../lib/story';
import { Facts, H1, H2, LINK, PAGE, Section, notice } from '../components/Ledger';
import useWalletSession from '../components/kusd/app/useWalletSession';
import { newSecret, sealSecret, openSecret } from '../lib/kusd/app/keystore.mjs';
import { current, retire, setCurrent, readWalletFile, downloadWalletFile, WALLET_FILE } from '../lib/kusd/app/wallet-store.mjs';
import EarlierWallets from '../components/kusd/app/EarlierWallets';
import { input, primary, secondary } from '../components/kusd/app/ui';
import usePredict, { GATE_URL } from '../components/predict/usePredict';
import { FIXTURE, TRUST, STAGE, FEE_RULE, BOUNTY_RULE, LATE_RULE, SIGNED_BET_RULE, REFUND_RULE, INDEX_TRUST, NO_MARKET, lateText, busyText, relayOffText, absentText, awaitingText, dearAllowanceText, RUNS, REPORT, WALLETS, TEST_KAS, relayAbsentText, gateAwayText, gateRefusedText, NO_RECOVERY, SHARED_WALLET, BACKUP_NOW, START_OVER, sweepReadyText, BET_COINS, cancelText, RELAYED_WAITING, MAYBE_BET_COINS, MAYBE_BET_COIN_TEXT, TEST_MARKET, TOP_WARNING, HOW_IT_WORKS, PRICE_RULE, DEPOSIT, DEPOSIT_TEXT, ESTIMATE_LABEL, ESTIMATE_NOTE, estimateWin, estimateLose, emptyText, ADVANCED, SUBMIT_MYSELF_TEXT, DETAILS, COLLECT_TEXT, COLLECT_FEE, lineSetText, LINE_SET_EARLIER, PRICE_ELSEWHERE } from '../lib/predict/copy.mjs';
import { KAS, betAllowance, congestion, fromNow, kas, parseStake, phase, question, reason, usd, clock, plainQuestion, estimate, lineSetDaa, WINDOW_DAA } from '../lib/predict/api.mjs';
import { FACTORY, MARKET_BUILD, ORACLE_ID, WASM_SOURCE } from '../lib/predict/pins.mjs';
import { CANCEL_FEE, mayBeBetCoins } from '../lib/predict/betcoins.mjs';
// what a cancel costs, to the sompi: 0.002126 KAS (kas() would round it to four places)
const cancelFee = `${CANCEL_FEE / KAS} KAS`;

import { detect, EXTENSIONS } from '../lib/predict/extensions.mjs';
// the site's one TN10 wallet ('kusd.wallet.v1'), shared with /kusd/app and /market; replaced wallets are put aside
const stored = () => { try { return current(window.localStorage); } catch { return null; } };
const cell = 'border-b border-gray-800 py-2.5 pr-4 align-baseline';
const head = 'border-b border-gray-100 py-2 pr-4 text-left font-mono text-[12px] font-normal text-gray-500';
const badge = 'mr-2 border border-gray-600 px-1 font-mono text-[11px] text-gray-400';

/** when the market's line was set, and that it is not the current price; with a plain link to a public price page */
function LineSet({ m, daa, link = false }) {
  const at = lineSetDaa(m);
  return (
    <div className="mt-1 text-[12px] text-gray-500">
      {at != null ? lineSetText(clock(at, daa)) : LINE_SET_EARLIER}
      {link && <> {PRICE_ELSEWHERE} <a className={LINK} href={LINKS.kasPrice} target="_blank" rel="noreferrer">CoinGecko</a>.</>}
    </div>
  );
}

function Wallet({ p, session }) {
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [hexKey, setHexKey] = useState('');
  const [mode, setMode] = useState('create');   // 'create' | 'import' | 'file'
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState(false);      // made or imported here just now: the backup is offered
  const [leaving, setLeaving] = useState(false);
  const [version, setVersion] = useState(0);    // the stored wallet changed: read it again
  const blob = typeof window === 'undefined' ? null : stored();
  const changed = () => { setVersion((v) => v + 1); setLeaving(false); };
  const run = async (work) => {
    setError(null);
    setBusy(true);
    try { await work(); setPass(''); setAgain(''); setHexKey(''); } catch (e) { setError(reason(e)); } finally { setBusy(false); }
  };
  const earlier = <EarlierWallets version={`${version}:${blob ? blob.ct : ''}`} onChange={() => { session.lock(); changed(); }} />;
  if (session.wallet) {
    const balance = p.coins.reduce((sum, c) => sum + c.coin.utxo.amount, 0);
    return (
      <div className="space-y-3">
        <Facts rows={[
          ['address', <span key="a" className="break-all">{session.wallet.address}</span>, 'testnet-10'],
          ['balance', kas(balance), `${p.coins.length} coin${p.coins.length === 1 ? '' : 's'}`],
          ['a 1 KAS bet needs', kas(2.26 * KAS), 'the stake, the 1 KAS deposit (returned win or lose), a fee allowance for placing it (more when the network is busy, never above 0.1 KAS), and the fee for setting the coin aside'],
        ]} />
        {!session.external && made && <p className={notice}>{BACKUP_NOW}</p>}
        <p className="text-[14px] text-gray-400">
          {TEST_KAS} The public <a className={LINK} href={LINKS.faucet} target="_blank" rel="noreferrer">testnet-10 faucet</a> gives test KAS as well.{' '}
          {session.external
            ? <>The key stays in {session.external.name}. This page builds each transaction, asks {session.external.name} for one signature at a time, and checks it before anything is sent.</>
            : <>The open key leaves this page&rsquo;s memory after 15 minutes without input.</>}
        </p>
        <div className="flex flex-wrap gap-3">
          {!session.external && blob && <button type="button" className={secondary} onClick={() => downloadWalletFile(blob)}>Export wallet file</button>}
          <button type="button" className={secondary} onClick={session.lock}>{session.external ? `Disconnect ${session.external.name}` : 'Lock the wallet'}</button>
        </div>
      </div>
    );
  }
  if (blob) {
    // the old wallet is put aside, never deleted (owner, 2026-12-30)
    const startOver = () => run(async () => { retire(window.localStorage); setMode('create'); changed(); });
    return (
      <div className="max-w-[60ch] space-y-2">
        <form className="max-w-[46ch] space-y-2" onSubmit={(e) => { e.preventDefault(); run(async () => session.open(await openSecret(blob, pass))); }}>
          <p className="text-[14px] text-gray-400">This browser holds the site&rsquo;s sealed TN10 wallet. Unlock it with its passphrase.</p>
          <input className={input} type="password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="passphrase" autoComplete="current-password" />
          <div className="flex flex-wrap gap-3">
            <button type="submit" className={secondary} disabled={busy || !pass || !p.ready}>{busy ? 'Unlocking…' : p.ready ? 'Unlock' : 'Loading the client module…'}</button>
            <button type="button" className={secondary} onClick={() => setLeaving(true)}>Start a new wallet</button>
          </div>
        </form>
        {leaving && (
          <div className="space-y-3 border border-gray-700 p-3">
            <p className="text-[14px] text-gray-300">{START_OVER}</p>
            <div className="flex flex-wrap gap-3">
              <button type="button" className={secondary} onClick={() => downloadWalletFile(blob)}>Export its file first</button>
              <button type="button" className={secondary} disabled={busy} onClick={startOver}>Put it aside and start a new wallet</button>
              <button type="button" className={secondary} onClick={() => setLeaving(false)}>Keep it</button>
            </div>
          </div>
        )}
        {error && <p className={notice}>{error}</p>}
        {earlier}
        <Extensions session={session} ready={p.ready} />
      </div>
    );
  }
  const create = () => run(async () => {
    if (pass.length < 8) throw new Error('a passphrase has at least 8 characters');
    if (pass !== again) throw new Error('the two passphrases differ');
    const secret = mode === 'create' ? newSecret((s) => p.validate(s)) : hexKey.trim().toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(secret)) throw new Error('a wallet key is 64 hex characters');
    p.walletOf(secret);
    setCurrent(window.localStorage, await sealSecret(secret, pass));
    setMade(true);
    session.open(secret);
  });
  const openFile = (file) => run(async () => { setCurrent(window.localStorage, readWalletFile(await file.text())); changed(); });
  const modes = [['create', 'Make a new key'], ['import', 'Import a key'], ['file', 'Open wallet file']];
  return (
    <div className="max-w-[60ch] space-y-2">
      <p className="text-[14px] text-gray-400">
        A testnet-10 wallet, made and kept in this browser only: the key is sealed with your passphrase and no server holds it. {SHARED_WALLET}
      </p>
      <p className={notice}>{NO_RECOVERY}</p>
      <div className="flex flex-wrap gap-4">
        {modes.map(([m, label]) => <button key={m} type="button" className={LINK} disabled={mode === m} onClick={() => { setMode(m); setError(null); }}>{label}</button>)}
      </div>
      {mode === 'file' ? (
        <label className="block max-w-[46ch] text-[14px] text-gray-400">
          A wallet file exported from this page or from /kusd/app ({WALLET_FILE}). It opens with its own passphrase.
          <input type="file" accept="application/json,.json" className="mt-2 block w-full min-w-0 text-[14px] text-gray-300" onChange={(e) => e.target.files?.[0] && openFile(e.target.files[0])} />
        </label>
      ) : (
        <form className="max-w-[46ch] space-y-2" onSubmit={(e) => { e.preventDefault(); create(); }}>
          {mode === 'import' && <input className={input} value={hexKey} onChange={(e) => setHexKey(e.target.value)} placeholder="64 hex characters" autoComplete="off" />}
          <input className={input} type="password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="a passphrase for this browser" autoComplete="new-password" />
          <input className={input} type="password" value={again} onChange={(e) => setAgain(e.target.value)} placeholder="the same passphrase again" autoComplete="new-password" />
          <button type="submit" className={secondary} disabled={busy || !p.ready || pass.length < 8 || pass !== again}>{busy ? 'Sealing…' : mode === 'create' ? 'Make the wallet' : 'Import the wallet'}</button>
        </form>
      )}
      {error && <p className={notice}>{error}</p>}
      {earlier}
      <Extensions session={session} ready={p.ready} />
    </div>
  );
}

function Extensions({ session, ready }) {
  const [found, setFound] = useState([]);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  // extensions put themselves on the page a moment after it loads
  useEffect(() => { const look = () => setFound(detect(window)); look(); const id = setInterval(look, 1500); return () => clearInterval(id); }, []);
  const connect = async (x) => {
    setError(null);
    setBusy(true);
    try { session.connect(x, await x.connect(window)); } catch (e) { setError(reason(e)); } finally { setBusy(false); }
  };
  return (
    <div className="mt-6 max-w-[60ch] space-y-2 border-t border-gray-800 pt-4">
      <p className="text-[14px] text-gray-400">
        Or use a wallet extension that keeps its own key, on testnet-10: {EXTENSIONS.map((x) => x.name).join(' or ')}. No other Kaspa wallet signs a bet for the relay.
      </p>
      {found.length === 0 && <p className="text-[14px] text-gray-500">It is not in this browser.</p>}
      <div className="flex flex-wrap gap-3">
        {found.map((x) => <button key={x.key} type="button" className={secondary} disabled={busy || !ready} onClick={() => connect(x)}>Connect {x.name}</button>)}
      </div>
      {error && <p className={notice}>{error}</p>}
    </div>
  );
}

function Bet({ p, market, session, onDone }) {
  const [side, setSide] = useState(0);
  const [text, setText] = useState('1');
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(null);
  const room = market.cap - market.held;
  const stake = parseStake(text, room);
  const state = phase(market, p.daa);
  // what this bet's coin carries for the sweep's fee: the usual allowance, or more on a busy network, up to the
  // contract's ceiling. The figure shown here is the one the bet coin is made with (owner, 2026-12-11)
  const usual = p.module?.bet_allowance || 0;
  const ceiling = p.module?.max_bet_allowance || usual;
  const allowance = betAllowance(p.status, usual, ceiling);
  const leaves = stake.sompi ? stake.sompi + KAS + allowance : null;
  const full = congestion(p.status, allowance);
  const deadline = market.cell?.state?.refund_after;
  const awaiting = state.key === 'closed' && p.daa >= market.end_daa && Number.isInteger(deadline) ? ` ${awaitingText(clock(deadline, p.daa), fromNow(deadline, p.daa))}` : '';
  const [made, setMade] = useState(null);
  const [gone, setGone] = useState(null);
  const kept = p.betCoins.find((x) => x.record.market === market.id && x.record.how === 'sweep' && x.coin.outpoint !== gone);
  const ready = kept ? { coin: kept.coin.coin, side: kept.record.side, stake: kept.record.stake } : made;
  const act = async (how) => {
    setResult(null);
    try {
      const done = await p.actions[how](market.id, side, stake.sompi, setProgress, allowance);
      if (done.coin) setMade({ coin: done.coin, side, stake: stake.sompi });
      else setResult(done.relayed != null ? { ok: `The relay has the bet (number ${done.relayed}). It shows under My bets once it is accepted on chain.`, relayed: done.relayed } : { ok: `Sent: ${done.txid}` });
      onDone?.();
    } catch (e) {
      setResult({ error: reason(e) });
    } finally {
      setProgress(null);
    }
  };
  const finish = async (how) => {
    setResult(null);
    try {
      const done = how === 'sweep' ? await p.actions.sweepCoin(market.id, ready.side, ready.stake, ready.coin, setProgress) : await p.actions.cancel(ready.coin);
      setMade(null);
      setGone(`(${ready.coin.outpoint.transactionId}, ${ready.coin.outpoint.index})`);
      setResult({ ok: how === 'sweep' ? `Sent: ${done.txid}` : `Cancelled: ${done.txid}. The coin goes back to your wallet.` });
      onDone?.();
    } catch (e) {
      setResult({ error: reason(e) });
    } finally {
      setProgress(null);
    }
  };
  const sideWord = (x) => (x === 0 ? 'Above' : 'Below');
  const est = stake.sompi ? estimate(market, side, stake.sompi, market.terms.fee_bps) : null;
  return (
    <div className="mt-4 space-y-4">
      <p className="font-mono text-[12px] uppercase tracking-wide text-gray-500">{TEST_MARKET}</p>
      <h3 className="text-[17px] text-gray-100">{plainQuestion(market, p.daa)}</h3>
      <LineSet m={market} daa={p.daa} link />
      <p className="max-w-[70ch] text-[14px] text-gray-400">Betting closes at {clock(market.relay_stops_daa ?? market.betting_ends_daa - 300, p.daa)} ({fromNow(market.relay_stops_daa ?? market.betting_ends_daa - 300, p.daa)}).</p>
      <details className="max-w-[80ch]">
        <summary className="cursor-pointer text-[14px] text-gray-300">{DETAILS}: fee, bounties, scripts, price rule</summary>
        <p className="mt-3 text-[14px] text-gray-400">{PRICE_RULE}</p>
        <Facts className="mt-3" rows={[
          ['fee', FEE_RULE, `${market.terms.fee_bps / 100} % in this market’s own state`],
          ['opening fee', kas(market.terms.open_fee), 'already paid by whoever opened the market'],
          ['fee recipient', <span key="r" className="break-all">{market.terms.recipient_script}</span>, 'the script the fee is paid to (a TN10 test key)'],
          ['caller bounties', `${kas(market.terms.resolve_bounty)} and ${kas(market.terms.close_bounty)}`, BOUNTY_RULE],
          ['window', `DAA ${market.start_daa} to ${market.start_daa + WINDOW_DAA}`, question(market)],
          ['betting ends', `DAA ${market.betting_ends_daa}`, `the relay stops at DAA ${market.relay_stops_daa ?? market.betting_ends_daa - 300}`],
          ['late bets', LATE_RULE, ''],
          ['price source', TRUST, FIXTURE],
        ]} />
      </details>
      {!state.bets ? <p className={notice}>{state.text}. This market takes no bet now.{awaiting}</p> : !session.wallet ? <p className={notice}>Open the wallet below to bet.</p> : (
        <form className="max-w-[60ch] space-y-3" onSubmit={(e) => { e.preventDefault(); if (stake.sompi && !progress) act('relay'); }}>
          <div className="flex flex-wrap gap-5 text-[15px] text-gray-200">
            <label className="flex items-center gap-2"><input type="radio" name="side" checked={side === 0} onChange={() => setSide(0)} /> Above <span className="text-gray-500">({usd(market.threshold_micro_usd)} or more)</span></label>
            <label className="flex items-center gap-2"><input type="radio" name="side" checked={side === 1} onChange={() => setSide(1)} /> Below <span className="text-gray-500">(under {usd(market.threshold_micro_usd)})</span></label>
          </div>
          <div className="flex gap-2">
            <input className={input} value={text} onChange={(e) => setText(e.target.value)} inputMode="decimal" autoComplete="off" aria-label="stake in KAS" />
            <div className="shrink-0 whitespace-nowrap"><button type="submit" className={primary} disabled={!stake.sompi || !!progress || !!full.relayOff || !!full.absent}>Place bet</button></div>
          </div>
          {full.relayOff && <p className={notice}>{relayOffText(kas(full.relayOff.allowance), kas(full.relayOff.cost))}</p>}
          {full.absent && <p className={notice}>{relayAbsentText(full.absent)}</p>}
          {p.status?.unreachable && <p className={notice}>{gateAwayText(p.status.unreachable)}</p>}
          {p.status?.refused && <p className={notice}>{gateRefusedText(p.status.refused)}</p>}
          {stake.error ? <p className={notice}>{stake.error}</p> : (
            <>
              <div className="space-y-1 border border-gray-700 p-3 text-[14px]">
                <p className="font-mono text-[12px] uppercase tracking-wide text-gray-500">{ESTIMATE_LABEL}</p>
                {est.otherEmpty ? <p className="text-gray-200">{emptyText(sideWord(1 - side))}</p> : (
                  <>
                    <p className="text-gray-200">{estimateWin(sideWord(side), kas(est.ifWin), kas(stake.sompi), kas(est.ifWin - stake.sompi))}</p>
                    <p className="text-gray-400">{estimateLose(sideWord(side))}</p>
                  </>
                )}
                <p className="text-gray-200">+ 1 KAS {DEPOSIT}.</p>
                <p className="text-[13px] text-gray-500">{ESTIMATE_NOTE}</p>
              </div>
              <p className="text-[14px] text-gray-400">
                Leaves the wallet now: {kas(leaves)}: the stake of {kas(stake.sompi)}, the 1 KAS deposit, and a fee allowance of {kas(allowance)} for the transaction that places it.{' '}
                {allowance > usual && `${dearAllowanceText(kas(usual), kas(ceiling))} `}
              </p>
            </>
          )}
          {progress && <p className="font-mono text-[13px] text-gray-300">{progress}</p>}
          {result?.ok && <p className={notice}>{result.ok}</p>}
          {result?.error && <p className={notice}>Not sent: {result.error}</p>}
          <details className="border-t border-gray-800 pt-3">
            <summary className="cursor-pointer text-[14px] text-gray-300">{ADVANCED}</summary>
            <div className="mt-3 space-y-3">
              <p className="text-[14px] text-gray-400">{SUBMIT_MYSELF_TEXT} {SIGNED_BET_RULE}</p>
              <button type="button" className={secondary} disabled={!stake.sompi || !!progress || !!ready} onClick={() => act('prepare')}>Submit it myself</button>
              {ready && (
                <div className="space-y-2 border border-gray-700 p-3">
                  <p className="text-[14px] text-gray-300">{sideWord(ready.side)}: {sweepReadyText(kas(ready.coin.utxo.amount), kas(ready.stake), kas(ready.coin.utxo.amount - ready.stake - KAS))} {cancelText(cancelFee)}</p>
                  <div className="flex flex-wrap gap-3">
                    <button type="button" className={secondary} disabled={!!progress} onClick={() => finish('sweep')}>Submit it into this market</button>
                    <button type="button" className={secondary} disabled={!!progress} onClick={() => finish('cancel')}>Cancel: back to the wallet</button>
                  </div>
                </div>
              )}
            </div>
          </details>
        </form>
      )}
    </div>
  );
}

export default function Predict() {
  const [wallet0, setWallet0] = useState(null);
  const [secret0, setSecret0] = useState(null);
  const [ext, setExt] = useState(null);   // {extension, wallet}: a wallet extension that keeps its own key
  const p = usePredict(ext ? ext.wallet : wallet0, ext ? null : secret0, ext);
  const own = useWalletSession(p);
  useEffect(() => { setWallet0(own.wallet); setSecret0(own.secret); }, [own.wallet, own.secret]);
  const connect = (extension, wallet) => { own.lock(); setExt({ extension, wallet }); };
  const session = ext ? { wallet: ext.wallet, secret: null, external: ext.extension, lock: () => setExt(null), open: own.open, connect } : { ...own, connect };
  const [chosen, setChosen] = useState(null);
  const [note, setNote] = useState(null);
  const run = async (what, work) => {
    setNote(`${what}…`);
    try { const done = await work(); setNote(`${what}: sent ${done.txid}`); p.refresh(); } catch (e) { setNote(`${what}: not sent. ${reason(e)}`); }
  };
  const open = p.markets.filter((m) => phase(m, p.daa).bets).sort((a, b) => a.betting_ends_daa - b.betting_ends_daa);
  const rest = p.markets.filter((m) => !phase(m, p.daa).bets);
  const picked = p.markets.find((m) => m.id === chosen) || open[0];
  const keeper = p.status?.keeper;
  const usual = p.module?.bet_allowance || 0;
  const ceiling = p.module?.max_bet_allowance || usual;
  const full = congestion(p.status, betAllowance(p.status, usual, ceiling));
  // the bet coins this page made (lib/predict/betcoins.mjs), and apart from them the coins that only have a bet coin's
  // amount: a payout can have it too, so those are listed as ones that may be a bet coin (owner, 2026-12-30)
  const betCoins = p.betCoins;
  const maybe = mayBeBetCoins(p.coins, p.records, p.mine.paid.map((x) => x.paid.txid), usual, ceiling);
  // what the relay says of a relayed bet whose coin is still here: its own words, or that it waits for the sweep
  // (the keeper's notes: "queued at the gate", "taken", "taken; waiting: …", "swept in transaction …", "dropped: …")
  const relayWord = (n) => {
    const s = p.relayed[n];
    if (!s || /^(queued|taken$)/.test(s)) return RELAYED_WAITING;
    return s.startsWith('taken; waiting: ') ? `${RELAYED_WAITING} (${s.slice('taken; waiting: '.length)})` : `relayed: ${s}`;
  };

  return (
    <>
      <Head>
        <title>Prediction market (testnet) — k402</title>
        <meta name="description" content="A pari-mutuel prediction market on Kaspa testnet-10. Test fixture: prices signed by a test key. Research software, not a product." />
        {/* owner, 2026-12-15: for invited testers only; not linked, not indexed, not in the llms files */}
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <main className={`${PAGE} space-y-10 py-8 sm:space-y-12 sm:py-12 lg:py-16`}>
        <Section mark="0" top={false} note={STAGE}>
          <h1 className={H1}>Prediction market, on testnet</h1>
          <div className="mt-4 max-w-[80ch] border-2 border-gray-300 p-3 sm:mt-5 sm:p-4">
            <p className="font-mono text-[12px] uppercase tracking-wide text-gray-300">{TEST_MARKET} · testnet-10</p>
            <p className="mt-2 text-[15px] leading-snug text-gray-100 sm:text-[16px] sm:leading-relaxed">{TOP_WARNING}</p>
            <p className="mt-2 font-mono text-[12px] text-gray-500">{FIXTURE}. {DISCLAIMERS.research} {DISCLAIMERS.advice}</p>
          </div>
          <details className="mt-4 max-w-[80ch]">
            <summary className="cursor-pointer text-[14px] text-gray-300">How it works</summary>
            <p className="mt-3 max-w-[66ch] text-[15px] leading-relaxed text-gray-300">{HOW_IT_WORKS}</p>
            <p className="mt-3 text-[14px] text-gray-400">{PRICE_RULE}</p>
            <p className="mt-3 text-[14px] text-gray-400">{RUNS} {REPORT}</p>
          </details>
          {!GATE_URL && <p className={`${notice} mt-3 max-w-[80ch]`}>This page is not connected to a gate. Nothing can be read or sent.</p>}
          {p.failure && <p className={`${notice} mt-3 max-w-[80ch]`}>{p.failure}</p>}
          {p.status?.unreachable && <p className={`${notice} mt-3 max-w-[80ch]`}>Node unavailable: {p.status.unreachable}. Stakes already in markets are safe; they can be collected or refunded when the gate is back.</p>}
          {p.status?.refused && <p className={`${notice} mt-3 max-w-[80ch]`}>{gateRefusedText(p.status.refused)}</p>}
          {keeper?.state === 'stopped' && <p className={`${notice} mt-3 max-w-[80ch]`}>The keeper is stopped: {keeper.why}. No new markets or prices until it resumes. You can still submit, collect and refund yourself.</p>}
          {full.absent && <p className={`${notice} mt-3 max-w-[80ch]`}>{absentText(full.absent)}</p>}
          {full.busy && <p className={`${notice} mt-3 max-w-[80ch]`}>{busyText(full.times)}{full.relayOff ? ` ${relayOffText(kas(full.relayOff.allowance), kas(full.relayOff.cost))}` : ''}</p>}
          {full.noMarket && open.length === 0 && <p className={`${notice} mt-3 max-w-[80ch]`}>{NO_MARKET}</p>}
          {full.alarms.length > 0 && <p className={`${notice} mt-3 max-w-[80ch]`}>The keeper reports: {full.alarms.join('; ')}.</p>}
        </Section>

        <Section mark="1">
          <h2 className={H2}>Markets</h2>
          {open.length === 0 ? <p className="mt-4 text-[14px] text-gray-400">No market is taking bets right now.</p> : (
            <>
            <div className="mt-4 hidden sm:block">
              <table className="w-full border-collapse text-[14px]">
                <thead><tr><th className={head}>question</th><th className={head}>Above</th><th className={head}>Below</th><th className={head}>Room left</th><th className={head}>betting closes</th><th className={head} /></tr></thead>
                <tbody className="tabular-nums">
                  {open.map((m) => (
                    <tr key={m.id} data-start={m.start_daa}>
                      <td className={cell}><span className={badge}>{TEST_MARKET}</span>{plainQuestion(m, p.daa)}<LineSet m={m} daa={p.daa} /></td>
                      <td className={`${cell} whitespace-nowrap font-mono`}>{kas(m.above_committed + m.above_pending)}</td>
                      <td className={`${cell} whitespace-nowrap font-mono`}>{kas(m.below_committed + m.below_pending)}</td>
                      <td className={`${cell} whitespace-nowrap font-mono`}>{kas(m.cap - m.held)}</td>
                      <td className={`${cell} whitespace-nowrap font-mono`}>{clock(m.relay_stops_daa ?? m.betting_ends_daa - 300, p.daa)}<div className="text-[12px] text-gray-500">{fromNow(m.relay_stops_daa ?? m.betting_ends_daa - 300, p.daa)}</div></td>
                      <td className={cell}><button type="button" className={secondary} onClick={() => setChosen(m.id)}>{m.id === (picked && picked.id) ? 'Chosen' : 'Bet'}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 space-y-3 sm:hidden">
              {open.map((m) => (
                <div key={m.id} data-start={m.start_daa} className="space-y-2 border border-gray-800 p-3 text-[14px]">
                  <div><span className={badge}>{TEST_MARKET}</span>{plainQuestion(m, p.daa)}<LineSet m={m} daa={p.daa} /></div>
                  <p className="font-mono text-[13px] text-gray-300">Above {kas(m.above_committed + m.above_pending)} · Below {kas(m.below_committed + m.below_pending)} · Room left {kas(m.cap - m.held)}</p>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[13px] text-gray-400">Betting closes {clock(m.relay_stops_daa ?? m.betting_ends_daa - 300, p.daa)} ({fromNow(m.relay_stops_daa ?? m.betting_ends_daa - 300, p.daa)})</span>
                    <button type="button" className={secondary} onClick={() => setChosen(m.id)}>{m.id === (picked && picked.id) ? 'Chosen' : 'Bet'}</button>
                  </div>
                </div>
              ))}
            </div>
            </>
          )}
          {open.length > 0 && <p className="mt-3 text-[13px] text-gray-500">Each line is our keeper’s reading when the market opened, not the current price. {PRICE_ELSEWHERE} <a className={LINK} href={LINKS.kasPrice} target="_blank" rel="noreferrer">CoinGecko</a>.</p>}
          {p.hidden > 0 && <p className={`${notice} mt-3`}>{p.hidden} market{p.hidden === 1 ? '' : 's'} from the index did not fit this page&rsquo;s pins and {p.hidden === 1 ? 'is' : 'are'} not shown.</p>}
          {rest.length > 0 && (
            <details className="mt-6">
              <summary className="cursor-pointer text-[14px] text-gray-300">Markets no longer taking bets ({rest.length})</summary>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-[14px]">
                  <thead><tr><th className={head}>question</th><th className={head}>Above</th><th className={head}>Below</th><th className={head}>late</th><th className={head}>state</th><th className={head} /></tr></thead>
                  <tbody className="tabular-nums">
                    {rest.map((m) => {
                      const state = phase(m, p.daa);
                      return (
                        <tr key={m.id} data-start={m.start_daa}>
                          <td className={cell}><span className={badge}>{TEST_MARKET}</span>{plainQuestion(m, p.daa)}</td>
                          <td className={`${cell} font-mono`}>{kas(m.above_committed + m.above_pending)}</td>
                          <td className={`${cell} font-mono`}>{kas(m.below_committed + m.below_pending)}</td>
                          <td className={`${cell} font-mono`}>{kas(m.late)}</td>
                          <td className={cell}>{state.text}{m.quarantined && <div className="text-[13px] text-gray-500">{m.quarantined.note}</div>}</td>
                          <td className={cell}>{state.key === 'refundable' && session.wallet && <button type="button" className={secondary} title={REFUND_RULE} onClick={() => run('Refund', () => p.actions.refund(m.id))}>Refund this market</button>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {rest.some((m) => phase(m, p.daa).key === 'refundable') && <p className="mt-3 max-w-[80ch] text-[14px] text-gray-400">{REFUND_RULE}</p>}
            </details>
          )}
        </Section>

        <Section mark="2" note={picked ? 'the market you chose' : 'choose a market'}>
          <h2 className={H2}>Bet</h2>
          {picked ? <Bet key={picked.id} p={p} market={picked} session={session} onDone={p.refresh} /> : <p className="mt-4 text-[14px] text-gray-400">Press Bet next to a market above.</p>}
        </Section>

        <Section mark="3" note="by this wallet’s key">
          <h2 className={H2}>My bets</h2>
          {!session.wallet ? <p className="mt-4 text-[14px] text-gray-400">Open the wallet below to see your bets.</p> : (
            <>
              {p.mine.positions.length === 0 && p.mine.paid.length === 0 && <p className="mt-4 text-[14px] text-gray-400">This wallet has no bet.</p>}
              {p.mine.positions.length > 0 && (() => {
                // one row per open bet; a table on wider screens, a card each on a phone (owner, 2026-12-30: Collect
                // visible without scrolling sideways)
                const rows = p.mine.positions.map((x) => {
                  const m = p.markets.find((y) => y.id === x.market);
                  const state = m ? phase(m, p.daa) : null;
                  return { x, m, decided: m && m.status !== 0, what: `${x.at_display_depth ? (x.on_time ? 'on time' : 'late') : 'accepted · awaiting confirmation'}${state ? `; market ${state.text}` : ''}` };
                });
                const collect = (x) => <span className="inline-flex flex-wrap items-center gap-2"><button type="button" className={secondary} onClick={() => run('Collect', () => p.actions.settle(x.market))}>Collect</button><span className="text-[12px] text-gray-500">fee {COLLECT_FEE}; free if you wait for our keeper</span></span>;
                const late = (x) => !x.on_time && <div className={`${notice} mt-2`}>{lateText(clock(x.accepted_daa, p.daa), clock(x.betting_ended_daa, p.daa))}</div>;
                return (
                  <>
                    <div className="mt-4 hidden sm:block">
                      <table className="w-full border-collapse text-[14px]">
                        <thead><tr><th className={head}>market</th><th className={head}>side</th><th className={head}>stake</th><th className={head}>state</th><th className={head} /></tr></thead>
                        <tbody className="tabular-nums">
                          {rows.map(({ x, m, decided, what }) => (
                            <tr key={x.outpoint}>
                              <td className={cell}><span className={badge}>{TEST_MARKET}</span>{m ? plainQuestion(m, p.daa) : x.market.slice(0, 16)}</td>
                              <td className={`${cell} font-mono`}>{x.side === 0 ? 'Above' : 'Below'}</td>
                              <td className={`${cell} whitespace-nowrap font-mono`}>{kas(x.stake)}<div className="text-[12px] text-gray-500">+ 1 KAS {DEPOSIT}</div></td>
                              <td className={cell}>{what}{late(x)}</td>
                              <td className={cell}>{decided && collect(x)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="mt-4 space-y-3 sm:hidden">
                      {rows.map(({ x, m, decided, what }) => (
                        <div key={x.outpoint} className="space-y-2 border border-gray-800 p-3 text-[14px]">
                          <div><span className={badge}>{TEST_MARKET}</span>{m ? plainQuestion(m, p.daa) : x.market.slice(0, 16)}</div>
                          <p className="font-mono text-[13px] text-gray-300">{x.side === 0 ? 'Above' : 'Below'} · {kas(x.stake)} + 1 KAS {DEPOSIT}</p>
                          <p className="text-[13px] text-gray-400">{what}</p>
                          {late(x)}
                          {decided && <div>{collect(x)}</div>}
                        </div>
                      ))}
                    </div>
                    <p className="mt-3 text-[14px] text-gray-400">{COLLECT_TEXT}</p>
                  </>
                );
              })()}
              {p.mine.paid.length > 0 && (
                <>
                  <div className="mt-6 hidden sm:block">
                    <table className="w-full border-collapse text-[14px]">
                      <thead><tr><th className={head}>collected bet</th><th className={head}>stake</th><th className={head}>paid out of the market</th><th className={head}>state</th></tr></thead>
                      <tbody className="tabular-nums">
                        {p.mine.paid.map((x) => (
                          <tr key={x.paid.position.transactionId + x.paid.position.index}>
                            <td className={`${cell} font-mono`}>{x.paid.side === 0 ? 'Above' : 'Below'} · {String(x.paid.market).slice(0, 16)}…</td>
                            <td className={`${cell} font-mono`}>{kas(x.paid.stake)}</td>
                            <td className={`${cell} font-mono`}>{kas(x.paid.amount)}<div className="text-[12px] text-gray-500">and the 1 KAS deposit</div></td>
                            <td className={cell}>{x.at_display_depth ? 'paid' : 'paying · awaiting confirmation'}{x.late && <div className={`${notice} mt-2`}>{x.late}</div>}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-6 space-y-2 sm:hidden">
                    <p className="text-[13px] text-gray-500">Collected bets</p>
                    {p.mine.paid.map((x) => (
                      <div key={x.paid.position.transactionId + x.paid.position.index} className="border border-gray-800 p-3 font-mono text-[13px] text-gray-300">
                        {x.paid.side === 0 ? 'Above' : 'Below'} · stake {kas(x.paid.stake)} · paid {kas(x.paid.amount)} and the 1 KAS deposit · {x.at_display_depth ? 'paid' : 'paying · awaiting confirmation'}
                        {x.late && <div className={`${notice} mt-2`}>{x.late}</div>}
                      </div>
                    ))}
                  </div>
                </>
              )}
              {betCoins.length > 0 && (
                <div className="mt-6 space-y-2">
                  <p className="text-[14px] text-gray-400">{BET_COINS} {SIGNED_BET_RULE} {cancelText(cancelFee)}</p>
                  {betCoins.map(({ record, coin: c }) => {
                    const m = p.markets.find((y) => y.id === record.market);
                    const open = m && phase(m, p.daa).bets;
                    return (
                      <div key={c.outpoint} className="flex flex-wrap items-center gap-3 font-mono text-[13px] text-gray-200">
                        <span>{kas(c.coin.utxo.amount)} · {record.side === 0 ? 'Above' : 'Below'} · {m ? plainQuestion(m, p.daa) : `${String(record.market).slice(0, 16)}…`} · {record.how === 'relay' ? (Number.isInteger(record.relayed) ? relayWord(record.relayed) : 'signed for the relay') : 'to submit yourself'}</span>
                        {record.how === 'sweep' && open && <button type="button" className={secondary} onClick={() => run('Submit', () => p.actions.sweepCoin(record.market, record.side, record.stake, c.coin, () => {}))}>Submit it into this market</button>}
                        <button type="button" className={secondary} onClick={() => run('Cancel', () => p.actions.cancel(c.coin))}>Cancel: back to the wallet</button>
                      </div>
                    );
                  })}
                </div>
              )}
              {maybe.length > 0 && (
                <div className="mt-6 space-y-2">
                  <h3 className="text-[14px] text-gray-200">{MAYBE_BET_COINS}</h3>
                  <p className="text-[14px] text-gray-400">{MAYBE_BET_COIN_TEXT} {cancelText(cancelFee)}</p>
                  {maybe.map((c) => (
                    <div key={c.outpoint} className="flex flex-wrap items-center gap-3 font-mono text-[13px] text-gray-200">
                      <span>{kas(c.coin.utxo.amount)} · {c.coin.outpoint.transactionId.slice(0, 16)}…:{c.coin.outpoint.index}</span>
                      <button type="button" className={secondary} onClick={() => run('Cancel', () => p.actions.cancel(c.coin))}>Cancel: back to the wallet</button>
                    </div>
                  ))}
                </div>
              )}
              {note && <p className={`${notice} mt-4`}>{note}</p>}
            </>
          )}
        </Section>

        <Section mark="4" note={session.external ? `${session.external.name}, in this browser` : 'the site’s own wallet, or a wallet extension'}>
          <h2 className={H2}>Wallet</h2>
          <p className="mt-2 text-[14px] text-gray-400">{WALLETS} {DEPOSIT_TEXT}</p>
          <div className="mt-4"><Wallet p={p} session={session} /></div>
        </Section>

        <Section mark="5" note="for the curious">
          <details>
            <summary className="cursor-pointer text-[16px] text-gray-200">{DETAILS}: keeper, node, price and pins</summary>
            <p className="mt-4 max-w-[80ch] font-mono text-[12px] text-gray-500">{FIXTURE}. {DISCLAIMERS.research} {DISCLAIMERS.advice}</p>
            <p className="mt-4 max-w-[80ch] text-[14px] text-gray-400">{PRICE_RULE}</p>
            <Facts className="mt-4" rows={[
              ['keeper', keeper ? keeper.state : '…', keeper?.why || 'opens markets, publishes the test prices, resolves, collects what nobody collected, closes'],
              ['node', p.status?.node ? (p.status.node.synced ? 'synced' : 'not synced') : '…', `our testnet-10 node, through the gate; virtual DAA ${p.daa || '…'}`],
              ['market build', <span key="b" className="break-all">{MARKET_BUILD}</span>, 'the compiled covenant this page builds against'],
              ['factory', <span key="f" className="break-all">{FACTORY}</span>, 'the first output of the factory every market here descends from'],
              ['mock oracle', <span key="o" className="break-all">{ORACLE_ID}</span>, TRUST],
              ['client module', <span key="w" className="break-all">{WASM_SOURCE.sha256['predict_client_wasm_bg.wasm']}</span>, `built from ${WASM_SOURCE.repo} at ${WASM_SOURCE.commit.slice(0, 7)}; signs in this browser`],
            ]} />
            <p className="mt-4 max-w-[80ch] text-[14px] text-gray-400">{INDEX_TRUST}</p>
          </details>
        </Section>
      </main>
    </>
  );
}
