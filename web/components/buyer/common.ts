import { PublicKey } from "@solana/web3.js";
import { SendTxError } from "@/hooks/useSendTx";
import idl from "@/lib/idl/axios.json";
import type { ReceiptLike } from "@/lib/rebate";
import { buttonClass } from "@/components/ui/styles";

function envKey(v: string | undefined): PublicKey | null {
  try {
    return v ? new PublicKey(v) : null;
  } catch {
    return null;
  }
}

// Literal access only: Next.js inlines NEXT_PUBLIC_* solely when written out in full.
export const PRODUCT = envKey(process.env.NEXT_PUBLIC_PRODUCT);
export const MERCHANT = envKey(process.env.NEXT_PUBLIC_MERCHANT);
export const MINT = envKey(process.env.NEXT_PUBLIC_MINT);
export const KEEPER = envKey(process.env.NEXT_PUBLIC_KEEPER_PUBKEY);

/** `[u8; 16]` SKU without its zero padding. TextDecoder, not Buffer: no Buffer global in the browser. */
export function skuText(sku: number[]): string {
  return new TextDecoder().decode(Uint8Array.from(sku)).replace(/\0+$/, "");
}

export const STATUS_LABEL: Record<ReceiptLike["status"], string> = {
  open: "Open",
  settled: "Settled",
  expired: "Expired",
};

/** Program error `name`, by Anchor name or by its hex code when the wallet only says "custom program error: 0x…". */
export function isProgramError(e: unknown, name: string): boolean {
  if (!(e instanceof SendTxError)) return false;
  const code = idl.errors.find((x) => x.name === name)?.code;
  return e.errorName === name || (code !== undefined && e.message.includes(`0x${code.toString(16)}`));
}

// Mapped onto the ui Button styles (components/ui/styles.ts).
export const BUTTON = buttonClass({ variant: "primary" });
export const BUTTON_SECONDARY = buttonClass({ variant: "outline", size: "sm" });
