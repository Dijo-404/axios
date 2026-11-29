import { describe, expect, it } from 'vitest';
import { FOOLED_FLOOR, fooledRows } from './fooled';

describe('fooled model (forced same_item true, confidence 1.0)', () => {
  const [far, atFloor, rival] = fooledRows();

  it('own channel far below the floor: plain code refuses to attest', () => {
    expect(FOOLED_FLOOR).toBe(BigInt(16_000_000));
    expect(far.decision.action).toBe('skip');
    expect(far.decision.reasons[0]).toBe('below on-chain floor: 1.00 < 16.00');
  });

  it('own channel at the floor: attests, so the worst case is price - floor per cooldown', () => {
    expect(atFloor.decision.action).toBe('attest');
    expect(atFloor.decision.observed_base_units).toBe(16_000_000);
  });

  it('competitor: only a proposal the merchant must sign, never an attest', () => {
    expect(rival.decision.action).toBe('propose');
    expect(rival.decision.proposal).toMatchObject({ new_price: 1_000_000, exposure: 4_000_000, receipts_affected: 1 });
  });
});
