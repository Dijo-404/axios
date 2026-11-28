import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BN, Program, type BorshInstructionCoder, type Provider } from "@anchor-lang/core";
import { Keypair, PublicKey, Transaction, type Connection } from "@solana/web3.js";
import idl from "../../../../lib/idl/axios.json";
import type { Axios } from "../../../../lib/idl/axios";
import { merchantPda, productPda } from "../../../../lib/pda";
import { POST } from "./route";

// The program's RPC is the only mock: accounts come from `store`, so the route's reads and buildSetPrice run for real.
const fake = vi.hoisted(() => ({ program: null as unknown }));
vi.mock("../../../../lib/program", () => ({ getReadonlyProgram: () => fake.program }));

const store = new Map<string, Buffer>();
const connection = {
  getAccountInfoAndContext: async (addr: PublicKey) => {
    const data = store.get(addr.toBase58());
    return { context: { slot: 1 }, value: data ? { data, owner: program.programId, lamports: 1, executable: false } : null };
  },
  getLatestBlockhash: async () => ({ blockhash: Keypair.generate().publicKey.toBase58(), lastValidBlockHeight: 9 }),
} as unknown as Connection;
const program = new Program<Axios>(idl as Axios, { connection } as Provider);
fake.program = program;

const authority = Keypair.generate().publicKey;
const [merchant] = merchantPda(authority, program.programId);
const [product] = productPda(merchant, "CAMKIT-01", program.programId);
const n = (x: number) => new BN(x);
const sku = [...Buffer.from("CAMKIT-01"), ...Array(7).fill(0)];

beforeAll(async () => {
  const k = () => Keypair.generate().publicKey;
  store.set(
    merchant.toBase58(),
    await program.coder.accounts.encode("merchant", {
      authority, mint: k(), vault: k(), proceeds: k(), reserved: n(0), totalPaid: n(0), claimGraceSecs: n(86400), bump: 255, vaultBump: 254,
    }),
  );
  store.set(
    product.toBase58(),
    await program.coder.accounts.encode("product", {
      merchant, sku, price: n(20_000_000), capBps: 2000, windowSecs: n(600), pointCount: n(3), active: true, bump: 253,
    }),
  );
});
beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_MERCHANT", merchant.toBase58());
  vi.stubEnv("NEXT_PUBLIC_PRODUCT", product.toBase58());
});
afterEach(() => vi.unstubAllEnvs());

const post = (body: unknown) =>
  POST(new Request("http://localhost/api/merchant/set-price", { method: "POST", body: JSON.stringify(body) }));

describe("POST /api/merchant/set-price", () => {
  it("builds an unsigned set_price for the authority, paid by the authority", async () => {
    const res = await post({ account: authority.toBase58(), price: "16" });
    expect(res.status).toBe(200);
    const { transaction, message } = await res.json();
    expect(message).toBe("Set CAMKIT-01 price to 16.00 tUSDC");
    const tx = Transaction.from(Buffer.from(transaction, "base64"));
    expect(tx.feePayer?.equals(authority)).toBe(true);
    expect(tx.instructions).toHaveLength(1);
    expect(tx.instructions[0].programId.equals(program.programId)).toBe(true);
    const ix = (program.coder.instruction as BorshInstructionCoder).decode(tx.instructions[0].data)!;
    expect(ix.name).toBe("setPrice");
    expect((ix.data as { newPrice: BN }).newPrice.toString()).toBe("16000000");
  });

  it("accepts a JSON number with 2 decimals", async () => {
    const res = await post({ account: authority.toBase58(), price: 18.5 });
    expect(res.status).toBe(200);
    expect((await res.json()).message).toBe("Set CAMKIT-01 price to 18.50 tUSDC");
  });

  it("400 on a bad account or price, before any RPC read", async () => {
    const spy = vi.spyOn(connection, "getAccountInfoAndContext");
    for (const body of [
      { price: "16" },
      { account: "not-a-key", price: "16" },
      { account: authority.toBase58() },
      ...["0", "0.00", "-1", "16.001", "1e3", "abc", "", "1000000.01", 0.1 + 0.2].map((price) => ({
        account: authority.toBase58(),
        price,
      })),
      { account: authority.toBase58(), price: true },
    ]) {
      expect((await post(body)).status, JSON.stringify(body)).toBe(400);
    }
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
    expect((await post({ account: authority.toBase58(), price: "1000000" })).status).toBe(200);
  });

  it("400 when the price is already that price (set_price would fail)", async () => {
    const res = await post({ account: authority.toBase58(), price: "20.00" });
    expect(res.status).toBe(400);
    expect((await res.json()).message).toBe("The price is already 20.00 tUSDC");
  });

  it("403 for a wallet that is not Merchant.authority", async () => {
    const res = await post({ account: Keypair.generate().publicKey.toBase58(), price: "16" });
    expect(res.status).toBe(403);
    // The Merchant PDA is not the authority either (D7).
    expect((await post({ account: merchant.toBase58(), price: "16" })).status).toBe(403);
  });

  it("404 when the merchant or product account is missing", async () => {
    vi.stubEnv("NEXT_PUBLIC_MERCHANT", Keypair.generate().publicKey.toBase58());
    expect((await post({ account: authority.toBase58(), price: "16" })).status).toBe(404);
    vi.stubEnv("NEXT_PUBLIC_MERCHANT", merchant.toBase58());
    vi.stubEnv("NEXT_PUBLIC_PRODUCT", Keypair.generate().publicKey.toBase58());
    expect((await post({ account: authority.toBase58(), price: "16" })).status).toBe(404);
  });
});
