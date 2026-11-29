import { PublicKey } from "@solana/web3.js";

// Literal access only: Next.js inlines NEXT_PUBLIC_* solely when written out in full.
export function programId(): PublicKey {
  const id = process.env.NEXT_PUBLIC_PROGRAM_ID;
  if (!id) throw new Error("NEXT_PUBLIC_PROGRAM_ID is not set");
  return new PublicKey(id);
}

/** UTF-8 bytes of `sku`, zero-padded to exactly 16 (matches `[u8; 16]`). */
export function skuBytes(sku: string): number[] {
  const bytes = new TextEncoder().encode(sku);
  if (bytes.length > 16) throw new Error(`SKU "${sku}" is ${bytes.length} bytes; max 16`);
  const out = new Array<number>(16).fill(0);
  bytes.forEach((b, i) => (out[i] = b));
  return out;
}

/** 8-byte little-endian u64. */
export function u64le(n: bigint | number): Buffer {
  if (typeof n === "number" && !Number.isInteger(n)) throw new Error(`u64le: ${n} is not an integer`);
  const v = BigInt(n);
  if (v < BigInt(0) || v > U64_MAX) throw new Error(`u64le: ${v} out of u64 range`);
  const buf = Buffer.alloc(8);
  // DataView, not buf.writeBigUInt64LE: Next's browser Buffer polyfill has no BigInt methods (Buy/Claim threw there).
  new DataView(buf.buffer, buf.byteOffset, 8).setBigUint64(0, v, true);
  return buf;
}

// shortcut: BigInt(...) not `0n` because web/tsconfig.json targets ES2017 (TS2737); use literals once target >= ES2020.
const U64_MAX = BigInt("0xffffffffffffffff");

const seed = (s: string) => Buffer.from(s);

export function merchantPda(authority: PublicKey, id: PublicKey = programId()): [PublicKey, number] {
  return PublicKey.findProgramAddressSync([seed("merchant"), authority.toBuffer()], id);
}

/** `merchant` is the Merchant PDA, not the authority wallet (D7). */
export function vaultPda(merchant: PublicKey, id: PublicKey = programId()): [PublicKey, number] {
  return PublicKey.findProgramAddressSync([seed("vault"), merchant.toBuffer()], id);
}

export function productPda(
  merchant: PublicKey,
  sku: string | number[],
  id: PublicKey = programId(),
): [PublicKey, number] {
  const bytes = typeof sku === "string" ? skuBytes(sku) : sku;
  if (bytes.length !== 16) throw new Error(`productPda: sku must be 16 bytes, got ${bytes.length}`);
  return PublicKey.findProgramAddressSync([seed("product"), merchant.toBuffer(), Buffer.from(bytes)], id);
}

export function pricePointPda(
  product: PublicKey,
  index: bigint | number,
  id: PublicKey = programId(),
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync([seed("point"), product.toBuffer(), u64le(index)], id);
}

export function receiptPda(
  product: PublicKey,
  buyer: PublicKey,
  nonce: bigint | number,
  id: PublicKey = programId(),
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [seed("receipt"), product.toBuffer(), buyer.toBuffer(), u64le(nonce)],
    id,
  );
}

export function agentPolicyPda(
  merchant: PublicKey,
  agent: PublicKey,
  id: PublicKey = programId(),
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync([seed("agent"), merchant.toBuffer(), agent.toBuffer()], id);
}

/** PriceSession `["session", merchant PDA, session_key]`: a hot key's bounded set_price right. */
export function sessionPda(
  merchant: PublicKey,
  sessionKey: PublicKey,
  id: PublicKey = programId(),
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync([seed("session"), merchant.toBuffer(), sessionKey.toBuffer()], id);
}

/** `policy` is the AgentPolicy PDA. Empty until the merchant calls set_agent_budget. */
export function agentBudgetPda(policy: PublicKey, id: PublicKey = programId()): [PublicKey, number] {
  return PublicKey.findProgramAddressSync([seed("budget"), policy.toBuffer()], id);
}
