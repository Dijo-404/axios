import { formatTusdc } from "@/lib/format";

type Amount = bigint | null;

export function StatCards({ vault, reserved, available, totalPaid }: Record<"vault" | "reserved" | "available" | "totalPaid", Amount>) {
  const cards: [string, Amount, string][] = [
    ["Vault", vault, "tUSDC held by the vault"],
    ["Reserved", reserved, "Owed at most to open receipts"],
    ["Available", available, "Vault − Reserved: withdrawable"],
    ["Total paid", totalPaid, "Rebates paid out, all time"],
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {cards.map(([label, value, hint]) => (
        <div key={label} className="rounded-lg border border-border bg-surface p-4" title={hint}>
          <p className="text-sm text-muted">{label}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums" data-stat={label}>
            {value === null ? "…" : formatTusdc(value)}
          </p>
        </div>
      ))}
    </div>
  );
}
