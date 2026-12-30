// The wallets put aside in this browser (lib/kusd/app/wallet-store.mjs): each one still sealed with its own
// passphrase, exportable, and able to become the current wallet again. Nothing here deletes a wallet.
import { useEffect, useState } from 'react';
import { retired, restore, downloadWalletFile } from '../../../lib/kusd/app/wallet-store.mjs';
import { secondary } from './ui';

export const EARLIER_WALLETS = 'Earlier wallets kept in this browser, each still sealed with its own passphrase. Making one current again puts the current wallet aside the same way: nothing is deleted.';

const when = (iso) => String(iso || '').replace('T', ' ').slice(0, 16);

/** `onChange` runs after a restore (the current wallet changed); `version` re-reads the list when it changes */
export default function EarlierWallets({ onChange, version = 0 }) {
  const [list, setList] = useState([]);
  const [err, setErr] = useState(null);
  useEffect(() => { try { setList(retired(window.localStorage)); } catch { setList([]); } }, [version]);
  if (list.length === 0) return null;
  const back = (i) => {
    setErr(null);
    try { restore(window.localStorage, i); setList(retired(window.localStorage)); onChange?.(); } catch (e) { setErr(e.message); }
  };
  return (
    <div className="mt-6 max-w-[60ch] space-y-2 border-t border-gray-800 pt-4">
      <p className="text-[14px] text-gray-400">{EARLIER_WALLETS}</p>
      {list.map((e, i) => (
        <div key={e.blob.ct.slice(0, 24)} className="flex flex-wrap items-center gap-3 font-mono text-[13px] text-gray-200">
          <span>sealed wallet, put aside {when(e.retiredAt)} UTC</span>
          <button type="button" className={secondary} onClick={() => downloadWalletFile(e.blob)}>Export its file</button>
          <button type="button" className={secondary} onClick={() => back(i)}>Make it the current wallet</button>
        </div>
      ))}
      {err && <p className="text-sm text-gray-200">{err}</p>}
    </div>
  );
}
