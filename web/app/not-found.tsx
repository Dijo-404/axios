import { Logo } from "@/components/shell/Brand";
import { Button } from "@/components/ui/Button";

/** Unmatched URLs (status 404). Renders in the root layout only, so it carries its own wordmark and links. */
export default function NotFound() {
  return (
    <main className="brand mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-5 sm:px-6 lg:px-8">
      <Logo className="-ml-2 self-start" />
      <div className="flex flex-1 flex-col justify-center py-24">
        <p className="num text-sm text-muted">404</p>
        <h1 className="mt-4 max-w-2xl text-[clamp(2.25rem,4.6vw,3.75rem)] leading-[1.02] tracking-[-0.04em]">
          There is no page at this address.
        </h1>
        <p className="mt-5 max-w-md text-[17px] leading-relaxed text-body">
          The link may be mistyped, or the page may have moved. Receipts and claims are on the app pages.
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          <Button href="/" variant="arrow" size="lg">
            Go to the home page
          </Button>
          <Button href="/receipts" variant="secondary" size="lg">
            Open my receipts
          </Button>
        </div>
      </div>
    </main>
  );
}
