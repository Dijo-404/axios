// Whisper speech-to-text in a Web Worker. The audio never leaves this device: only model files are downloaded
// (once, then the browser's Cache API serves them).
//
// shortcut: transformers.js is loaded from a pinned CDN ESM build, not from npm. The npm package depends on
// onnxruntime-node (113 MB) and sharp, which the browser never uses; pnpm 12 refuses their build scripts, so
// `pnpm install --frozen-lockfile` (local and on Vercel) fails unless pnpm-workspace.yaml lists them in allowBuilds.
// The CDN file is the package's standalone dist/transformers.min.js, and onnxruntime-web's .wasm comes from the same
// CDN either way. Upgrade: add the dep, set allowBuilds { onnxruntime-node: false, protobufjs: false, sharp: false },
// and import "@huggingface/transformers" here instead.
const TRANSFORMERS_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.1/dist/transformers.min.js";
// English-only tiny model, 8-bit weights: ~44 MB (encoder 10 MB + merged decoder 31 MB + tokenizer and config).
const MODEL = "onnx-community/whisper-tiny.en";

type Device = "webgpu" | "wasm";
type Asr = (audio: Float32Array) => Promise<{ text: string } | { text: string }[]>;
type Lib = {
  pipeline: (task: string, model: string, opts: object) => Promise<Asr>;
  env: { allowLocalModels: boolean };
};
type In = { type: "load" } | { type: "transcribe"; id: number; audio: Float32Array };

const scope = self as unknown as { postMessage(m: object): void; onmessage: ((e: MessageEvent<In>) => void) | null };
const post = (m: object) => scope.postMessage(m);

let lib: Promise<Lib> | null = null;
let asr: Promise<{ run: Asr; device: Device }> | null = null;

async function load(device: Device) {
  lib ??= import(/* turbopackIgnore: true */ /* webpackIgnore: true */ TRANSFORMERS_URL) as Promise<Lib>;
  const { pipeline, env } = await lib;
  env.allowLocalModels = false;
  const run = await pipeline("automatic-speech-recognition", MODEL, {
    device,
    dtype: "q8",
    progress_callback: (p: { status: string; loaded?: number; total?: number }) => {
      if (p.status === "progress_total") post({ type: "progress", loaded: p.loaded ?? 0, total: p.total ?? 0 });
    },
  });
  post({ type: "ready", device });
  return { run, device };
}

async function hasWebGpu(): Promise<boolean> {
  const gpu = (navigator as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
  try {
    return !!(await gpu?.requestAdapter());
  } catch {
    return false;
  }
}

/** WebGPU when the browser has an adapter, else WASM. A failed load is forgotten so the next press retries. */
function start() {
  asr ??= (async () => {
    if (await hasWebGpu()) {
      try {
        return await load("webgpu");
      } catch (e) {
        console.warn("whisper: WebGPU failed, using WASM", e);
      }
    }
    return load("wasm");
  })().catch((e) => {
    asr = null;
    throw e;
  });
  return asr;
}

const textOf = (out: Awaited<ReturnType<Asr>>) => (Array.isArray(out) ? out.map((o) => o.text).join(" ") : out.text).trim();

async function transcribe(audio: Float32Array): Promise<string> {
  const a = await start();
  try {
    return textOf(await a.run(audio));
  } catch (e) {
    if (a.device !== "webgpu") throw e;
    // Some WebGPU drivers load the model and then fail at inference: retry once on WASM.
    console.warn("whisper: WebGPU inference failed, using WASM", e);
    asr = load("wasm");
    return textOf(await (await asr).run(audio));
  }
}

scope.onmessage = async ({ data }) => {
  try {
    if (data.type === "load") await start();
    else post({ type: "result", id: data.id, text: await transcribe(data.audio) });
  } catch (e) {
    post({ type: "error", id: data.type === "transcribe" ? data.id : null, error: e instanceof Error ? e.message : String(e) });
  }
};
