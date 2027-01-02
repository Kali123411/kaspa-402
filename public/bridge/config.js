// Kaspa-402 Bridge frontend — network + contract configuration.
// v1.3 STACK (deployed 2026-08-09). setCheckpoint REMOVED: no key can move the trust anchor,
// only proofs can. Fee now carries a gas-responsive prover floor; lock() enforces a 0.02 ETH minimum.
// Superseded v1.2 (CERTIFIED 2026-08-05). Two properties this version proves on-chain:
//   1. Checkpoint freshness is PERMISSIONLESS — the escrow's Kaspa trust anchor advances by proof alone
//      (updateCheckpoint 0x7288617e…), with no owner key and no multisig ceremony.
//   2. Proving is PERMISSIONLESSLY PAID — the prover's payout address is committed INSIDE the proof and
//      bound into its Fiat-Shamir transcript, so the unlock fee goes to whoever produced the proof rather
//      than to whoever relays it (ProverPaid 8e13 wei in unlock 0x955458ba…). Front-running it is futile.
// Certified loop: lock 0x18d2bf47 -> mint cf159952 -> keyless burn db50a9e6 -> N=94002/K=49 finality proof
//   -> updateCheckpoint 0x7288617e -> unlock 0x955458ba (verified through the prevCheckpoint grace slot).
window.BRIDGE_CONFIG = {
  // RETIRED: the ETH-Kaspa bridge is retired. Deposits and minting are closed; the page is read-only.
  retired: true,
  retiredNotice: "The ETH–Kaspa bridge is retired: deposits and minting are closed. Funds are not affected by this notice; contact us via https://github.com/Kali123411/k402/issues",
  eth: {
    chainId: "0x1",               // Ethereum L1 mainnet
    chainName: "Ethereum",
    // The v1.2 witness-minimal EthKaspaEscrow (vkey 0x00a612ae…): deposits AND burn-proof unlocks.
    // Owner: 2-of-3 Safe 0xF522B33C… (no recurring owner duties — refresh is permissionless).
    // DEPOSITS DISABLED — this escrow can no longer advance its trust anchor.
    //
    // Its checkpoint aged past T_C_max (144,000 chain blocks), so no valid proof can be produced
    // for updateCheckpoint OR unlock, and v1.3 has no owner override by design. ETH sent here
    // CANNOT be recovered — 0.02 ETH is already stranded exactly this way.
    // See POSTMORTEM-2026-08-10.md. Do NOT clear this until a v1.4 escrow is deployed AND the
    // minWork/runway calibration is fixed, or it will happen again.
    depositsDisabled: true,
    depositsDisabledReason: "This bridge is offline. The escrow's trust anchor can no longer be "
      + "advanced, so deposited ETH could not be redeemed. Do not send funds.",
    escrow: "0xAc06E6b58AaB602269f305114c1F74Fec3cc6Db2",
    unlockEscrow: "0xAc06E6b58AaB602269f305114c1F74Fec3cc6Db2",   // same contract (one escrow serves both legs)
    sp1Verifier: "0x81867073A06386636E729d79B1a2596EE404B07a",
    vkey: "0x00a612aea242e315bc69d2f52f11c02536f584a0c19be1ac9298b60fa883cc03",
    // v1.3: lock() REFUSES deposits below this. Enforced on-chain, not just in the UI -- it is
    // what makes the stranded-dust failure structurally impossible rather than merely warned about.
    minLockWei: "20000000000000000",   // 0.02 ETH
    // v1.3: the fee also has a GAS-RESPONSIVE floor computed from block.basefee at unlock time, so a
    // permissionless prover never proves at a loss. NOTE: proverFloor() cannot be read reliably via
    // eth_call (basefee is 0 in many simulation contexts), so the UI estimates it from the live gas
    // price instead of calling the contract.
    unlockGasEstimate: 400000,
    proverFloorMarginBps: 12000,
    explorer: "https://etherscan.io",
    rpc: "https://ethereum-rpc.publicnode.com",
    escrowAbi: [
      "function lock(bytes32 recipient) external payable returns (uint64 id)",
      "function unlock(bytes calldata publicValues, bytes calldata proof) external",
      "function updateCheckpoint(bytes calldata publicValues, bytes calldata proof) external",
      "function totalLocked() view returns (uint256)",
      "function depositCount() view returns (uint64)",
      "function trustedCheckpoint() view returns (bytes32)",
      "function prevCheckpoint() view returns (bytes32)",
      "function kaspaLightClientVKey() view returns (bytes32)",
      "function minDepth() view returns (uint32)",
      "function minAnchors() view returns (uint32)",
      "function minWork() view returns (uint256)",
      "function feeBps() view returns (uint256)",
      "function minLockWei() view returns (uint256)",
      "function proverFloor() view returns (uint256)",
      "function registryCovid() view returns (bytes32)",
      "function minFee() view returns (uint256)",
      "function unlocked(bytes32) view returns (bool)",
      "event Locked(uint64 indexed id, bytes32 indexed recipient, uint256 amount)",
      "event Unlocked(bytes32 indexed nonce, address indexed ethRecipient, uint256 amount)",
      "event CheckpointRefreshed(bytes32 indexed oldCheckpoint, bytes32 indexed newCheckpoint, uint32 advanceDepth)"
    ],
    // v1.3 provenance: populated after the first mint on this stack. The v1.2 loop below belongs
    // to the RETIRED escrow 0x55C4A294 and is kept only as historical evidence of the design.
    provenLockTx:    "0x18d2bf479f15a26ce17c4151ae16817e396b50039dad8a64846ef68f81235316",
    provenMintTx:    "cf159952e5af547586de83a03c690722dc95abcd654d7e52b24ccb404b6c9090",
    provenBurnTx:    "db50a9e625c0cea805fb40001134c34458aa606f3cadef82ffb2a654c9348c42",
    provenRefreshTx: "0x7288617ee3d081af923266535c84eab608dfe39d4f0f83e7af1b8b05a2137440",
    provenUnlockTx:  "0x955458ba1900e005a17e038c730db9f354e5a7b2f5bffb3a249f7631a551571c"
  },
  kaspa: {
    network: "kaspa_mainnet",     // KasWare network id
    apiBase: "https://api.kaspa.org",
    // v1.2 canonical Kaspa stack (token-covid-bound §7.8 registry; mainnet, 2026-08-05):
    burnRegistryCovid: "2ac9e8885f6955a3c18fb5b7c416fe9c9de64fc53755b2d0dbcbd312adf5684a",
    wethCovid:         "88437964648fed0b1e1f78b2c912ddfa11029322d5f673318765fd7f1565284a",
    permMinterCovid:   "077d17aaee611ffdcf6dccd19057252cf4d6f862732b1512fe3d1c400d6b7cb1",
    bridgeCovid:       "f0f7ab8c85ebcc3755c961926d8d05a3e6f3785a554d48cb49d64dc5b2ae274c",
    // canonical kcc20 note template + the registry's masked-state read params
    wethTemplateHash:  "36205a78ae657a7f1db798f6c52925ca82aca7361df71ef6a8202ce05aa7ec5f",
    wethMaskedTmpl:    "8278cbec0f4b2faa5b642161b45e4a8ca351bf7c82d217649ddc8ed44fbd8cfa",
    wethSuf: 1523,
    explorer: "https://explorer.kaspa.org"
  },
  // Minted wETH notes: the RELAYER is authoritative (GET {relayer}/notes — live chainstate). The baked
  // list stays EMPTY; the page still live-checks each note's UTXO on-chain before showing "held".
  weth: {
    tokenCovid:  "88437964648fed0b1e1f78b2c912ddfa11029322d5f673318765fd7f1565284a",
    minterCovid: "077d17aaee611ffdcf6dccd19057252cf4d6f862732b1512fe3d1c400d6b7cb1",
    mints: []
  },
  // Fee model: bps + floor ON UNLOCK ONLY (lock is fee-free; minted 1:1). proverBps of it goes to the
  // address the proof names; the remainder accrues to the protocol. No KAS-side flat fee.
  fee: {
    proverBps: 8000,   // share of the unlock fee paid to the address named IN the proof
    feeBps: 10, minFeeWei: "100000000000000", flatKas: 0, ethFeeWei: "0",
    burnService: "",   // retired
    kaspaAddress: null, feePubkey: null
  },
  // The relayer drives everything hands-off: mints, permissionless checkpoint refresh, burial-gated
  // unlocks. Local dev: http://localhost:8802. Production: bridge-api.kaspa-402.org (tunnel).
  relayer: "",   // retired: the page no longer calls the relayer
  // burial policy (mirrors the escrow immutables; used for the claim progress bar)
  burial: { minDepth: 86400, minAnchors: 49, minWorkFloat: 1.8385e22, chainBlocksPerSec: 1.56 },
  finality: { lambda: 50, beta: 0.33, k: 49, seconds: 4.9 }
};
