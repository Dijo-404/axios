"use client";

import type { Program, ProgramAccount } from "@anchor-lang/core";
import type { PublicKey } from "@solana/web3.js";
import { toReceiptLike, type Receipt } from "@/lib/accounts";
import type { Axios } from "@/lib/idl/axios";
import { formatCountdown, formatTusdc } from "@/lib/format";
import { buildExpire } from "@/lib/tx";
import { useNow, useRun } from "./hooks";
import { roleOf } from "./logic";
import { BTN, Card, ErrorLine, KeyLink } from "./ui";

const STATUS_STYLE = {
  open: "bg-sky-100 text-sky-800",
  settled: "bg-green-100 text-green-800",
  expired: "bg-neutral-200 text-neutral-700",
} as const;

export function ReceiptsTable({
  program,
  receipts,
  error,
  claimSigners,
  graceSecs,
  keeper,
  signer,
}: {
  program: Program<Axios>;
  receipts: ProgramAccount<Receipt>[] | null;
  error: Error | null;
  /** receipt to the signer of its newest RebateClaimed (from the Activity history) */
  claimSigners: Map<string, string>;
  graceSecs: bigint | null;
  keeper: string | null;
  signer: PublicKey | null;
}) {
  const now = useNow();
  const { busy, run } = useRun();
  const rows = (receipts ?? [])
    .map(({ publicKey, account }) => ({ key: publicKey, buyer: account.buyer.toBase58(), r: toReceiptLike(account) }))
    .sort((a, b) => Number(b.r.purchaseTs - a.r.purchaseTs));

  return (
    <Card title="Receipts">
      <div className="overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th>Buyer</th>
              <th>Paid</th>
              <th>Max rebate</th>
              <th>Paid out</th>
              <th>Reserved</th>
              <th>Deadline</th>
              <th>Status</th>
              <th>Last claim</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {receipts === null && !error && (
              <tr>
                <td colSpan={9} className="text-muted">
                  Loading…
                </td>
              </tr>
            )}
            {receipts?.length === 0 && (
              <tr>
                <td colSpan={9} className="text-muted">
                  No receipts yet.
                </td>
              </tr>
            )}
            {rows.map(({ key, buyer, r }) => {
              const open = r.status === "open";
              const deadline = Number(r.deadlineTs);
              const expirableAt = graceSecs === null ? null : deadline + Number(graceSecs);
              // expire() needs now >= deadline_ts + claim_grace_secs, else NotExpiredYet.
              const canExpire = open && now > 0 && expirableAt !== null && now >= expirableAt;
              const claimer = claimSigners.get(key.toBase58());
              const role = claimer ? roleOf(claimer, [["Claim Keeper", keeper], ["buyer", buyer]]) : null;
              return (
                <tr key={key.toBase58()}>
                  <td>
                    <KeyLink pubkey={buyer} />
                  </td>
                  <td>{formatTusdc(r.pricePaid)}</td>
                  <td>{formatTusdc(r.maxRebate)}</td>
                  <td>{formatTusdc(r.paid)}</td>
                  <td>{formatTusdc(r.reserved)}</td>
                  <td className="whitespace-nowrap" title={new Date(deadline * 1000).toLocaleString()}>
                    {!open || now === 0 ? "—" : now < deadline ? formatCountdown(deadline - now) : "ended"}
                  </td>
                  <td>
                    <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[r.status]}`}>
                      {r.status.charAt(0).toUpperCase() + r.status.slice(1)}
                    </span>
                  </td>
                  <td>
                    {!claimer ? (
                      "—"
                    ) : role === "Claim Keeper" ? (
                      <span
                        className="whitespace-nowrap rounded bg-violet-100 px-2 py-0.5 text-xs font-medium text-violet-800"
                        title={claimer}
                      >
                        claimed by Claim Keeper
                      </span>
                    ) : role === "buyer" ? (
                      <span title={claimer}>buyer</span>
                    ) : (
                      <KeyLink pubkey={claimer} />
                    )}
                  </td>
                  <td>
                    {open && (
                      <button
                        type="button"
                        className={`${BTN} whitespace-nowrap`}
                        disabled={!signer || busy || !canExpire}
                        onClick={() => void run(() => buildExpire({ program, cranker: signer!, receipt: key }))}
                      >
                        {canExpire || expirableAt === null || now === 0
                          ? "Expire"
                          : `Expirable in ${formatCountdown(expirableAt - now)}`}
                      </button>
                    )}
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
