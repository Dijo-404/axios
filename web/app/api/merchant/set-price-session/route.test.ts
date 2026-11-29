import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BN, Program, type BorshInstructionCoder, type Provider } from "@anchor-lang/core";
import { Keypair, PublicKey, Transaction, type Connection } from "@solana/web3.js";
import idl from "../../../../lib/idl/axios.json";
import type { Axios } from "../../../../lib/idl/axios";
import { merchantPda, productPda, sessionPda } from "../../../../lib/pda";
import { GET } from "../session/route";
import { POST } from "./route";

// Same harness as set-price: the program's RPC is the only mock, accounts come from `store`.
const fake = vi.hoisted(() => ({ program: null as unknown }));
vi.mock("../../../../lib/program", () => ({
  getReadonlyProgram: () => fake.program,
}));

const store = new Map<string, Buffer>();
const connection = {
  getAccountInfoAndContext: async (addr: PublicKey) => {
    const data = store.get(addr.toBase58());
    return {
      context: { slot: 1 },
      value: data ? { data, owner: program.programId, lamports: 1, executable: false } : null,
    };
  },
  getLatestBlockhash: async () => ({
    blockhash: Keypair.generate().publicKey.toBase58(),
    lastValidBlockHeight: 9,
  }),
} as unknown as Connection;
const program = new Program<Axios>(idl as Axios, { connection } as Provider);
fake.program = program;

const authority = Keypair.generate().publicKey;
const hot = Keypair.generate().publicKey;
const [merchant] = merchantPda(authority, program.programId);
const [product] = productPda(merchant, "CAMKIT-01", program.programId);
const [session] = sessionPda(merchant, hot, program.programId);
const n = (x: number) => new BN(x);
const sku = [...Buffer.from("CAMKIT-01"), ...Array(7).fill(0)];
const NOW = 1_800_000_000;

// 20 tUSDC, max cut 25% (lowest 15), floor 16, 60 s cooldown, 2 of 5 uses.
const base = {
  merchant,
  sessionKey: hot,
  maxCutBps: 2500,
  minPrice: n(16_000_000),
  expiresAt: n(NOW + 3600),
  active: true,
  uses: 2,
  cooldownSecs: n(60),
  lastSetTs: n(NOW - 120),
  maxUses: 5,
  bump: 252,
};
async function putSession(over: Partial<typeof base> = {}) {
  store.set(session.toBase58(), await program.coder.accounts.encode("priceSession", { ...base, ...over }));
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW * 1000);
  vi.stubEnv("NEXT_PUBLIC_MERCHANT", merchant.toBase58());
  vi.stubEnv("NEXT_PUBLIC_PRODUCT", product.toBase58());
  store.clear();
  store.set(
    product.toBase58(),
    await program.coder.accounts.encode("product", {
      merchant,
      sku,
      price: n(20_000_000),
      capBps: 2000,
      windowSecs: n(600),
      pointCount: n(3),
      active: true,
      bump: 253,
    }),
  );
  await putSession();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

const post = (body: unknown) =>
  POST(
    new Request("http://localhost/api/merchant/set-price-session", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );
const get = (account: string) => GET(new Request(`http://localhost/api/merchant/session?account=${account}`));

describe("POST /api/merchant/set-price-session", () => {
  it("builds an unsigned set_price_session paid by the session key", async () => {
    const res = await post({ account: hot.toBase58(), price: "17.50" });
    expect(res.status).toBe(200);
    const { transaction, message } = await res.json();
    expect(message).toBe("Cut CAMKIT-01 price to 17.50 tUSDC with the session key");
    const tx = Transaction.from(Buffer.from(transaction, "base64"));
    expect(tx.feePayer?.equals(hot)).toBe(true);
    expect(tx.instructions).toHaveLength(1);
    expect(tx.instructions[0].programId.equals(program.programId)).toBe(true);
    const ix = (program.coder.instruction as BorshInstructionCoder).decode(tx.instructions[0].data)!;
    expect(ix.name).toBe("setPriceSession");
    expect((ix.data as { newPrice: BN }).newPrice.toString()).toBe("17500000");
  });

  it("400 on a bad account or price", async () => {
    for (const body of [{ price: "17" }, { account: "x", price: "17" }, { account: hot.toBase58(), price: "17.001" }]) {
      expect((await post(body)).status, JSON.stringify(body)).toBe(400);
    }
  });

  it("404 when the wallet has no session", async () => {
    const res = await post({
      account: Keypair.generate().publicKey.toBase58(),
      price: "17",
    });
    expect(res.status).toBe(404);
    expect((await res.json()).message).toBe("No session key for this wallet");
  });

  it("400 with the program's reason before building", async () => {
    const cases: [Partial<typeof base>, string, string][] = [
      [{}, "20", "can only cut the price below 20.00"],
      [{}, "21", "can only cut the price below 20.00"],
      [{}, "15.99", "session floor is 16.00"],
      [{ minPrice: n(1_000_000) }, "14.99", "at most 25% at a time: lowest 15.00"],
      [{ active: false }, "17", "revoked"],
      [{ expiresAt: n(NOW) }, "17", "expired"],
      [{ uses: 5 }, "17", "used all 5"],
      [{ lastSetTs: n(NOW - 30) }, "17", "try again in 30 s"],
    ];
    for (const [over, price, msg] of cases) {
      await putSession(over);
      const res = await post({ account: hot.toBase58(), price });
      expect(res.status, msg).toBe(400);
      expect((await res.json()).message).toContain(msg);
    }
    // Edges the program accepts: exactly the band floor, and unlimited uses.
    await putSession({ minPrice: n(1_000_000), maxUses: 0, uses: 99 });
    expect((await post({ account: hot.toBase58(), price: "15" })).status).toBe(200);
  });
});

describe("GET /api/merchant/session", () => {
  it("returns bounds and status", async () => {
    const res = await get(hot.toBase58());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      status: "ready",
      reason: null,
      price: "20000000",
      lowest: "16000000",
      maxCutBps: 2500,
      minPrice: "16000000",
      expiresAt: NOW + 3600,
      cooldownSecs: 60,
      nextAt: NOW - 60,
      uses: 2,
      maxUses: 5,
    });
  });

  it("cooldown vs ended", async () => {
    await putSession({ lastSetTs: n(NOW - 10) });
    expect((await (await get(hot.toBase58())).json()).status).toBe("cooldown");
    await putSession({ active: false, lastSetTs: n(NOW - 10) });
    expect(await (await get(hot.toBase58())).json()).toMatchObject({
      status: "ended",
      reason: "This session key was revoked",
    });
  });

  it("400 on a bad account, 404 without a session", async () => {
    expect((await get("nope")).status).toBe(400);
    expect((await get(Keypair.generate().publicKey.toBase58())).status).toBe(404);
  });
});
