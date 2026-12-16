// Development only: /predict on a local dev server cannot read the gate directly, because the gate answers for the
// site's own origin only. This forwards to a gate (usually an SSH tunnel to its loopback port) and answers for the
// local origin instead. It holds nothing and is never deployed.
//   ssh -N -L 18750:127.0.0.1:8750 <user>@<the gate's machine> &
//   node scripts/predict-dev-proxy.mjs 18751 http://127.0.0.1:18750
//   NEXT_PUBLIC_PREDICT_GATE=http://127.0.0.1:18751 npx next dev -p 3020
// It always keeps a log (owner, 2026-12-15): every POST, every answer that is not 200, and once a minute the count
// of answers by code, to stdout and, with LOG=<file>, appended to that file. Bodies are cut at 3000 characters. A
// bet or a transaction is public once sent; the log holds no key.
import http from 'node:http';
import { appendFileSync } from 'node:fs';

// a third argument binds another address (the LAN one, for a look from another machine on the LAN only)
const [port, upstream, host] = [Number(process.argv[2] || 18751), process.argv[3] || 'http://127.0.0.1:18750', process.argv[4] || '127.0.0.1'];
const say = (...parts) => { const line = [new Date().toISOString(), ...parts].join(' '); console.log(line); if (process.env.LOG) { try { appendFileSync(process.env.LOG, `${line}\n`); } catch { /* the page still works */ } } };
let counts = {};
const count = (code) => { counts[code] = (counts[code] || 0) + 1; };
setInterval(() => { if (Object.keys(counts).length) say('minute', JSON.stringify(counts)); counts = {}; }, 60_000).unref();
http.createServer(async (req, res) => {
  const cors = { 'Access-Control-Allow-Origin': req.headers.origin || '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const from = req.socket.remoteAddress;
  try {
    const answer = await fetch(upstream + req.url, { method: req.method, headers: { 'Content-Type': 'application/json' }, body: chunks.length ? Buffer.concat(chunks) : undefined });
    const body = Buffer.from(await answer.arrayBuffer());
    count(answer.status);
    if (req.method === 'POST' || answer.status !== 200) say(req.method, req.url, answer.status, 'from', from, 'sent', Buffer.concat(chunks).toString().slice(0, 3000), 'answer', body.toString().slice(0, 3000));
    res.writeHead(answer.status, { ...cors, 'Content-Type': 'application/json' });
    res.end(body);
  } catch (e) {
    count('unreached');
    say(req.method, req.url, 'the gate cannot be reached:', e.message, 'from', from);
    res.writeHead(503, { ...cors, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: `the gate cannot be reached: ${e.message}` }));
  }
}).listen(port, host, () => say(`predict dev proxy on ${host}:${port} -> ${upstream}${process.env.LOG ? `, log ${process.env.LOG}` : ''}`));
