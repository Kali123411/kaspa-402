// One wallet action on /predict from a real headless browser, against a gate with a keeper beside it (testnet-10,
// TEST FIXTURE market). Each run imports the test wallet, does one thing through the page's own buttons, and
// prints one JSON line with what the page said and the transaction id.
//   KEY_FILE=~/.kaspa-predict-tn10/page-test.key APP=http://127.0.0.1:3020 GATE=http://127.0.0.1:18751 \
//     node scripts/predict-e2e.mjs relay|sweep|cancel|settle|refund <market start DAA> [above|below]
import { readFileSync } from 'node:fs';
import { openBrowser } from './cdp.mjs';

const [action, start, side = 'above'] = process.argv.slice(2);
const APP = process.env.APP || 'http://127.0.0.1:3020';
const GATE = process.env.GATE || 'http://127.0.0.1:18751';
const secret = readFileSync(process.env.KEY_FILE, 'utf8').trim();
const has = (re) => `(${re.toString()}).test(document.body.innerText)`;
const find = async (b, re, ms = 120000) => { await b.waitFor(has(re), ms); return (await b.evaluate('document.body.innerText')).match(re); };
const out = { action, market_start_daa: Number(start) || null, side, at: new Date().toISOString() };
const b = await openBrowser({ width: 1400 });
try {
  await b.goto(`${APP}/predict`);
  await b.waitFor(has(/virtual DAA \d{6,}/), 60000);
  if (process.env.EXT) {
    // A STAND-IN for a wallet extension (EXT=kasware): the same calls, answered in the page with the test
    // key and the Kaspa SDK, as an extension answers them with its own. It shows that the page's side of the
    // conversation works; it says nothing about what the real extension does.
    await b.evaluate(`(async () => {
      const secret = ${JSON.stringify(secret)}, gate = ${JSON.stringify(GATE)};
      const client = await import('/predict-wasm/predict_client_wasm.js'); await client.default({ module_or_path: '/predict-wasm/predict_client_wasm_bg.wasm' });
      const ask = (r) => { const a = JSON.parse(client.call(JSON.stringify(r))); if (a.error) throw new Error(a.error); return a.ok; };
      const me = ask({ do: 'wallet', secret }), version = ask({ do: 'version' });
      window.__asked = [];
      window.__predictStandIn = {};
      // the signature itself is made by this script (Node, @noble/curves) over the digest the page states
      const sign = (json, index, type) => new Promise((resolve) => {
        window.__asked.push({ index, type });
        window.__want = { digest: window.__predictStandIn.digest, type };
        window.__give = (sig) => { const out = JSON.parse(json); out.inputs[index].signatureScript = '41' + sig; window.__want = null; resolve(JSON.stringify(out)); };
      });
      const send = async (to, sompi) => {
        const coins = (await (await fetch(gate + '/v1/coins?script=' + me.script)).json()).coins.map((c) => c.coin).sort((x, y) => y.utxo.amount - x.utxo.amount);
        const built = ask({ do: 'bet_coin', secret, coin: coins[0], stake: Number(sompi) - 100000000 - version.bet_allowance });
        const sent = await fetch(gate + '/v1/tx', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(built.transaction) });
        if (sent.status !== 200) throw new Error('stand-in send: ' + (await sent.text()));
        return built.txid;
      };
      window.kasware = {
        requestAccounts: async () => [me.address], getPublicKey: async () => '02' + me.pubkey, getNetwork: async () => 'kaspa_testnet_10',
        sendKaspa: async (to, sompi) => JSON.stringify({ id: await send(to, sompi) }),
        signPskt: async ({ txJsonString, options }) => sign(txJsonString, options.signInputs[0].index, options.signInputs[0].sighashType),
      };
      return true;
    })()`);
    out.stand_in_for = process.env.EXT;
    const { schnorr } = await import('@noble/curves/secp256k1.js');
    const signer = setInterval(async () => {
      const want = await b.evaluate('JSON.stringify(window.__want || null)').then(JSON.parse).catch(() => null);
      if (!want?.digest) return;
      const sig = Buffer.from(schnorr.sign(Buffer.from(want.digest, 'hex'), Buffer.from(secret, 'hex'))).toString('hex') + want.type.toString(16).padStart(2, '0');
      await b.evaluate(`window.__give(${JSON.stringify(sig)})`).catch(() => {});
    }, 500);
    signer.unref?.();
    out.stop = () => clearInterval(signer);
    await b.click('Connect KasWare');
  } else {
    await b.click('Import a key');
    await b.type('64 hex characters', secret);
    await b.type('a passphrase for this browser', 'e2e-test-passphrase');
    await b.type('the same passphrase again', 'e2e-test-passphrase');
    await b.click('Import the wallet');
  }
  out.wallet = (await find(b, /kaspatest:q[a-z0-9]{50,}/))[0];
  await find(b, /balance\s+[\d.,]+ KAS/);
  // Details and Advanced are closed disclosures (owner, 2026-12-30): open them all before reading them
  const openAll = () => b.evaluate(`document.querySelectorAll('details').forEach((d) => { d.open = true; }); true`);
  await openAll();
  out.daa = Number((await find(b, /virtual DAA (\d+)/))[1]);
  // a market's row (or phone card) carries its window's start DAA as data-start: the words show local times only
  const inRow = (label) => b.evaluate(`(() => { const r = [...document.querySelectorAll('[data-start]')].find(r => r.dataset.start === '${start}' && r.offsetParent !== null && [...r.querySelectorAll('button')].some(x => x.textContent.trim() === ${JSON.stringify(label)})); if (!r) throw new Error('no row with ' + ${JSON.stringify(label)}); [...r.querySelectorAll('button')].find(x => x.textContent.trim() === ${JSON.stringify(label)}).click(); return true; })()`);
  if (action === 'relay' || action === 'sweep' || action === 'cancel') {
    await inRow('Bet');
    await openAll();
    await find(b, /fee\s+2 % of the losing side’s stakes; your stake is never charged/);
    if (side === 'below') await b.evaluate(`document.querySelectorAll('input[type=radio]')[1].click()`);
    await find(b, /Leaves the wallet now: 2\.06 KAS/);
    if (action === 'sweep') {
      // two steps: the bet coin, then the sweep (owner, 2026-12-30)
      await openAll();
      await b.click('Submit it myself');
      await find(b, /The bet coin is made|Not sent: /, 180000);
      if (/The bet coin is made/.test(await b.evaluate('document.body.innerText'))) await b.click('Submit it into this market');
      const m = await find(b, /(?:Sent: ([0-9a-f]{64}))|(?:Not sent: (.*))/, 180000);
      Object.assign(out, m[1] ? { txid: m[1], page: `Sent: ${m[1]}` } : { error: m[2] });
    } else {
      await b.click('Place bet');
      const m = await find(b, /(?:The relay has the bet \(number (\d+)\))|(?:Not sent: (.*))/, 180000);
      if (!m[1]) out.error = m[2];
      else {
        out.relay_number = Number(m[1]);
        out.page = m[0];
        if (action === 'cancel') {
          // the keeper is not sweeping: the bet coin is still the wallet's, and cancelling takes it back
          await b.click('Cancel: back to the wallet');
          const c = await find(b, /Cancel: (?:sent ([0-9a-f]{64})|not sent\. (.*))/, 120000);
          Object.assign(out, c[1] ? { txid: c[1], page: c[0] } : { error: c[2] });
        } else {
          // what the keeper did with it, as the gate reports it
          for (let i = 0; i < 90 && !out.txid && !out.error; i += 1) {
            await new Promise((r) => setTimeout(r, 2000));
            const s = (await (await fetch(`${GATE}/v1/bets/${out.relay_number}`)).json()).status || '';
            const swept = s.match(/swept in transaction ([0-9a-f]{64})/);
            if (swept) out.txid = swept[1];
            else if (s.startsWith('dropped')) out.error = s;
            out.relay_status = s;
          }
        }
      }
    }
  } else if (action === 'settle') {
    await b.click('Collect');
    const m = await find(b, /Collect: (?:sent ([0-9a-f]{64})|not sent\. (.*))/, 180000);
    Object.assign(out, m[1] ? { txid: m[1], page: m[0] } : { error: m[2] });
  } else if (action === 'refund') {
    await inRow('Refund this market');
    const m = await find(b, /Refund: (?:sent ([0-9a-f]{64})|not sent\. (.*))/, 180000);
    Object.assign(out, m[1] ? { txid: m[1], page: m[0] } : { error: m[2] });
  } else throw new Error('relay | sweep | cancel | settle | refund');
  out.stop?.(); delete out.stop;
  if (process.env.EXT) out.signatures_asked = await b.evaluate('JSON.stringify(window.__asked)');
  const errs = b.logs.filter((l) => /^EXCEPTION/.test(l));
  if (errs.length) out.exceptions = errs.join(' | ').slice(0, 300);
} catch (e) {
  out.error = `the script: ${e.message}`.slice(0, 300);
  out.screen = (await b.evaluate('document.body.innerText').catch(() => '')).slice(0, 600);
} finally {
  await b.close();
}
console.log(JSON.stringify(out));
process.exit(out.error ? 1 : 0);
