"use client";

import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { Button } from "@/components/ui/Button";
import { speak, voiceSession } from "@/lib/voice/client";

/**
 * Reads `text` aloud with ElevenLabs through the gated /api/voice/speak (one merchant voice session per page session).
 * Pass `disabled` when the connected wallet is not the merchant authority: anyone else gets a 401.
 */
export function ReadAloud({ text, disabled, label = "Read aloud" }: { text: string; disabled?: boolean; label?: string }) {
  const wallet = useWallet();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function read() {
    setBusy(true);
    setNote(null);
    try {
      const err = await speak(text, await voiceSession(wallet));
      if (err) setNote(err.status === 503 ? "Spoken replies are off: ElevenLabs is not configured." : err.error);
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button variant="secondary" size="sm" onClick={() => void read()} disabled={disabled || busy || !text}>
        <svg aria-hidden viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2.5 6v4h2.5l3.5 3V3L5 6zM11 5.5a3.5 3.5 0 0 1 0 5M12.75 3.5a6 6 0 0 1 0 9" />
        </svg>
        {busy ? "Reading…" : label}
      </Button>
      {note && (
        <span role="status" className="text-xs text-muted">
          {note}
        </span>
      )}
    </span>
  );
}
