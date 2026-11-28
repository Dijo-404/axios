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
    <section
      aria-labelledby="pay-qr"
      className="tone-peach flex flex-col gap-6 rounded-feature p-6 sm:flex-row sm:items-center sm:p-8"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- local data: URL, nothing for next/image to optimize */}
      <img
        src={qr.src}
        alt="Solana Pay QR code: buy with a phone wallet"
        width={240}
        height={240}
        className="size-44 shrink-0 self-center rounded-media bg-white p-3 sm:size-40"
      />
      <div>
        <h3 id="pay-qr" className="font-display text-2xl tracking-[-0.03em]">
          Solana Pay
        </h3>
        <p className="mt-2 text-sm">
          Scan with a Solana wallet on devnet. Your phone wallet signs the same purchase, with the same rebate reserved.
        </p>
        <a href={qr.uri} className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-fg underline">
          Open in wallet
          <span aria-hidden>↗</span>
        </a>
      </div>
    </section>
  );
}
