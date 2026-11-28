"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from "react";
import Link from "next/link";
import bs58 from "bs58";
import type { Program } from "@anchor-lang/core";
import { useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import type { RunsResponse } from "@/agent/types";
import { useNow } from "@/components/buyer/useNow";
import { useToast } from "@/components/shell/Toast";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { buttonClass, cx, INPUT_CLASS } from "@/components/ui/styles";
import { useLiveAccount, useOnRefetch } from "@/hooks/useLiveAccount";
import { useProgram } from "@/hooks/useProgram";
import { SendTxError, useSendTx } from "@/hooks/useSendTx";
import {
  fetchPricePoints,
  fetchReceiptsByProduct,
  toPointLike,
  toReceiptLike,
  type Merchant,
  type Product,
} from "@/lib/accounts";
import type { Axios } from "@/lib/idl/axios";
import { formatTusdc } from "@/lib/format";
import type { PointLike, ReceiptLike } from "@/lib/rebate";
import { buildSetPrice } from "@/lib/tx";
import { errorOf, speak, voicePost, voiceSession } from "@/lib/voice/client";
import { confirmLine, exposure } from "@/lib/voice/exposure";
import { priceBaseUnits, type Intent } from "@/lib/voice/intent";
import { cleanTranscript, MAX_RECORD_MS, toMono16k, useRecorder, useWhisper, type ModelState } from "./speech";

function envKey(v: string | undefined): PublicKey | null {
  try {
    return v ? new PublicKey(v) : null;
  } catch {
    return null;
  }
}
// Literal access so Next.js inlines them. MERCHANT is the Merchant PDA (D7).
const MERCHANT = envKey(process.env.NEXT_PUBLIC_MERCHANT);
const PRODUCT = envKey(process.env.NEXT_PUBLIC_PRODUCT);

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const MB = (bytes: number) => (bytes / 1e6).toFixed(0);
// The shared field minus `num` (mono digits): a typed request is prose.
const TEXT_INPUT = `h-11 w-full min-w-0 flex-1 ${INPUT_CLASS.replace(" num ", " ")}`;

type Phase = "idle" | "listening" | "transcribing" | "thinking";

/** Voice merchant console: local Whisper speech-to-text, Haiku intent, a confirmation card before any signature, ElevenLabs replies. */
export function VoicePanel() {
  if (!MERCHANT || !PRODUCT) return null;
  return <Console merchant={MERCHANT} product={PRODUCT} />;
}

function Console({ merchant, product }: { merchant: PublicKey; product: PublicKey }) {
  const program = useProgram();
  const wallet = useWallet();
  const m = useLiveAccount(merchant, (d) => program.coder.accounts.decode<Merchant>("merchant", d));
  const p = useLiveAccount(product, (d) => program.coder.accounts.decode<Product>("product", d));
  const authority = m.data?.authority ?? null;
  // Compare with merchant.authority, never with the PDA (D7).
  const signer = wallet.publicKey && authority?.equals(wallet.publicKey) ? wallet.publicKey : null;
  const price = p.data ? BigInt(p.data.price.toString()) : null;
  const graceSecs = m.data ? BigInt(m.data.claimGraceSecs.toString()) : null;

  const whisper = useWhisper();
  const meter = useRef<HTMLDivElement>(null);
  const recorder = useRecorder(meter);
  const [phase, setPhase] = useState<Phase>("idle");
  const [typed, setTyped] = useState("");
  const [heard, setHeard] = useState<string | null>(null);
  const [reply, setReply] = useState<string | null>(null);
  // The confirmation card's sentence: spoken and announced, but shown only on the card.
  const [cardLine, setCardLine] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [intent, setIntent] = useState<Intent | null>(null);
  const [ttsOff, setTtsOff] = useState(false);

  // A session is signed only by the merchant authority: any other wallet would just get a 401.
  const session = useCallback(() => (signer ? voiceSession(wallet) : Promise.resolve(null)), [signer, wallet]);

  const say = useCallback(
    async (text: string) => {
      if (!signer) return;
      const err = await speak(text, await session()).catch((e: unknown) => ({ status: 0, error: errText(e) }));
      if (err?.status === 503) setTtsOff(true);
      else if (err) console.warn("voice: no audio", err);
    },
    [signer, session],
  );

  async function ask(text: string) {
    setHeard(text);
    setReply(null);
    setCardLine(null);
    setError(null);
    setIntent(null);
    setPhase("thinking");
    try {
      const res = await voicePost("/api/voice/intent", await session(), { transcript: text });
      if (!res.ok) {
        const e = await errorOf(res);
        setError(
          e.status === 401
            ? `Not authorized (401): ${e.error}. Connect the merchant wallet and sign the voice session.`
            : e.error,
        );
        return;
      }
      const next = ((await res.json()) as { intent: Intent }).intent;
      setIntent(next);
      // set_price: the card speaks its own line, built from chain data, not from the model.
      if (next.action !== "set_price") {
        setReply(next.reply);
        void say(next.reply);
      }
    } catch (e) {
      setError(errText(e));
    } finally {
      setPhase("idle");
    }
  }

  async function talk() {
    if (recorder.recording) {
      recorder.stop();
      return;
    }
    setError(null);
    whisper.preload(); // the first press starts the model download, in parallel with recording
    let take: Blob;
    try {
      setPhase("listening");
      take = await recorder.start();
    } catch (e) {
      setPhase("idle");
      setError(`Microphone unavailable: ${errText(e)}. Type the request instead.`);
      return;
    }
    setPhase("transcribing");
    try {
      const text = cleanTranscript(await whisper.transcribe(await toMono16k(take)));
      if (!text) {
        setPhase("idle");
        setError("Nothing was heard. Try again, closer to the microphone, or type the request.");
        return;
      }
      await ask(text);
    } catch (e) {
      setPhase("idle");
      setError(`Speech-to-text failed: ${errText(e)}. Type the request instead.`);
    }
  }

  const onLine = useCallback(
    (line: string) => {
      setCardLine(line);
      void say(line);
    },
    [say],
  );

  const busy = phase === "thinking" || phase === "transcribing";
  const status = statusText(phase, whisper.model);

  return (
    <Panel ticks aria-labelledby="voice-title" className="flex flex-col gap-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-baseline sm:justify-between">
        <h2 id="voice-title" className="font-display text-2xl font-medium tracking-[-0.03em]">
          Voice
        </h2>
        <p className="text-sm text-muted">Say a price or ask for a Market Watch run. You sign every change.</p>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <Button
          variant={recorder.recording ? "secondary" : "primary"}
          size="lg"
          onClick={() => void talk()}
          disabled={busy || (phase === "listening" && !recorder.recording)}
          aria-describedby="voice-status"
        >
          <MicIcon live={recorder.recording} />
          {recorder.recording ? "Stop and send" : "Start talking"}
        </Button>
        <Meter ref={meter} live={recorder.recording} />
        <p id="voice-status" className="min-w-0 flex-1 basis-56 text-sm text-body">
          {status}
        </p>
      </div>

      {whisper.model.status === "loading" && <Download model={whisper.model} />}

      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const text = typed.trim();
          if (text && !busy && !recorder.recording) void ask(text);
        }}
      >
        <label htmlFor="voice-text" className="text-sm font-medium text-fg">
          Or type the request
        </label>
        <div className="flex gap-2">
          <input
            id="voice-text"
            className={TEXT_INPUT}
            placeholder="Drop the price to 16"
            maxLength={500}
            autoComplete="off"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
          <button
            type="submit"
            className={buttonClass({ variant: "secondary" })}
            disabled={!typed.trim() || busy || recorder.recording}
          >
            Send
          </button>
        </div>
      </form>

      {(heard || reply || error) && (
        <dl className="grid gap-x-6 gap-y-3 border-t border-hairline pt-5 sm:grid-cols-[6rem_minmax(0,1fr)]">
          {heard && <Line term="You">&ldquo;{heard}&rdquo;</Line>}
          {reply && (
            <Line term="Axios">
              <span className="font-display text-xl leading-snug tracking-[-0.02em] text-fg sm:text-2xl">{reply}</span>
            </Line>
          )}
          {error && (
            <Line term="Problem">
              <span role="alert" className="text-error">
                {error}
              </span>
            </Line>
          )}
        </dl>
      )}

      {intent?.action === "set_price" && (
        <ConfirmCard
          key={`${heard}:${intent.new_price_tusdc}`}
          program={program}
          product={product}
          newPrice={priceBaseUnits(intent.new_price_tusdc)}
          price={price}
          graceSecs={graceSecs}
          signer={signer}
          onLine={onLine}
          onClose={(done) => {
            setIntent(null);
            if (done) setReply(done);
          }}
        />
      )}
      {intent?.action === "run_market_watch" && <RunWatch canRun={!!signer} />}

      {/* Errors are announced by their own role="alert". */}
      <p className="sr-only" role="status" aria-live="polite">
        {(intent?.action === "set_price" && cardLine) || reply || status}
      </p>
      <p className="text-xs text-muted">
        Speech-to-text runs on this device (Whisper tiny, about 44 MB, downloaded on the first press): your audio is
        never uploaded. Only the text goes to the server.
        {ttsOff && " Spoken replies are off: ElevenLabs is not configured."}
      </p>
    </Panel>
  );
}

function statusText(phase: Phase, model: ModelState): string {
  if (phase === "listening") return `Listening. Press Stop and send when you are done (${MAX_RECORD_MS / 1000} s max).`;
  if (phase === "transcribing")
    return model.status === "ready" ? "Transcribing on this device…" : "Loading the speech model, then transcribing…";
  if (phase === "thinking") return "Reading your request…";
  if (model.status === "error") return `Speech model unavailable: ${model.error}. Type the request instead.`;
  if (model.status === "ready") return `Speech model ready (${model.device === "webgpu" ? "WebGPU" : "WASM"}).`;
  return "Press Start talking, then say something like “drop the price to 16”.";
}

function Line({ term, children }: { term: string; children: ReactNode }) {
  return (
    <>
      <dt className="label-mono pt-1 text-muted">{term}</dt>
      <dd className="min-w-0 text-body">{children}</dd>
    </>
  );
}

// Bell-shaped bar heights: the meter reads as a voice, not a progress bar.
const BARS = [0.35, 0.5, 0.7, 0.85, 1, 0.9, 0.75, 1, 0.8, 0.6, 0.45, 0.3];

function Meter({ ref, live }: { ref: Ref<HTMLDivElement>; live: boolean }) {
  return (
    <div ref={ref} aria-hidden className="flex h-10 items-center gap-[3px]" style={{ "--level": 0 } as CSSProperties}>
      {BARS.map((k, i) => (
        <span
          key={i}
          className={cx("h-full w-[3px] origin-center rounded-full transition-colors", live ? "bg-fg" : "bg-hairline-strong")}
          style={{ transform: `scaleY(calc(0.1 + var(--level) * ${k * 0.9}))` }}
        />
      ))}
    </div>
  );
}

function Download({ model }: { model: ModelState }) {
  const pct = model.total > 0 ? Math.min(100, Math.round((model.loaded / model.total) * 100)) : 0;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-between text-sm">
        <span id="voice-dl" className="text-body">
          Downloading the speech model (once)
        </span>
        <span className="num text-fg">{model.total > 0 ? `${MB(model.loaded)} / ${MB(model.total)} MB` : "starting…"}</span>
      </div>
      <div
        role="progressbar"
        aria-labelledby="voice-dl"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="h-1.5 overflow-hidden rounded-full bg-surface-strong"
      >
        <div className="h-full origin-left bg-fg transition-transform" style={{ transform: `scaleX(${pct / 100})` }} />
      </div>
    </div>
  );
}

function MicIcon({ live }: { live: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      {live ? (
        // Coral-oxide stop square: the live-recording cue (decorative; the label says "Stop and send").
        <rect x="4" y="4" width="8" height="8" rx="1.5" fill="currentColor" className="text-coral-oxide" />
      ) : (
        <>
          <rect x="5.5" y="1.5" width="5" height="8.5" rx="2.5" />
          <path d="M3 8a5 5 0 0 0 10 0M8 13v1.5" />
        </>
      )}
    </svg>
  );
}

/** The only path from a spoken price to a transaction: chain-computed cost, then an explicit click, then the wallet. */
function ConfirmCard({
  program,
  product,
  newPrice,
  price,
  graceSecs,
  signer,
  onLine,
  onClose,
}: {
  program: Program<Axios>;
  product: PublicKey;
  newPrice: bigint;
  price: bigint | null;
  graceSecs: bigint | null;
  signer: PublicKey | null;
  onLine: (line: string) => void;
  onClose: (done: string | null) => void;
}) {
  const now = useNow();
  const sendTx = useSendTx();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  useOnRefetch(() => setTick((t) => t + 1));
  const [chain, setChain] = useState<{ receipts: ReceiptLike[]; points: PointLike[] } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Read-only, fresh at confirm time and after every landed tx: the cost must match the chain when the merchant signs.
  useEffect(() => {
    let live = true;
    Promise.all([fetchReceiptsByProduct(program, product), fetchPricePoints(program, product)]).then(
      ([rs, ps]) =>
        live &&
        setChain({ receipts: rs.map((r) => toReceiptLike(r.account)), points: ps.map((pt) => toPointLike(pt.account)) }),
      (e) => live && setLoadError(errText(e)),
    );
    return () => {
      live = false;
    };
  }, [program, product, tick]);

  const e = chain && now !== null && graceSecs !== null ? exposure(newPrice, chain.receipts, chain.points, now, graceSecs) : null;
  const line = e ? confirmLine(newPrice, price, e) : null;
  const spoken = useRef(false);
  useEffect(() => {
    if (line && !spoken.current) {
      spoken.current = true;
      onLine(line);
    }
  }, [line, onLine]);

  const same = price !== null && newPrice === price;
  async function sign() {
    if (!signer) return;
    setBusy(true);
    try {
      await sendTx(await buildSetPrice({ program, authority: signer, product, newPrice }));
      onClose(`Done. The price is now ${formatTusdc(newPrice)} tUSDC.`);
    } catch (err) {
      // useSendTx toasts send errors; build errors are toasted here.
      if (!(err instanceof SendTxError)) toast({ kind: "error", text: errText(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel as="div" tone="lavender" aria-labelledby="voice-confirm" className="flex flex-col gap-6">
      <div>
        <p className="label-mono text-muted">Confirm before signing</p>
        <h3 id="voice-confirm" className="mt-2 font-display text-3xl font-medium tracking-[-0.03em] text-fg sm:text-4xl">
          Set the price to <span className="num">{formatTusdc(newPrice)}</span> tUSDC
        </h3>
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-hairline-strong py-4 sm:grid-cols-4">
        <Fact term="Price now" value={price} />
        <Fact term="Total exposure" value={e?.cost ?? null} />
        <Fact term="Receipts affected" text={e ? String(e.receipts) : null} />
        <Fact term="Added vs best point" value={e?.marginal ?? null} />
      </dl>
      <p className="max-w-xl text-lg leading-snug text-fg">
        {loadError ? `Cannot read receipts: ${loadError}` : (line ?? "Reading open receipts from devnet…")}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="arrow" size="lg" onClick={() => void sign()} disabled={!signer || !e || same || busy}>
          {busy ? "Waiting for the wallet…" : "Sign set_price"}
        </Button>
        <Button variant="secondary" size="lg" onClick={() => onClose(null)} disabled={busy}>
          Cancel
        </Button>
      </div>
      {!signer && <p className="text-sm text-body">Connect the merchant authority wallet to sign.</p>}
    </Panel>
  );
}

function Fact({ term, value, text }: { term: string; value?: bigint | null; text?: string | null }) {
  const shown = text !== undefined ? text : value != null ? formatTusdc(value) : null;
  return (
    <div className="min-w-0">
      <dt className="label-mono text-muted">{term}</dt>
      <dd className="num mt-1 text-2xl tracking-[-0.02em] text-fg">{shown ?? "—"}</dd>
    </div>
  );
}

/** Same request as the agent page's Run now: sign `axios-run-now:<unix_ts>`, POST /api/agent/run-now (D11). */
function RunWatch({ canRun }: { canRun: boolean }) {
  const { signMessage } = useWallet();
  const [state, setState] = useState<{ running: boolean; result: string | null; error: string | null }>({
    running: false,
    result: null,
    error: null,
  });

  async function run() {
    if (!signMessage) return;
    setState({ running: true, result: null, error: null });
    try {
      const message = "axios-run-now:" + Math.floor(Date.now() / 1000);
      const signature = bs58.encode(await signMessage(new TextEncoder().encode(message)));
      const res = await fetch("/api/agent/run-now", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, signature }),
      });
      const body = (await res.json().catch(() => null)) as RunsResponse | null;
      if (!res.ok || !body?.ok) throw new Error(body?.error ?? `HTTP ${res.status}`);
      const proposals = body.runs.filter((r) => r.action === "propose").length;
      setState({
        running: false,
        error: null,
        result: `Checked ${body.runs.length} listing${body.runs.length === 1 ? "" : "s"}: ${proposals} proposal${proposals === 1 ? "" : "s"}.`,
      });
    } catch (e) {
      setState({ running: false, result: null, error: errText(e) });
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-card border border-hairline-strong p-5 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-body">
        {state.result ?? "Market Watch checks the rival listings once and logs any proposal for the Agent page."}
        {state.result && (
          <>
            {" "}
            <Link href="/agent" className="text-fg underline underline-offset-4">
              Review on the Agent page
            </Link>
          </>
        )}
      </p>
      <div className="flex flex-col gap-1 sm:items-end">
        <Button variant="primary" onClick={() => void run()} disabled={!canRun || !signMessage || state.running}>
          {state.running ? "Running…" : "Run Market Watch now"}
        </Button>
        {state.error && (
          <p role="alert" className="text-sm text-error">
            {state.error}
          </p>
        )}
      </div>
    </div>
  );
}
