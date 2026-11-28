"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useConnection } from "@solana/wallet-adapter-react";
import { PublicKey, type AccountInfo } from "@solana/web3.js";
import { REFETCH_EVENT } from "./useSendTx";

interface State<T> {
  key: string | null;
  data: T | null;
  error: Error | null;
}

const toError = (e: unknown) => (e instanceof Error ? e : new Error(String(e)));

/**
 * Live account: initial fetch, then onAccountChange, plus a refetch on REFETCH_EVENT.
 * A missing or closed account (no data or 0 lamports) gives `data: null` without calling `decode`.
 */
export function useLiveAccount<T>(
  pubkey: PublicKey | null | undefined,
  decode: (data: Buffer) => T,
): { data: T | null; loading: boolean; error: Error | null; refetch: () => void } {
  const { connection } = useConnection();
  const key = pubkey ? pubkey.toBase58() : null;

  // decode changes identity every render; a ref keeps the subscription from restarting.
  const decodeRef = useRef(decode);
  useEffect(() => {
    decodeRef.current = decode;
  });
  const loadRef = useRef<() => void>(() => {});
  const [state, setState] = useState<State<T>>({ key: null, data: null, error: null });

  useEffect(() => {
    if (!key) return;
    const pk = new PublicKey(key);
    let live = true;
    let lastSlot = -1;

    // Slot check: a slow fetch must not overwrite a newer websocket update.
    const apply = (info: AccountInfo<Buffer> | null, slot: number) => {
      if (!live || slot < lastSlot) return;
      lastSlot = slot;
      try {
        const empty = !info || info.lamports === 0 || info.data.length === 0;
        setState({ key, data: empty ? null : decodeRef.current(info.data), error: null });
      } catch (e) {
        setState({ key, data: null, error: toError(e) });
      }
    };

    const load = () => {
      connection.getAccountInfoAndContext(pk, "confirmed").then(
        ({ context, value }) => apply(value, context.slot),
        (e) => {
          if (live) setState((s) => ({ key, data: s.key === key ? s.data : null, error: toError(e) }));
        },
      );
    };

    loadRef.current = load;
    load();
    const sub = connection.onAccountChange(pk, (info, ctx) => apply(info, ctx.slot), "confirmed");
    window.addEventListener(REFETCH_EVENT, load);
    return () => {
      live = false;
      loadRef.current = () => {};
      void connection.removeAccountChangeListener(sub);
      window.removeEventListener(REFETCH_EVENT, load);
    };
  }, [connection, key]);

  const refetch = useCallback(() => loadRef.current(), []);
  const current = key !== null && state.key === key;
  return {
    data: current ? state.data : null,
    loading: key !== null && !current,
    error: current ? state.error : null,
    refetch,
  };
}

/** Runs `cb` on every REFETCH_EVENT. For list views (getProgramAccounts results). */
export function useOnRefetch(cb: () => void): void {
  const cbRef = useRef(cb);
  useEffect(() => {
    cbRef.current = cb;
  });
  useEffect(() => {
    const handler = () => cbRef.current();
    window.addEventListener(REFETCH_EVENT, handler);
    return () => window.removeEventListener(REFETCH_EVENT, handler);
  }, []);
}
