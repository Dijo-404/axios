"use client";

import { useMemo } from "react";
import { AnchorProvider, type Program } from "@anchor-lang/core";
import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";
import type { Axios } from "@/lib/idl/axios";
import { getProgram, getReadonlyProgram } from "@/lib/program";

/** Wallet-backed program when a wallet is connected, else read-only. */
export function useProgram(): Program<Axios> {
  const { connection } = useConnection();
  const wallet = useAnchorWallet();
  return useMemo(
    () =>
      wallet
        ? getProgram(new AnchorProvider(connection, wallet, { commitment: "confirmed" }))
        : getReadonlyProgram(connection),
    [connection, wallet],
  );
}
