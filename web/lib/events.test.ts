import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Connection } from "@solana/web3.js";
import { getTransactionsInOrder } from "./events";

const tx = (sig: string) => ({ transaction: { signatures: [sig] }, slot: 1, meta: null });
const sigOf = (t: unknown) => (t as ReturnType<typeof tx> | null)?.transaction.signatures[0] ?? null;
const RATE_LIMITED = "failed to get transactions: Too many requests for a specific RPC call";

/** getTransaction answering after 10 ms through `answer`; records each call's start time and the peak in flight. */
function mockConnection(answer: (sig: string) => unknown, rpcEndpoint?: string) {
  const calls: { sig: string; at: number }[] = [];
  let inFlight = 0;
  let peak = 0;
  const connection = {
    rpcEndpoint,
    getTransaction: async (sig: string) => {
      calls.push({ sig, at: Date.now() });
      peak = Math.max(peak, ++inFlight);
      await new Promise((res) => setTimeout(res, 10));
      inFlight--;
      return answer(sig);
    },
  } as unknown as Connection;
  return { connection, calls, peak: () => peak };
}

/** Runs the helper under fake timers, so the pacing elapses at once. */
async function run(connection: Connection, sigs: string[], onChunk?: (sofar: unknown[]) => void) {
  const p = getTransactionsInOrder(connection, sigs, onChunk).then(
    (v) => ({ v, e: null }),
    (e: Error) => ({ v: null, e }),
  );
  await vi.runAllTimersAsync();
  return p;
}

const sigs = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i}`);

// The pacing and the cache are module state: each test starts an hour after the last and uses its own signatures.
let clock = Date.UTC(2030, 0, 1);
describe("getTransactionsInOrder", () => {
  beforeEach(() => vi.useFakeTimers({ now: (clock += 3_600_000) }));
  afterEach(() => vi.useRealTimers());

  it("asks one signature per call, 5 in flight at most, 5 per 10 s at most, in order", async () => {
    const m = mockConnection(tx);
    const all = sigs("a", 20);
    const { v } = await run(m.connection, all);
    expect(v?.map(sigOf)).toEqual(all);
    expect(m.calls.map((c) => c.sig)).toEqual(all);
    expect(m.peak()).toBe(5);
    for (const c of m.calls) expect(m.calls.filter((d) => d.at >= c.at && d.at < c.at + 10_000).length).toBeLessThanOrEqual(5);
    expect(m.calls[5].at - m.calls[0].at).toBeGreaterThanOrEqual(10_000);
  });

  it("waits a whole window after a 429, then retries", async () => {
    let limited = 1;
    const m = mockConnection((sig) => {
      if (sig === "b2" && limited-- > 0) throw new Error(RATE_LIMITED);
      return tx(sig);
    });
    const all = sigs("b", 5);
    const { v } = await run(m.connection, all);
    expect(v?.map(sigOf)).toEqual(all);
    const b2 = m.calls.filter((c) => c.sig === "b2");
    expect(b2).toHaveLength(2);
    const refusedAt = b2[0].at + 10;
    expect(b2[1].at - refusedAt).toBeGreaterThanOrEqual(10_000);
  });

  it("gives up on a 429 after 3 retries and throws other errors at once, caching neither", async () => {
    const limited = mockConnection(() => {
      throw new Error(RATE_LIMITED);
    });
    expect((await run(limited.connection, ["c0"])).e?.message).toBe(RATE_LIMITED);
    expect(limited.calls).toHaveLength(4);

    const other = mockConnection(() => {
      throw new Error("fetch failed");
    });
    expect((await run(other.connection, ["c1"])).e?.message).toBe("fetch failed");
    expect((await run(other.connection, ["c1"])).e?.message).toBe("fetch failed");
    expect(other.calls).toHaveLength(2);
  });

  it("serves found txs from the cache, shares an in-flight call and asks again for a miss", async () => {
    const m = mockConnection((sig) => (sig === "d2" ? null : tx(sig)));
    const [first, second] = await Promise.all([run(m.connection, ["d0", "d1", "d2"]), run(m.connection, ["d1"])]);
    expect(first.v?.map(sigOf)).toEqual(["d0", "d1", null]);
    expect(second.v?.map(sigOf)).toEqual(["d1"]);
    expect(m.calls.map((c) => c.sig)).toEqual(["d0", "d1", "d2"]);

    m.calls.length = 0;
    const again = await run(m.connection, ["d0", "d1", "d2", "d3"]);
    expect(again.v?.map(sigOf)).toEqual(["d0", "d1", null, "d3"]);
    expect(m.calls.map((c) => c.sig)).toEqual(["d2", "d3"]);
  });

  it("reports each chunk but the last, and does not pace a local validator", async () => {
    const m = mockConnection(tx, "http://127.0.0.1:8899");
    const all = sigs("e", 12);
    const seen: number[] = [];
    const { v } = await run(m.connection, all, (sofar) => seen.push(sofar.length));
    expect(v?.map(sigOf)).toEqual(all);
    expect(seen).toEqual([5, 10]);
    expect(m.calls[11].at - m.calls[0].at).toBeLessThan(100);
  });
});
