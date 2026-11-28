"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useMotionValueEvent, useReducedMotion, useScroll } from "motion/react";
import { cx } from "@/components/ui/styles";
import { PAID_AT, tripScroll } from "./heroTrip";

// three / r3f / drei live in this chunk: fetched only on /, after hydration, never on the server.
const HeroScene = dynamic(() => import("./HeroScene"), { ssr: false });

let webglCache: boolean | undefined;
function hasWebGL() {
  if (webglCache === undefined) {
    try {
      const c = document.createElement("canvas");
      webglCache = !!(c.getContext("webgl2") ?? c.getContext("webgl"));
    } catch {
      webglCache = false;
    }
  }
  return webglCache;
}
const noop = () => () => {};


/**
 * The hero's glass receipt. The static SVG is always in the HTML (no layout shift, and it is what you get without
 * WebGL or with reduced motion); the 3D canvas loads over it and the SVG fades once the first frame is drawn.
 */
export function HeroObject({ className }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const webgl = useSyncExternalStore(noop, hasWebGL, () => false);
  const [visible, setVisible] = useState(true);
  const [ready, setReady] = useState(false);
  const show3d = webgl && reduce === false;
  // The wallet label flips to the paid amount when the 3D core lands (scroll-linked, so it flips back on the way up).
  const [paid, setPaid] = useState(false);
  const { scrollY } = useScroll();
  useMotionValueEvent(scrollY, "change", (y) => {
    const bottom = box.current?.getBoundingClientRect().bottom ?? Infinity;
    setPaid(show3d && tripScroll(y, window.innerHeight, bottom) > PAID_AT);
  });

  // Pause the render loop while the hero is scrolled away.
  useEffect(() => {
    const el = box.current;
    if (!el || !show3d) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "100px" });
    io.observe(el);
    return () => io.disconnect();
  }, [show3d]);

  return (
    <div ref={box} aria-hidden className={cx("relative", className)}>
      <HeroFallback
        className={cx(
          "absolute inset-0 size-full transition-opacity duration-700 ease-out-expo",
          show3d && ready && "opacity-0",
        )}
      />
      {show3d && (
        <div className={cx("absolute inset-0 transition-opacity duration-700 ease-out-expo", ready ? "opacity-100" : "opacity-0")}>
          <HeroScene active={visible} onReady={() => setReady(true)} />
        </div>
      )}
      {/* The wallet's label, under the ring in both the SVG and the 3D scene. */}
      <span
        className={cx(
          "num absolute left-[11%] top-[57%] -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[11px] leading-none transition-colors duration-300",
          paid ? "bg-mint text-ink" : "bg-ink text-white",
        )}
      >
        {paid ? "+4.00 tUSDC" : "Your wallet"}
      </span>
    </div>
  );
}

/** Static drawing of the same object: glass slab with a coral core, clay coin / tag / pill, ink blueprint axes. */
export function HeroFallback({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 500 600" className={className} fill="none">
      <defs>
        <linearGradient id="hf-glass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="0.55" stopColor="#f5f0e0" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.8" />
        </linearGradient>
        <radialGradient id="hf-core" cx="0.42" cy="0.38" r="0.65">
          <stop offset="0" stopColor="#ffd2bf" />
          <stop offset="0.45" stopColor="#ff7759" />
          <stop offset="1" stopColor="#e0532f" />
        </radialGradient>
        <radialGradient id="hf-halo">
          <stop offset="0" stopColor="#ff7759" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ff7759" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hf-peach" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffc7a6" />
          <stop offset="1" stopColor="#f59a6a" />
        </linearGradient>
        <linearGradient id="hf-lav" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#cdbdf5" />
          <stop offset="1" stopColor="#a48ee0" />
        </linearGradient>
        <linearGradient id="hf-mint" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#bfe3d8" />
          <stop offset="1" stopColor="#8cc3b2" />
        </linearGradient>
      </defs>
      {/* Blueprint axes */}
      <g stroke="#0a0a0a" strokeOpacity="0.75" strokeWidth="1">
        <path d="M70 500H455M100 530V70" />
        <path d="M100 500 30 570" strokeDasharray="5 5" />
        <path d="m448 494 8 6-8 6M94 78l6-9 6 9" fill="none" />
        {[160, 220, 280, 340, 400].map((x) => (
          <path key={x} d={`M${x} 495v10`} />
        ))}
      </g>
      {/* Glass slab */}
      <g transform="rotate(-9 250 300)">
        <circle cx="250" cy="300" r="120" fill="url(#hf-halo)" />
        <rect x="140" y="120" width="220" height="330" rx="18" fill="url(#hf-glass)" stroke="#ffffff" strokeWidth="2" />
        <rect x="140.5" y="120.5" width="219" height="329" rx="17.5" stroke="#d6cfbf" />
        <path d="M156 140v120" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" strokeOpacity="0.9" />
        <rect x="170" y="148" width="84" height="10" rx="2" fill="#0a0a0a" />
        <rect x="170" y="176" width="140" height="3" fill="#0a0a0a" fillOpacity="0.55" />
        <rect x="170" y="194" width="124" height="3" fill="#0a0a0a" fillOpacity="0.55" />
        <rect x="170" y="212" width="132" height="3" fill="#0a0a0a" fillOpacity="0.55" />
        <circle cx="250" cy="300" r="42" fill="url(#hf-core)" />
        <path d="M170 386h160" stroke="#0a0a0a" strokeOpacity="0.5" strokeWidth="2.5" strokeDasharray="14 12" />
        <rect x="266" y="410" width="64" height="11" rx="2" fill="#0a0a0a" />
      </g>
      {/* Clay props */}
      <g transform="rotate(-18 395 140)">
        <ellipse cx="395" cy="150" rx="50" ry="18" fill="#e0855a" />
        <ellipse cx="395" cy="140" rx="50" ry="18" fill="url(#hf-peach)" />
      </g>
      <g transform="rotate(24 105 470)">
        <rect x="55" y="442" width="104" height="56" rx="10" fill="url(#hf-lav)" />
        <circle cx="78" cy="470" r="7" fill="#fffaf0" />
      </g>
      <rect x="380" y="430" width="38" height="96" rx="19" transform="rotate(-50 399 478)" fill="url(#hf-mint)" />
      {/* The buyer's wallet (where the 3D core lands on scroll; label in HTML), and the rebate's route to it. */}
      <path d="M208 296C170 312 128 300 100 282" stroke="#0a0a0a" strokeOpacity="0.55" strokeDasharray="4 5" />
      <path d="m104 290-6-9 10-2" stroke="#0a0a0a" strokeOpacity="0.55" />
      <circle cx="55" cy="272" r="38" stroke="#0a0a0a" strokeWidth="2" />
    </svg>
  );
}
