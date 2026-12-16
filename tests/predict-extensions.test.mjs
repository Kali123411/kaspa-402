// The extension wallets of /predict: what each is asked, and what is accepted as its answer. Stand-ins only; the
// real extensions are tried by hand (docs/TESTER-RELEASE.md §11 in kaspa-predict).
import test from 'node:test';
import assert from 'node:assert/strict';
import { EXTENSIONS, detect, identity, signatureFrom, SIGHASH_ALL, SIGHASH_SINGLE_ANYONECANPAY } from '../lib/predict/extensions.mjs';

const KEY = 'd94d02625649d3bc428158fb2a42e3b53703e3fa19e67c6996e69ff79cb61f71';
const ADDRESS = 'kaspatest:qrv56qnz2eya80zzs9v0k2jzuw6nwqlrlgv7vlrfjmnflauukc0hzg03xu0jl';
const SIG = 'ab'.repeat(64);
const [kasware] = EXTENSIONS;

test('a wallet is taken by its 32-byte key, on a testnet only', () => {
  assert.deepEqual(identity(ADDRESS, `02${KEY}`), { address: ADDRESS, xonly: KEY, script: `20${KEY}ac` });
  assert.equal(identity(ADDRESS, KEY).xonly, KEY);
  assert.throws(() => identity('kaspa:qrv56qnz2eya80zz', `02${KEY}`), /not on a testnet/);
  assert.throws(() => identity(ADDRESS, 'zz'), /no usable public key/);
});

test('only a single 65-byte push of the type asked for, on the same transaction, counts as a signature', () => {
  const answer = (script, id = 'aa') => JSON.stringify({ id, inputs: [{ signatureScript: '00' }, { signatureScript: script }] });
  assert.equal(signatureFrom(answer(`41${SIG}84`), 1, SIGHASH_SINGLE_ANYONECANPAY, 'aa'), `${SIG}84`);
  assert.equal(signatureFrom(answer(`41${SIG}01`), 1, SIGHASH_ALL, 'aa'), `${SIG}01`);
  assert.throws(() => signatureFrom(answer(`41${SIG}01`), 1, SIGHASH_SINGLE_ANYONECANPAY, 'aa'), /another type/);
  assert.throws(() => signatureFrom(answer(`41${SIG}84`), 1, SIGHASH_SINGLE_ANYONECANPAY, 'bb'), /another transaction/);
  assert.throws(() => signatureFrom(answer(''), 1, SIGHASH_ALL, 'aa'), /without a signature/);
  assert.throws(() => signatureFrom(answer(`41${SIG}0141${SIG}01`), 1, SIGHASH_ALL, 'aa'), /without a signature/);
  assert.throws(() => signatureFrom('not json', 1, SIGHASH_ALL, 'aa'), /not a transaction/);
});

test('KasWare is asked in the form it takes: the type as a byte, one input', async () => {
  const asked = [];
  const w = { kasware: {
    requestAccounts: async () => [ADDRESS], getPublicKey: async () => `02${KEY}`, getNetwork: async () => 'kaspa_testnet_10',
    sendKaspa: async (to, sompi) => { asked.push(['send', to, sompi]); return JSON.stringify({ id: 'cc' }); },
    signPskt: async (request) => { asked.push(request); return '{}'; },
  } };
  assert.deepEqual(detect(w).map((x) => x.key), ['kasware']);
  const wallet = await kasware.connect(w);
  assert.equal(wallet.xonly, KEY);
  assert.equal(await kasware.sendToSelf(w, wallet, 206000000), 'cc');
  await kasware.sign(w, 'TX', 1, SIGHASH_SINGLE_ANYONECANPAY);
  assert.deepEqual(asked, [['send', ADDRESS, 206000000], { txJsonString: 'TX', options: { signInputs: [{ index: 1, sighashType: 0x84 }] } }]);
  // a wallet that rejects with a bare string or object still gives the page words to show
  w.kasware.sendKaspa = async () => { throw 'Insufficient balance'; };
  await assert.rejects(kasware.sendToSelf(w, wallet, 206000000), /^Error: KasWare did not send the bet coin: Insufficient balance$/);
  w.kasware.sendKaspa = async () => { throw { code: 4001 }; };
  await assert.rejects(kasware.sendToSelf(w, wallet, 206000000), /KasWare did not send the bet coin: \{"code":4001\}/);
  w.kasware.getNetwork = async () => 'kaspa_mainnet';
  await assert.rejects(kasware.connect(w), /switch it to Testnet 10/);
});

test('KasWare is the only extension offered; a Kasanova browser is not taken for KasWare, and Kastle is not offered', () => {
  assert.deepEqual(EXTENSIONS.map((x) => x.key), ['kasware']);
  assert.deepEqual(detect({ kasware: {}, kasanova: {} }), []);
  assert.deepEqual(detect({ kastle: {} }), []);
});
