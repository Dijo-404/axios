import type { ProgramAccount } from "@anchor-lang/core";
import { toPointLike, type PricePoint } from "@/lib/accounts";
import { addressUrl } from "@/lib/explorer";
import { formatTusdc } from "@/lib/format";
import { evidenceHex } from "./logic";
import { Card, ErrorLine, KeyLink } from "./ui";

export function PriceHistory({
  points,
  error,
  authority,
}: {
  points: ProgramAccount<PricePoint>[] | null;
  error: Error | null;
  authority: string | null;
}) {
  return (
    <Card title="Price history (permanent)">
      <div className="overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Price</th>
              <th>Source</th>
              <th>Signer</th>
              <th>Evidence</th>
              <th>Time</th>
              <th>Account</th>
            </tr>
          </thead>
          <tbody>
            {points === null && !error && (
              <tr>
                <td colSpan={7} className="text-muted">
                  Loading…
                </td>
              </tr>
            )}
            {points?.map(({ publicKey, account }) => {
              const p = toPointLike(account);
              const signer = account.signer.toBase58();
              const hex = evidenceHex(account.evidence);
              return (
                <tr key={p.index.toString()}>
                  <td>#{p.index.toString()}</td>
                  <td>{formatTusdc(p.price)}</td>
                  <td>{p.source === "store" ? "Store" : "Oracle"}</td>
                  <td>
                    <KeyLink pubkey={signer} label={signer === authority ? "merchant" : null} />
                  </td>
                  <td className="font-mono" title={hex ?? undefined}>
                    {hex ? hex.slice(0, 8) : "—"}
                  </td>
                  <td className="whitespace-nowrap">{new Date(Number(p.ts) * 1000).toLocaleString()}</td>
                  <td>
                    <a
                      href={addressUrl(publicKey)}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sky-600 hover:underline"
                    >
                      explorer
                    </a>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ErrorLine error={error} />
    </Card>
  );
}
