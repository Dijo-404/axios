import { describe, expect, it } from "vitest";
import { tripScroll } from "./heroTrip";

describe("tripScroll", () => {
  it("counts from the top when the object fits in the first screen (desktop)", () => {
    // 900px screen, object bottom at 714px before scrolling: after 270px of scroll it is 0.3 screens in.
    expect(tripScroll(270, 900, 714 - 270)).toBeCloseTo(0.3);
  });

  it("starts only once the object is fully on screen (phone)", () => {
    // Object bottom at 1050px on an 844px screen: nothing until 206px of scroll, then it counts.
    expect(tripScroll(100, 844, 1050 - 100)).toBeLessThan(0);
    expect(tripScroll(206, 844, 1050 - 206)).toBeCloseTo(0);
    expect(tripScroll(206 + 253, 844, 1050 - 206 - 253)).toBeCloseTo(0.3);
  });
});
