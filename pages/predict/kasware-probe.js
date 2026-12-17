// A probe, not a feature: can the KasWare extension sign one bet of the tester release (TEST FIXTURE market,
// testnet-10)? It asks KasWare for a SINGLE | ANYONECANPAY signature over one bet coin and one Position of a
// covenant transaction, then checks that signature with the same client code the relay's checks rest on.
// Nothing is handed to the relay. The one thing it sends, if asked, is a payment from the wallet to itself.
import Head from 'next/head';
import { useRef, useState } from 'react';
import { DISCLAIMERS } from '../../lib/story';
import { H1, PAGE, Section, notice } from '../../components/Ledger';
import { secondary } from '../../components/kusd/app/ui';
import { GATE_URL } from '../../components/predict/usePredict';
import { toSdkTransaction } from '../../lib/kusd/app/sdk-tx.mjs';
import { FIXTURE } from '../../lib/predict/copy.mjs';
import { gate, phase, kas, KAS } from '../../lib/predict/api.mjs';
import { PINNED } from '../../lib/predict/pins.mjs';

const STAKE = KAS;

export default function KaswareProbe() {
  const [log, setLog] = useState([]);
  const [busy, setBusy] = useState(false);
  const state = useRef({});
  const say = (step, data) => setLog((l) => [...l, { step, ...data }]);
  const load = async () => {
    const s = state.current;
    if (!s.client) {
      s.client = await import(/* webpackIgnore: true */ '/predict-wasm/predict_client_wasm.js');
      await s.client.default({ module_or_path: '/predict-wasm/predict_client_wasm_bg.wasm' });
      s.sdk = await import(/* webpackIgnore: true */ '/kaspa-rpc/kaspa.js');
      await s.sdk.default({ module_or_path: '/kaspa-rpc/kaspa_bg.wasm' });
      s.ask = (request) => { const a = JSON.parse(s.client.call(JSON.stringify(request))); if (a.error) throw new Error(a.error); return a.ok; };
      s.version = s.ask({ do: 'version' });
    }
    return s;
  };
  const run = (step, work) => async () => {
    setBusy(true);
    try { say(step, { ok: await work(await load()) }); } catch (e) { say(step, { error: String(e?.message || e) }); } finally { setBusy(false); }
  };
  const connect = run('connect', async (s) => {
    if (!window.kasware) throw new Error('no KasWare in this browser (window.kasware is missing)');
    const accounts = await window.kasware.requestAccounts();
    const publicKey = await window.kasware.getPublicKey();
    let network = null;
    try { network = await window.kasware.getNetwork(); } catch (e) { network = `getNetwork failed: ${e?.message || e}`; }
    // a compressed key is 33 bytes; the bettor's key is its last 32
    s.xonly = publicKey.length === 66 ? publicKey.slice(2) : publicKey;
    s.address = accounts[0];
    s.script = `20${s.xonly}ac`;
    if (!String(s.address).startsWith('kaspatest:')) throw new Error(`KasWare is not on a testnet: its address is ${s.address}. Switch it to testnet-10.`);
    return { address: s.address, publicKey, network, methods: Object.keys(window.kasware).filter((k) => typeof window.kasware[k] === 'function').sort() };
  });
  const coinValue = (s) => STAKE + KAS + s.version.bet_allowance;
  const makeCoin = run('bet coin', async (s) => {
    if (!s.address) throw new Error('connect first');
    // KasWare answers with the whole transaction as JSON text, not with its id
    const answer = await window.kasware.sendKaspa(s.address, coinValue(s));
    let txid = answer;
    try { txid = JSON.parse(answer).id || answer; } catch (e) { /* an id as it is */ }
    return { sent_to_self: kas(coinValue(s)), txid };
  });
  const sign = run('sign', async (s) => {
    if (!s.xonly) throw new Error('connect first');
    const markets = await gate(GATE_URL, '/v1/markets');
    if (markets.code !== 200) throw new Error(markets.body?.error || 'the gate cannot be read');
    const market = markets.body.markets.find((m) => phase(m, markets.body.virtual_daa).bets && s.ask({ do: 'check_market', market: m.cell, pinned: PINNED }).problems.length === 0);
    if (!market) throw new Error('no market is open for betting right now');
    const coins = await gate(GATE_URL, `/v1/coins?script=${s.script}`);
    const coin = coins.body?.coins?.map((c) => c.coin).find((c) => c.utxo.amount === coinValue(s));
    if (!coin) throw new Error(`the wallet holds no coin of exactly ${kas(coinValue(s))} yet: make the bet coin and wait for it to confirm`);
    const unsigned = s.ask({ do: 'unsigned_bet', bettor: s.xonly, market: market.cell, side: 0, stake: STAKE, coin });
    const out = { market: market.id, digest_to_sign: unsigned.digest, txid: unsigned.txid };
    // the transaction as the Kaspa SDK holds it: the id must not change on the way to the wallet
    // (a wallet signs over each input's own entry, so the entries travel with the transaction)
    const entries = [market.cell.utxo, coin.utxo];
    const base = toSdkTransaction(unsigned.transaction, s.sdk);
    const spk = (hex) => ({ version: parseInt(hex.slice(0, 4), 16), script: hex.slice(4) });
    const sdkTx = new s.sdk.Transaction({
      version: unsigned.transaction.version,
      inputs: unsigned.transaction.inputs.map((i, n) => ({
        previousOutpoint: i.previousOutpoint, signatureScript: i.signatureScript, sequence: BigInt(i.sequence), sigOpCount: 0, computeBudget: i.computeBudget,
        utxo: { outpoint: i.previousOutpoint, amount: BigInt(entries[n].amount), scriptPublicKey: spk(entries[n].scriptPublicKey), blockDaaScore: BigInt(entries[n].blockDaaScore), isCoinbase: false, ...(entries[n].covenantId ? { covenantId: entries[n].covenantId } : {}) },
      })),
      outputs: base.outputs, lockTime: 0n, subnetworkId: unsigned.transaction.subnetworkId, gas: 0n, payload: unsigned.transaction.payload,
    });
    out.sdk_txid = String(sdkTx.id);
    out.sdk_keeps_the_txid = out.sdk_txid === unsigned.txid;
    const txJsonString = sdkTx.serializeToSafeJSON();
    out.request_bytes = txJsonString.length;
    // KasWare wants { index, sighashType } (its own words, 2026-12-02). Whether the type is the SDK's enum or the
    // byte that ends the signature (0x84) is not documented: ask with the enum, and with the byte if it refuses.
    let signed;
    out.attempts = [];
    for (const [named, sighashType] of [['the SDK enum', s.sdk.SighashType.SingleAnyOneCanPay], ['the byte 0x84', 0x84]]) {
      try {
        signed = await window.kasware.signPskt({ txJsonString, options: { signInputs: [{ index: unsigned.sign_input, sighashType }] } });
        out.attempts.push({ sighashType, named, answered: true });
        break;
      } catch (e) {
        out.attempts.push({ sighashType, named, error: String(e?.message || JSON.stringify(e)) });
      }
    }
    if (signed === undefined) throw new Error(`KasWare refused or could not sign: ${JSON.stringify(out.attempts)} (asked for input 1, SINGLE | ANYONECANPAY, digest ${unsigned.digest})`);
    out.kasware_answer_bytes = String(signed).length;
    let script = null;
    try {
      const parsed = typeof signed === 'string' ? JSON.parse(signed) : signed;
      const input = (parsed.inputs || parsed.tx?.inputs || [])[unsigned.sign_input];
      script = input?.signatureScript || input?.signature_script || null;
    } catch (e) { out.answer_not_json = String(signed).slice(0, 200); }
    out.signature_script = script;
    out.kasware_answer_start = String(typeof signed === 'string' ? signed : JSON.stringify(signed)).slice(0, 300);
    if (!script || script.length < 132) throw new Error(`KasWare answered, but input 1 carries no signature: ${JSON.stringify(out).slice(0, 600)}`);
    // a pushed signature: one length byte (0x41), 64 bytes, and the signature-hash type
    const bytes = script.match(/../g).map((h) => parseInt(h, 16)).slice(1, 66);
    out.sighash_type_byte = bytes[64];
    const bet = { market: market.id, bettor: s.xonly.match(/../g).map((h) => parseInt(h, 16)), side: 0, stake: STAKE, coin, signature: bytes };
    try { out.verifies = s.ask({ do: 'verify_bet', market: market.cell, bet }).verifies; } catch (e) { out.verifies = false; out.why_not = e.message; }
    out.verdict = out.verifies ? 'VERIFIED: KasWare’s signature sweeps this bet' : 'NOT VERIFIED: the signature does not sweep this bet';
    return out;
  });
  return (
    <>
      <Head><title>KasWare probe (testnet) — k402</title><meta name="robots" content="noindex" /></Head>
      <main className={`${PAGE} space-y-10 py-12`}>
        <Section mark="0" top={false} note={<>{DISCLAIMERS.research} {DISCLAIMERS.advice}</>}>
          <h1 className={H1}>KasWare probe</h1>
          <p className={`${notice} mt-5 max-w-[80ch]`}>{FIXTURE}. {DISCLAIMERS.research} {DISCLAIMERS.advice}</p>
          <p className="mt-4 max-w-[80ch] text-[15px] text-gray-300">
            A test of one thing: whether KasWare, on testnet-10, can sign a bet of this market. Step 2 sends {kas(2.06 * KAS)} from the wallet to
            itself, to make the exact bet coin. Step 3 asks for one signature and checks it. Nothing is handed to the relay, and no bet is placed.
          </p>
          {!GATE_URL && <p className={`${notice} mt-3`}>This page is not connected to a gate.</p>}
        </Section>
        <Section mark="1" note="three steps">
          <div className="flex flex-wrap gap-3">
            <button type="button" className={secondary} disabled={busy} onClick={connect}>1. Connect KasWare</button>
            <button type="button" className={secondary} disabled={busy} onClick={makeCoin}>2. Make the bet coin</button>
            <button type="button" className={secondary} disabled={busy} onClick={sign}>3. Ask KasWare to sign one bet</button>
            <button type="button" className={secondary} onClick={() => navigator.clipboard?.writeText(JSON.stringify(log, null, 1))}>Copy the log</button>
          </div>
          <pre id="probe-log" className="mt-5 overflow-x-auto whitespace-pre-wrap break-all border border-gray-800 bg-panel p-3 font-mono text-[12.5px] text-gray-200">{JSON.stringify(log, null, 1)}</pre>
        </Section>
      </main>
    </>
  );
}
