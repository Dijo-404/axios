"use client";

import type { Program, ProgramAccount } from "@anchor-lang/core";
import type { PublicKey } from "@solana/web3.js";
import { DataTable } from "@/components/ui/DataTable";
import { StatusChip } from "@/components/ui/StatusChip";
import { toReceiptLike, type Receipt } from "@/lib/accounts";
import type { Axios } from "@/lib/idl/axios";
import { formatCountdown, formatTusdc } from "@/lib/format";
import { buildExpire } from "@/lib/tx";
import { useNow, useRun } from "./hooks";
import { roleOf } from "./logic";
import { BTN_SM, Card, Chip, EmptyRow, ErrorLine, KeyLink } from "./ui";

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
    <Card
      title="Receipts"
      aside={receipts && <span className="label-mono text-muted">{receipts.length} on-chain</span>}
    >
      <DataTable caption="Receipts">
        <thead>
          <tr>
            <th>Buyer</th>
            <th className="num">Paid</th>
            <th className="num">Max rebate</th>
            <th className="num">Paid out</th>
            <th className="num">Reserved</th>
            <th className="num">Deadline</th>
            <th>Status</th>
            <th>Last claim</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {receipts === null && !error && <EmptyRow cols={9}>Loading…</EmptyRow>}
          {receipts?.length === 0 && <EmptyRow cols={9}>No receipts yet.</EmptyRow>}
          {rows.map(({ key, buyer, r }) => {
            const open = r.status === "open";
            const deadline = Number(r.deadlineTs);
            const expirableAt = graceSecs === null ? null : deadline + Number(graceSecs);
            // expire() needs now >= deadline_ts + claim_grace_secs, else NotExpiredYet.
            const canExpire = open && now > 0 && expirableAt !== null && now >= expirableAt;
            const claimer = claimSigners.get(key.toBase58());
            const role = claimer
              ? roleOf(claimer, [
                  ["Claim Keeper", keeper],
                  ["buyer", buyer],
                ])
              : null;
            return (
              <tr key={key.toBase58()}>
                <td>
                  <KeyLink pubkey={buyer} />
                </td>
                <td className="num">{formatTusdc(r.pricePaid)}</td>
                <td className="num">{formatTusdc(r.maxRebate)}</td>
                <td className="num text-fg">{formatTusdc(r.paid)}</td>
                <td className="num text-fg">{formatTusdc(r.reserved)}</td>
                <td className="num whitespace-nowrap" title={new Date(deadline * 1000).toLocaleString()}>
                  {!open || now === 0 ? "—" : now < deadline ? formatCountdown(deadline - now) : "ended"}
                </td>
                <td>
                  <StatusChip status={r.status} />
                </td>
                <td>
                  {!claimer ? (
                    "—"
                  ) : role === "Claim Keeper" ? (
                    <Chip tint="lavender" title={claimer}>
                      claimed by Claim Keeper
                    </Chip>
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
                      className={BTN_SM}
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
      </DataTable>
      <ErrorLine error={error} />
    </Card>
  );
}
