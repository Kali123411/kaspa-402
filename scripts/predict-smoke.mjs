// Smoke check of /predict from a real headless browser, against a gate (through scripts/predict-dev-proxy.mjs):
// the page renders its fixed words, the client module loads, markets come from the gate and pass the page's own
// check, a wallet can be made, and nothing is logged as an error. It sends nothing to the chain.
//   [APP=http://127.0.0.1:3020] node scripts/predict-smoke.mjs
import { openBrowser } from './cdp.mjs';

const APP = process.env.APP || 'http://127.0.0.1:3020';
const b = await openBrowser({ width: 1400 });
const failures = [];
const has = (re) => `(${re.toString()}).test(document.body.innerText)`;
const openAllInPage = `document.querySelectorAll('details').forEach((d) => { d.open = true; })`;
try {
  await b.goto(`${APP}/predict`);
  // the keeper, node and pins are in the closed Details section (owner, 2026-12-30): open every disclosure to read them
  await b.waitFor(`document.querySelectorAll('details').length > 0`, 45000);
  const openAll = () => b.evaluate(`document.querySelectorAll('details').forEach((d) => { d.open = true; }); true`);
  await openAll();
  for (const re of [/TEST FIXTURE — prices signed by a test key, not a real oracle/, /TN10 testnet research software\. Not audited\. Not a product\. Not for real value\./, /Not financial advice\./, /virtual DAA \d{6,}/, /keeper\s+(running|stopped|unknown)/, /node\s+synced/]) {
    try { await b.waitFor(`(${openAllInPage}, ${has(re)})`, 45000); } catch { failures.push(`missing ${re}`); }
  }
  const text = await b.evaluate('document.body.innerText');
  const rows = await b.evaluate(`[...document.querySelectorAll('tbody tr')].map(r => r.innerText.replace(/\\s+/g, ' ')).filter(Boolean).join('\\n')`);
  console.log(rows || '(no market rows)');
  // every market row carries the short label (owner, 2026-12-30); the fixture line is in the top box and in Details
  const markets = (rows.match(/Will KAS’s price over/g) || []).length;
  const labelled = (rows.match(/Test market/g) || []).length;
  if (markets === 0) failures.push('no market from the gate is shown');
  if (labelled !== markets) failures.push(`${markets} market rows, ${labelled} Test market labels`);
  if (!/Line set (at \S+|when this market opened)/.test(rows)) failures.push('no market says when its line was set');
  if (/did not fit this page’s pins/.test(text)) failures.push('a market from the gate failed the page’s own check');
  // a wallet: made in the browser, sealed, opened; its testnet address is shown
  await b.type('a passphrase for this browser', 'smoke-test-passphrase');
  await b.type('the same passphrase again', 'smoke-test-passphrase');
  await b.click('Make the wallet');
  try { await b.waitFor(has(/kaspatest:q[a-z0-9]{50,}/), 60000); } catch { failures.push('the wallet did not open'); }
  try { await b.waitFor(has(/This wallet has no bet\./), 30000); } catch { failures.push('bets were not read for the wallet'); }
  try { await b.waitFor(has(/IF THE POOLS STAY AS THEY ARE NOW|If the pools stay as they are now/), 30000); } catch { failures.push('no estimate before Place bet'); }
  const errs = b.logs.filter((l) => /^ERROR|^EXCEPTION/.test(l) && !/favicon/.test(l));
  if (errs.length) failures.push(errs.join(' | ').slice(0, 400));
  const o = await b.overflow();
  if (o.scrollWidth > o.vw + 1) failures.push(`horizontal overflow ${o.scrollWidth} > ${o.vw} ${o.wide.join(',')}`);
} finally {
  await b.close();
}
if (failures.length) { console.log('FAIL\n' + failures.join('\n')); process.exit(1); }
console.log('OK: /predict renders, the module loads, markets from the gate pass the page’s check, a wallet opens, no console errors');
