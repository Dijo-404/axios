"use client";

import { useCallback, useEffect, useState } from "react";
import type { ProgramAccount } from "@anchor-lang/core";
import type { PublicKey } from "@solana/web3.js";
import type { AgentPolicy } from "@/lib/accounts";
import { useOnRefetch } from "@/hooks/useLiveAccount";
import { useProgram } from "@/hooks/useProgram";

/**
 * Every AgentPolicy of the merchant, reloaded on each refetch event and whenever `key` changes (moved out of
 * PolicyCard so the ring shares it). Pass the product's point count: a server-side attest bumps it without a refetch.
 */
export function usePolicies(merchant: PublicKey | null, key?: string): {
  policies: ProgramAccount<AgentPolicy>[] | null;
  error: string | null;
} {
  const program = useProgram();
  const [policies, setPolicies] = useState<ProgramAccount<AgentPolicy>[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // fetchAgentPolicy needs the agent key, which is not public: list by merchant (offset 8) instead.
  const load = useCallback(() => {
    if (!merchant) return;
    program.account.agentPolicy
      .all([{ memcmp: { offset: 8, bytes: merchant.toBase58() } }])
      .then((ps) => {
        setPolicies(ps);
        setError(null);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [program, merchant]);
  useEffect(load, [load, key]);
  useOnRefetch(load);

  return { policies, error };
}
