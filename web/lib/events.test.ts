import { describe, expect, it } from "vitest";
import type { Connection } from "@solana/web3.js";
import { getTransactionsInOrder } from "./events";

const tx = (sig: string) => ({ transaction: { signatures: [sig] }, slot: 1, meta: null });

describe("getTransactionsInOrder", () => {
  it("re-keys a reordered batch by signature, keeping nulls", async () => {
    // As public devnet RPC answered: neighbours swapped, one signature not found.
    const connection = {
      getTransactions: async () => [tx("b"), tx("a"), null, tx("c")],
    } as unknown as Connection;
    const out = await getTransactionsInOrder(connection, ["a", "b", "c", "d"]);
    expect(out.map((t) => t?.transaction.signatures[0] ?? null)).toEqual(["a", "b", "c", null]);
  });
});
