import Link from "next/link";
import { WalletButton } from "./WalletButton";

const LINKS = [
  { href: "/", label: "Product" },
  { href: "/receipts", label: "My receipts" },
  { href: "/merchant", label: "Merchant" },
  { href: "/agent", label: "Agent" },
] as const;

export function Nav() {
  return (
    <header className="border-b border-border bg-surface">
      <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <Link href="/" className="text-lg font-semibold">
          Axios
        </Link>
        <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
          devnet
        </span>
        <ul className="flex flex-wrap gap-4 text-sm">
          {LINKS.map(({ href, label }) => (
            <li key={href}>
              <Link href={href} className="hover:underline">
                {label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="ml-auto">
          <WalletButton />
        </div>
      </nav>
    </header>
  );
}
