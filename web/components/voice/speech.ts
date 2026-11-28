"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

export type ModelState = {
  status: "idle" | "loading" | "ready" | "error";
  loaded: number;
  total: number;
  device: string | null;
  error: string | null;
};

type Out =
  | { type: "progress"; loaded: number; total: number }
  | { type: "ready"; device: string }
  | { type: "result"; id: number; text: string }
  | { type: "error"; id: number | null; error: string };

/** Local Whisper in a Web Worker. Nothing downloads until preload() or transcribe() runs (the first mic press). */
export function useWhisper() {
  const worker = useRef<Worker | null>(null);
  const pending = useRef(new Map<number, { resolve: (text: string) => void; reject: (e: Error) => void }>());
  const seq = useRef(0);
  const [model, setModel] = useState<ModelState>({ status: "idle", loaded: 0, total: 0, device: null, error: null });

  const ensure = useCallback(() => {
    if (worker.current) return worker.current;
    const w = new Worker(new URL("./whisper.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = ({ data: m }: MessageEvent<Out>) => {
      if (m.type === "progress") setModel((s) => ({ ...s, loaded: m.loaded, total: m.total }));
      else if (m.type === "ready") setModel((s) => ({ ...s, status: "ready", device: m.device, error: null }));
      else if (m.type === "result") {
        pending.current.get(m.id)?.resolve(m.text);
        pending.current.delete(m.id);
      } else if (m.id === null) setModel((s) => ({ ...s, status: "error", error: m.error }));
      else {
        pending.current.get(m.id)?.reject(new Error(m.error));
        pending.current.delete(m.id);
      }
    };
    w.onerror = (e) => setModel((s) => ({ ...s, status: "error", error: e.message || "the speech model failed to start" }));
    worker.current = w;
    return w;
  }, []);

  /** Starts (or retries) the model download. Safe to call repeatedly: the worker loads once. */
  const preload = useCallback(() => {
    ensure().postMessage({ type: "load" });
    setModel((s) => (s.status === "ready" ? s : { ...s, status: "loading", error: null }));
  }, [ensure]);

  const transcribe = useCallback(
    (audio: Float32Array) =>
      new Promise<string>((resolve, reject) => {
        const id = ++seq.current;
        pending.current.set(id, { resolve, reject });
        // Copied, not transferred: an AudioBuffer's channel data is not always detachable, and 15 s is under 1 MB.
        ensure().postMessage({ type: "transcribe", id, audio });
      }),
    [ensure],
  );

  useEffect(() => {
    const waiting = pending.current;
    return () => {
      worker.current?.terminate();
      worker.current = null;
      for (const p of waiting.values()) p.reject(new Error("stopped"));
      waiting.clear();
    };
  }, []);

  return { model, preload, transcribe };
}

/** Longest take; the recorder stops itself after this. */
export const MAX_RECORD_MS = 15_000;

/**
 * Microphone take with a live level. start() resolves with the recording once stop() is called or MAX_RECORD_MS passes.
 * The level (0-1) is written to `--level` on `meter` every frame, so the meter animates without React renders.
 */
export function useRecorder(meter: RefObject<HTMLElement | null>) {
  const [recording, setRecording] = useState(false);
  const stopRef = useRef<() => void>(() => {});

  const start = useCallback(async (): Promise<Blob> => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    });
    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    let raf = 0;
    const tick = () => {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      // RMS of speech sits around 0.02-0.2; x5 maps a normal voice to most of the meter.
      meter.current?.style.setProperty("--level", Math.min(1, Math.sqrt(sum / buf.length) * 5).toFixed(3));
      raf = requestAnimationFrame(tick);
    };
    tick();

    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
    const done = new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        cancelAnimationFrame(raf);
        clearTimeout(timer);
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close();
        meter.current?.style.setProperty("--level", "0");
        setRecording(false);
        resolve(new Blob(chunks, { type: recorder.mimeType }));
      };
    });
    const stop = () => recorder.state === "recording" && recorder.stop();
    const timer = setTimeout(stop, MAX_RECORD_MS);
    stopRef.current = stop;
    recorder.start();
    setRecording(true);
    return done;
  }, [meter]);

  const stop = useCallback(() => stopRef.current(), []);
  useEffect(() => () => stopRef.current(), []);
  return { recording, start, stop };
}

/** Any recording the browser can decode, as 16 kHz mono float samples (what Whisper expects). */
export async function toMono16k(blob: Blob): Promise<Float32Array> {
  const ctx = new AudioContext();
  try {
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * 16_000)), 16_000);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination); // one output channel: the browser downmixes stereo
    src.start();
    return (await offline.startRendering()).getChannelData(0);
  } finally {
    void ctx.close();
  }
}

/** Whisper marks silence and noise as "[BLANK_AUDIO]", "(wind)" and the like: drop those. */
export const cleanTranscript = (text: string) =>
  text
    .replace(/\[[^\]]*\]|\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
