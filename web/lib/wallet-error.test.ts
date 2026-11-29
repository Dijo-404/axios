import { describe, expect, it } from "vitest";
import { WALLET_HICCUP, walletMessage } from "./wallet-error";

describe("walletMessage", () => {
  it("replaces the wallet's bare 'Unexpected error'", () => {
    expect(walletMessage("Unexpected error")).toBe(WALLET_HICCUP);
    expect(walletMessage(" unexpected error. ")).toBe(WALLET_HICCUP);
  });
  it("keeps real messages", () => {
    expect(walletMessage("User rejected the request.")).toBe("User rejected the request.");
    expect(walletMessage("Unexpected error: blockhash not found")).toBe("Unexpected error: blockhash not found");
  });
});
