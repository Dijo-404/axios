import type { ReactNode } from "react";

// Mock stores imitate other shops, so they opt out of the Axios look: a plain light page painted over the dark body and grain.
export default function MockLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col bg-[#ffffff] font-[system-ui] text-[#111111] [color-scheme:light]">{children}</div>
  );
}
