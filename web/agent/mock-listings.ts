import type { Listing, ProductSpec } from './types';

/** The merchant's catalog description per SKU. The only source of demo data: the mock pages and the scraper fallback both read it. */
export const PRODUCT_SPECS: Record<string, ProductSpec> = {
  'CAMKIT-01': {
    sku: 'CAMKIT-01',
    title: 'CamKit 01 mirrorless camera, 2-lens kit',
    model_number: 'CAMKIT-01',
    bundle: 'camera body + 18-55 mm lens + 50 mm lens',
    condition: 'new',
    seller: 'Axios Demo Store',
  },
};

const KIT = PRODUCT_SPECS['CAMKIT-01'];

// D17: own-channel default is not below the checkout price (20), so cron ticks never attest on their own.
const STORE_DEFAULT_PRICE = 20;

const RIVAL_KIT: Listing = {
  title: 'CamKit-01 Twin Lens Kit (18-55 + 50 mm), brand new',
  price: 15,
  currency: 'USD',
  condition: 'new',
  seller: 'LensDepot',
  model_number: 'CAMKIT-01',
  bundle: 'body, 18-55 mm zoom, 50 mm prime',
};

// Same model number as the kit on purpose: a model-number rule is fooled, the LLM should not be.
const RIVAL_BODY_ONLY: Listing = {
  title: 'CamKit-01 Body Only',
  price: 9,
  currency: 'USD',
  condition: 'new',
  seller: 'LensDepot',
  model_number: 'CAMKIT-01',
  bundle: 'body only, no lenses',
};

/** Path + query (or an absolute URL) to its mock listing; null if it is not a mock URL. */
export function mockListingFor(urlOrPath: string): { listing: Listing; markdown: string } | null {
  let u: URL;
  try {
    u = new URL(urlOrPath, 'http://mock.invalid');
  } catch {
    return null;
  }
  const path = u.pathname.replace(/\/+$/, '');
  let listing: Listing;
  if (path === '/mock/store') {
    const p = Number(u.searchParams.get('price') ?? '');
    listing = {
      title: KIT.title,
      price: Number.isFinite(p) && p > 0 ? p : STORE_DEFAULT_PRICE,
      currency: 'USD',
      condition: KIT.condition,
      seller: KIT.seller,
      model_number: KIT.model_number,
      bundle: KIT.bundle,
    };
  } else if (path === '/mock/rival') {
    listing = { ...(u.searchParams.get('listing') === 'body-only' ? RIVAL_BODY_ONLY : RIVAL_KIT) };
  } else {
    return null;
  }
  return { listing, markdown: toMarkdown(listing) };
}

export function toMarkdown(listing: Listing): string {
  return [
    `# ${listing.title}`,
    '',
    `Price: ${listing.price.toFixed(2)} ${listing.currency}`,
    `Condition: ${listing.condition}`,
    `Seller: ${listing.seller}`,
    `Model number: ${listing.model_number}`,
    `In the box: ${listing.bundle}`,
    '',
  ].join('\n');
}
