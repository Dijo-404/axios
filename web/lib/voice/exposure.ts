// What a voice set_price would cost, from on-chain receipts and points read in the browser. Pure; bigint base units.
import { marginalCost } from "../../components/agent/cost";
import { formatTusdc } from "../format";
import { rebateCost, type PointLike, type ReceiptLike } from "../rebate";

export type Exposure = {
  /** Total the open, in-window receipts could claim at the new price (same as the agent's "Total exposure"). */
  cost: bigint;
  receipts: number;
  /** What the cut adds on top of what those receipts can already claim from their best point. */
  marginal: bigint;
};

export function exposure(
  newPrice: bigint,
  receipts: ReceiptLike[],
  points: PointLike[],
  now: bigint,
  graceSecs: bigint,
): Exposure {
  const { cost, receiptsAffected } = rebateCost(newPrice, receipts, now);
  return { cost, receipts: receiptsAffected, marginal: marginalCost(newPrice, receipts, points, now, graceSecs) };
}

/** The sentence the card shows and ElevenLabs reads. Built from chain data, never from the model's reply. */
export function confirmLine(newPrice: bigint, current: bigint | null, e: Exposure): string {
  const p = formatTusdc(newPrice);
  if (current !== null && newPrice === current) return `The price is already ${p}.`;
  const verb = current !== null && newPrice > current ? "Raising" : "Cutting";
  const n = `${e.receipts} open receipt${e.receipts === 1 ? "" : "s"}`;
  return `${verb} to ${p} costs ${formatTusdc(e.cost)} tUSDC across ${n}. Sign to confirm.`;
}
