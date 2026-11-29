import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import {
  address,
  buildBuyTx,
  buildClaimTx,
  DEFAULT_PRODUCT,
  EXPLAIN,
  getGuarantee,
  listReceipts,
  type Ctx,
} from './axios.js'

const json = (v: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(v, null, 2) }] })
const product = address
  .optional()
  .describe(`Axios Product account address (base58). Defaults to the CAMKIT-01 demo product ${DEFAULT_PRODUCT}.`)

export function createServer(ctx: Ctx): McpServer {
  const server = new McpServer({ name: 'axios', version: '0.1.0' })

  server.registerTool(
    'get_guarantee',
    {
      title: 'Get price-drop guarantee',
      description:
        'Read the on-chain price-drop guarantee of an Axios product on Solana devnet: current price, rebate cap, ' +
        'protection window, maximum rebate, whether it is on sale, and a summary of its price history. ' +
        'Call this before buying so you can tell the user what protection they get.',
      inputSchema: { product },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (a) => json(await getGuarantee(ctx, a.product)),
  )

  server.registerTool(
    'build_buy_tx',
    {
      title: 'Build unsigned buy transaction',
      description:
        "Build an UNSIGNED Solana transaction that buys the product with Axios price protection, paid in tUSDC by the buyer's wallet. " +
        'The server checks that the buyer is the fee payer and that every instruction calls the Axios program. ' +
        "Nothing is sent: hand the base64 transaction to the user's own wallet to review, sign and send. Never ask for a private key.",
      inputSchema: {
        buyer: address.describe("The buyer's wallet address (base58). It pays and signs."),
        product,
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (a) => json(await buildBuyTx(ctx, a.buyer, a.product)),
  )

  server.registerTool(
    'list_receipts',
    {
      title: 'List purchase receipts',
      description:
        'List every Axios purchase receipt owned by a wallet on devnet, with status (open, settled, expired), price paid, ' +
        'rebate already paid, reserve, protection deadline and the rebate claimable right now.',
      inputSchema: { owner: address.describe("The buyer's wallet address (base58).") },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (a) => json(await listReceipts(ctx, a.owner)),
  )

  server.registerTool(
    'build_claim_tx',
    {
      title: 'Build unsigned claim transaction',
      description:
        'Build an UNSIGNED transaction that claims the price-drop rebate on a receipt, against the lowest eligible price point. ' +
        'Fails with a reason when nothing is claimable. The signer must be the buyer or its Claim Keeper delegate, and signs with its own wallet.',
      inputSchema: {
        receipt: address.describe('The Receipt account address (base58), from list_receipts.'),
        signer: address.describe('The wallet that will sign: the buyer, or its Claim Keeper delegate.'),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (a) => json(await buildClaimTx(ctx, a.receipt, a.signer)),
  )

  server.registerTool(
    'explain_axios',
    {
      title: 'Explain Axios',
      description: 'How the Axios price-drop guarantee works, its trust model, and the order to call these tools in.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => ({ content: [{ type: 'text' as const, text: EXPLAIN }] }),
  )

  return server
}
