"use client";

import { useSyncExternalStore } from "react";

const subscribe = (tick: () => void) => {
  const id = setInterval(tick, 1000);
  return () => clearInterval(id);
};
const nowSecs = () => Math.floor(Date.now() / 1000);
// null on the server, so prerendering never reads the clock (cacheComponents).
const serverNow = () => null;

/** Browser clock in unix seconds, ticking every 1 s. null until hydrated. */
export function useNow(): bigint | null {
  const secs = useSyncExternalStore(subscribe, nowSecs, serverNow);
  return secs === null ? null : BigInt(secs);
}
