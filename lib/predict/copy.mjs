// The fixed words of /predict. TEST FIXTURE market on testnet-10: nothing here is a product, and no line may claim
// what a bet pays, with one exception (owner, 2026-12-30): the estimate shown before Place bet, labelled
// ESTIMATE_LABEL, from the market's pools as they are. tests/predict-page.test.mjs holds these strings and the words
// that must not appear.
export const FIXTURE = 'TEST FIXTURE — prices signed by a test key, not a real oracle';
export const TRUST = 'test fixture: one test key decides';
export const STAGE = 'testnet-10 · test fixture · not a product';
export const FEE_RULE = '2 % of the losing side’s stakes; your stake is never charged';
export const BOUNTY_RULE = 'paid out of the fee, not out of stakes';
export const LATE_RULE = 'A bet accepted after betting ends takes no part in the result and is given back in full.';
export const SIGNED_BET_RULE = 'A signed bet stays usable until its coin is spent. To withdraw it, cancel: the coin goes back to your wallet.';
export const REFUND_RULE = 'Every stake in this market is given back and nothing is decided. Whoever sends the refund keeps its bounty less the transaction fee.';
export const INDEX_TRUST = 'This page checks each market’s script, price source and terms itself. That a market was opened by the pinned factory it takes from our index.';
// Times are the browser's own clock (owner, 2026-12-30: plain words; DAA numbers under Details)
export const lateText = (accepted, ended) =>
  `This bet was accepted at ${accepted} (your time), after betting ended at ${ended}. A late bet takes no part in the result. You get your stake back in full, whichever side won.`;
// A full network (kaspa-predict docs/CONGESTION.md §7; owner, 2026-12-10). The figures come from the keeper, through the gate.
export const busyText = (times) => `The network is busy: it asks about ${times} times the usual fee. Transactions take longer than usual.`;
export const relayOffText = (allowance, cost) =>
  `The relay cannot place bets now: a bet carries a fee allowance of ${allowance} and placing it costs about ${cost}. A bet you submit yourself from this page is paid from the same allowance and would wait as well. Nothing leaves a wallet for a bet that is not placed.`;
export const dearAllowanceText = (usual, ceiling) =>
  `The network asks more than the usual fee, so this bet carries a larger fee allowance than the usual ${usual}. It is never above ${ceiling}, and all of it is spent on the sweep, whatever the sweep costs.`;
export const NO_MARKET = 'No market is open: the operator’s opening transaction is waiting for the network.';
// Owner, 2026-12-15: the service runs in week-long stretches with pauses between, and the page says so when it is paused.
export const RUNS = 'This test runs in week-long stretches, with pauses between them.';
export const absentText = (why) => `Markets are paused: the operator’s keeper is not running (${why}). ${RUNS} While it is paused no market opens, no price is published and the relay places no bets. Stakes already in markets are safe; you can still settle and refund yourself.`;
export const awaitingText = (deadline, when) =>
  `The result is waiting for the price. If it is not in by ${deadline} (your time, ${when}), anyone may refund the market: every stake is then given back and nothing is decided.`;
// Why a bet cannot be placed now, said by the button itself (owner, 2026-12-15: the page refused a bet and showed no reason).
export const relayAbsentText = (why) => `The relay cannot place this bet now: markets are paused (${why}). “Submit it myself”, under Advanced, still works.`;
// The channel's link is given in each invitation and is in no file of the site (owner, 2026-12-17).
// Owner, 2026-12-15: where testers report, which wallets are tested, and where test KAS comes from.
export const REPORT = 'Found a problem? Report it in the testers’ channel (the link is in your invitation): the exact line this page showed, what you did, and the time.';
export const WALLETS = 'Tested with KasWare in Brave or Chrome, and with this page’s own wallet.';
export const TEST_KAS = 'Invited testers get 20 test KAS from us: post your testnet-10 address in the testers’ channel.';
export const gateAwayText = (why) => `The gate does not answer (${why}), so nothing can be read or sent right now. Nothing has left your wallet.`;
export const gateRefusedText = (why) => `The gate is refusing this browser’s requests for a minute (${why}). This happens with the page open in several tabs. Nothing has left your wallet.`;
// The page's own wallet (owner, 2026-12-30: a tester forgot the passphrase and the page offered no way on). The wallet
// is the site's one TN10 wallet in this browser; a wallet that is replaced is put aside, never deleted.
export const NO_RECOVERY = 'The passphrase cannot be recovered: no server holds the key or the passphrase, and nobody can reset it. Forget it and this wallet, its test KAS and its positions cannot be used again. The wallet file you can export is sealed with the same passphrase: it keeps the wallet if this browser’s data is cleared, not if the passphrase is forgotten.';
export const SHARED_WALLET = 'This is the site’s one testnet-10 wallet in this browser: /kusd/app and /market use the same one.';
export const BACKUP_NOW = 'Back up this wallet now: export its file and keep it with the passphrase. Either page, this one or /kusd/app, can open the file again.';
export const START_OVER = 'A new wallet replaces this one here, on /kusd/app and on /market. Without its passphrase this wallet cannot be opened: its test KAS, its kUSD and its positions, with the 1 KAS each Position holds, cannot be used. It is not deleted: its sealed copy is kept in this browser under “Earlier wallets”, where you can export it or make it the current wallet again.';
// Sweeping a bet of your own is two steps: the bet coin first, then the sweep. Until the sweep the coin is the
// wallet's, and a cancel takes it back (owner, 2026-12-30).
export const sweepReadyText = (total, stake, allowance) =>
  `The bet coin is made: ${total}, the stake of ${stake}, the 1 KAS deposit (returned win or lose), and a fee allowance of ${allowance}. Nothing is signed yet and the coin is still in your wallet: submit it into this market, or cancel to take it back.`;
export const BET_COINS = 'Bet coins this page made for this wallet, still in it.';
// What a cancel does and costs, said next to every Cancel button (owner, 2026-12-30).
export const cancelText = (fee) => `Cancelling sends the coin back to this same wallet as a new coin, for the network fee of ${fee}. If it carries a signed bet, nobody can sweep that bet any more.`;
export const RELAYED_WAITING = 'relayed, waiting for the sweep';
// Coins of a bet coin's exact amount that this page has no record of making (the record lives in this browser only).
export const MAYBE_BET_COINS = 'May be an unswept bet coin';
export const MAYBE_BET_COIN_TEXT = 'These coins have the exact amount of a bet coin, and this page has no record of making them: it keeps that record in this browser only. Each could be a bet coin not yet swept, or an ordinary coin or a payout of the same amount. The gate cannot say whether a coin carries a relayed bet.';
// Plain words and layout (owner, 2026-12-30): DRAFT for the owner's approval.
export const TEST_MARKET = 'Test market';
export const TOP_WARNING = 'Test market on Kaspa testnet-10. Test KAS only, with no value. The price that decides each market is published by one test key that we run: it is not an independent oracle.';
export const HOW_IT_WORKS = 'Each market asks whether KAS will be at or above a price over a ten-minute window. Bets on each side go into a pool. When the window is over, the side that was right shares the other side’s pool, less a 2 % fee; everyone on the right side also gets their own stake back.';
export const PRICE_RULE = 'How the price is decided: every 30 seconds during the window, our keeper reads the KAS price at four exchanges (Kraken, KuCoin, Gate and MEXC), leaves out any that is more than 2 % from the middle one, and takes the middle of the rest (a reading needs at least two exchanges that agree). The window’s price is the middle (median) of those readings. It needs at least 10 of them, out of about 20; with fewer, no price is published and every stake is given back. A price exactly at the line counts as above.';
export const DEPOSIT = 'deposit, returned win or lose';
export const DEPOSIT_TEXT = 'Each bet also holds a 1 KAS deposit. It comes back to you when the bet is collected, whichever side wins.';
export const ESTIMATE_LABEL = 'If the pools stay as they are now';
export const ESTIMATE_NOTE = 'An estimate, not a promise: every new bet before betting closes changes it.';
export const estimateWin = (side, total, stake, share) => `If ${side} is right: ${total} back (your stake of ${stake} and ${share} from the other side’s pool, after the 2 % fee).`;
export const estimateLose = (side) => `If ${side} is wrong: your stake goes to the other side.`;
export const emptyText = (other) => `Nobody has bet ${other} yet. If it stays that way, your stake comes back whatever the price: a side with no bets cannot win, so the market refunds, and if your side is right there is no pool to share. No fee is taken.`;
export const ADVANCED = 'Advanced';
export const SUBMIT_MYSELF_TEXT = 'Instead of the relay, send the bet into the market with your own transaction. The page first sets aside the exact coin for the bet and stops: then submit it, or cancel to take it back. The relay is simpler; this is for testing.';
export const DETAILS = 'Details';
// The keeper collects what nobody collected 30 minutes after the result reached display depth (kaspa-predict
// harness/src/service/mod.rs:66-67,130 settle_grace_daa 18 000 DAA; keeper.rs:1028 decided_daa + display_depth_daa +
// settle_grace_daa). It pays the fee from its own funding coin with no bounty (keeper.rs:1044-1046), and the contract
// pays each bettor exactly stake + share + the Position's 1 KAS (contracts/predict_mock_price.ag:181-186), so a
// collect by the keeper takes nothing from what a bettor is paid. Collecting yourself pays the network fee from the
// wallet: 0.038004 KAS for one market with two positions on TN10 (window 2664, 2026-12-30), said as about 0.04 KAS.
export const COLLECT_FEE = 'about 0.04 KAS';
export const COLLECT_TEXT = `Collect sends your share and your deposit to this wallet now, for a network fee of ${COLLECT_FEE} paid from this wallet. Or wait: our keeper collects for everyone about 30 minutes after the result, free to you. It pays that fee from its own coins and takes nothing from what you are paid.`;
// when a market's line was set (owner, 2026-12-30). The gate gives the opening's time only while the market's last
// transaction is its opening (opened_by == last_tx: accepted_daa is then the opening's); after a bet it is not known here
export const lineSetText = (time) => `Line set at ${time} (your time) from our keeper’s reading then; not the current price.`;
export const LINE_SET_EARLIER = 'Line set when this market opened, from our keeper’s reading then; not the current price.';
export const PRICE_ELSEWHERE = 'The current KAS price, elsewhere:';
