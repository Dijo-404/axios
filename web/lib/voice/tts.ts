// ElevenLabs text-to-speech (server only: the key never reaches the browser).
// API: POST https://api.elevenlabs.io/v1/text-to-speech/{voice_id}, header xi-api-key, body { text, model_id }.

/** "George", the premade voice in the ElevenLabs quickstart (elevenlabs.io/docs/developers/quickstart). */
export const DEFAULT_VOICE_ID = "JBFqnCBsd6RMkjVDRZzb";
/** Flash: ~100 ms median latency, half the per-character price (elevenlabs.io/docs/overview/models). */
export const TTS_MODEL = "eleven_flash_v2_5";
export const MAX_TTS_CHARS = 600;

export type TtsResult = { ok: true; audio: ArrayBuffer } | { ok: false; status: number; error: string };

export async function synthesize(
  text: string,
  opts: { apiKey?: string; voiceId?: string; fetch?: typeof fetch } = {},
): Promise<TtsResult> {
  const apiKey = opts.apiKey ?? process.env.ELEVENLABS_API_KEY;
  if (!apiKey) return { ok: false, status: 503, error: "ELEVENLABS_API_KEY is not set: text only" };
  const voiceId = opts.voiceId ?? (process.env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE_ID);
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`;
  let res: Response;
  try {
    res = await (opts.fetch ?? fetch)(url, {
      method: "POST",
      headers: { "xi-api-key": apiKey, "content-type": "application/json", accept: "audio/mpeg" },
      body: JSON.stringify({ text, model_id: TTS_MODEL }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    return { ok: false, status: 502, error: `ElevenLabs unreachable: ${e instanceof Error ? e.message : String(e)}` };
  }
  if (!res.ok) {
    console.error("voice: ElevenLabs HTTP", res.status, (await res.text().catch(() => "")).slice(0, 300));
    return { ok: false, status: 502, error: `ElevenLabs HTTP ${res.status}` };
  }
  return { ok: true, audio: await res.arrayBuffer() };
}
