"use client";

import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { CostPoint } from "./cost";

// Bigints become numbers only here, for plotting.
const tusdc = (base: bigint) => Number(base) / 1e6;

/** Step chart of total exposure cost(p) over candidate prices, with a line at the proposed price. */
export function CostChart({ curve, proposed }: { curve: CostPoint[]; proposed: bigint | null }) {
  if (curve.length === 0) return <p className="text-sm text-muted">No product loaded, so no cost curve.</p>;
  const data = curve.map((c) => ({ price: tusdc(c.price), cost: tusdc(c.cost) }));
  return (
    // Fixed height: a ResponsiveContainer without a sized parent renders 0 px.
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 16, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis
            dataKey="price"
            type="number"
            domain={["dataMin", "dataMax"]}
            tickFormatter={(v: number) => v.toFixed(2)}
            label={{ value: "candidate price (tUSDC)", position: "insideBottom", offset: -8 }}
          />
          <YAxis tickFormatter={(v: number) => v.toFixed(2)} width={56} />
          <Tooltip
            formatter={(v) => [`${Number(v).toFixed(2)} tUSDC`, "exposure"]}
            labelFormatter={(v) => `at ${Number(v).toFixed(2)} tUSDC`}
          />
          <Line type="stepAfter" dataKey="cost" stroke="#0284c7" strokeWidth={2} dot={false} isAnimationActive={false} />
          {proposed !== null && (
            <ReferenceLine x={tusdc(proposed)} stroke="#dc2626" strokeDasharray="4 4" ifOverflow="extendDomain" />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
