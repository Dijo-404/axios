import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Nav } from "@/components/shell/Nav";
import { Toaster } from "@/components/shell/Toast";
import { Providers } from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "Axios",
  description: "Price-drop guarantee enforced by a Solana program (devnet).",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <Providers>
          <Nav />
          {children}
          <Toaster />
        </Providers>
      </body>
    </html>
  );
}
