// Wallets that keep their own key (browser extensions), for /predict on testnet-10. TEST FIXTURE market.
// The page builds every transaction itself (the client module), shows the wallet the whole transaction with each
// input's coin, asks for ONE signature on the wallet's own input, and checks what comes back with the client
// module before anything is sent. No extension is asked to broadcast a market transaction.
//
// KasWare: run with the owner's wallet on 2026-12-02 (bet signature, SINGLE | ANYONECANPAY): works.
// Kastle: left off (owner, 2026-12-02). Tried with the real extension: on a covenant transaction it disables its
//   Confirm for any signature type but ALL, so it cannot sign a bet for the relay.
// Other Kaspa wallets (Kasperia, Kasanova, KSPR, OKX, OneKey, Kaspium, Tangem, Ledger apps) offer a page no way to
// sign one input of a given transaction without sending it, or no page API at all: they cannot be supported.

import { toSdkTransaction } from '../kusd/app/sdk-tx.mjs';

export const SIGHASH_ALL = 0x01;
export const SIGHASH_SINGLE_ANYONECANPAY = 0x84;
const hexOf = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
import { reason as words } from './api.mjs';

/** the script and the 32-byte key of a wallet's public key (a compressed key is 33 bytes; the key is its last 32) */
export function identity(address, publicKey) {
  const key = String(publicKey || '').toLowerCase().replace(/^0x/, '');
  const xonly = key.length === 66 ? key.slice(2) : key;
  if (!/^[0-9a-f]{64}$/.test(xonly)) throw new Error('the wallet gave no usable public key');
  if (!String(address).startsWith('kaspatest:')) throw new Error(`the wallet is not on a testnet (its address is ${address}); switch it to testnet-10`);
  return { address: String(address), xonly, script: `20${xonly}ac` };
}

/**
 * The transaction as text the wallets read (the Kaspa SDK's "safe JSON"), with each input's coin: a wallet signs
 * over them. `transaction` and `entries` are the client module's; the id must not change on the way.
 */
export function safeJson(sdk, transaction, entries, txid) {
  const spk = (h) => ({ version: parseInt(h.slice(0, 4), 16), script: h.slice(4) });
  const tx = new sdk.Transaction({
    version: transaction.version,
    inputs: transaction.inputs.map((i, n) => ({
      previousOutpoint: i.previousOutpoint, signatureScript: i.signatureScript, sequence: BigInt(i.sequence), sigOpCount: 0, computeBudget: i.computeBudget,
      utxo: { outpoint: i.previousOutpoint, amount: BigInt(entries[n].amount), scriptPublicKey: spk(entries[n].scriptPublicKey), blockDaaScore: BigInt(entries[n].blockDaaScore), isCoinbase: !!entries[n].isCoinbase, ...(entries[n].covenantId ? { covenantId: entries[n].covenantId } : {}) },
    })),
    outputs: toSdkTransaction(transaction, sdk).outputs,
    lockTime: BigInt(transaction.lockTime || 0), subnetworkId: transaction.subnetworkId, gas: BigInt(transaction.gas || 0), payload: transaction.payload || '',
  });
  if (String(tx.id) !== txid) throw new Error('the transaction changed on its way to the wallet; nothing was asked of it');
  return tx.serializeToSafeJSON();
}

/**
 * The signature a wallet put on input `index`: 64 bytes and the type byte, as hex. The answer must be the same
 * transaction, the signature must be a single push of 65 bytes, and it must end in the type that was asked for.
 */
export function signatureFrom(answer, index, sighash, txid) {
  let parsed;
  try { parsed = typeof answer === 'string' ? JSON.parse(answer) : answer; } catch { throw new Error('the wallet’s answer is not a transaction'); }
  const tx = parsed?.tx || parsed;
  if (tx?.id && txid && tx.id !== txid) throw new Error('the wallet answered with another transaction');
  const input = (tx?.inputs || [])[index];
  const script = String(input?.signatureScript || input?.signature_script || '').toLowerCase();
  if (!/^41[0-9a-f]{130}$/.test(script)) throw new Error('the wallet answered without a signature on the input it was asked to sign');
  const signature = script.slice(2);
  if (parseInt(signature.slice(128), 16) !== sighash) throw new Error(`the wallet signed with another type (0x${signature.slice(128)}) than the one asked for`);
  return signature;
}

const kasware = {
  key: 'kasware', name: 'KasWare', tried: 'run with a real wallet on 2026-12-02',
  present: (w) => !!w?.kasware && !w?.kasanova,   // Kasanova's in-app browser also sets window.kasware and cannot sign these
  async connect(w) {
    const accounts = await w.kasware.requestAccounts();
    const network = await w.kasware.getNetwork();
    if (network !== 'kaspa_testnet_10') throw new Error(`KasWare is on ${network}; switch it to Testnet 10`);
    return identity(accounts[0], await w.kasware.getPublicKey());
  },
  /** the wallet pays itself `sompi`: the exact bet coin */
  async sendToSelf(w, wallet, sompi) {
    let answer;
    try { answer = await w.kasware.sendKaspa(wallet.address, sompi); } catch (e) { throw new Error(`KasWare did not send the bet coin: ${words(e)}`); }
    try { return JSON.parse(answer).id || String(answer); } catch { return String(answer); }   // KasWare answers with the whole transaction
  },
  sign: (w, txJsonString, index, sighash) => w.kasware.signPskt({ txJsonString, options: { signInputs: [{ index, sighashType: sighash }] } }),
};

export const EXTENSIONS = [kasware];
/** the supported wallets this browser has */
export const detect = (w) => EXTENSIONS.filter((x) => { try { return x.present(w); } catch { return false; } });

/**
 * One signature of the wallet's, on one input, of the type asked for. `unsigned` is the client module's answer
 * ({transaction, txid, entries, sign_input}); the signature comes back as hex and is NOT trusted here: the caller
 * hands it to the client module, which builds the transaction and runs every script.
 */
export async function signOne(extension, w, sdk, unsigned, sighash) {
  const text = safeJson(sdk, unsigned.transaction, unsigned.entries, unsigned.txid);
  // only the browser test's stand-in for an extension sets this: it has no Kaspa SDK that signs, so it is told the
  // digest a real wallet computes for itself
  if (w.__predictStandIn) w.__predictStandIn.digest = unsigned.digest;
  let answer;
  try { answer = await extension.sign(w, text, unsigned.sign_input, sighash); } catch (e) { throw new Error(`${extension.name} did not sign: ${words(e)}`); }
  return signatureFrom(answer, unsigned.sign_input, sighash, unsigned.txid);
}
export const bytesOf = (h) => h.match(/../g).map((x) => parseInt(x, 16));
export { hexOf };
