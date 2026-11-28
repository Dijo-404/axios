"use client";

import { useState, type ReactNode } from "react";
import type { Transaction } from "@solana/web3.js";
import { useToast } from "@/components/shell/Toast";
import { SendTxError, useSendTx } from "@/hooks/useSendTx";
import { BUTTON } from "./common";

/** Builds a tx on click and sends it. useSendTx toasts send errors; build errors are toasted here. */
export function TxButton({
  build,
  children,
  disabled,
  skipPreflight,
  onDone,
  onError,
  className = BUTTON,
}: {
  build: () => Promise<Transaction>;
  children: ReactNode;
  disabled?: boolean;
  skipPreflight?: boolean;
  onDone?: (signature: string) => void;
  onError?: (e: unknown) => void;
  className?: string;
}) {
  const sendTx = useSendTx();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    try {
      // Not `onDone?.(await sendTx(...))`: an optional call skips its arguments, so without onDone nothing was sent.
      const signature = await sendTx(await build(), { skipPreflight });
      onDone?.(signature);
    } catch (e) {
      if (!(e instanceof SendTxError)) toast({ kind: "error", text: e instanceof Error ? e.message : String(e) });
      onError?.(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" className={className} disabled={disabled || busy} onClick={run}>
      {busy ? "Waiting for wallet…" : children}
    </button>
  );
}
