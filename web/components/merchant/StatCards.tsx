import { Fragment } from "react";
import { Stat } from "@/components/ui/Stat";
import { cx } from "@/components/ui/styles";

type Amount = bigint | null;

// [label, value, hint, operator drawn after the card]. The operators spell Vault − Reserved = Available.
type Row = [string, Amount, string, string | null];

// Stat's md size is 30px; on a wide screen the four balances get 44px so they read on camera. No unit inline: it would wrap.
const BIG = "[&_.num]:text-[2rem] lg:[&_.num]:text-[2.75rem]";

export function StatCards({
  vault,
  reserved,
  available,
  totalPaid,
}: Record<"vault" | "reserved" | "available" | "totalPaid", Amount>) {
  const cards: Row[] = [
    ["Vault", vault, "tUSDC held by the vault", "−"],
    ["Reserved", reserved, "Owed at most to open receipts", "="],
    ["Available", available, "Vault − Reserved: withdrawable", null],
    ["Total paid", totalPaid, "Rebates paid out, all time", null],
  ];
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-[1fr_1rem_1fr_1rem_1fr_1fr] md:gap-x-2">
      {cards.map(([label, value, hint, op], i) => (
        <Fragment key={label}>
          <div
            data-stat={label}
            title={hint}
            className={cx(
              "flex min-w-0 flex-col justify-between gap-5 p-5 sm:p-6",
              i === 0 ? "tone-teal rounded-feature" : "card rounded-card",
              i === 3 && "md:ml-3",
            )}
          >
            <Stat label={label} value={value} ticker className={BIG} />
            <p className="text-xs leading-snug text-muted">{hint}</p>
          </div>
          {op && (
            <span aria-hidden className="hidden place-items-center font-mono text-2xl text-muted md:grid">
              {op}
            </span>
          )}
        </Fragment>
      ))}
    </div>
  );
}
