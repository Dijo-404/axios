import { describe, expect, it } from "vitest";
import { homeFor } from "./role";

const AUTHORITY = "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";
const BUYER = "4Nd1mBQtrMJVYVfKf2PJy9NZUZdTAsp7D4xWLs4gDB4T";
const PDA = "Ce6TQqeHC9p8KetsN6JsjHK7UTZk7nasjjnr7XxXp9F1";

describe("homeFor", () => {
  it("sends the merchant authority to the dashboard", () => {
    expect(homeFor(AUTHORITY, AUTHORITY)).toBe("/merchant");
  });

  it("sends any other wallet to the shop", () => {
    expect(homeFor(BUYER, AUTHORITY)).toBe("/shop");
  });

  it("does not treat the Merchant PDA as the authority", () => {
    expect(homeFor(PDA, AUTHORITY)).toBe("/shop");
  });

  it("falls back to the shop when the authority is unknown", () => {
    expect(homeFor(AUTHORITY, null)).toBe("/shop");
  });
});
