import type { HistoryEvent } from "@/lib/events";
import { txUrl } from "@/lib/explorer";
import { formatTusdc } from "@/lib/format";
import { roleOf, summarizeEvent } from "./logic";
import { Card, ErrorLine, KeyLink } from "./ui";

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
    <Card title="Activity">
      <div className="overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Event</th>
              <th>Amount</th>
              <th>Signer</th>
              <th>Tx</th>
            </tr>
          </thead>
          <tbody>
            {history === null && !error && (
              <tr>
                <td colSpan={5} className="text-muted">
                  Loading…
                </td>
              </tr>
            )}
            {history?.length === 0 && (
              <tr>
                <td colSpan={5} className="text-muted">
                  No activity yet.
                </td>
              </tr>
            )}
            {history?.map((ev, i) => {
              const { amount, signer } = summarizeEvent(ev);
              const role = signer && roleOf(signer, [["Claim Keeper", keeper], ["merchant", authority]]);
              return (
                <tr key={`${ev.signature}:${i}`}>
                  <td className="whitespace-nowrap">
                    {ev.blockTime === null ? "—" : new Date(ev.blockTime * 1000).toLocaleString()}
                  </td>
                  <td>{ev.name}</td>
                  <td>{amount === null ? "—" : formatTusdc(amount)}</td>
                  <td>{signer ? <KeyLink pubkey={signer} label={role} /> : "—"}</td>
                  <td>
                    <a href={txUrl(ev.signature)} target="_blank" rel="noreferrer" className="text-sky-600 hover:underline">
                      {ev.signature.slice(0, 8)}…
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
