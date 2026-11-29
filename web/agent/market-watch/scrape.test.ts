import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockListingFor } from '../mock-listings';
import { LISTING_JSON_SCHEMA, Watchlist, type WatchEntry } from '../types';
import watchlist from '../watchlist.json';
import { FIRECRAWL_SCRAPE_URL, scrape, siteUrl } from './scrape';

const entry = (url: string): WatchEntry => ({ sku: 'CAMKIT-01', url, kind: 'competitor' });
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

let fetchStub: ReturnType<typeof vi.fn<typeof fetch>>;

beforeEach(() => {
  fetchStub = vi.fn<typeof fetch>();
  vi.stubGlobal('fetch', fetchStub); // nothing may reach the real network
  vi.stubEnv('FIRECRAWL_API_KEY', undefined);
  vi.stubEnv('SITE_URL', undefined);
  vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('scrape: mock mode', () => {
  it('reads the mock listings when there is no Firecrawl key', async () => {
    const store = await scrape(entry('/mock/store'), { fetch: fetchStub });
    expect(store).toMatchObject({ url: 'http://localhost:3000/mock/store', source: 'mock' });
    expect(store.extracted.price).toBe(20);
    expect((await scrape(entry('/mock/store?price=17'), { fetch: fetchStub })).extracted.price).toBe(17);

    const rival = await scrape(entry('/mock/rival'), { fetch: fetchStub });
    expect(rival.extracted).toMatchObject({ price: 15, bundle: 'body, 18-55 mm zoom, 50 mm prime', seller: 'LensDepot' });
    expect(rival.markdown).toContain('# CamKit-01 Twin Lens Kit');
    expect(rival.markdown).toContain('Price: 15.00 USD');

    const body = await scrape(entry('/mock/rival?listing=body-only'), { fetch: fetchStub });
    expect(body.extracted).toMatchObject({ price: 9, bundle: 'body only, no lenses', model_number: 'CAMKIT-01' });
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it('keeps the mock for localhost even with a key', async () => {
    vi.stubEnv('FIRECRAWL_API_KEY', 'fc-test');
    vi.stubEnv('SITE_URL', 'http://localhost:3000');
    const r = await scrape(entry('/mock/rival'), { fetch: fetchStub });
    expect(r.source).toBe('mock');
    expect(r.extracted.price).toBe(15);
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it('ignores a bad ?price= and throws for a non-mock URL without a key', async () => {
    expect(mockListingFor('/mock/store?price=-3')!.listing.price).toBe(20);
    expect(mockListingFor('/mock/store?price=abc')!.listing.price).toBe(20);
    expect(mockListingFor('/shop/camkit')).toBeNull();
    await expect(scrape(entry('/shop/camkit'), { fetch: fetchStub })).rejects.toThrow(/no mock listing/);
  });
});

describe('scrape: Firecrawl mode', () => {
  beforeEach(() => {
    vi.stubEnv('FIRECRAWL_API_KEY', 'fc-test');
    vi.stubEnv('SITE_URL', 'https://axios.example');
  });

  it('POSTs once to the pinned endpoint and normalizes the extraction', async () => {
    fetchStub.mockResolvedValue(
      reply(200, {
        success: true,
        data: {
          markdown: '# CamKit-01 Twin Lens Kit',
          json: { title: 'CamKit-01 Twin Lens Kit', price: '$15.00', currency: 'USD', condition: 'new', seller: null, model_number: 'CAMKIT-01', bundle: 'body, 18-55 mm zoom, 50 mm prime' },
        },
      }),
    );
    const r = await scrape(entry('/mock/rival'), { fetch: fetchStub });

    expect(fetchStub).toHaveBeenCalledTimes(1);
    const [target, init] = fetchStub.mock.calls[0];
    expect(target).toBe(FIRECRAWL_SCRAPE_URL);
    expect(init?.method).toBe('POST');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer fc-test');
    const sent = JSON.parse(String(init?.body));
    expect(sent).toMatchObject({ url: 'https://axios.example/mock/rival', maxAge: 0 });
    expect(sent.formats).toEqual(['markdown', { type: 'json', schema: JSON.parse(JSON.stringify(LISTING_JSON_SCHEMA)) }]);

    expect(r).toMatchObject({ url: 'https://axios.example/mock/rival', source: 'firecrawl', markdown: '# CamKit-01 Twin Lens Kit' });
    expect(r.extracted.price).toBe(15);
    expect(r.extracted.seller).toBe('');
  });

  it('throws on non-2xx, success:false, or no price', async () => {
    fetchStub.mockResolvedValueOnce(reply(402, { success: false, error: 'Payment required' }));
    await expect(scrape(entry('/mock/rival'), { fetch: fetchStub })).rejects.toThrow(/402/);

    fetchStub.mockResolvedValueOnce(reply(200, { success: false, error: 'SCRAPE_TIMEOUT' }));
    await expect(scrape(entry('/mock/rival'), { fetch: fetchStub })).rejects.toThrow(/SCRAPE_TIMEOUT/);

    fetchStub.mockResolvedValueOnce(reply(200, { success: true, data: { markdown: '', json: { title: 'x', price: null } } }));
    await expect(scrape(entry('/mock/rival'), { fetch: fetchStub })).rejects.toThrow(/price/);
  });

  it('retries a 5xx once, and does not retry a 4xx', async () => {
    const ok = reply(200, { success: true, data: { markdown: '', json: { title: 'x', price: 9 } } });
    fetchStub.mockResolvedValueOnce(reply(502, {})).mockResolvedValueOnce(ok);
    expect((await scrape(entry('/mock/rival'), { fetch: fetchStub, retryDelayMs: 0 })).extracted.price).toBe(9);
    expect(fetchStub).toHaveBeenCalledTimes(2);

    fetchStub.mockReset();
    fetchStub.mockResolvedValueOnce(reply(502, {})).mockResolvedValueOnce(reply(503, {}));
    await expect(scrape(entry('/mock/rival'), { fetch: fetchStub, retryDelayMs: 0 })).rejects.toThrow(/503/);
    expect(fetchStub).toHaveBeenCalledTimes(2);

    fetchStub.mockReset();
    fetchStub.mockResolvedValueOnce(reply(402, { success: false, error: 'Payment required' }));
    await expect(scrape(entry('/mock/rival'), { fetch: fetchStub, retryDelayMs: 0 })).rejects.toThrow(/402/);
    expect(fetchStub).toHaveBeenCalledTimes(1);
  });
});

describe('watchlist and site URL', () => {
  it('watchlist.json is valid and every URL is a mock listing', () => {
    const list = Watchlist.parse(watchlist);
    expect(list).toHaveLength(3);
    for (const e of list) expect(mockListingFor(e.url)).not.toBeNull();
    expect(list.some((e) => e.url.includes('price='))).toBe(false); // ?price=17 is for the e2e only
  });

  it('siteUrl prefers SITE_URL, then the Vercel production domain', () => {
    expect(siteUrl()).toBe('http://localhost:3000');
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'axios.vercel.app');
    expect(siteUrl()).toBe('https://axios.vercel.app');
    vi.stubEnv('SITE_URL', 'https://axios.example');
    expect(siteUrl()).toBe('https://axios.example');
  });
});
