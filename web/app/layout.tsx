import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Bricolage_Grotesque, Inter_Tight, JetBrains_Mono } from "next/font/google";
import { Grain } from "@/components/ui/Grain";
import { Providers } from "./providers";
import "./globals.css";

// Display: a warm grotesk set at 400-500 with tight tracking. opsz gives the display cut at hero sizes.
// Next has metrics for it, so the default swap uses a size-adjusted fallback and the hero does not shift.
const display = Bricolage_Grotesque({ subsets: ["latin"], axes: ["opsz"], variable: "--font-bricolage" });
// UI and body.
const sans = Inter_Tight({ subsets: ["latin"], variable: "--font-inter-tight" });
// Amounts, addresses, signatures.
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains-mono" });

const TITLE = "Axios";
const DESCRIPTION = "Price-drop guarantee enforced by a Solana program (devnet).";

// og:image comes from app/opengraph-image.tsx; on Vercel, Next takes metadataBase from the deployment URL.
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { title: TITLE, description: DESCRIPTION, siteName: TITLE, type: "website" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export const viewport: Viewport = {
  themeColor: "#fffaf0",
  colorScheme: "light",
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
