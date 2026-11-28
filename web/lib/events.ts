import { EventParser, type Program } from "@anchor-lang/core";
import type { Connection, PublicKey } from "@solana/web3.js";
import type { Axios } from "./idl/axios";

/** `name` is the spec's PascalCase (e.g. 'PriceSet'); `data` is as Anchor decodes it (camelCase fields, BN). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AxiosEvent = { name: string; data: any };
export type HistoryEvent = AxiosEvent & { signature: string; slot: number; blockTime: number | null };

export function parseEvents(program: Program<Axios>, logs: string[]): AxiosEvent[] {
  const parser = new EventParser(program.programId, program.coder);
  return Array.from(parser.parseLogs(logs), (e) => ({
    name: e.name.charAt(0).toUpperCase() + e.name.slice(1),
    data: e.data,
  }));
}

/**
 * getTransactions for `signatures`, result i being the tx of signature i (null if not found).
 * web3.js returns a JSON-RPC batch in the server's order, and public devnet RPC can swap neighbours.
 */
export async function getTransactionsInOrder(connection: Connection, signatures: string[]) {
  const txs = await connection.getTransactions(signatures, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
  const bySig = new Map(txs.flatMap((tx) => (tx ? [[tx.transaction.signatures[0], tx] as const] : [])));
  return signatures.map((s) => bySig.get(s) ?? null);
}

/** Events from the merchant's last `limit` transactions, newest first. Failed transactions are skipped (D13). */
export async function fetchHistory(
  connection: Connection,
  program: Program<Axios>,
  merchant: PublicKey,
  limit = 50,
): Promise<HistoryEvent[]> {
  const sigs = await connection.getSignaturesForAddress(merchant, { limit }, "confirmed");
  if (sigs.length === 0) return [];
  const txs = await getTransactionsInOrder(connection, sigs.map((s) => s.signature));
  const out: HistoryEvent[] = [];
  // getSignaturesForAddress is newest first; keep that order.
  txs.forEach((tx, i) => {
    if (!tx?.meta || tx.meta.err) return;
    for (const ev of parseEvents(program, tx.meta.logMessages ?? [])) {
      out.push({ ...ev, signature: sigs[i].signature, slot: tx.slot, blockTime: tx.blockTime ?? null });
    }
  });
  return out;
}
