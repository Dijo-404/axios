import { Program, type Provider } from "@anchor-lang/core";
import type { Connection } from "@solana/web3.js";
import idl from "./idl/axios.json";
import type { Axios } from "./idl/axios";

function checkId(program: Program<Axios>): Program<Axios> {
  // Literal access only: Next.js inlines NEXT_PUBLIC_* solely when written out in full.
  const env = process.env.NEXT_PUBLIC_PROGRAM_ID;
  const idlAddress = program.programId.toBase58();
  if (env && env !== idlAddress) throw new Error(`IDL address ${idlAddress} != NEXT_PUBLIC_PROGRAM_ID ${env}`);
  return program;
}

/** Wallet-backed program. Pass an AnchorProvider built from `useAnchorWallet()` or a script Keypair. */
export function getProgram(provider: Provider): Program<Axios> {
  return checkId(new Program(idl as Axios, provider));
}

/** Read-only program: fetchers and event parsing, no signing. */
export function getReadonlyProgram(connection: Connection): Program<Axios> {
  return checkId(new Program(idl as Axios, { connection }));
}
