// Shared by HeroScene (three chunk) and HeroObject (main chunk), so it imports nothing.

/** The core's eased trip runs over this tripScroll range (screens). */
export const TRIP_START = 0.04;
export const TRIP_END = 0.3;
/** tripScroll at which the core has landed, so the wallet label reads "+4.00 tUSDC". */
export const PAID_AT = 0.29;

/**
 * Scroll for the hero's rebate trip, in screens, counted from when the whole object is on screen: from the top of the
 * page on desktop (the object fits in the first screen), and only once it has scrolled fully into view on phones.
 * `objectBottom` is the object's getBoundingClientRect().bottom.
 */
export function tripScroll(scrollY: number, viewportHeight: number, objectBottom: number): number {
  return Math.min(scrollY, viewportHeight - objectBottom) / viewportHeight;
}
