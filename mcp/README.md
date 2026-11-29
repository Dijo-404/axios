# Axios MCP server

An [MCP](https://modelcontextprotocol.io) server that lets any AI agent (Claude Code, Claude Desktop, Solana Agent Kit, or any MCP client) shop with an Axios price-drop guarantee on Solana devnet. The agent can read a product's guarantee, build the purchase, track receipts and claim the rebate when the price drops.

It never holds keys. Every transaction it returns is **unsigned**, and the server checks it before returning it. Your agent's own wallet reviews it, signs it and sends it.

## Install

```bash
pnpm install && pnpm --filter axios-mcp build
```

Claude Code, in one line:

```bash
claude mcp add axios -- node /absolute/path/to/axios/mcp/dist/index.js
# or without a build step:
claude mcp add axios -- npx tsx /absolute/path/to/axios/mcp/src/index.ts
```

Claude Desktop (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "axios": {
      "command": "node",
      "args": ["/absolute/path/to/axios/mcp/dist/index.js"],
      "env": {
        "AXIOS_API_URL": "https://axios-xi-seven.vercel.app",
        "SOLANA_RPC_URL": "https://api.devnet.solana.com"
      }
    }
  }
}
```

| Env | Default |
| --- | --- |
| `AXIOS_API_URL` | `https://axios-xi-seven.vercel.app` |
| `SOLANA_RPC_URL` | devnet (`clusterApiUrl('devnet')`) |

## Tools

| Tool | Input | What it does |
| --- | --- | --- |
| `get_guarantee` | `product?` (defaults to CAMKIT-01 `EPoNP1uz6uzpg6E4RWQmahrmyLetqe9M94VDNmivenHz`) | Reads the Product account from devnet: price, rebate cap, protection window, maximum rebate, on sale or not, and a price-history summary from its PricePoints. |
| `build_buy_tx` | `buyer`, `product?` | Calls the site's Solana Pay route `/api/pay/<product>`, checks the transaction, and returns it as base64, unsigned, with a readable message. |
| `list_receipts` | `owner` | Finds the wallet's Receipt accounts with `getProgramAccounts` (discriminator size plus a memcmp on the buyer). Returns status, price paid, rebate paid, reserve, deadline, and the rebate claimable now, computed with the program's own math (port of `math.rs`). |
| `build_claim_tx` | `receipt`, `signer` | Calls the Blink route `/api/actions/claim/<receipt>`, checks the transaction, and returns it unsigned. If nothing is claimable, it says why. |
| `explain_axios` | none | Explains how the guarantee and its trust model work. |

## Safety model

- **No keys.** The server never asks for, accepts or stores a private key or seed phrase. No tool has an input for one.
- **Unsigned only.** It builds transactions and never signs or sends them. The agent's wallet does that, after the user reviews the transaction.
- **Validated output.** The API URL is configurable, so the server does not trust the transaction it gets back. Before returning one, it decodes it and checks that the fee payer is the requesting wallet, that it holds exactly one instruction, that the instruction calls the Axios program `9kNqDvStLdsQFWhFXwky84U4Dz53ongKeXzB9P8jDeWT`, that it is a `buy` (for `build_buy_tx`) or a `claim` (for `build_claim_tx`) by its Anchor discriminator, that the wallet is its signer, that it targets the product or receipt the agent asked for, that a `buy` sets no claim delegate, and that the transaction is not signed yet. Anything else is refused, including a call to any other program or a ComputeBudget priority fee.
- **Validated input.** zod checks every address: the base58 charset, a length of 32 to 44, and a valid public key. Bad input fails before any network call.
- **Bounded by the program.** Even a wrong agent decision cannot claim more than the on-chain cap. The program enforces the rebate math, the window and who may claim.

## Example agent conversation

> **User:** Buy me the camera kit, but only if it comes with price protection. My wallet is `4BcL...iRm4`.
>
> **Agent** calls `get_guarantee`. The result: CAMKIT-01, 15 tUSDC, a 20% cap (up to 3 tUSDC back), a 10-minute protection window, on sale.
>
> **Agent:** The kit costs 15 tUSDC. If the price drops in the next 10 minutes, you get the difference back, up to 3 tUSDC. Should I prepare the purchase?
>
> **User:** Yes.
>
> **Agent** calls `build_buy_tx { buyer }`. The result: an unsigned transaction, fee payer `4BcL...iRm4`, Axios program only, with the message "Buy CAMKIT-01 for 15.00 tUSDC · up to 3.00 tUSDC back if the price drops".
>
> **Agent:** Here is the transaction. Sign it in your wallet. I never see your keys.
>
> *(later)* **User:** Did the price drop?
>
> **Agent** calls `list_receipts { owner }`. The result: one open receipt with 1 tUSDC claimable now. The agent then calls `build_claim_tx { receipt, signer }` and returns an unsigned claim transaction for the wallet to sign.

## Develop

```bash
pnpm --filter axios-mcp test    # vitest with mocked fetch and RPC: input validation, tx validation, tool happy paths
pnpm --filter axios-mcp smoke   # live: spawns the server over stdio and calls the tools against production (signs nothing)
pnpm --filter axios-mcp build   # tsc to dist/
```

`src/accounts.ts` and `src/rebate.ts` are copies of `mobile/lib/`. Keep them in step with the IDL and with `math.rs`.
