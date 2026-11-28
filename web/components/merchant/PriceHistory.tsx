import type { ProgramAccount } from "@anchor-lang/core";
import { DataTable } from "@/components/ui/DataTable";
import { toPointLike, type PricePoint } from "@/lib/accounts";
import { addressUrl } from "@/lib/explorer";
import { formatTusdc } from "@/lib/format";
import { evidenceHex } from "./logic";
import { Card, Chip, EmptyRow, ErrorLine, KeyLink, TxLink } from "./ui";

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
    <Card
      title="Price history (permanent)"
      aside={
        points && (
          <span className="label-mono text-muted">
            {points.length} point{points.length === 1 ? "" : "s"}
          </span>
        )
      }
    >
      <DataTable caption="Price history">
        <thead>
          <tr>
            <th>#</th>
            <th className="num">Price</th>
            <th>Source</th>
            <th>Signer</th>
            <th>Evidence</th>
            <th>Time</th>
            <th>Account</th>
          </tr>
        </thead>
        <tbody>
          {points === null && !error && <EmptyRow cols={7}>Loading…</EmptyRow>}
          {points?.map(({ publicKey, account }) => {
            const p = toPointLike(account);
            const signer = account.signer.toBase58();
            const hex = evidenceHex(account.evidence);
            return (
              <tr key={p.index.toString()}>
                <td className="font-mono text-[13px] text-muted">#{p.index.toString()}</td>
                <td className="num text-base text-fg">{formatTusdc(p.price)}</td>
                <td>
                  {p.source === "store" ? (
                    <Chip tint="quiet">Store</Chip>
                  ) : (
                    <Chip tint="lavender" title="Attested by the Market Watch agent">
                      Agent oracle
                    </Chip>
                  )}
                </td>
                <td>
                  <KeyLink pubkey={signer} label={signer === authority ? "merchant" : null} />
                </td>
                <td className="font-mono text-[13px]" title={hex ?? undefined}>
                  {hex ? hex.slice(0, 8) : "—"}
                </td>
                <td className="whitespace-nowrap text-muted">{new Date(Number(p.ts) * 1000).toLocaleString()}</td>
                <td>
                  <TxLink href={addressUrl(publicKey)}>explorer</TxLink>
                </td>
              </tr>
            );
          })}
        </tbody>
      </DataTable>
      <ErrorLine error={error} />
    </Card>
  );
}
