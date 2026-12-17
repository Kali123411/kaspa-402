// What /predict pins of the tester release (public constants of one deployment on testnet-10; reviewed code).
// A market is shown only if its script, price source, terms and schedule fit these (lib/predict/api.mjs,
// the client module's check_market).
import pins from './pins.json' with { type: 'json' };
import source from './wasm/SOURCE.json' with { type: 'json' };

export const MARKET_BUILD = 'd76b28d95cab7ae03e31a310f6362b07579be6f4bbe94e0daecbf14b98603342';
if (pins.market_app_id !== MARKET_BUILD) throw new Error('lib/predict/pins.json is not of the pinned market build');
export const FACTORY = `${pins.factory.outpoint.transactionId}:${pins.factory.outpoint.index}`;
export const ORACLE_ID = pins.head.utxo.covenantId;
/** what the client module's check_market takes */
export const PINNED = { factory: pins.factory.state, oracle_id: ORACLE_ID };
export const WASM_SOURCE = source;
