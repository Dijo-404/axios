import type { Program } from '@anchor-lang/core';
import { Keypair, sendAndConfirmTransaction, type PublicKey } from '@solana/web3.js';
import bs58 from 'bs58';
import type { Axios } from '../../lib/idl/axios';
import { buildAttestPrice } from '../../lib/tx';

// Server only: reads the agent secret. Never import from a 'use client' file.
if (typeof window !== 'undefined') throw new Error('market-watch/actions is server-only');

/** MARKET_WATCH_KEYPAIR = base58 64-byte secret key; null if unset. */
export function loadAgentKeypair(): Keypair | null {
  const secret = process.env.MARKET_WATCH_KEYPAIR?.trim();
  return secret ? Keypair.fromSecretKey(bs58.decode(secret)) : null;
}

/** The only signing path in Market Watch. Program errors (AttestCooldown, AttestBelowFloor, …) throw to the caller. */
export async function attest(a: {
  program: Program<Axios>;
  agent: Keypair;
  product: PublicKey;
  observed: bigint;
  evidence: number[];
}): Promise<string> {
  const tx = await buildAttestPrice({
    program: a.program,
    agent: a.agent.publicKey,
    product: a.product,
    observed: a.observed,
    evidence: a.evidence,
  });
  return sendAndConfirmTransaction(a.program.provider.connection, tx, [a.agent], { commitment: 'confirmed' });
}
