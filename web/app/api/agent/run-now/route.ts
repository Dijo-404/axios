import { Connection, PublicKey } from '@solana/web3.js';
import { fetchMerchant } from '../../../../lib/accounts';
import { getReadonlyProgram } from '../../../../lib/program';
import { runTick, verifyRunNow } from '../../../../agent/market-watch/run';
import type { RunsResponse } from '../../../../agent/types';

// No `runtime`/`dynamic` exports: cacheComponents rejects both. Node.js is the default runtime, and POST
// handlers always run per request.
export const maxDuration = 60;

const reply = (status: number, error: string) =>
  Response.json({ ok: false, runs: [], error } satisfies RunsResponse, { status });

// Body { message: 'axios-run-now:<unix_ts>', signature: base58 of wallet signMessage(utf8(message)) }.
// The authority always comes from the chain, never from the body; no CRON_SECRET in the browser (D11).
export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const { message, signature } = (body ?? {}) as { message?: unknown; signature?: unknown };
  if (typeof message !== 'string' || typeof signature !== 'string') {
    return reply(400, 'body must be { message: string, signature: string }');
  }

  let authority: PublicKey;
  try {
    const program = getReadonlyProgram(new Connection(process.env.NEXT_PUBLIC_RPC_URL ?? '', 'confirmed'));
    const merchant = await fetchMerchant(program, new PublicKey(process.env.NEXT_PUBLIC_MERCHANT ?? ''));
    if (!merchant) return reply(500, 'merchant account not found');
    authority = merchant.authority;
  } catch (e) {
    return reply(500, `cannot read the merchant: ${e instanceof Error ? e.message : String(e)}`);
  }

  const v = verifyRunNow(message, signature, authority, Math.floor(Date.now() / 1000));
  if (!v.ok) return reply(401, v.error);
  return Response.json(await runTick());
}
