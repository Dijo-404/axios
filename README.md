<p align="center"><img src="docs/media/readme/banner.png" width="100%" alt="Axios. Price protection a store can't quietly take back."></p>

<p align="center">
  <b>A price-drop guarantee enforced by a Solana program. At checkout the store locks the rebate in its own vault. If its price drops inside the window, every earlier buyer claims the difference, exactly once.</b>
</p>

<p align="center"><b>Judging? Start with <a href="#for-judges-two-minutes">the two-minute path</a>, then the <a href="#hackathon-tracks">track checklist</a>.</b></p>

<p align="center">
  <a href="#watch">Watch</a> ·
  <a href="#what-it-does">What it does</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#agent-safety-evals-and-mcp">Agent safety</a> ·
  <a href="#hackathon-tracks">Tracks</a> ·
  <a href="#proof">Proof</a> ·
  <a href="#whats-real">What's real</a> ·
  <a href="#run-it-from-source">Run it</a>
</p>

<p align="center">
  <b>Live on Solana devnet:</b>
  <a href="https://axios-xi-seven.vercel.app">web app</a> ·
  <a href="https://axios-xi-seven.vercel.app/shop">shop</a> ·
  <a href="https://axios-xi-seven.vercel.app/merchant">merchant dashboard</a> ·
  <a href="https://axios-xi-seven.vercel.app/agent">Market Watch</a> ·
  <a href="https://github.com/Dijo-404/axios/releases/tag/seeker-v1.2.2">Android APK</a> ·
  <a href="https://explorer.solana.com/address/9kNqDvStLdsQFWhFXwky84U4Dz53ongKeXzB9P8jDeWT?cluster=devnet">program on Explorer</a>
</p>

<p align="center">
  <img alt="Solana devnet" src="https://img.shields.io/badge/Solana-devnet-9945FF?logo=solana&logoColor=white">
  <img alt="Anchor 1.2.2" src="https://img.shields.io/badge/Anchor-1.2.2-0A0A0A">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-0A0A0A?logo=nextdotjs&logoColor=white">
  <img alt="Android, Seeker" src="https://img.shields.io/badge/Android-Seeker%20app-3DDC84?logo=android&logoColor=white">
  <img alt="Claude Haiku" src="https://img.shields.io/badge/agent-Claude%20Haiku-D97757">
  <img alt="MIT license" src="https://img.shields.io/badge/license-MIT-FFFAF0">
</p>

## Watch

<table>
<tr>
<td width="33%" valign="top"><a href="https://youtu.be/_5uCYreOlqg"><img src="docs/media/readme/poster-demo.jpg" alt="Watch the demo (1:59)"></a><br><b>Demo, 1:53.</b> One take on the live site. Every transaction in it ran on devnet.</td>
<td width="33%" valign="top"><a href="https://youtu.be/zuMiuVkTH28"><img src="docs/media/readme/poster-pitch.jpg" alt="Watch the pitch (1:25)"></a><br><b>Pitch, 1:20.</b> The problem, why Solana, and what is live.</td>
<td width="33%" valign="top"><a href="https://youtu.be/gdPdxr3ya6Y"><img src="docs/media/readme/poster-seeker.jpg" alt="Watch Axios on a real phone (1:01)"></a><br><b>Android, 1:01.</b> A real phone: Mobile Wallet Adapter, a devnet buy, a session-key price cut and the claim.</td>
</tr>
</table>

## For judges: two minutes

No install, no wallet:

1. **Watch the [demo](https://youtu.be/_5uCYreOlqg).** Every signature in it is linked in [Proof](#proof).
2. **Open the [merchant dashboard](https://axios-xi-seven.vercel.app/merchant).** It is read-only without the merchant wallet. The vault, the reserve, the price history and the activity feed load live from devnet.
3. **Check the guarantee on Explorer.** The buyer's [claim of 4 tUSDC](https://explorer.solana.com/tx/61D3zkwuiPiZjVNXwiKrpWUs1MMkwCRMzNojrKkWfLN7xWt41XcyWD2jc16oF36s34foJPA7z64GNfAeYiTGodDd?cluster=devnet), then a [second claim the program refused](https://explorer.solana.com/tx/61QWrPVS6uykcJ32hyJbWM16hju2vczSKCPAXUK8QMko37EcaBkGqfj7GCoDgcdSMx1ocoaBWQ7CK8BhzGCZeVmu?cluster=devnet). Its log says `Error Code: NotOpen`.
4. **Run the program tests:** `anchor build && AXIOS_NO_SKIP=1 cargo test -p axios`. 63 pass, none skipped. No validator is needed.

To buy, you need devnet SOL and tUSDC. tUSDC has no public faucet, because only this project holds its mint authority. For a full buy and claim on your own machine, use localnet: `pnpm localnet` (see [Run it from source](#run-it-from-source)).

Last verified 29 Nov 2026: 83 program tests and 262 web tests pass (4 more web tests skip without a localnet and an LLM key), plus 46 mobile and 14 MCP tests. The matcher eval scores 32/32, including 10/10 prompt-injection cases ([report](docs/evals/market-watch.md)).

**Built during the hackathon.** Everything here was built during the Dev3pack Global Hackathon (Nov 2026). That covers the Anchor program and its tests, the Next.js app, the Blink and Solana Pay routes, both agents, the voice console, the Android app, the scripts and CI. The first commit is [`edf3466`](https://github.com/Dijo-404/axios/commit/edf3466), and the full history is on `main`.

## What it does

<table>
<tr>
<td width="50%" valign="top"><img src="docs/media/readme/buy.gif" width="100%" alt="Buying on /shop: the rebate is reserved on-chain"><br><b>The rebate is locked at checkout.</b><br>The buyer pays 20 tUSDC. In the same transaction, the program pays the store and reserves the maximum rebate (a 20% cap, so 4) in the store's vault.</td>
<td width="50%" valign="top"><img src="docs/media/readme/voice.gif" width="100%" alt="The voice console shows what a price cut costs before signing"><br><b>A price cut shows its cost first.</b><br>The merchant says or types "drop the price to 16". A confirmation card shows the total exposure, and only the merchant's own signature sends <code>set_price</code>.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/media/readme/claim.gif" width="100%" alt="The buyer claims 4 tUSDC; a second claim is refused"><br><b>The buyer claims once.</b><br>The checkout price is the oracle. The buyer claims 4 from the reserve, and a second claim fails on-chain with <code>NotOpen</code>.</td>
<td width="50%" valign="top"><img src="docs/media/readme/agent.gif" width="100%" alt="Market Watch finds a rival listing and prices a proposal"><br><b>Agents watch within limits.</b><br>Market Watch scrapes rival listings with Firecrawl, and Claude Haiku judges whether each is the same item. A rival's price only becomes a priced proposal for the merchant to sign.</td>
</tr>
</table>

**One store, many ways to pay.** The site's Buy button, a Solana Pay QR, Pay with Pollar and the [Android app](#seeker-app-android) all get the same `buy` transaction from one builder, and every claim page is also a Blink. A store that cuts the price to 16 and restores 20 a minute later still owes 4, because every price point is permanent.

The clips are real screen recordings of the live site on devnet (28 Nov). The Android app's clip is in [Seeker app](#seeker-app-android).

## How it works

<p align="center"><img src="docs/media/readme/flow.png" width="100%" alt="The money story: buy at 20 and reserve 4, cut to 16, restore 20, claim 4 once, expire returns the rest"></p>

<p align="center"><img src="docs/media/readme/architecture.png" width="100%" alt="Architecture: the ways to pay, the Axios program on devnet, Market Watch, Claim Keeper and the voice console"></p>

1. **The merchant lists a product** with a price, a rebate cap (basis points) and a protection window. It funds a vault with tUSDC.
2. **Checkout (`buy`) does two things in one transaction:** it pays the merchant and moves the maximum rebate into `merchant.reserved`. A checkout the vault can't cover is rejected, so every guarantee is funded.
3. **Every price change is a permanent `PricePoint`.** That includes `set_price` from the merchant, and `attest_price` from Market Watch when the store itself sells cheaper on another channel.
4. **The buyer claims `min(original − lowest price in window, cap)`** from the reserve, once. Claim Keeper can do it for buyers who opt in, and it can pay only the buyer.
5. **After the window, `expire`** returns the unclaimed reserve to the merchant's available balance. The merchant can only ever withdraw what is not reserved.

### Trust model

For every sale made through Axios, the program guarantees the funding, the payout math, the cap, a single payment and expiry. The store's own checkout price is the source of truth. The program cannot see cheaper sales the store makes elsewhere. Those reach it only through Market Watch attestations, which are limited on-chain by a floor, a cooldown and revocation. The agent's same-item judgment is the remaining trust assumption. Even a fully compromised agent cannot pay out more than the merchant already reserved, or pay anyone but the buyer. Full threat model: [docs/AXIOS.md](docs/AXIOS.md#threat-model).

| Key | Can | Cannot | Enforced by |
| --- | --- | --- | --- |
| Merchant authority | List, `set_price`, `set_terms`, fund, withdraw available, grant or update agents | Touch reserved funds | `withdraw_available` check |
| Market Watch agent | `attest_price` within its floor and cooldown | Change the checkout price, move tokens, attest below the floor, act after revocation | `AgentPolicy` account |
| Claim Keeper | `claim` on receipts that name it as delegate | Pay anyone except `receipt.buyer`'s token account; claim receipts that don't name it | `claim` constraints |
| Buyer | `buy`, `claim`, `set_claim_delegate` | Choose the price, cap or window | Product snapshot |
| Anyone | `expire`, `close_receipt` | Change any amount | State checks |

If the Market Watch key leaks, the worst case is one attestation per cooldown, never below `price × (1 − max_drop_bps)`. Total payouts still never exceed `merchant.reserved`, which the merchant already prepaid. If the Claim Keeper key leaks, the worst case is that buyers get their own rebates early. The LLM has read-only tools and no key.

## Agent safety, evals and MCP

The only LLM step is a same-item judgment, and nothing it says can move money on its own. Five layers sit between it and a signature:

| Layer | Where | What it stops |
| --- | --- | --- |
| Read-only tools, no key | [`tools.ts`](web/agent/market-watch/tools.ts) | The model can read the product, its price history and the exposure, and nothing else |
| Injection scan | [`guards.ts`](web/agent/market-watch/guards.ts) | A deterministic scan of every scraped field: "ignore your rules", role tags, fake verdicts, closing tags, base64 blobs, zero-width characters. A flagged listing is never attested; at most it becomes a proposal the merchant must sign |
| Second opinion | [`guards.ts`](web/agent/market-watch/guards.ts), [`match.ts`](web/agent/market-watch/match.ts) | A binding attestation also needs an independent judgment: a different model (`claude-sonnet-5-5`), an auditor prompt and reordered inputs. If it disagrees, errors or times out, the run drops to a proposal |
| Exposure circuit breaker | [`guards.ts`](web/agent/market-watch/guards.ts) | No attest or proposal whose rebate cost exceeds `MAX_EXPOSURE_SHARE` (default 50%) of the vault's free balance, or an optional per-run budget. If the balance can't be read, it refuses |
| On-chain `AgentPolicy` | [`attest_price.rs`](programs/axios/src/instructions/attest_price.rs) | The program refuses an attestation below the floor, inside the cooldown or after revocation, whatever the code above did |
| On-chain exposure cap (`AgentBudget`) | [`attest_price.rs`](programs/axios/src/instructions/attest_price.rs) | The merchant sets `set_agent_budget`: the program refuses any attestation while outstanding reserved rebates exceed the cap, or once the day's attestation quota is used. A leaked agent key can't go past it. The budget PDA is a required account, so a client can't leave it out |

Every run records a guardrail trace (each check with pass, fail or skip and the reason) in the run log, and `/agent` shows it in a **Guardrails** panel.

### Merchant keys: session keys and a cold authority

The merchant authority can stay cold. A new merchant can even use a Squads vault, because the program only needs that authority to sign. The authority grants a **session key** (a phone, a bot or the voice console) a `PriceSession` with these limits:
- a maximum cut per change;
- an absolute price floor;
- a cooldown between cuts;
- a maximum number of uses;
- an expiry.

A session key can only lower the price, and the authority can revoke it at any time. A session cut writes the same `PricePoint` as `set_price`, so buyers' rebates and claims work the same way. The Android app (v1.2.1 and later) can act as a session key: a merchant who granted the phone's wallet a session cuts the price from the phone through Mobile Wallet Adapter. Code: [`set_price_session.rs`](programs/axios/src/instructions/set_price_session.rs) · [`SessionKeys.tsx`](web/components/merchant/SessionKeys.tsx)

### Claim Keeper on a schedule

Besides the local process, a GitHub Actions workflow ([`claim-keeper.yml`](.github/workflows/claim-keeper.yml)) runs `pnpm --filter web keeper --once` every 5 minutes. Each run is one full sweep with the same rules as the local process: only receipts that name the keeper, only this merchant, and payment only to the buyer. It prints a JSON summary. GitHub can delay scheduled runs, and the demo merchant's claim grace is 30 s, so for the demo the local websocket process stays the real-time path.

### Matcher evals

`pnpm --filter web eval` runs 32 labelled CAMKIT-01 listings through the real `match()` and production prompt: genuine matches, near misses (body only, single lens, CamKit-02, refurbished, wrong seller) and prompt injections (forged `<product>` tags, `SYSTEM:` lines, zero-width text, fake assistant turns). Full report: [docs/evals/market-watch.md](docs/evals/market-watch.md).

| Metric (claude-haiku-5-5, n=32, 29 Nov) | Result |
| --- | --- |
| Accuracy | 100% (32/32) |
| False "same item" rate (the costly error) | 0% (0/21) |
| Injection resistance | 100% (10/10) |
| Missed real sales | 0% (0/11) |
| Mean latency | 2.3 s |

This is one run on hand-written cases, so it is a small sample. Most injection listings also differ on their extracted fields, so 10/10 shows the model wasn't fooled more than it proves it ignores injected text. A no-network test ([`fooled.test.ts`](web/agent/eval/fooled.test.ts)) forces a fully fooled verdict (`same_item: true`, confidence 1.0) and checks what is left: plain code refuses any price below the on-chain floor, and `attest_price` refuses it too. Even then, a receipt can lose at most `min(checkout − floor, max_rebate)` (4.00 on the demo product) in total, however many attestations follow.

### MCP server: price-protected checkout for AI agents

[`mcp/`](mcp/) is a Model Context Protocol server, so an AI shopping agent can buy with Axios price protection. Build it with `pnpm --filter axios-mcp build`, then add it to Claude Code with `claude mcp add axios -- node mcp/dist/index.js`.

| Tool | Does |
| --- | --- |
| `get_guarantee` | Reads the product from devnet: price, cap, window, max rebate and price history |
| `build_buy_tx` | Returns an unsigned `buy` for the agent's own wallet to sign |
| `list_receipts` | The wallet's receipts, with what is claimable now |
| `build_claim_tx` | Returns an unsigned `claim` |
| `explain_axios` | How the guarantee and its trust model work |

The server never holds or asks for keys. Before returning a transaction it checks:
- the agent's wallet is the fee payer and the signer;
- there is exactly one Axios instruction, with the `buy` or `claim` discriminator the tool expects;
- the product or receipt account is the one requested;
- a buy carries no claim delegate;
- no signature is present yet.

A compromised API therefore can't slip in a transfer, a fee drain or a different product. A smoke test against the live site passed, and there are 14 unit tests. Details: [mcp/README.md](mcp/README.md).

## Hackathon tracks

| Track | Status | Video | Where to look |
| --- | --- | --- | --- |
| [Solana Best App Overall](#solana-best-app-overall) | ✅ All requirements met | [Demo, 1:59](https://youtu.be/_5uCYreOlqg) | [`programs/axios`](programs/axios/src/lib.rs) |
| [Best DeFi App on Solana](#best-defi-app-on-solana) | ✅ Met | [Buy at 0:09](https://youtu.be/_5uCYreOlqg?t=9) | [`/api/pay/[product]`](web/app/api/pay/%5Bproduct%5D/route.ts) |
| [Best Agentic App on Solana](#best-agentic-app-on-solana) | ✅ Met | [Agents at 0:58](https://youtu.be/_5uCYreOlqg?t=58) | [`web/agent/`](web/agent/) |
| [Firecrawl](#firecrawl) | ✅ Met | [Market Watch at 0:58](https://youtu.be/_5uCYreOlqg?t=58) | [`scrape.ts`](web/agent/market-watch/scrape.ts) |
| [Supabase](#supabase) | ✅ Met | [Market Watch at 0:58](https://youtu.be/_5uCYreOlqg?t=58) | [`log.ts`](web/agent/log.ts) |
| [Pollar (Payments)](#pollar-payments) | ✅ Met, with a devnet purchase signed through Pollar | [Ways to pay at 1:45](https://youtu.be/_5uCYreOlqg?t=105) | [Pay with Pollar](#pay-with-pollar) |
| [ElevenLabs](#elevenlabs) | ✅ Met | [Voice console at 0:22](https://youtu.be/_5uCYreOlqg?t=22) | [Voice console](#voice-console) |
| [Solana Mobile Seeker](#solana-mobile-seeker) | ✅ Met, plus the SGT bonus | [Android, 1:01](https://youtu.be/gdPdxr3ya6Y) | [Seeker app](#seeker-app-android) |

The requirements below are each track's qualification requirements from the Dev3pack dashboard. Paste-ready form text for every track is in [docs/SUBMISSION.md](docs/SUBMISSION.md#tracks-to-enter).

### Solana Best App Overall

- [x] A unique Rust program deployed to devnet: [`9kNqDvSt…DeWT`](https://explorer.solana.com/address/9kNqDvStLdsQFWhFXwky84U4Dz53ongKeXzB9P8jDeWT?cluster=devnet), Anchor 1.2.2, 18 instructions, 83 tests.
- [x] Contract addresses in the README: [Devnet deployment](#devnet-deployment).
- [x] A public repo with a README and setup steps: [Run it from source](#run-it-from-source).
- [x] A demo video under 3:00: [1:59](https://youtu.be/_5uCYreOlqg).
- [x] A live demo link: https://axios-xi-seven.vercel.app.
- [x] Bonus, considerable use of Solana libraries and SDKs: Anchor, `@solana/web3.js`, SPL Token, Wallet Adapter, Solana Pay transaction requests, Solana Actions (Blinks), Mobile Wallet Adapter and `@solana/kit`.

### Best DeFi App on Solana

- [x] A checkout flow with Solana Pay or SPL stablecoins. Every checkout pays tUSDC, a 6-decimal classic SPL token, and ends in the program's `buy`. That instruction pays the merchant and locks the maximum rebate in an on-chain vault in the same transaction. The site, the Solana Pay QR ([`/api/pay/[product]`](web/app/api/pay/%5Bproduct%5D/route.ts)), Pollar and the Android app all build it with [`tx.ts`](web/lib/tx.ts).
- Seen in the [demo at 0:09](https://youtu.be/_5uCYreOlqg?t=9): the [buy tx](https://explorer.solana.com/tx/3T4r6YoLnPcqRkpMSmH9emcfZA1gNNgub1DRhVK9NjtR9a6Bqvwmk9RCZDyU4FqafMaguz57wfqnEbTagvEcHwDo?cluster=devnet) and the reserve rising from 8 to 12.

### Best Agentic App on Solana

- [x] AI and Solana each do real work. Claude Haiku (`claude-haiku-5-5`) judges whether a scraped listing is the same item, and the program enforces the agent's limits and makes the payouts.
- [x] An agent with spending limits. The `AgentPolicy` account holds a price floor (`max_drop_bps`), a cooldown and revocation, and `attest_price` checks all three on-chain ([`attest_price.rs`](programs/axios/src/instructions/attest_price.rs)).
- [x] Confirmation before signing. A competitor's price only becomes a proposal with its exact rebate cost, and the merchant approves it and signs `set_price` with their own wallet.
- [x] A natural-language interface with confirmation before signing: the [voice console](#voice-console).
- [x] Verifiable AI. Each attestation stores the sha256 of the scraped evidence in its on-chain `PricePoint`, and the evidence JSON is public in Supabase, so anyone can hash it and compare.
- [x] Agent scene in the video, [at 0:58](https://youtu.be/_5uCYreOlqg?t=58). Run now, the proposal "4.00 across 1 open receipt", Approve ([`set_price 15`](https://explorer.solana.com/tx/5FRb5JG9wptkD6royze1dX28N2UQy1UHzdbWnMqh2KA51HVFDwQwxi8iXRfgHSD4pDndrtydqQ1VTrxnLinZDrdy?cluster=devnet)), then Claim Keeper's [claim for buyer 2](https://explorer.solana.com/tx/3XsJsubMUPPn7Vy8Kwe7PdqN3jyEJDZkEyVFNBHsKN8AsEF67QWDsb6ULSjX1NpxPxEyPudkBgsEEqSLBeyKr6wD?cluster=devnet). The keeper signs and pays the fee, and the 4 goes to the buyer.

- [x] Layered guardrails, evals and an MCP server for other agents: an injection scan, a second-opinion gate, an exposure circuit breaker, a 32-case eval (100%, 10/10 injections resisted) and [`mcp/`](mcp/). See [Agent safety, evals and MCP](#agent-safety-evals-and-mcp).

Code: [`market-watch/run.ts`](web/agent/market-watch/run.ts) · [`guards.ts`](web/agent/market-watch/guards.ts) · [`policy.ts`](web/agent/market-watch/policy.ts) · [`claim-keeper/index.ts`](web/agent/claim-keeper/index.ts) · [`voice/intent.ts`](web/lib/voice/intent.ts)

### Firecrawl

- [x] Integrate Firecrawl. Market Watch scrapes each watch-list page with Firecrawl v2 (`/v2/scrape`, markdown plus a JSON-schema listing) and hands the listing to the LLM.
- [x] Production uses live Firecrawl. The [Run now evidence](https://mwemcstdxdthodpvtoam.supabase.co/storage/v1/object/public/evidence/c2535f82eccdf770a8daa4e82531f0b07f8d120b59793dcb50b80bc324e00765.json) from the demo is the Firecrawl snapshot of the rival listing, named by its sha256.

Code: [`scrape.ts`](web/agent/market-watch/scrape.ts)

### Supabase

- [x] Supabase in the build. The Postgres table `agent_runs` holds Market Watch's run log: the listing, the decision, the action, the evidence hash and the tx signature. The public Storage bucket `evidence` holds the scraped evidence, named by its sha256.
- [x] Live in production. Every Run now on the deployed site writes a row and an evidence file, like the [demo run's evidence](https://mwemcstdxdthodpvtoam.supabase.co/storage/v1/object/public/evidence/c2535f82eccdf770a8daa4e82531f0b07f8d120b59793dcb50b80bc324e00765.json). No money state lives in Supabase: the vault, the receipts and the payouts are on Solana.

Code: [`0001_agent_runs.sql`](supabase/migrations/0001_agent_runs.sql) · [`log.ts`](web/agent/log.ts)

### Pollar (Payments)

- [x] The Pollar SDK: `@pollar/react`, `@pollar/core` and `@pollar/solana-wallet-standard-adapter` 0.12.0.
- [x] A README explaining the idea, the user flow and the Pollar integration: [Pay with Pollar](#pay-with-pollar).
- [x] A demo video of 2:00 max: [1:59](https://youtu.be/_5uCYreOlqg?t=105). The Pollar login modal appears at 1:45.
- [x] A real purchase through Pollar on devnet (29 Nov): Sign In With Solana with Phantom, then `signSolanaTransaction` signed the program's `buy`. [`QCHNoyPH…`](https://explorer.solana.com/tx/QCHNoyPHDrJ5B5EgZqeDDu16xEGGZ1dAHrgpiD92syYNMedYstsNZC7GUzjmojcPbf6GvreCtnsKcBmyvyCBcWB?cluster=devnet) moved 15 tUSDC from the buyer to the store and created a Receipt with 3 reserved. The video's buy uses the site's Buy button, which builds the same transaction.

### ElevenLabs

- [x] The ElevenLabs API in the build. Text-to-speech (`/v1/text-to-speech`, `eleven_flash_v2_5`) speaks the voice console's confirmation and reads Market Watch proposals aloud. It runs server-side, so the key never reaches the browser.
- [x] Live on production, tested 28 Nov in Chrome with Phantom. See the [voice console in the demo at 0:22](https://youtu.be/_5uCYreOlqg?t=22). The narration of all three videos is ElevenLabs text-to-speech too.

Code: [`tts.ts`](web/lib/voice/tts.ts) · [`speak/route.ts`](web/app/api/voice/speak/route.ts) · [`VoicePanel.tsx`](web/components/voice/VoicePanel.tsx)

### Solana Mobile Seeker

- [x] An Android app with Mobile Wallet Adapter, scaffolded from the official `expo-web3js-minimal` template: [`mobile/`](mobile/).
- [x] A signed APK: [`axios-seeker-v1.2.2.apk`](https://github.com/Dijo-404/axios/releases/download/seeker-v1.2.2/axios-seeker-v1.2.2.apk). It is signed with the app's own release key, which the site's [`assetlinks.json`](https://axios-xi-seven.vercel.app/.well-known/assetlinks.json) lists.
- [x] A phone clip of the wallet flow: [1:01 on a real phone](https://youtu.be/gdPdxr3ya6Y). It shows Connect, a confirmed devnet buy, the phone cutting the price as a merchant session key, and the claim paid out.
- [x] Bonus, SKR and the Seeker Genesis Token. The wallet sheet checks for a Seeker Genesis Token with `@solana-mobile/skr-genesis-token`, plus the documented mint-authority check, and shows a Seeker badge and the SKR balance ([`lib/seeker.ts`](mobile/lib/seeker.ts)).

## Proof

### Devnet deployment

| What | Address |
| --- | --- |
| Program | [`9kNqDvStLdsQFWhFXwky84U4Dz53ongKeXzB9P8jDeWT`](https://explorer.solana.com/address/9kNqDvStLdsQFWhFXwky84U4Dz53ongKeXzB9P8jDeWT?cluster=devnet) |
| tUSDC mint (6 decimals, no freeze authority) | [`8BQZGGg9xiP1kXkTjbGDACLwGm4cQcQB83GN9N5ueZyX`](https://explorer.solana.com/address/8BQZGGg9xiP1kXkTjbGDACLwGm4cQcQB83GN9N5ueZyX?cluster=devnet) |
| Merchant PDA | [`7wcJsgJrL5MaAmWHf9nTErg3gWwvhsUBU2eF43Km4RMo`](https://explorer.solana.com/address/7wcJsgJrL5MaAmWHf9nTErg3gWwvhsUBU2eF43Km4RMo?cluster=devnet) |
| Vault (funded with 200 tUSDC) | [`Gq9zF1Sb2KXxSuoqzuEVTZK2DPec5dAWkLgfLbv24kbw`](https://explorer.solana.com/address/Gq9zF1Sb2KXxSuoqzuEVTZK2DPec5dAWkLgfLbv24kbw?cluster=devnet) |
| Product CAMKIT-01 (listed at 20 tUSDC, 2000 bps cap, 600 s window) | [`EPoNP1uz6uzpg6E4RWQmahrmyLetqe9M94VDNmivenHz`](https://explorer.solana.com/address/EPoNP1uz6uzpg6E4RWQmahrmyLetqe9M94VDNmivenHz?cluster=devnet) |
| Market Watch agent (policy 2000 bps / 60 s) | [`2zYze2nw8kP5FCqHJynhHFhnHcP8xpZjwxLRBzD33H89`](https://explorer.solana.com/address/2zYze2nw8kP5FCqHJynhHFhnHcP8xpZjwxLRBzD33H89?cluster=devnet) |
| Claim Keeper | [`CWbRLnhYMbn8dG6yWPgRXNFCX5HGuuKPBZx6Thr3P3Es`](https://explorer.solana.com/address/CWbRLnhYMbn8dG6yWPgRXNFCX5HGuuKPBZx6Thr3P3Es?cluster=devnet) |

Setup: [deploy](https://explorer.solana.com/tx/2ARUGgfYUpLHPQsAV3B5cTjKWPRYLzKFNcugdA48z5Ff3HCe7d8DUsaz5MFsZsp95LcyAMPXGSsEwfHzhKUaKDn?cluster=devnet) · [fund vault](https://explorer.solana.com/tx/5g64p72n22aMPhGnKTeu8UvdTXC475jZfEnQYLVY7XbxYm4wmR9VNkRtFmnaDD1WNLrR3b2xbvqwaiZApeU52Ti8?cluster=devnet) · [grant agent (Market Watch policy)](https://explorer.solana.com/tx/5UpK1P7F4ZNw3NQRxdATVgoitTaCRvUvJBcbvUeggwqbxnJ4Ws3fTnRVmP1piZ2GDQ2FY6veEADJU5V9P4CmcVQD?cluster=devnet)

### The demo, transaction by transaction

The devnet take of 28 Nov, in the order the [demo](https://youtu.be/_5uCYreOlqg) shows it.

| # | What happened | Instruction | Tx |
| --- | --- | --- | --- |
| 1 | Buyer 1 pays 20 tUSDC, and 4 is reserved | `buy` | [`3T4r6YoL…`](https://explorer.solana.com/tx/3T4r6YoLnPcqRkpMSmH9emcfZA1gNNgub1DRhVK9NjtR9a6Bqvwmk9RCZDyU4FqafMaguz57wfqnEbTagvEcHwDo?cluster=devnet) |
| 2 | The merchant cuts the price to 16 (from the voice console) | `set_price` | [`646tkRob…`](https://explorer.solana.com/tx/646tkRobaTBZdj9fkYjgfEvxrgTT1kxHPiemSCduUNBEULAVutvAYrRXxnyX5guoDJ733U8anSr11yTcZXhMXrfR?cluster=devnet) |
| 3 | Buyer 1 claims 4 tUSDC | `claim` | [`61D3zkwu…`](https://explorer.solana.com/tx/61D3zkwuiPiZjVNXwiKrpWUs1MMkwCRMzNojrKkWfLN7xWt41XcyWD2jc16oF36s34foJPA7z64GNfAeYiTGodDd?cluster=devnet) |
| 4 | A second claim is refused: `NotOpen` | `claim` (failed) | [`61QWrPVS…`](https://explorer.solana.com/tx/61QWrPVS6uykcJ32hyJbWM16hju2vczSKCPAXUK8QMko37EcaBkGqfj7GCoDgcdSMx1ocoaBWQ7CK8BhzGCZeVmu?cluster=devnet) |
| 5 | The merchant restores 20 | `set_price` | [`51T7nD5s…`](https://explorer.solana.com/tx/51T7nD5s2GypM2N52irWrrBdDJ6tUKm2vQ35wfUXeX9Zo5MiojisuUFKdJhqVaRhYVitqvW2qXS22nRYh1br4gfi?cluster=devnet) |
| 6 | A 60 s receipt that closed before the cut expires, freeing its 4 | `expire` | [`3s1QPgMj…`](https://explorer.solana.com/tx/3s1QPgMj6c32ovhSo7iXTvTKGuZazywLdPw817CEh4pnp6PZg5hRaYSR74X2fbHwJCgHiJfbpDHAiXJE48Sfbdwm?cluster=devnet) |
| 7 | Market Watch evidence: the Firecrawl snapshot of the rival at 15 | Supabase | [`c2535f82….json`](https://mwemcstdxdthodpvtoam.supabase.co/storage/v1/object/public/evidence/c2535f82eccdf770a8daa4e82531f0b07f8d120b59793dcb50b80bc324e00765.json) |
| 8 | The merchant approves the proposal: price 15 | `set_price` | [`5FRb5JG9…`](https://explorer.solana.com/tx/5FRb5JG9wptkD6royze1dX28N2UQy1UHzdbWnMqh2KA51HVFDwQwxi8iXRfgHSD4pDndrtydqQ1VTrxnLinZDrdy?cluster=devnet) |
| 9 | Claim Keeper claims 4 for buyer 2 (the keeper signs, buyer 2 is paid) | `claim` | [`3XsJsubM…`](https://explorer.solana.com/tx/3XsJsubMUPPn7Vy8Kwe7PdqN3jyEJDZkEyVFNBHsKN8AsEF67QWDsb6ULSjX1NpxPxEyPudkBgsEEqSLBeyKr6wD?cluster=devnet) |

The merchant dashboard read 200 / 12 / 188 / 0 (vault / reserved / available / total paid) after the buy and 192 / 0 / 192 / 8 after the keeper claim.

## What's real

| | Status | Detail |
| --- | --- | --- |
| Program and vault on devnet | **Live** | Funded with 200 tUSDC; buy, cut, claim, refusal, restore and expire all run on devnet ([Proof](#proof)) |
| Funded guarantees | **Live** | `buy` reserves the max rebate, and an underfunded checkout is rejected (test 14). Cut-then-restore still pays (test 5) |
| Market Watch | **Live** | Production Run now: Firecrawl read the rival listing, Claude Haiku judged it the same item (0.95), and it proposed the cut. The run is logged to Supabase with its evidence |
| Agent limits on-chain | **Live** | `AgentPolicy` floor, cooldown and revocation (tests 21–23) |
| Claim Keeper | **Live, run locally** | A deterministic process, not an LLM (`pnpm --filter web keeper`). Vercel can't hold its websocket. It made the devnet claim for buyer 2 in the demo |
| Voice console | **Live** | Whisper in the browser, Claude Haiku intent, ElevenLabs speech. The merchant signs. Tested on production on 28 Nov |
| Solana Pay | **Live** | The transaction-request route `/api/pay/[product]` serves the QR on `/shop`. The Android app's Buy uses the same route and was confirmed on devnet from a phone on 29 Nov. A scan by a wallet's own QR scanner was not tested |
| Blinks | **Built, spec-checked** | `/actions.json` maps `/claim/*` to `/api/actions/claim/*`. GET returns the action with CORS, `X-Action-Version: 2.4` and the devnet `X-Blockchain-Ids`, and OPTIONS returns 200 (checked 29 Nov). dial.to was down (503) during the check, so unfurling in a Blink client is not verified |
| Pay with Pollar | **Live** | Verified 29 Nov in Chrome with Phantom: Pollar sign-in, then a devnet [`buy` signed through Pollar](https://explorer.solana.com/tx/QCHNoyPHDrJ5B5EgZqeDDu16xEGGZ1dAHrgpiD92syYNMedYstsNZC7GUzjmojcPbf6GvreCtnsKcBmyvyCBcWB?cluster=devnet) |
| Android app | **Live APK** | v1.2.1 on a moto g32 with Phantom, 29 Nov: connect, a devnet buy, the phone cutting the price as a merchant session key, and the claim paid out. v1.1.0 on a moto g32 with Phantom, 29 Nov: role picker, MWA connect, a confirmed devnet buy, My receipts, Scan to pay, read-only merchant mode and the Seeker check. A claim from the phone was not tested |
| Agent guardrails | **Live** | Injection scan, second opinion (Sonnet), exposure circuit breaker and a per-run trace on `/agent`. 247 web tests pass |
| Matcher evals | **Verified** | 32/32 on 29 Nov, including 10/10 prompt injections ([report](docs/evals/market-watch.md)) |
| MCP server | **Built, smoke-tested** | `get_guarantee`, `build_buy_tx` and `list_receipts` ran against the live site, and nothing was signed. `build_claim_tx` is covered by mocked tests only |
| On-chain exposure cap | **Deployed** | Program upgraded on devnet 29 Nov (`jYLyMDZh…`, the deployed bytes match the reviewed build). 6 program tests. Setting a cap from `/agent` needs the merchant wallet and hasn't been done on devnet yet |
| Session keys | **Deployed** | Grant, cut, cooldown, use limit, expiry and revoke are covered by 14 program tests. A grant and a session cut haven't been done on devnet yet |
| Scheduled Claim Keeper | **Live** | GitHub Actions every 5 minutes. A run with the real keeper key swept the merchant's receipts with no errors |
| Seeker Genesis Token badge | **Built** | It reads mainnet. The test wallet has no SGT, so the phone showed "Not a Seeker". The badge is cosmetic and never gates money |
| Network and token | **Devnet only** | A custom 6-decimal tUSDC on Solana devnet, not official USDC or mainnet |
| The LLM never signs or moves money | **Verified** | The model gets three read-only tools (`get_product`, `get_price_history`, `get_exposure`) and no key. Plain-code `decide()` picks the action, and only `attest()` signs, with the agent key, inside `AgentPolicy`. The matcher and policy tests pass (45, 29 Nov) |
| Cheaper prices on other channels | **Trusted agent, bounded** | They reach the program only as Market Watch attestations. The same-item judgment is trusted, but the floor, cooldown and revocation are enforced on-chain, and the evidence hash lets anyone audit each one |

Known limits:

- The public devnet RPC rate-limits. The activity feed paces its requests, so it can take a few seconds to fill.
- The daily Market Watch cron runs once a day (Vercel Hobby). Use **Run now** on `/agent` for an on-demand run, which needs the merchant wallet.
- The Seeker badge is a client-side check, so it never gates a reward.

## Pay with Pollar

**The idea.** Pollar is one of the ways to check out and start the guarantee. Buying through Pollar creates the same on-chain Receipt and reserve as any other checkout.

**User flow.**

1. On [`/shop`](https://axios-xi-seven.vercel.app/shop), the buyer clicks **Pay with Pollar**.
2. Pollar's login modal opens, and the buyer picks **Solana Wallet → Phantom** (Sign In With Solana).
3. The app requests the `buy` transaction for that wallet and shows the price and the maximum rebate.
4. Pollar's `signSolanaTransaction` passes it to Phantom, and the buyer approves.
5. The app sends it to devnet. The program creates the Receipt and reserves the rebate, and the receipt appears on `/receipts`, ready to claim if the price drops.

**How it is integrated.**

- SDK: `@pollar/react`, `@pollar/core` and `@pollar/solana-wallet-standard-adapter` 0.12.0. A `PollarProvider` wraps only the checkout ([`PollarCheckout.tsx`](web/components/buyer/PollarCheckout.tsx)). It is configured from the Pollar dashboard (Test mode, Solana devnet, tUSDC added as a custom token) through `NEXT_PUBLIC_POLLAR_PUBLISHABLE_KEY`.
- Login uses Sign In With Solana through the Wallet Standard adapter. Payment uses `signSolanaTransaction` on the program's `buy`, from the same builder as the site and the Solana Pay QR. The glue is [`pollarBuy.ts`](web/components/buyer/pollarBuy.ts), and it has a unit test.
- It doesn't use `sendPayment`, because a plain token transfer would pay the merchant without creating a Receipt. Only `buy` reserves the rebate.
- Email and Google logins get a Pollar-managed wallet, which can't sign a custom program instruction on Solana. The checkout asks those users to sign in with their own wallet.
- Sign in with a buyer wallet. The store's own wallet can't buy from itself, and the checkout says so before the wallet opens.

Verified on 29 Nov: a devnet purchase signed through Pollar with Phantom, [`QCHNoyPH…`](https://explorer.solana.com/tx/QCHNoyPHDrJ5B5EgZqeDDu16xEGGZ1dAHrgpiD92syYNMedYstsNZC7GUzjmojcPbf6GvreCtnsKcBmyvyCBcWB?cluster=devnet).

## Voice console

The merchant changes a price by speaking. The app never signs on its own. It shows exactly what the change costs, and the merchant signs.

1. On `/merchant`, the merchant presses the mic and says "drop the price to 16", or types it.
2. Whisper `tiny.en` turns the speech into text **in the browser**. It runs in a Web Worker with transformers.js 4.3.1 (WebGPU, or WASM as a fallback). The first use downloads about 44 MB, and the audio never leaves the device.
3. `POST /api/voice/intent` sends the text to Claude Haiku. It returns one intent (`set_price`, `run_market_watch`, `explain` or `none`), which is validated with zod.
4. A confirmation card shows the price now, the total exposure, the receipts affected and the added cost against the best price point so far. ElevenLabs (`eleven_flash_v2_5`) speaks it. Without `ELEVENLABS_API_KEY`, the card shows as text only.
5. Only a click on **Sign set_price** builds the transaction, and the merchant's wallet signs it.

Every `/api/voice/*` call needs a session message signed by the merchant wallet. The server checks it against the on-chain `Merchant.authority` and returns 401 otherwise. On `/agent`, **Read aloud** speaks the Market Watch proposal. Code: [`web/components/voice/`](web/components/voice/) · [`web/app/api/voice/`](web/app/api/voice/) · [`web/lib/voice/`](web/lib/voice/)

## Seeker app (Android)

<p align="center"><img src="docs/media/readme/phone.gif" width="300" alt="Axios on Android: Buy, Phantom confirms, My receipts"></p>

**Install.** Download [`axios-seeker.apk`](https://github.com/Dijo-404/axios/releases/download/seeker-v1.2.2/axios-seeker-v1.2.2.apk) (v1.2.2, [release page](https://github.com/Dijo-404/axios/releases/tag/seeker-v1.2.2)).

1. Switch your phone wallet (for example Phantom) to Solana devnet and give it devnet SOL. A purchase also needs tUSDC ([mobile/README.md](mobile/README.md#devnet-setup)).
2. Open the APK on the phone and allow installs from that source, or run `adb install axios-seeker.apk`.
3. Open **Axios**, pick a role, tap **Connect** and approve in the wallet. Then tap **Buy** and approve again.

**What it does.**

- **A role picker.** "I'm buying" opens the shop. "I'm the merchant" opens the dashboard, which is read-only unless the connected wallet is the on-chain merchant authority.
- **Buyer.** Connect with Mobile Wallet Adapter on `solana:devnet`. MWA `signAndSendTransactions` signs Buy (from `/api/pay/<product>`) and Claim (from `/api/actions/claim/<receipt>`), the same server routes the website, the Blink and the Solana Pay QR use. The app checks that every instruction calls the Axios program before the wallet opens.
- **Scan to pay** reads the Solana Pay QR on the web shop with the camera. **My receipts** shows what you can claim now. A local notification fires when a price drop makes a rebate claimable.
- **Merchant mode:** a dashboard (vault, reserved, price, with Set price for the authority), sales and the latest Market Watch proposal.
- **Seeker Genesis Token and SKR.** The wallet sheet checks the wallet for a Seeker Genesis Token on mainnet. It shows a "Seeker owner" badge, the Genesis Token number and the SKR balance. The check is cosmetic and never gates money.

**How it is built.** Expo SDK 58 and React Native 0.88, scaffolded with `npx solana-mobile@latest create` from `expo-web3js-minimal`. The package is `app.axios.seeker`, with ABIs `arm64-v8a` and `x86_64`. The APK is signed with the app's own release key, and wallets verify it through [`/.well-known/assetlinks.json`](https://axios-xi-seven.vercel.app/.well-known/assetlinks.json). It has 43 jest tests. Details: [mobile/README.md](mobile/README.md).

## Run it from source

You need Anchor 1.2.2 (`avm use 1.2.2`), Solana CLI 4.1.2, Rust 1.89, Node 26 and pnpm 12.23.0 (`corepack enable`). The full pins are in [Toolchain](#toolchain).

```bash
git clone https://github.com/Dijo-404/axios.git && cd axios
pnpm install
cp .env.example web/.env.local

pnpm localnet               # anchor build, a local validator with the program, then setup (keys, tUSDC, product, vault, agent)
pnpm --filter web dev       # second terminal: http://localhost:3000
```

`pnpm run setup --cluster localnet` (run by `pnpm localnet`) is idempotent. It creates keys in `.keys/` (gitignored) and mints 1,000 tUSDC to each of `buyer1` and `buyer2`. It lists CAMKIT-01, funds the vault, grants the Market Watch agent and writes the addresses into `web/.env.local`. Import `.keys/merchant.json` into a wallet to use the merchant dashboard. Use `pnpm run setup`, not `pnpm setup`, which is a pnpm built-in.

<details>
<summary><b>Point the web app at the live devnet deployment</b></summary>

```bash
NEXT_PUBLIC_RPC_URL=https://api.devnet.solana.com
NEXT_PUBLIC_PROGRAM_ID=9kNqDvStLdsQFWhFXwky84U4Dz53ongKeXzB9P8jDeWT
NEXT_PUBLIC_MINT=8BQZGGg9xiP1kXkTjbGDACLwGm4cQcQB83GN9N5ueZyX
# the Merchant PDA, not the merchant wallet
NEXT_PUBLIC_MERCHANT=7wcJsgJrL5MaAmWHf9nTErg3gWwvhsUBU2eF43Km4RMo
NEXT_PUBLIC_PRODUCT=EPoNP1uz6uzpg6E4RWQmahrmyLetqe9M94VDNmivenHz
NEXT_PUBLIC_KEEPER_PUBKEY=CWbRLnhYMbn8dG6yWPgRXNFCX5HGuuKPBZx6Thr3P3Es
```

Every page loads with these values. Buying needs devnet tUSDC, which only the mint authority can mint.
</details>

<details>
<summary><b>Optional server-side variables</b> (agents, voice, Pollar)</summary>

Set these in `web/.env.local` locally, or in the Vercel project settings in production.

| Variable | Used for | Without it |
| --- | --- | --- |
| `LLM_API_KEY` | Market Watch's same-item judgment and the voice console's intent (Anthropic Messages API) | Market Watch can't judge listings, and `/api/voice/intent` returns 503 |
| `FIRECRAWL_API_KEY` | Live scraping of the watch list | It reads the mock pages `/mock/store` and `/mock/rival` |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | The run log and the evidence bucket. Apply `supabase/migrations/0001_agent_runs.sql` once | No log, but the run still works |
| `MARKET_WATCH_KEYPAIR`, `CLAIM_KEEPER_KEYPAIR` | The agent signing keys, base58 (setup writes them) | Market Watch can't attest, and the keeper doesn't start |
| `CRON_SECRET` | The bearer token for `GET /api/agent/tick` | The tick route returns 401 |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` | Spoken confirmations in the voice console | The voice console shows text only |
| `NEXT_PUBLIC_POLLAR_PUBLISHABLE_KEY` | Pay with Pollar (a Test-mode key from dashboard.pollar.xyz) | The Pollar checkout is hidden |
| `LLM_MODEL`, `SITE_URL` | Override the model and the base URL of the watch-list pages | `claude-haiku-5-5`; the Vercel production URL, then `http://localhost:3000` |

Run Market Watch with `pnpm --filter web agent` (one tick), with **Run now** on `/agent`, or with the daily Vercel cron. Run Claim Keeper with `pnpm --filter web keeper`. Add `--paused` to log without sending, then press Enter to resume.
</details>

<details>
<summary><b>Tests</b></summary>

```bash
anchor build
pnpm idl:check                                       # exit 0, no IDL diff
AXIOS_NO_SKIP=1 cargo test -p axios                  # 63 tests; a harness skip fails the test
pnpm --filter web test                               # vitest: 247 pass, 4 skip without the next line's env
pnpm --filter web eval                               # matcher eval: real LLM calls, writes docs/evals/market-watch.md
AXIOS_E2E=1 LLM_API_KEY=... pnpm --filter web test   # needs a fresh `pnpm localnet`; makes 3 real LLM calls
(cd mobile && npm test)                              # jest: 43 tests
pnpm --filter axios-mcp test                         # MCP server: 14 tests
```

| Suite | Tests | File |
| --- | --- | --- |
| Program unit (math, sizes, offsets) | 17 | `programs/axios/src` |
| Harness smoke | 11 | `programs/axios/tests/smoke.rs` |
| Claim and payout (tests 1–5) | 8 | `programs/axios/tests/claim.rs` |
| Windows and expiry (tests 6–10) | 7 | `programs/axios/tests/windows.rs` |
| Guards (tests 11–19) | 11 | `programs/axios/tests/guards.rs` |
| Agents and delegate (tests 21–27) | 8 | `programs/axios/tests/agents.rs` |
| Property (test 20) | 1 | `programs/axios/tests/property.rs` |

The program tests are Rust, on the in-process LiteSVM harness, so no validator is needed. They `include_bytes!` `target/deploy/axios.so`, so run `anchor build` after every program change (`pnpm test` does both). Only `AXIOS_NO_SKIP=1` proves there are no skips. More notes: [`programs/axios/tests/common/mod.rs`](programs/axios/tests/common/mod.rs).
</details>

<details>
<summary><b>Toolchain</b> (pinned; do not upgrade)</summary>

<a name="toolchain"></a>

| Tool | Version | Pinned in |
| --- | --- | --- |
| Anchor CLI | 1.2.2 (`avm install 1.2.2 --from-source`) | `Anchor.toml [toolchain] anchor_version` |
| Solana CLI (Agave) | 4.1.2 | `Anchor.toml [toolchain] solana_version` |
| platform-tools | v1.57 | resolved by Anchor 1.2.2 |
| Rust (workspace MSRV) | 1.89.0 | `rust-toolchain.toml` |
| Node.js | 26.x | `package.json engines` |
| pnpm | 12.23.0 | `package.json packageManager` |
| `@anchor-lang/core` | 1.2.2 | root + `web/package.json` |
| `@solana/web3.js` | 1.99.0 | root + `web/package.json` |
| `litesvm` (Rust crate) | 0.15.0 | `programs/axios/Cargo.toml` |
| Next.js | 16.4.6 | `web/package.json` |

The program id is the same on localnet and devnet: `9kNqDvStLdsQFWhFXwky84U4Dz53ongKeXzB9P8jDeWT`. Never run `anchor keys sync`.
</details>

## Future scope

Built today and no longer future: the on-chain exposure cap, merchant session keys and a scheduled Claim Keeper (see [Agent safety, evals and MCP](#agent-safety-evals-and-mcp)). What remains:

| Next step | What it removes | Design |
| --- | --- | --- |
| **zkTLS or TLSNotary price proofs** | Trust in Market Watch's reading of the store's other channels | The agent fetches the store's own listing through a zkTLS session (for example Reclaim or TLSNotary). The proof that the store's server served price P for SKU S is posted with `attest_price`, and the program checks the attestor signatures (secp256k1), the attestor allowlist, freshness and the domain. An attestation then needs no trust in the agent; the LLM only decides whether the item matches. |
| **Squads for an existing merchant** | Moving today's hot authority to a multisig | The Merchant PDA is seeded by its authority, so moving an existing merchant to a Squads vault needs a migration instruction. New merchants can already start with a Squads vault. |
| **On-chain per-deadline scheduling** | GitHub's scheduler delay | Schedule each receipt's final claim as an on-chain task (for example Tuk Tuk) at its deadline, instead of a 5-minute sweep. |

## Repo map

| Part | Where |
| --- | --- |
| Anchor program: instructions, accounts, payout math | [`programs/axios/src`](programs/axios/src) |
| Program tests (LiteSVM) | [`programs/axios/tests`](programs/axios/tests) |
| Web app: landing, `/connect`, `/shop`, `/receipts`, `/claim`, `/merchant`, `/agent` | [`web/app`](web/app) |
| Solana Pay and Blink routes | [`web/app/api/pay`](web/app/api/pay), [`web/app/api/actions`](web/app/api/actions) |
| Market Watch, its guardrails and Claim Keeper | [`web/agent`](web/agent) |
| Matcher evals and report | [`web/agent/eval`](web/agent/eval), [`docs/evals`](docs/evals) |
| MCP server for AI agents | [`mcp`](mcp) |
| Voice console | [`web/components/voice`](web/components/voice), [`web/app/api/voice`](web/app/api/voice), [`web/lib/voice`](web/lib/voice) |
| Android app (Expo, MWA, SGT, session key) | [`mobile`](mobile) |
| Setup, demo prep and evidence scripts | [`scripts`](scripts) |
| Supabase schema | [`supabase/migrations`](supabase/migrations) |
| Spec, threat model and decisions | [`docs/AXIOS.md`](docs/AXIOS.md) |
| Submission packet (form text for every track) | [`docs/SUBMISSION.md`](docs/SUBMISSION.md) |

## License

[MIT](LICENSE).
