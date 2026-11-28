import { DataTable } from "@/components/ui/DataTable";
import type { HistoryEvent } from "@/lib/events";
import { txUrl } from "@/lib/explorer";
import { formatTusdc } from "@/lib/format";
import { roleOf, summarizeEvent } from "./logic";
import { Card, Chip, EmptyRow, ErrorLine, KeyLink, TxLink, type Tint } from "./ui";

// Tint groups events: peach = buyer payments, mint = money back, coral = price changes, lavender = agents.
const EVENT_TINT: Record<string, Tint> = {
  ReceiptIssued: "peach",
  RebateClaimed: "mint",
  PriceSet: "coral",
  ProductListed: "coral",
  PriceAttested: "lavender",
  AgentGranted: "lavender",
  AgentUpdated: "lavender",
  DelegateSet: "lavender",
};

/**
 * Events from the merchant's last 25 transactions, newest first. fund_vault emits no event and failed
 * transactions are skipped (D13), so those links come from `pnpm demo:evidence --links`, not from here.
 */
export function Activity({
  history,
  error,
  authority,
  keeper,
}: {
  history: HistoryEvent[] | null;
  error: Error | null;
  authority: string | null;
  keeper: string | null;
}) {
  return (
    <Card title="Activity" aside={<span className="label-mono text-muted">Last 25 transactions</span>}>
      <DataTable caption="Activity">
        <thead>
          <tr>
            <th>Time</th>
            <th>Event</th>
            <th className="num">Amount</th>
            <th>Signer</th>
            <th>Tx</th>
          </tr>
        </thead>
        <tbody>
          {history === null && !error && <EmptyRow cols={5}>Loading…</EmptyRow>}
          {history?.length === 0 && <EmptyRow cols={5}>No activity yet.</EmptyRow>}
          {history?.map((ev, i) => {
            const { amount, signer } = summarizeEvent(ev);
            const role =
              signer &&
              roleOf(signer, [
                ["Claim Keeper", keeper],
                ["merchant", authority],
              ]);
            return (
              <tr key={`${ev.signature}:${i}`}>
                <td className="whitespace-nowrap text-muted">
                  {ev.blockTime === null ? "—" : new Date(ev.blockTime * 1000).toLocaleString()}
                </td>
                <td>
                  <Chip tint={EVENT_TINT[ev.name] ?? "quiet"} mono>
                    {ev.name}
                  </Chip>
                </td>
                <td className="num text-fg">{amount === null ? "—" : formatTusdc(amount)}</td>
                <td>{signer ? <KeyLink pubkey={signer} label={role} /> : "—"}</td>
                <td>
                  <TxLink href={txUrl(ev.signature)}>{ev.signature.slice(0, 8)}…</TxLink>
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
