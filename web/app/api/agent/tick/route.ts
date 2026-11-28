import { timingSafeEqual } from 'node:crypto';
import { runTick } from '../../../../agent/market-watch/run';
import type { RunsResponse } from '../../../../agent/types';

// No `runtime`/`dynamic` exports: cacheComponents rejects both. Node.js is the default runtime, and reading
// request.headers already makes this run per request.
export const maxDuration = 60;

// D11: Vercel Cron calls GET, `pnpm agent --remote` calls POST; both carry `Authorization: Bearer ${CRON_SECRET}`.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const got = Buffer.from(request.headers.get('authorization') ?? '');
  const want = Buffer.from(`Bearer ${secret}`);
  if (!secret || got.length !== want.length || !timingSafeEqual(got, want)) {
    return Response.json({ ok: false, runs: [], error: 'unauthorized' } satisfies RunsResponse, { status: 401 });
  }
  return Response.json(await runTick());
}

export const POST = GET;
