// Live smoke test: spawn the server over stdio, list tools, read the demo guarantee and build (never sign or send)
// a buy transaction. Usage: pnpm --filter axios-mcp smoke [wallet]
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { PublicKey } from '@solana/web3.js'
import { fileURLToPath } from 'node:url'
import { DEFAULT_PRODUCT, validateTx } from '../src/axios.js'

const wallet = process.argv[2] ?? '4BcLZbJZ5cHezvkscGS6iwHwTPEtCD3qqdfpLxYeiRm4'
const client = new Client({ name: 'axios-smoke', version: '0.1.0' })
await client.connect(
  new StdioClientTransport({
    command: process.execPath,
    args: ['--import', 'tsx', fileURLToPath(new URL('../src/index.ts', import.meta.url))],
    env: { ...process.env } as Record<string, string>,
    stderr: 'inherit',
  }),
)

const text = (r: Awaited<ReturnType<typeof client.callTool>>) => {
  const t = (r.content as { type: string; text: string }[])[0].text
  if (r.isError) throw new Error(t)
  return t
}

console.log('tools:', (await client.listTools()).tools.map((t) => t.name).join(', '))
console.log('get_guarantee:', text(await client.callTool({ name: 'get_guarantee', arguments: {} })))
const buy = JSON.parse(text(await client.callTool({ name: 'build_buy_tx', arguments: { buyer: wallet } })))
// re-check on the client side too
const tx = validateTx(buy.transaction, new PublicKey(wallet), { ix: 'buy', key: new PublicKey(DEFAULT_PRODUCT) })
console.log('build_buy_tx:', {
  message: buy.message,
  feePayer: buy.feePayer,
  programs: buy.programs,
  instructions: tx.instructions.length,
  signed: tx.signatures.some((s) => s.signature),
  bytes: Buffer.from(buy.transaction, 'base64').length,
})
console.log('list_receipts:', `${JSON.parse(text(await client.callTool({ name: 'list_receipts', arguments: { owner: wallet } }))).length} receipt(s)`)
const bad = await client.callTool({ name: 'build_buy_tx', arguments: { buyer: 'not-a-key' } })
console.log('invalid input rejected:', bad.isError === true)
await client.close()
console.log('SMOKE OK: valid unsigned transaction returned; nothing signed or sent')
