import { mockListingFor } from "../../../agent/mock-listings";

// cacheComponents replaces `dynamic = 'force-dynamic'`: searchParams renders per request; blocking keeps the full listing in the HTML for scrapers.
export const instant = false;

export default async function MockRivalPage({ searchParams }: { searchParams: Promise<{ listing?: string | string[] }> }) {
  const { listing: variant } = await searchParams;
  const { listing } = mockListingFor(`/mock/rival?listing=${encodeURIComponent(String(variant ?? ""))}`)!;
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-10">
      <h1 className="text-2xl font-semibold">{listing.title}</h1>
      <p className="mt-3 text-xl">
        <span data-field="price">{listing.price.toFixed(2)}</span> {listing.currency}
      </p>
      <dl className="mt-6 grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2">
        <dt className="font-medium">Condition</dt>
        <dd data-field="condition">{listing.condition}</dd>
        <dt className="font-medium">Seller</dt>
        <dd data-field="seller">{listing.seller}</dd>
        <dt className="font-medium">Model number</dt>
        <dd data-field="model_number">{listing.model_number}</dd>
        <dt className="font-medium">In the box</dt>
        <dd data-field="bundle">{listing.bundle}</dd>
      </dl>
      <footer className="mt-10 text-sm opacity-60">Demo listing for Axios Market Watch</footer>
    </main>
  );
}
