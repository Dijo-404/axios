import { ImageResponse } from "next/og";

// Link preview (og:image and twitter:image) for every route. Static: rendered once at build.
export const alt = "Axios: a price-drop guarantee enforced by a Solana program";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Palette from app/globals.css: cream canvas, ink text, coral dot (the reserved rebate).
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 80,
          background: "#fffaf0",
          color: "#0a0a0a",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ width: 28, height: 28, borderRadius: 14, background: "#ff7759" }} />
          <div style={{ fontSize: 56, letterSpacing: -2 }}>axios</div>
        </div>
        {/* The landing hero's headline. */}
        <div style={{ display: "flex", flexDirection: "column", fontSize: 96, lineHeight: 0.98, letterSpacing: -4 }}>
          <div>Pay today.</div>
          <div>Price drops?</div>
          <div>Get it back.</div>
        </div>
        <div style={{ display: "flex", fontSize: 28, color: "#3a3a3a" }}>Solana devnet</div>
      </div>
    ),
    size,
  );
}
