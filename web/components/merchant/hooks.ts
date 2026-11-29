"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Transaction } from "@solana/web3.js";
import { useToast } from "@/components/shell/Toast";
import { useOnRefetch } from "@/hooks/useLiveAccount";
import { SendTxError, useSendTx } from "@/hooks/useSendTx";

const subscribeClock = (cb: () => void) => {
  const id = setInterval(cb, 1000);
  return () => clearInterval(id);
};
const nowSecs = () => Math.floor(Date.now() / 1000);

/**
 * Unix seconds, ticking every second. 0 on the server, so prerender never reads the clock.
 * `step` > 1 rounds down to a multiple of it, so callers (charts) only re-render every `step` seconds.
 */
export function useNow(step = 1): number {
  const snap = () => {
    const t = nowSecs();
    return t - (t % step);
  };
  return useSyncExternalStore(subscribeClock, snap, () => 0);
}

/**
 * Runs `load` on mount, whenever `key` changes and on every REFETCH_EVENT.
 * `debounceMs` collapses bursts into one call. The last data stays visible while reloading.
 * `load` may call `partial` with early data before it resolves.
 */
export function useFetched<T>(
  load: (partial: (data: T) => void) => Promise<T>,
  key: string,
  debounceMs = 0,
): { data: T | null; error: Error | null } {
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  const [tick, setTick] = useState(0);
  useOnRefetch(() => setTick((t) => t + 1));
  const [state, setState] = useState<{ data: T | null; error: Error | null }>({ data: null, error: null });

  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      loadRef.current((data) => live && setState({ data, error: null })).then(
        (data) => live && setState({ data, error: null }),
        (e) => live && setState((s) => ({ data: s.data, error: e instanceof Error ? e : new Error(String(e)) })),
      );
    }, debounceMs);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [key, tick, debounceMs]);

  return state;
}

/** Build then send one transaction. useSendTx toasts send errors; this toasts build errors. */
/** `run` resolves true once the transaction confirmed, false on any error. */
export function useRun(): { busy: boolean; run: (build: () => Promise<Transaction>) => Promise<boolean> } {
  const sendTx = useSendTx();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async (build: () => Promise<Transaction>) => {
      setBusy(true);
      try {
        await sendTx(await build());
        return true;
      } catch (e) {
        if (!(e instanceof SendTxError)) toast({ kind: "error", text: e instanceof Error ? e.message : String(e) });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [sendTx, toast],
  );
  return { busy, run };
}
