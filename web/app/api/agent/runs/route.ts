import type { NextRequest } from "next/server";
import { evidenceBaseUrl, listProposals, listRuns } from "../../../../agent/log";
import type { RunsResponse } from "../../../../agent/types";

// No `runtime` / `dynamic` exports: cacheComponents rejects both. Node.js is the default runtime, and reading
// request.nextUrl makes this GET run per request instead of prerendering.

/** The agent run log (`?action=propose` for proposals only, D10). 200 with ok: false when Supabase env is missing. */
export async function GET(request: NextRequest): Promise<Response> {
  const proposalsOnly = request.nextUrl.searchParams.get("action") === "propose";
  const base = evidenceBaseUrl();
  if (!base) {
    return Response.json({ ok: false, runs: [], error: "supabase not configured" } satisfies RunsResponse);
  }
  const runs = proposalsOnly ? await listProposals(20) : await listRuns(50);
  return Response.json({ ok: true, runs, evidenceBaseUrl: base } satisfies RunsResponse);
}
