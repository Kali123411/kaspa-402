// The page's state for /predict: the client module (signs in this browser), the gate (reads the chain and submits),
// and what the open wallet may do. TEST FIXTURE market on testnet-10.
import { useCallback, useEffect, useRef, useState } from 'react';
import { gate, hex } from '../../lib/predict/api.mjs';
import { PINNED, MARKET_BUILD } from '../../lib/predict/pins.mjs';
import { signOne, bytesOf, SIGHASH_ALL, SIGHASH_SINGLE_ANYONECANPAY } from '../../lib/predict/extensions.mjs';
import { load as loadBetCoins, remember, prune, held, signedForRelay } from '../../lib/predict/betcoins.mjs';

export const GATE_URL = process.env.NEXT_PUBLIC_PREDICT_GATE || '';
const POLL_MS = 3000;
// the bet coins this page made are remembered in this browser (lib/predict/betcoins.mjs); storage that is blocked
// means none is remembered, and none is offered for a cancel or a sweep
const store = () => { try { return window.localStorage; } catch { return null; } };

// `ext` is an extension wallet that keeps its own key ({extension, wallet}); with it `secret` is null and every
// signature is asked of the extension, one at a time, and checked by the client module before anything is sent.
export default function usePredict(wallet, secret, ext = null) {
  const [module, setModule] = useState(null);
  const [failure, setFailure] = useState(null);
  const [status, setStatus] = useState(null);
  const [markets, setMarkets] = useState([]);
  const [hidden, setHidden] = useState(0);
  const [daa, setDaa] = useState(0);
  const [mine, setMine] = useState({ positions: [], paid: [] });
  const [coins, setCoins] = useState([]);
  const [records, setRecords] = useState([]);
  const [relayed, setRelayed] = useState({});   // the relay's word on each relayed bet whose coin is still the wallet's
  const moduleRef = useRef(null);
  const sdkRef = useRef(null);

  // one JSON request to the client module; the key is passed in and never leaves the page
  const ask = useCallback((request) => {
    const answer = JSON.parse(moduleRef.current.call(JSON.stringify(request)));
    if (answer.error) throw new Error(answer.error);
    return answer.ok;
  }, []);
  /** {address, xonly, script} of a key, as useWalletSession and the keystore expect it */
  const walletOf = useCallback((s) => {
    const w = ask({ do: 'wallet', secret: s });
    return { address: w.address, xonly: w.pubkey, script: w.script };
  }, [ask]);
  /** the kusd keystore's validator shape: a JSON string with `error` for a key that is none */
  const validate = useCallback((s) => {
    try { return JSON.stringify(walletOf(s)); } catch (e) { return JSON.stringify({ error: e.message }); }
  }, [walletOf]);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const m = await import(/* webpackIgnore: true */ '/predict-wasm/predict_client_wasm.js');
        await m.default({ module_or_path: '/predict-wasm/predict_client_wasm_bg.wasm' });
        const version = JSON.parse(m.call(JSON.stringify({ do: 'version' }))).ok;
        if (version.market_build !== MARKET_BUILD) throw new Error('the client module is not of the pinned market build');
        moduleRef.current = m;
        if (live) setModule(version);
      } catch (e) {
        if (live) setFailure(`the client module did not load: ${e.message}`);
      }
    })();
    return () => { live = false; };
  }, []);

  const refresh = useCallback(async () => {
    if (!GATE_URL || !moduleRef.current) return;
    // a tab nobody is looking at asks nothing: the gate allows a client 240 reads a minute, and every open tab
    // of this page asks 80
    if (typeof document !== 'undefined' && document.hidden) return;
    const [s, m] = await Promise.all([gate(GATE_URL, '/v1/status'), gate(GATE_URL, '/v1/markets')]);
    // 429 is the gate's own refusal (its limit per client), not a node that is away
    setStatus(s.code === 200 ? s.body : s.code === 429 ? { refused: s.body?.error || 'too many requests' } : { unreachable: s.body?.error || `the gate answered ${s.code}` });
    if (m.code === 200) {
      // shown only if the local check finds nothing: script, price source, terms and schedule against the pins
      const good = m.body.markets.filter((x) => {
        try { return ask({ do: 'check_market', market: x.cell, pinned: PINNED }).problems.length === 0; } catch { return false; }
      });
      setHidden(m.body.markets.length - good.length);
      setMarkets(good);
      setDaa(m.body.virtual_daa);
    }
    if (wallet) {
      const [p, c] = await Promise.all([gate(GATE_URL, `/v1/positions?bettor=${wallet.xonly}`), gate(GATE_URL, `/v1/coins?script=${wallet.script}`)]);
      if (p.code === 200) setMine({ positions: p.body.positions, paid: p.body.paid });
      if (c.code === 200) {
        setCoins(c.body.coins);
        let kept = [];
        try { kept = prune(store(), wallet.address, c.body.coins); } catch { /* storage blocked */ }
        setRecords(kept);
        // the gate answers for a relayed bet by its number only: it has no lookup from a coin to a bet
        const waiting = held(kept, c.body.coins).map((x) => x.record.relayed).filter(Number.isInteger);
        const said = await Promise.all(waiting.map((n) => gate(GATE_URL, `/v1/bets/${n}`).then((b) => [n, b.code === 200 ? b.body.status : null], () => [n, null])));
        setRelayed(Object.fromEntries(said));
      }
    } else {
      setMine({ positions: [], paid: [] });
      setCoins([]);
      setRecords([]);
      setRelayed({});
    }
  }, [wallet, ask]);
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, POLL_MS);
    const back = () => { if (!document.hidden) refresh(); };
    document.addEventListener('visibilitychange', back);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', back); };
  }, [refresh, module]);

  const submit = useCallback(async (built) => {
    const sent = await gate(GATE_URL, '/v1/tx', built.transaction);
    if (sent.code !== 200) throw new Error(sent.body?.node || sent.body?.error || `the gate answered ${sent.code}`);
    return built.txid;
  }, []);
  /** the Kaspa SDK, only for the text form of a transaction that an extension reads */
  const sdk = useCallback(async () => {
    if (!sdkRef.current) {
      const k = await import(/* webpackIgnore: true */ '/kaspa-rpc/kaspa.js');
      await k.default({ module_or_path: '/kaspa-rpc/kaspa_bg.wasm' });
      sdkRef.current = k;
    }
    return sdkRef.current;
  }, []);
  /** cancel, settle or refund by an extension: asked for unsigned, signed by the wallet, built and checked here */
  const outside = useCallback(async (request, say) => {
    const fields = { ...request, owner: ext.wallet.xonly };
    const unsigned = ask({ do: 'unsigned', ...fields });
    say?.(`asking ${ext.extension.name} for one signature…`);
    const signature = await signOne(ext.extension, window, await sdk(), unsigned, SIGHASH_ALL);
    return ask({ do: 'finish', ...fields, signature });
  }, [ext, ask, sdk]);
  /** a bet signed by an extension (SINGLE | ANYONECANPAY over the bet coin and its Position), checked here */
  const outsideBet = useCallback(async (market, side, stake, coin, say) => {
    const unsigned = ask({ do: 'unsigned_bet', bettor: ext.wallet.xonly, market: market.cell, side, stake, coin });
    say?.(`asking ${ext.extension.name} for one signature…`);
    const signature = await signOne(ext.extension, window, await sdk(), { ...unsigned, entries: [market.cell.utxo, coin.utxo] }, SIGHASH_SINGLE_ANYONECANPAY);
    const bet = { market: market.id, bettor: bytesOf(ext.wallet.xonly), side, stake, coin, signature: bytesOf(signature) };
    ask({ do: 'verify_bet', market: market.cell, bet });
    return bet;
  }, [ext, ask, sdk]);
  const coinsNow = useCallback(async () => {
    const c = await gate(GATE_URL, `/v1/coins?script=${wallet.script}`);
    if (c.code !== 200) throw new Error(`the wallet’s coins could not be read: ${c.body?.error || `the gate answered ${c.code}`}`);
    return c.body.coins.map((x) => x.coin).sort((a, b) => b.utxo.amount - a.utxo.amount);
  }, [wallet]);
  /** The exact bet coin for `stake`: one the wallet already holds, or split out now (and waited for). A coin the
   *  relay may hold a signed bet for is never picked again: the relay could still place that bet. */
  const betCoin = useCallback(async (stake, say, allowance = module.bet_allowance) => {
    const value = stake + 100_000_000 + allowance;
    let kept = [];
    try { kept = loadBetCoins(store(), wallet.address); } catch { /* none remembered */ }
    const fits = (c) => c.utxo.amount === value && !signedForRelay(kept, c);
    let all = await coinsNow();
    let exact = all.find(fits);
    if (exact) return exact;
    if (!all.length || all[0].utxo.amount < value + 20_000_000) throw new Error(`the wallet does not hold enough for this bet: its largest coin is ${((all[0]?.utxo.amount || 0) / 1e8).toFixed(4)} KAS and the bet coin with the split’s fee needs ${((value + 20_000_000) / 1e8).toFixed(2)} KAS in one coin`);
    say('splitting out the exact bet coin…');
    if (ext) await ext.extension.sendToSelf(window, ext.wallet, value);
    else await submit(ask({ do: 'bet_coin', secret, coin: all[0], stake, allowance }));
    for (let i = 0; i < 40 && !exact; i += 1) {
      await new Promise((r) => setTimeout(r, 1500));
      // the coin is on its way: one lookup that fails does not end the wait
      try { all = await coinsNow(); } catch { continue; }
      exact = all.find(fits);
    }
    if (!exact) throw new Error('the bet coin was not confirmed in a minute; nothing else was sent');
    return exact;
  }, [module, coinsNow, submit, ask, secret, ext, wallet]);
  /** keep the record of a bet coin made for `market`, so the page offers it for a cancel (and, made for a sweep of
   *  the wallet's own, for that sweep) after a reload too */
  const note = useCallback((coin, what) => {
    try { remember(store(), wallet.address, coin, what); setRecords(loadBetCoins(store(), wallet.address)); } catch { /* storage blocked */ }
  }, [wallet]);
  const fresh = useCallback(async (id) => {
    const m = await gate(GATE_URL, `/v1/markets/${id}`);
    if (m.code !== 200) throw new Error(`the market could not be read: ${m.body?.error || `the gate answered ${m.code}`}`);
    if (ask({ do: 'check_market', market: m.body.market.cell, pinned: PINNED }).problems.length) throw new Error('this market does not fit the pins');
    return m.body;
  }, [ask]);

  const actions = {
    /** sign a bet and hand it to the relay */
    relay: async (id, side, stake, say, allowance) => {
      const coin = await betCoin(stake, say, allowance);
      note(coin, { market: id, side, stake, how: 'relay' });
      say('signing the bet…');
      const { market } = await fresh(id);
      const bet = ext ? await outsideBet(market, side, stake, coin, say) : ask({ do: 'sign_bet', secret, market: market.cell, side, stake, coin }).bet;
      const queued = await gate(GATE_URL, '/v1/bets', bet);
      if (queued.code !== 202) throw new Error(queued.body?.error || `the relay answered ${queued.code}`);
      note(coin, { market: id, side, stake, how: 'relay', relayed: queued.body.id });
      return { relayed: queued.body.id };
    },
    /** for a sweep of the wallet's own: make the bet coin and stop. The sweep is a second click (sweepCoin), and
     *  until then the coin is the wallet's and can be cancelled (owner, 2026-12-30) */
    prepare: async (id, side, stake, say, allowance) => {
      const coin = await betCoin(stake, say, allowance);
      note(coin, { market: id, side, stake, how: 'sweep' });
      return { coin };
    },
    /** the wallet's own sweep of a bet coin it holds; if someone else's transaction took the market's output first,
     *  once more */
    sweepCoin: async (id, side, stake, coin, say) => {
      for (let attempt = 0; ; attempt += 1) {
        say('building the sweep…');
        const { market } = await fresh(id);
        try {
          const built = ext ? ask({ do: 'sweep_signed', market: market.cell, bet: await outsideBet(market, side, stake, coin, say) }) : ask({ do: 'self_sweep', secret, market: market.cell, side, stake, coin });
          return { txid: await submit(built) };
        }
        catch (e) { if (attempt >= 2 || !/already spent|missing/.test(e.message)) throw e; await new Promise((r) => setTimeout(r, 1500)); }
      }
    },
    settle: async (id) => {
      const { market, positions } = await fresh(id);
      const own = positions.filter((p) => p.bettor === wallet.xonly).slice(0, 8);
      const payer = (await coinsNow())[0];
      if (!payer) throw new Error('the wallet needs a coin for the fee');
      const request = { market: market.cell, positions: own.map((p) => ({ cell: p.cell, bettor: p.bettor, side: p.side, stake: p.stake })), coin: payer };
      return { txid: await submit(ext ? await outside({ action: 'settle', ...request }) : ask({ do: 'settle', secret, ...request })) };
    },
    cancel: async (coin) => ({ txid: await submit(ext ? await outside({ action: 'cancel', coin }) : ask({ do: 'cancel', secret, coin })) }),
    refund: async (id) => {
      const { market, virtual_daa: now } = await fresh(id);
      const payer = (await coinsNow())[0];
      if (!payer) throw new Error('the wallet needs a coin for the fee');
      return { txid: await submit(ext ? await outside({ action: 'refund', market: market.cell, coin: payer, now }) : ask({ do: 'refund', secret, market: market.cell, coin: payer, now })) };
    },
    betStatus: async (id) => (await gate(GATE_URL, `/v1/bets/${id}`)).body?.status,
  };
  const betCoins = held(records, coins);
  return { ready: !!module, module, failure, status, markets, hidden, daa, mine, coins, betCoins, records, relayed, walletOf, validate, actions, refresh, hex };
}
