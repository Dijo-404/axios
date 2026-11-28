"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

/** Solana Pay transaction-request QR for `/api/pay/[product]`. The link has no query string, so it is not URL-encoded. */
export default function PayQr({ product }: { product: string }) {
  const [qr, setQr] = useState<{ uri: string; src: string } | null>(null);

  useEffect(() => {
    // window.location only here: reading it during render breaks server rendering.
    const uri = `solana:${window.location.origin}/api/pay/${product}`;
    let live = true;
    QRCode.toDataURL(uri, { margin: 1, width: 240 }).then(
      (src) => live && setQr({ uri, src }),
      () => live && setQr(null),
    );
    return () => {
      live = false;
    };
  }, [product]);

  if (!qr) return null;
  return (
    <section className="mt-6 flex flex-col items-center gap-2 rounded-lg border border-border bg-surface p-6 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element -- local data: URL, nothing for next/image to optimize */}
      <img src={qr.src} alt="Solana Pay QR code: buy with a phone wallet" width={240} height={240} />
      <p className="text-sm text-muted">Scan with a Solana wallet on devnet</p>
      <a href={qr.uri} className="text-sm font-medium underline">
        Open in wallet
      </a>
    </section>
  );
}
