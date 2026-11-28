import { z } from 'zod';
import { BaseUnits, type MatchTools } from '../types';

type ToolName = 'get_product' | 'get_price_history' | 'get_exposure';

const SKU = { type: 'string', description: 'Product SKU from the merchant catalog, e.g. CAMKIT-01' };

/** Tool definitions for the Messages API. Every tool only reads; none can sign, send or write. */
export const TOOL_DEFS: Array<{ name: ToolName; description: string; input_schema: object; strict?: boolean }> = [
  {
    name: 'get_product',
    description:
      'Read-only. Returns the on-chain product for a SKU: current checkout price, rebate terms (cap_bps, window_secs), active flag, price point count, and the catalog spec. Amounts are tUSDC base units (6 decimals, 20000000 = 20.00).',
    input_schema: { type: 'object', properties: { sku: SKU }, required: ['sku'], additionalProperties: false },
    strict: true,
  },
  {
    name: 'get_price_history',
    description:
      'Read-only. Returns the recorded price points for a SKU (index, price, unix ts, source store|oracle). Prices are tUSDC base units (6 decimals).',
    input_schema: { type: 'object', properties: { sku: SKU }, required: ['sku'], additionalProperties: false },
    strict: true,
  },
  {
    name: 'get_exposure',
    description:
      'Read-only. Returns what a price cut to candidate_price would cost in rebates across open receipts (cost, receipts_affected). candidate_price and cost are tUSDC base units (6 decimals, 15000000 = 15.00).',
    input_schema: {
      type: 'object',
      properties: {
        sku: SKU,
        candidate_price: { type: 'integer', description: 'Candidate price in tUSDC base units' },
      },
      required: ['sku', 'candidate_price'],
      additionalProperties: false,
    },
    strict: true,
  },
];

const SkuInput = z.strictObject({ sku: z.string().min(1) });
const ExposureInput = z.strictObject({ sku: z.string().min(1), candidate_price: BaseUnits });

const fail = (error: string) => ({ content: JSON.stringify({ error }), is_error: true });

/** Runs one tool call against the injected read-only MatchTools. Never throws: failures become is_error results. */
export async function runTool(
  name: string,
  input: unknown,
  tools: MatchTools,
): Promise<{ content: string; is_error?: boolean }> {
  try {
    switch (name) {
      case 'get_product':
        return { content: JSON.stringify(await tools.getProduct(SkuInput.parse(input).sku)) };
      case 'get_price_history':
        return { content: JSON.stringify(await tools.getPriceHistory(SkuInput.parse(input).sku)) };
      case 'get_exposure': {
        const { sku, candidate_price } = ExposureInput.parse(input);
        return { content: JSON.stringify(await tools.getExposure(sku, candidate_price)) };
      }
      default:
        return fail(`unknown tool: ${name}`);
    }
  } catch (e) {
    return fail(e instanceof z.ZodError ? `invalid input: ${z.prettifyError(e)}` : e instanceof Error ? e.message : String(e));
  }
}
