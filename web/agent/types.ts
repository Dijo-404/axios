import { z } from 'zod';

/** tUSDC base units (6 decimals) as a JSON-safe integer. 20 tUSDC = 20_000_000. */
export const BaseUnits = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);

export const Kind = z.enum(['own_channel', 'competitor']);
export type Kind = z.infer<typeof Kind>;

export const Action = z.enum(['attest', 'propose', 'skip']);
export type Action = z.infer<typeof Action>;

/** One watchlist row (D15). sku goes through productPda(merchant, sku); url is relative to the site URL. */
export const WatchEntry = z.object({
  sku: z.string().min(1).max(16),
  url: z.string().min(1),
  kind: Kind,
});
export type WatchEntry = z.infer<typeof WatchEntry>;
export const Watchlist = z.array(WatchEntry);

/** Firecrawl JSON extraction schema from step 2. price is in major units as shown on the page (15 = 15.00). */
export const Listing = z.object({
  title: z.string(),
  price: z.number().nonnegative(),
  currency: z.string(),
  condition: z.string(),
  seller: z.string(),
  model_number: z.string(),
  bundle: z.string(),
});
export type Listing = z.infer<typeof Listing>;

/** The same schema as JSON Schema, for Firecrawl's `json` format. Hand-written: no zod-to-JSON-Schema dependency. */
export const LISTING_JSON_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    price: { type: 'number' },
    currency: { type: 'string' },
    condition: { type: 'string' },
    seller: { type: 'string' },
    model_number: { type: 'string' },
    bundle: { type: 'string' },
  },
  required: ['title', 'price', 'currency', 'condition', 'seller', 'model_number', 'bundle'],
} as const;

export const ScrapeResult = z.object({
  url: z.string(),            // absolute URL that was scraped (or resolved, for a mock)
  fetchedAt: z.string(),      // ISO 8601
  markdown: z.string(),
  extracted: Listing,
  source: z.enum(['firecrawl', 'mock']).optional(),
});
export type ScrapeResult = z.infer<typeof ScrapeResult>;

/** LLM output (step 3). zod is the guard; policy re-derives observed_base_units in code (D24). */
export const Match = z.object({
  same_item: z.boolean(),
  confidence: z.number().min(0).max(1),
  reasons: z.array(z.string()).min(1),
  observed_base_units: BaseUnits,
});
export type Match = z.infer<typeof Match>;

export const Proposal = z.object({
  new_price: BaseUnits,                       // base units; = observed
  exposure: BaseUnits,                        // rebateCost(new_price).cost, base units
  receipts_affected: z.number().int().min(0),
  rationale: z.string(),
});
export type Proposal = z.infer<typeof Proposal>;

/** One safety check in a run's trace. skip = the check did not apply to this run. */
export const Guardrail = z.object({
  id: z.enum(['injection', 'confidence', 'second_opinion', 'exposure', 'floor', 'cooldown', 'policy']),
  label: z.string(),
  status: z.enum(['pass', 'fail', 'skip']),
  detail: z.string(),
});
export type Guardrail = z.infer<typeof Guardrail>;

export const Decision = z.object({
  action: Action,
  reasons: z.array(z.string()),
  proposal: Proposal.optional(),              // set only when action = 'propose'
  observed_base_units: BaseUnits.optional(),  // the code-computed value (D24), set for attest and propose
  match: Match.optional(),                    // the LLM verdict, kept so the run log shows the model output
  guardrails: z.array(Guardrail).optional(),  // every safety check of the run; absent on rows from before the guardrails
});
export type Decision = z.infer<typeof Decision>;

/** One agent_runs row (step 5). id and created_at are set by the database. */
export const AgentRun = z.object({
  id: z.string().optional(),
  product: z.string(),                                     // Product PDA, base58
  url: z.string(),                                         // absolute URL
  kind: Kind,
  extracted: Listing.nullable(),                           // null when the scrape failed
  decision: Decision,
  action: Action,                                          // always equal to decision.action
  evidence_hash: z.string().regex(/^[0-9a-f]{64}$/).nullable(), // lowercase hex sha256 of the canonical snapshot
  tx_sig: z.string().nullable(),                           // attest_price signature, else null
  created_at: z.string().optional(),
});
export type AgentRun = z.infer<typeof AgentRun>;

/** The merchant's catalog description of a SKU (data lives in web/agent/mock-listings.ts). */
export interface ProductSpec {
  sku: string;
  title: string;
  model_number: string;
  bundle: string;
  condition: string;
  seller: string;
}

/** Read-only tool results. Every amount is base units as a JSON-safe number, so results can go straight to the LLM. */
export interface ToolProduct {
  sku: string;
  spec: ProductSpec;
  price: number;
  cap_bps: number;
  window_secs: number;
  active: boolean;
  point_count: number;
}
export interface ToolPricePoint { index: number; price: number; ts: number; source: 'store' | 'oracle' }
export interface ToolExposure { candidate_price: number; cost: number; receipts_affected: number }

/** Injected into the matcher by agent-tick (wired to web/lib). Read-only: no method may sign or send. */
export interface MatchTools {
  getProduct(sku: string): Promise<ToolProduct>;
  getPriceHistory(sku: string): Promise<ToolPricePoint[]>;
  getExposure(sku: string, candidatePrice: number): Promise<ToolExposure>;
}

/** Body of /api/agent/tick, /api/agent/run-now and GET /api/agent/runs. */
export interface RunsResponse {
  ok: boolean;
  runs: AgentRun[];
  error?: string;
  evidenceBaseUrl?: string | null; // `${evidenceBaseUrl}/${evidence_hash}.json` is the public evidence file
}
