import { productPrice } from "../../../../lib/voice/chain";
import { fail, gate } from "../../../../lib/voice/gate";
import { classify, FALLBACK, MAX_TRANSCRIPT_CHARS } from "../../../../lib/voice/intent";

// No `runtime`/`dynamic` exports: cacheComponents rejects both. POST handlers always run per request.
export const maxDuration = 30;

// Body { session: { message, signature }, transcript } -> { ok: true, intent }.
// The intent is a suggestion only: nothing here signs or sends, and set_price still needs the merchant's click and wallet.
export async function POST(request: Request) {
  const g = await gate(request);
  if ("response" in g) return g.response;
  const transcript = typeof g.body.transcript === "string" ? g.body.transcript.trim() : "";
  if (!transcript || transcript.length > MAX_TRANSCRIPT_CHARS) {
    return fail(400, `transcript must be 1-${MAX_TRANSCRIPT_CHARS} characters`);
  }
  if (!process.env.LLM_API_KEY) return fail(503, "LLM_API_KEY is not set");

  try {
    const intent = (await classify(transcript, await productPrice())) ?? FALLBACK;
    return Response.json({ ok: true, intent });
  } catch (e) {
    console.error("voice: intent failed", e);
    return fail(502, "the language model is unavailable");
  }
}
