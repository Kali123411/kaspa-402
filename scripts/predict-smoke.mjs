// Smoke check of /predict from a real headless browser, against a gate (through scripts/predict-dev-proxy.mjs):
// the page renders its fixed words, the client module loads, markets come from the gate and pass the page's own
// check, a wallet can be made, and nothing is logged as an error. It sends nothing to the chain.
//   [APP=http://127.0.0.1:3020] node scripts/predict-smoke.mjs
import { openBrowser } from './cdp.mjs';

const APP = process.env.APP || 'http://127.0.0.1:3020';
const b = await openBrowser({ width: 1400 });
const failures = [];
const has = (re) => `(${re.toString()}).test(document.body.innerText)`;
try {
  await b.goto(`${APP}/predict`);
  for (const re of [/TEST FIXTURE — prices signed by a test key, not a real oracle/, /TN10 testnet research software\. Not audited\. Not a product\. Not for real value\./, /Not financial advice\./, /virtual DAA \d{6,}/, /keeper\s+(running|stopped|unknown)/, /node\s+synced/]) {
    try { await b.waitFor(has(re), 45000); } catch { failures.push(`missing ${re}`); }
  }
  const text = await b.evaluate('document.body.innerText');
  const rows = await b.evaluate(`[...document.querySelectorAll('tbody tr')].map(r => r.innerText.replace(/\\s+/g, ' ')).join('\\n')`);
  console.log(rows || '(no market rows)');
  const markets = (rows.match(/KAS\/USD at or above/g) || []).length;
  const labelled = (rows.match(/TEST FIXTURE — prices signed by a test key, not a real oracle/g) || []).length;
  if (markets === 0) failures.push('no market from the gate is shown');
  if (labelled !== markets) failures.push(`${markets} market rows, ${labelled} fixture labels`);
  if (/did not fit this page’s pins/.test(text)) failures.push('a market from the gate failed the page’s own check');
  // a wallet: made in the browser, sealed, opened; its testnet address is shown
  await b.type('a passphrase for this browser', 'smoke-test-passphrase');
  await b.type('the same passphrase again', 'smoke-test-passphrase');
  await b.click('Make the wallet');
  try { await b.waitFor(has(/kaspatest:q[a-z0-9]{50,}/), 60000); } catch { failures.push('the wallet did not open'); }
  try { await b.waitFor(has(/This wallet has no position\./), 30000); } catch { failures.push('positions were not read for the wallet'); }
  const errs = b.logs.filter((l) => /^ERROR|^EXCEPTION/.test(l) && !/favicon/.test(l));
  if (errs.length) failures.push(errs.join(' | ').slice(0, 400));
  const o = await b.overflow();
  if (o.scrollWidth > o.vw + 1) failures.push(`horizontal overflow ${o.scrollWidth} > ${o.vw} ${o.wide.join(',')}`);
} finally {
  await b.close();
}
if (failures.length) { console.log('FAIL\n' + failures.join('\n')); process.exit(1); }
console.log('OK: /predict renders, the module loads, markets from the gate pass the page’s check, a wallet opens, no console errors');
