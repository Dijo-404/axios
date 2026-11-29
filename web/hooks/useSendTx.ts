"use client";

import { useCallback } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import type { Transaction } from "@solana/web3.js";
import { useToast } from "@/components/shell/Toast";
import { txUrl } from "@/lib/explorer";
import { walletMessage } from "@/lib/wallet-error";

/** Fired on `window` after every landed transaction, `detail: { signature }`. */
export const REFETCH_EVENT = "axios:refetch";

export class SendTxError extends Error {
  signature?: string; // set when the tx landed and failed on-chain
  logs?: string[]; // program logs when available
  errorName?: string; // Anchor error name, e.g. "NotOpen", when it can be parsed

  constructor(
    message: string,
    fields: { signature?: string; logs?: string[]; errorName?: string; cause?: unknown } = {},
  ) {
    super(message, { cause: fields.cause });
    this.name = "SendTxError";
    this.signature = fields.signature;
    this.logs = fields.logs;
    this.errorName = fields.errorName;
  }
}

// shortcut: only named Anchor errors ("Error Code: X" in logs) resolve; a bare
// "custom program error: 0x..." stays raw until web/lib/idl/axios.json lands (#8),
// then map it through the IDL `errors` array (codes start at 6000).
function parseErrorName(text: string): string | undefined {
  return /Error Code: (\w+)/.exec(text)?.[1];
}

function toSendTxError(e: unknown): SendTxError {
  if (e instanceof SendTxError) return e;
  // web3.js SendTransactionError has `logs`; wallet-adapter WalletError wraps the cause in `error`.
  const err = (e ?? {}) as { message?: string; logs?: unknown; error?: { message?: string } };
  const logs = Array.isArray(err.logs) ? (err.logs as string[]) : undefined;
  const text = [err.message, err.error?.message, ...(logs ?? [])].filter(Boolean).join("\n");
  const errorName = parseErrorName(text);
  const message = walletMessage(err.error?.message || err.message || "Transaction failed");
  return new SendTxError(errorName ? `Transaction failed: ${errorName}` : message, {
    logs,
    errorName,
    cause: e,
  });
}

function dispatchRefetch(signature: string) {
  window.dispatchEvent(new CustomEvent(REFETCH_EVENT, { detail: { signature } }));
}

/** Wallet signs and sends, confirms, toasts an explorer link, fires REFETCH_EVENT. */
export function useSendTx(): (
  tx: Transaction,
  opts?: { skipPreflight?: boolean },
) => Promise<string> {
  const { connection } = useConnection();
  const { publicKey, sendTransaction, signTransaction } = useWallet();
  const { toast } = useToast();

  return useCallback(
    async (tx, opts = {}) => {
      let signature: string | undefined;
      try {
        if (!publicKey) throw new SendTxError("Connect a wallet first");
        tx.feePayer ??= publicKey;
        let lastValidBlockHeight = tx.lastValidBlockHeight;
        if (!tx.recentBlockhash || lastValidBlockHeight === undefined) {
          const latest = await connection.getLatestBlockhash("confirmed");
          tx.recentBlockhash ??= latest.blockhash;
          lastValidBlockHeight ??= latest.lastValidBlockHeight;
        }

        if (opts.skipPreflight) {
          // Sign only, then send raw: the wallet's own send path would simulate and drop it (D13).
          if (!signTransaction) throw new SendTxError("This wallet cannot sign transactions");
          const signed = await signTransaction(tx);
          signature = await connection.sendRawTransaction(signed.serialize(), {
            skipPreflight: true,
          });
        } else {
          signature = await sendTransaction(tx, connection, { skipPreflight: false });
        }

        const { value } = await connection.confirmTransaction(
          { signature, blockhash: tx.recentBlockhash!, lastValidBlockHeight },
          "confirmed",
        );
        if (value.err) {
          const info = await connection
            .getTransaction(signature, {
              commitment: "confirmed",
              maxSupportedTransactionVersion: 0,
            })
            .catch(() => null);
          const logs = info?.meta?.logMessages ?? undefined;
          const errorName = parseErrorName(logs?.join("\n") ?? "");
          throw new SendTxError(
            `Transaction failed: ${errorName ?? JSON.stringify(value.err)}`,
            { signature, logs, errorName },
          );
        }
      } catch (e) {
        const err = toSendTxError(e);
        toast({ kind: "error", text: err.message, href: signature && txUrl(signature) });
        if (signature) dispatchRefetch(signature);
        throw err;
      }

      toast({ kind: "success", text: "Confirmed", href: txUrl(signature) });
      dispatchRefetch(signature);
      return signature;
    },
    [connection, publicKey, sendTransaction, signTransaction, toast],
  );
}
