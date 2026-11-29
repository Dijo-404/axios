import { mockListingFor } from '../mock-listings';
import { LISTING_JSON_SCHEMA, Listing, ScrapeResult, type WatchEntry } from '../types';

// Firecrawl API v2, pinned. Checked 2026-11-28 against docs.firecrawl.dev/api-reference/endpoint/scrape:
// body { url, formats: ['markdown', { type: 'json', schema }], maxAge }, response { success, data: { markdown, json } }.
export const FIRECRAWL_SCRAPE_URL = 'https://api.firecrawl.dev/v2/scrape';

const STRING_FIELDS = ['title', 'currency', 'condition', 'seller', 'model_number', 'bundle'] as const;

export function siteUrl(): string {
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return process.env.SITE_URL || (prod ? `https://${prod}` : 'http://localhost:3000');
}

export function resolveUrl(url: string): string {
  return new URL(url, siteUrl()).toString();
}

/** Scrape one watchlist entry. Throws on any failure, so the caller logs the entry as a skip. */
export async function scrape(
  entry: WatchEntry,
  opts: { fetch?: typeof fetch; retryDelayMs?: number } = {},
): Promise<ScrapeResult> {
  const url = resolveUrl(entry.url);
  const { hostname, pathname } = new URL(url);
  const key = process.env.FIRECRAWL_API_KEY;
  // Firecrawl cannot reach localhost, so local mock pages are read directly (no HTTP, no LLM).
  const unreachable = (hostname === 'localhost' || hostname === '127.0.0.1') && pathname.startsWith('/mock/');

  if (!key || unreachable) {
    const mock = mockListingFor(url);
    if (!mock) throw new Error(`no mock listing for ${entry.url}; live scraping needs FIRECRAWL_API_KEY and a public site URL`);
    return ScrapeResult.parse({ url, fetchedAt: new Date().toISOString(), markdown: mock.markdown, extracted: mock.listing, source: 'mock' });
  }

  const call = () =>
    (opts.fetch ?? fetch)(FIRECRAWL_SCRAPE_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      // maxAge 0: Firecrawl caches for 2 days by default, which would hide price changes.
      body: JSON.stringify({ url, formats: ['markdown', { type: 'json', schema: LISTING_JSON_SCHEMA }], maxAge: 0 }),
    });
  let res = await call();
  // One retry on a 5xx: a transient Firecrawl 502 on 29 Nov skipped a listing for a whole tick.
  if (res.status >= 500) {
    await new Promise((r) => setTimeout(r, opts.retryDelayMs ?? 1500));
    res = await call();
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) throw new Error(`Firecrawl scrape failed (${res.status}): ${body?.error ?? 'no error message'}`);

  const data = body.data ?? {};
  return ScrapeResult.parse({
    url,
    fetchedAt: new Date().toISOString(),
    markdown: typeof data.markdown === 'string' ? data.markdown : '',
    extracted: normalize(data.json),
    source: 'firecrawl',
  });
}

// Firecrawl's extraction is LLM-based: fields can be null and price can be a string like "$15.00".
function normalize(raw: unknown): Listing {
  const j = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  // shortcut: strips everything but digits and '.', so "15,00" (comma decimal) reads as 1500; fine for USD pages.
  const price = typeof j.price === 'number' ? j.price : parseFloat(String(j.price ?? '').replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(price)) throw new Error('Firecrawl extraction has no readable price');
  const strings = Object.fromEntries(STRING_FIELDS.map((k) => [k, j[k] == null ? '' : String(j[k])]));
  return Listing.parse({ ...strings, price });
}
