import { formatTusdc } from "./format";

// set_price_session's rules (programs/axios/src/instructions/set_price_session.rs), checked before a wallet signs.

const BPS = BigInt(10_000);

export type SessionRules = {
  maxCutBps: number;
  minPrice: bigint;
  expiresAt: bigint;
  active: boolean;
  uses: number;
  cooldownSecs: bigint;
  lastSetTs: bigint;
  /** 0 = unlimited. */
  maxUses: number;
};

type Num = { toString(): string };

/** The decoded PriceSession account (anchor BNs) as SessionRules. */
export function toSessionRules(s: {
  maxCutBps: number;
  minPrice: Num;
  expiresAt: Num;
  active: boolean;
  uses: number;
  cooldownSecs: Num;
  lastSetTs: Num;
  maxUses: number;
}): SessionRules {
  const b = (x: Num) => BigInt(x.toString());
  return {
    maxCutBps: s.maxCutBps,
    minPrice: b(s.minPrice),
    expiresAt: b(s.expiresAt),
    active: s.active,
    uses: s.uses,
    cooldownSecs: b(s.cooldownSecs),
    lastSetTs: b(s.lastSetTs),
    maxUses: s.maxUses,
  };
}

/** Why the session cannot set any price at `now` (unix seconds), or null when it can. */
export function sessionBlocked(s: SessionRules, now: bigint): string | null {
  if (!s.active) return "This session key was revoked";
  if (now >= s.expiresAt) return "This session key has expired";
  if (s.maxUses !== 0 && s.uses >= s.maxUses) return `This session key has used all ${s.maxUses} price changes`;
  const next = s.lastSetTs + s.cooldownSecs;
  if (now < next) return `Session cooldown: try again in ${next - now} s`;
  return null;
}

/** Lowest price the session may set from `price`: the band floor (rounded up, as the program's exact check) or min_price. */
export function lowestSessionPrice(s: SessionRules, price: bigint): bigint {
  const keep = price * (BPS - BigInt(s.maxCutBps));
  const band = (keep + BPS - BigInt(1)) / BPS;
  return band > s.minPrice ? band : s.minPrice;
}

/** Why set_price_session(newPrice) would fail against the product's current `price`, or null. */
export function sessionCutError(s: SessionRules, price: bigint, newPrice: bigint, now: bigint): string | null {
  const blocked = sessionBlocked(s, now);
  if (blocked) return blocked;
  if (newPrice >= price) return `A session key can only cut the price below ${formatTusdc(price)} tUSDC`;
  if (newPrice < s.minPrice) return `The session floor is ${formatTusdc(s.minPrice)} tUSDC`;
  const lowest = lowestSessionPrice(s, price);
  if (newPrice < lowest) {
    return `A session key can cut at most ${s.maxCutBps / 100}% at a time: lowest ${formatTusdc(lowest)} tUSDC`;
  }
  return null;
}
