import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Big_Shoulders, Inter_Tight, JetBrains_Mono } from "next/font/google";
import { Grain } from "@/components/ui/Grain";
import { Providers } from "./providers";
import "./globals.css";

// Display: condensed heavy grotesk for the landing hero and a few statements. opsz gives the display cut at large sizes.
// Next has no metric-matched fallback for it, so `optional` (never swap late) is what keeps the hero from shifting.
const display = Big_Shoulders({
  subsets: ["latin"],
  axes: ["opsz"],
  display: "optional",
  adjustFontFallback: false,
  variable: "--font-big-shoulders",
});
// UI and headings.
const sans = Inter_Tight({ subsets: ["latin"], variable: "--font-inter-tight" });
// Amounts, addresses, signatures.
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains-mono" });

export const metadata: Metadata = {
  title: "Axios",
  description: "Price-drop guarantee enforced by a Solana program (devnet).",
};

export const viewport: Viewport = {
  themeColor: "#0a0807",
  colorScheme: "dark",
};

// Route groups: (site) = landing + connect, (app) = AppShell pages. /mock/* sits outside both on purpose (scraped).
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable} h-full`}>
      <body className="flex min-h-svh flex-col">
        <Grain />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
