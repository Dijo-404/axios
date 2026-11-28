import { createActionHeaders, type ActionsJson } from "@solana/actions";

// No `runtime` / `dynamic` exports: next.config enables cacheComponents, which removes both.
// The rules are constant, so a prerendered GET is fine.

// Repeated in app/api/actions/claim/[receipt]/route.ts: a route file may only export HTTP methods and segment config.
const HEADERS = createActionHeaders({ chainId: "devnet", actionVersion: "2.4" });

export function GET(): Response {
  const body: ActionsJson = { rules: [{ pathPattern: "/claim/*", apiPath: "/api/actions/claim/*" }] };
  return Response.json(body, { headers: HEADERS });
}

export function OPTIONS(): Response {
  return new Response(null, { headers: HEADERS });
}
