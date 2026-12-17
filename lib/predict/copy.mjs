// The fixed words of /predict. TEST FIXTURE market on testnet-10: nothing here is a product, and no line may claim
// what a bet pays. tests/predict-page.test.mjs holds these strings and the words that must not appear.
export const FIXTURE = 'TEST FIXTURE — prices signed by a test key, not a real oracle';
export const TRUST = 'test fixture: one test key decides';
export const STAGE = 'testnet-10 · test fixture · not a product';
export const FEE_RULE = '2 % of the losing side’s stakes; your stake is never charged';
export const BOUNTY_RULE = 'paid out of the fee, not out of stakes';
export const LATE_RULE = 'A bet accepted after betting ends takes no part in the result and is given back in full.';
export const SIGNED_BET_RULE = 'A signed bet stays usable until its coin is spent. To withdraw it, cancel: the coin goes back to your wallet.';
export const REFUND_RULE = 'Every stake in this market is given back and nothing is decided. Whoever sends the refund keeps its bounty less the transaction fee.';
export const INDEX_TRUST = 'This page checks each market’s script, price source and terms itself. That a market was opened by the pinned factory it takes from our index.';
export const lateText = (accepted, ended) =>
  `This bet was accepted at DAA ${accepted}, after betting ended at DAA ${ended}. A late bet takes no part in the result. You get your stake back in full, whichever side won.`;
// A full network (kaspa-predict docs/CONGESTION.md §7; owner, 2026-12-10). The figures come from the keeper, through the gate.
export const busyText = (times) => `The network is busy: it asks about ${times} times the usual fee. Transactions take longer than usual.`;
export const relayOffText = (allowance, cost) =>
  `The relay cannot place bets now: a bet carries a fee allowance of ${allowance} and a sweep costs about ${cost}. A sweep of your own from this page is paid from the same allowance and would wait as well. Nothing leaves a wallet for a bet that is not placed.`;
export const dearAllowanceText = (usual, ceiling) =>
  `The network asks more than the usual fee, so this bet carries a larger fee allowance than the usual ${usual}. It is never above ${ceiling}, and all of it is spent on the sweep, whatever the sweep costs.`;
export const NO_MARKET = 'No market is open: the operator’s opening transaction is waiting for the network.';
// Owner, 2026-12-15: the service runs in week-long stretches with pauses between, and the page says so when it is paused.
export const RUNS = 'This test runs in week-long stretches, with pauses between them.';
export const absentText = (why) => `Markets are paused: the operator’s keeper is not running (${why}). ${RUNS} While it is paused no market opens, no price is published and the relay places no bets. Stakes already in markets are safe; you can still settle and refund yourself.`;
export const awaitingText = (deadline, when) =>
  `The result is waiting for the price. If it is not in by DAA ${deadline} (${when}), anyone may refund the market: every stake is then given back and nothing is decided.`;
// Why a bet cannot be placed now, said by the button itself (owner, 2026-12-15: the page refused a bet and showed no reason).
export const relayAbsentText = (why) => `The relay cannot place this bet now: markets are paused (${why}). “Sweep it myself” still works.`;
// Owner, 2026-12-15: where testers report, which wallets are tested, and where test KAS comes from.
export const REPORT = 'Found a problem? Tell us in the testers’ Discord channel: the exact line this page showed, what you did, and the time.';
// The testers' channel (owner, 2026-12-17). The page is unlinked and not indexed, and so is this invitation.
export const REPORT_LINK = 'https://discord.gg/ebUeN45KR';
export const WALLETS = 'Tested with KasWare in Brave or Chrome, and with this page’s own wallet.';
export const TEST_KAS = 'Invited testers get 20 test KAS from us: post your testnet-10 address in the testers’ channel.';
export const gateAwayText = (why) => `The gate does not answer (${why}), so nothing can be read or sent right now. Nothing has left your wallet.`;
export const gateRefusedText = (why) => `The gate is refusing this browser’s requests for a minute (${why}). This happens with the page open in several tabs. Nothing has left your wallet.`;
