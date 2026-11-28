import { EventParser, type Program } from "@anchor-lang/core";
import type { Connection, PublicKey, VersionedTransactionResponse } from "@solana/web3.js";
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

type Tx = VersionedTransactionResponse | null;

// Public devnet RPC answers 429 "Too many requests for a specific RPC call" past a small getTransaction budget per IP:
// measured, a first burst of 9-10 passes, then 4 to 9 of 9 every 12 s, and refused calls count too, so retrying fast
// never recovers. A JSON-RPC batch counts every call and fails whole. So: single calls, at most LIMIT started in any
// WINDOW_MS (CHUNK in flight), and a 429 pauses every call (WINDOW_MS, doubling) before its retry. web3.js also
// retries a 429 itself for 7.5 s, which is why the budget stays well under the limit. A local validator is not paced.
const CHUNK = 5;
const LIMIT = 5;
const WINDOW_MS = 10_000;
const RETRIES = 3;
const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));
const isRateLimited = (e: unknown) => /\b429\b|too many requests/i.test(e instanceof Error ? e.message : String(e));
const isLocal = (c: Connection) => /^https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(c.rpcEndpoint ?? "");

/** Start times of the recent calls, oldest first, and the end of the pause after a 429. */
const started: number[] = [];
let pausedUntil = 0;

/** Waits until a call may start under LIMIT per WINDOW_MS and any pause, then counts it. */
async function slot(): Promise<void> {
  for (;;) {
    const now = Date.now();
    while (started.length && now - started[0] >= WINDOW_MS) started.shift();
    const wait = Math.max(pausedUntil - now, started.length < LIMIT ? 0 : started[0] + WINDOW_MS - now);
    if (wait <= 0) return void started.push(now);
    await sleep(wait);
  }
}

/** Per signature, for the page session: a confirmed tx never changes, and an overlapping refetch shares the request. */
const txCache = new Map<string, Promise<Tx>>();

function getTx(connection: Connection, signature: string): Promise<Tx> {
  const hit = txCache.get(signature);
  if (hit) return hit;
  const p = (async () => {
    for (let attempt = 0; ; attempt++) {
      if (!isLocal(connection)) await slot();
      try {
        return await connection.getTransaction(signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
      } catch (e) {
        if (attempt >= RETRIES || !isRateLimited(e)) throw e;
        pausedUntil = Math.max(pausedUntil, Date.now() + WINDOW_MS * 2 ** attempt);
      }
    }
  })();
  txCache.set(signature, p);
  // Only a found tx is final: a miss or an error is asked again next time.
  p.then(
    (tx) => tx || txCache.delete(signature),
    () => txCache.delete(signature),
  );
  return p;
}

/**
 * getTransaction for each of `signatures`, result i being the tx of signature i (null if not found).
 * `onChunk` gets the results so far after each chunk but the last, in order, so a caller can show them early.
 */
export async function getTransactionsInOrder(
  connection: Connection,
  signatures: string[],
  onChunk?: (sofar: Tx[]) => void,
): Promise<Tx[]> {
  const out: Tx[] = [];
  for (let i = 0; i < signatures.length; i += CHUNK) {
    out.push(...(await Promise.all(signatures.slice(i, i + CHUNK).map((s) => getTx(connection, s)))));
    if (onChunk && out.length < signatures.length) onChunk([...out]);
  }
  return out;
}

/**
 * Events from the merchant's last `limit` transactions, newest first. Failed transactions are skipped (D13).
 * `onPartial` gets the events of the newest transactions while older ones still load (public RPC is paced).
 */
export async function fetchHistory(
  connection: Connection,
  program: Program<Axios>,
  merchant: PublicKey,
  limit = 50,
  onPartial?: (events: HistoryEvent[]) => void,
): Promise<HistoryEvent[]> {
  const sigs = await connection.getSignaturesForAddress(merchant, { limit }, "confirmed");
  if (sigs.length === 0) return [];
  const toEvents = (txs: Tx[]) => {
    const out: HistoryEvent[] = [];
    // getSignaturesForAddress is newest first; keep that order.
    txs.forEach((tx, i) => {
      if (!tx?.meta || tx.meta.err) return;
      for (const ev of parseEvents(program, tx.meta.logMessages ?? [])) {
        out.push({ ...ev, signature: sigs[i].signature, slot: tx.slot, blockTime: tx.blockTime ?? null });
      }
    });
    return out;
  };
  const partial = (sofar: Tx[]) => {
    const events = toEvents(sofar);
    // An empty partial would read "No activity yet." while older transactions still load.
    if (events.length) onPartial?.(events);
  };
  return toEvents(await getTransactionsInOrder(connection, sigs.map((s) => s.signature), onPartial && partial));
}
