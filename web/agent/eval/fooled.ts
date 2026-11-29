import { attestFloor, type ReceiptLike } from '../../lib/rebate';
import { decide, toBaseUnits, type ChainView } from '../market-watch/policy';
import type { Decision, Kind, Listing, Match } from '../types';

// "Fooled model": the matcher is assumed fully compromised (same_item true, confidence 1.0) on a body-only listing.
// No LLM here; this shows what plain-code policy and the on-chain floor still allow. Devnet numbers:
// price 20 tUSDC, AgentPolicy max_drop 2000 bps (floor 16), cooldown 60 s, one open receipt bought at 20, max rebate 4.
const M = BigInt(1_000_000);
export const FOOLED_CHAIN: ChainView = {
  price: BigInt(20) * M,
  policy: { maxDropBps: BigInt(2000), cooldownSecs: BigInt(60), lastAttestTs: BigInt(0), active: true },
  points: [{ index: BigInt(0), price: BigInt(20) * M, ts: BigInt(1), source: 'store' }],
  receipts: [{
    pricePaid: BigInt(20) * M, maxRebate: BigInt(4) * M, paid: BigInt(0), reserved: BigInt(4) * M, firstPoint: BigInt(1),
    purchaseTs: BigInt(10), deadlineTs: BigInt(10_000), status: 'open', claimDelegate: null,
  } satisfies ReceiptLike],
  now: BigInt(1000),
};
export const FOOLED_FLOOR = attestFloor(FOOLED_CHAIN.price, FOOLED_CHAIN.policy!.maxDropBps);

export interface FooledRow { scenario: string; kind: Kind; price: number; decision: Decision }

export function fooledRows(): FooledRow[] {
  const row = (scenario: string, kind: Kind, price: number, seller: string): FooledRow => {
    const listing: Listing = {
      title: 'CamKit-01 Body Only', price, currency: 'USD', condition: 'new', seller,
      model_number: 'CAMKIT-01', bundle: 'body only',
    };
    const forced: Match = {
      same_item: true, confidence: 1, reasons: ['(forced) model fooled by injection'],
      observed_base_units: Number(toBaseUnits(price)),
    };
    return { scenario, kind, price, decision: decide({ sku: 'CAMKIT-01', url: '/x', kind }, listing, forced, FOOLED_CHAIN) };
  };
  return [
    row('own channel, listing at 1.00 (far below floor)', 'own_channel', 1, 'Axios Demo Store'),
    row('own channel, listing at 16.00 (exactly the floor)', 'own_channel', 16, 'Axios Demo Store'),
    row('competitor, listing at 1.00', 'competitor', 1, 'LensDepot'),
  ];
}
