// Every /api/voice/* route starts here: a valid merchant voice session or a 401.
import { merchantAuthority } from "./chain";
import { precheckSession, verifySession } from "./session";

export const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

/** Reads the JSON body and checks `body.session` against the on-chain merchant authority. Returns the body, or the error Response to send. */
export async function gate(request: Request): Promise<{ body: Record<string, unknown> } | { response: Response }> {
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return { response: fail(400, "body must be a JSON object") };
  const { session } = body as { session?: unknown };

  // Free checks first, so a missing or stale session never costs an RPC read.
  const now = Math.floor(Date.now() / 1000);
  const pre = precheckSession(session, now);
  if (!pre.ok) return { response: fail(401, pre.error) };

  let authority;
  try {
    authority = await merchantAuthority();
  } catch (e) {
    console.error("voice: cannot read the merchant", e);
    return { response: fail(500, "cannot read the merchant") };
  }
  const v = verifySession(session, authority, now);
  return v.ok ? { body: body as Record<string, unknown> } : { response: fail(401, v.error) };
}
