import { fail, gate } from "../../../../lib/voice/gate";
import { MAX_TTS_CHARS, synthesize } from "../../../../lib/voice/tts";

// No `runtime`/`dynamic` exports: cacheComponents rejects both. POST handlers always run per request.

// Body { session: { message, signature }, text } -> audio/mpeg, or JSON { ok: false, error }.
// 503 when ELEVENLABS_API_KEY is unset: callers fall back to text only.
export async function POST(request: Request) {
  const g = await gate(request);
  if ("response" in g) return g.response;
  const text = typeof g.body.text === "string" ? g.body.text.trim() : "";
  if (!text || text.length > MAX_TTS_CHARS) return fail(400, `text must be 1-${MAX_TTS_CHARS} characters`);

  const tts = await synthesize(text);
  if (!tts.ok) return fail(tts.status, tts.error);
  return new Response(tts.audio, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
}
