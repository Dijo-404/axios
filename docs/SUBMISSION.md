# Axios — submission packet

Draft for the Dev3pack Global Hackathon form (hard rule 12, issue #36). Cutoff: **Sun 29 Nov 2026, 12:33 IST (07:03 UTC)**.

- Repo: https://github.com/Dijo-404/axios (branch `main`)
- Live: https://axios-xi-seven.vercel.app
- Android APK (Seeker app, v1.2.0): https://github.com/Dijo-404/axios/releases/download/seeker-v1.2.0/axios-seeker-v1.2.0.apk · release page: https://github.com/Dijo-404/axios/releases/tag/seeker-v1.2.0
- Demo video (1:53, every track): https://youtu.be/aB45yMEcIW4
- Pitch video (1:20): https://youtu.be/mcD0DUY5hBI
- Seeker phone clip (1:05, Solana Mobile track): https://youtu.be/ktNfiwRnIEk
- Contract address for the form: the program id below

## Devnet addresses

| What | Address |
| --- | --- |
| Program id | [`9kNqDvStLdsQFWhFXwky84U4Dz53ongKeXzB9P8jDeWT`](https://explorer.solana.com/address/9kNqDvStLdsQFWhFXwky84U4Dz53ongKeXzB9P8jDeWT?cluster=devnet) |
| tUSDC mint (6 decimals) | [`8BQZGGg9xiP1kXkTjbGDACLwGm4cQcQB83GN9N5ueZyX`](https://explorer.solana.com/address/8BQZGGg9xiP1kXkTjbGDACLwGm4cQcQB83GN9N5ueZyX?cluster=devnet) |
| Merchant PDA | [`7wcJsgJrL5MaAmWHf9nTErg3gWwvhsUBU2eF43Km4RMo`](https://explorer.solana.com/address/7wcJsgJrL5MaAmWHf9nTErg3gWwvhsUBU2eF43Km4RMo?cluster=devnet) |
| Product CAMKIT-01 (20 tUSDC, 2000 bps, 600 s) | [`EPoNP1uz6uzpg6E4RWQmahrmyLetqe9M94VDNmivenHz`](https://explorer.solana.com/address/EPoNP1uz6uzpg6E4RWQmahrmyLetqe9M94VDNmivenHz?cluster=devnet) |
| Vault (200 tUSDC funded) | [`Gq9zF1Sb2KXxSuoqzuEVTZK2DPec5dAWkLgfLbv24kbw`](https://explorer.solana.com/address/Gq9zF1Sb2KXxSuoqzuEVTZK2DPec5dAWkLgfLbv24kbw?cluster=devnet) |

The agent keys (Market Watch, Claim Keeper) are in the README [Devnet deployment](../README.md#devnet-deployment) section.

## Demo transactions (devnet)

| Step | Signature |
| --- | --- |
| fund | [`5g64p72n…`](https://explorer.solana.com/tx/5g64p72n22aMPhGnKTeu8UvdTXC475jZfEnQYLVY7XbxYm4wmR9VNkRtFmnaDD1WNLrR3b2xbvqwaiZApeU52Ti8?cluster=devnet) |
| buy | [`3T4r6YoL…`](https://explorer.solana.com/tx/3T4r6YoLnPcqRkpMSmH9emcfZA1gNNgub1DRhVK9NjtR9a6Bqvwmk9RCZDyU4FqafMaguz57wfqnEbTagvEcHwDo?cluster=devnet) |
| set_price 16 | [`646tkRob…`](https://explorer.solana.com/tx/646tkRobaTBZdj9fkYjgfEvxrgTT1kxHPiemSCduUNBEULAVutvAYrRXxnyX5guoDJ733U8anSr11yTcZXhMXrfR?cluster=devnet) |
| set_price 20 | [`51T7nD5s…`](https://explorer.solana.com/tx/51T7nD5s2GypM2N52irWrrBdDJ6tUKm2vQ35wfUXeX9Zo5MiojisuUFKdJhqVaRhYVitqvW2qXS22nRYh1br4gfi?cluster=devnet) |
| claim 4 | [`61D3zkwu…`](https://explorer.solana.com/tx/61D3zkwuiPiZjVNXwiKrpWUs1MMkwCRMzNojrKkWfLN7xWt41XcyWD2jc16oF36s34foJPA7z64GNfAeYiTGodDd?cluster=devnet) |
| failed second claim (`NotOpen`) | [`61QWrPVS…`](https://explorer.solana.com/tx/61QWrPVS6uykcJ32hyJbWM16hju2vczSKCPAXUK8QMko37EcaBkGqfj7GCoDgcdSMx1ocoaBWQ7CK8BhzGCZeVmu?cluster=devnet) |
| expire | [`3s1QPgMj…`](https://explorer.solana.com/tx/3s1QPgMj6c32ovhSo7iXTvTKGuZazywLdPw817CEh4pnp6PZg5hRaYSR74X2fbHwJCgHiJfbpDHAiXJE48Sfbdwm?cluster=devnet) |
| set_price 15 (agent scene: Approve on `/agent`) | [`5FRb5JG9…`](https://explorer.solana.com/tx/5FRb5JG9wptkD6royze1dX28N2UQy1UHzdbWnMqh2KA51HVFDwQwxi8iXRfgHSD4pDndrtydqQ1VTrxnLinZDrdy?cluster=devnet) |
| Claim Keeper claim 4 for buyer 2 (agent scene; signer = keeper, +4 to buyer 2) | [`3XsJsubM…`](https://explorer.solana.com/tx/3XsJsubMUPPn7Vy8Kwe7PdqN3jyEJDZkEyVFNBHsKN8AsEF67QWDsb6ULSjX1NpxPxEyPudkBgsEEqSLBeyKr6wD?cluster=devnet) |
| Run now evidence (Firecrawl snapshot of the rival listing, sha256 `c2535f82…`) | [`evidence/c2535f82….json`](https://mwemcstdxdthodpvtoam.supabase.co/storage/v1/object/public/evidence/c2535f82eccdf770a8daa4e82531f0b07f8d120b59793dcb50b80bc324e00765.json) |

Filled from the devnet take on 28 Nov (`scripts/demo-record/record.ts`). `--links` failed on the public devnet RPC (its batched `getTransactions` call gets `Too many requests`), so each link was checked one transaction at a time with the same rules. `claim 4` is buyer 1's own claim: `--links` would return the Claim Keeper's newer claim. How the rows are found:

1. `pnpm demo:evidence --cluster devnet` sends the refused second claim on buyer 1's settled receipt and prints its signature and the `Error Code: NotOpen` log line (D13).
2. `pnpm demo:evidence --cluster devnet --links` sends nothing and prints all 7 links with `?cluster=devnet`. None may be `missing`. It takes the newest match per step from the last 100 merchant transactions.
3. Paste the links here and below the table in the README `addresses` section.

## Tests

`anchor build`, then `AXIOS_NO_SKIP=1 cargo test -p axios` on `main` @ `69faea6` (28 Nov): **63 passed, 0 failed, 0 ignored, no skips**. That covers tests 1–27, including test 20 (property).

| Suite | Passed |
| --- | --- |
| unit (`src/lib.rs`, payout math) | 17/17 |
| smoke | 11/11 |
| claim (tests 1–5) | 8/8 |
| windows (tests 6–10) | 7/7 |
| guards (tests 11–19) | 11/11 |
| agents (tests 21–27) | 8/8 |
| property (test 20) | 1/1 |

Web: `pnpm --filter web test` with `AXIOS_E2E=1` and `LLM_API_KEY` passed 142/142 with no skips (11 files, localnet e2e and live LLM included), per the M2 report on #1. A localnet end-to-end run of both agents (28 Nov) found no bugs. The What's-real table in the README has its results.

Current counts (29 Nov): 83 program tests, web vitest 262 passed + 4 skipped (26 files), mobile jest 46, MCP 14.

## Hours used

Not tracked precisely. The plan budgets 13.75 h to the cut line (end of M6) and 16 h in total with M7–M8. Owner: enter the real figure.

## Tracks to enter

Multi-track entry is allowed: "you can opt into those that your project actually uses" (#4 rules check on #1). The requirements below are the dashboard's Qualification Requirements for each track. Paste the integration text into that track's field and link the snippet.

| Track | Prize | Requirements | Status | Integration text (paste-ready) | Snippet |
| --- | --- | --- | --- | --- | --- |
| Solana Best App Overall | $5,000 (2,500 / 1,500 / 1,000) | [x] Unique Rust program deployed to devnet (program id above)<br>[x] Contract addresses in the README<br>[x] Public repo with README and setup steps<br>[x] Demo video under 3:00 ([1:53](https://youtu.be/aB45yMEcIW4))<br>[x] Live demo link<br>Bonus: [x] considerable use of Solana libraries and SDKs | Met | Axios is a price-drop guarantee enforced by an Anchor program on Solana devnet. At checkout the program pays the merchant and reserves the maximum rebate in the merchant's vault in the same transaction; if the store's own checkout price drops inside the window, the buyer claims the difference from that reserve, exactly once. The app uses Anchor, @solana/web3.js, SPL Token, Wallet Adapter, Solana Pay transaction requests and Solana Actions (Blinks). | [`lib.rs`](https://github.com/Dijo-404/axios/blob/main/programs/axios/src/lib.rs) · [`buy.rs`](https://github.com/Dijo-404/axios/blob/main/programs/axios/src/instructions/buy.rs) · [`claim.rs`](https://github.com/Dijo-404/axios/blob/main/programs/axios/src/instructions/claim.rs) |
| Best DeFi App on Solana | 250 USDC | [x] Checkout flow with Solana Pay or SPL stablecoins | Met: the site, the Solana Pay QR and Pollar all pay tUSDC (classic SPL Token, 6 decimals) and end in `buy`. tUSDC is a custom devnet token, not official USDC. The site's Buy on `/shop` was confirmed on devnet with Phantom (28 Nov). The Android app's Buy uses the same Solana Pay transaction-request route and was confirmed on devnet from a phone (29 Nov); a scan by a wallet's own QR scanner was not tested (What's real) | Every Axios checkout pays in an SPL stablecoin (tUSDC, 6 decimals, classic SPL Token) and ends in the program's `buy` instruction, which pays the merchant and locks the maximum rebate in an on-chain vault in the same transaction. Buyers can pay on the site, by scanning a Solana Pay transaction-request QR, or with Pollar; all three get the same transaction from one builder. The merchant can withdraw only what is not reserved, so every guarantee stays funded. | [`api/pay/[product]/route.ts`](https://github.com/Dijo-404/axios/blob/main/web/app/api/pay/%5Bproduct%5D/route.ts) · [`tx.ts`](https://github.com/Dijo-404/axios/blob/main/web/lib/tx.ts) |
| Best Agentic App on Solana | 250 USDC | [x] AI and Solana each do real work: the LLM judges same-item matches, the program enforces the agent's limits and pays out<br>[x] Agent with spending limits: AgentPolicy floor, cooldown, revocation<br>[x] Confirmation before signing: a competitor price only produces a proposal that the merchant approves and signs<br>[x] Natural-language interface with confirmation before signing: the voice console on `/merchant` (speech, Claude Haiku intent, confirmation card, the merchant signs `set_price`)<br>[x] Verifiable AI: evidence hash in the on-chain PricePoint, evidence JSON in the public Supabase bucket<br>[x] Agent scene in the video ([1:00](https://youtu.be/aB45yMEcIW4?t=60)) | Met: Run now, Approve (`set_price 15`), then the Claim Keeper claim for buyer 2 (tx `3XsJsubM…` above) | Market Watch uses `claude-haiku-5-5` to judge whether a scraped listing is the same item as the store's product. Plain code then attests the store's own cheaper channel price on-chain or proposes a price cut with its exact rebate cost, which the merchant approves and signs; the program bounds the agent key with an AgentPolicy account (price floor, cooldown, revocation) and stores the sha256 of the scraped evidence in each attested PricePoint. Claim Keeper, a deterministic agent, claims rebates for opted-in buyers and can pay only the buyer. A voice console lets the merchant say a price change; it shows the exposure on a confirmation card, and only the merchant's own signature sends `set_price`. Safety layers in plain code: a prompt-injection scan, a second-opinion gate (Sonnet must agree before any binding attestation) and an exposure circuit breaker, each recorded in a per-run guardrail trace on /agent. A 32-case eval scores 100% with 10/10 injections resisted, and an MCP server lets other AI agents buy with Axios protection using unsigned, validated transactions. | [`run.ts`](https://github.com/Dijo-404/axios/blob/main/web/agent/market-watch/run.ts) · [`attest_price.rs`](https://github.com/Dijo-404/axios/blob/main/programs/axios/src/instructions/attest_price.rs) · [`index.ts`](https://github.com/Dijo-404/axios/blob/main/web/agent/claim-keeper/index.ts) · [`intent.ts`](https://github.com/Dijo-404/axios/blob/main/web/lib/voice/intent.ts) |
| Firecrawl | 3-month Growth plan per member | [x] Integrate Firecrawl: v2 `/v2/scrape` of the watch list<br>[x] Production runs use live Firecrawl: the 28 Nov Run now evidence JSON says `"source": "firecrawl"` and its sha256 matches `agent_runs.evidence_hash` (`87c1bb6f…`) | Met. Use Run now on the deployed site in the recording so the scene uses live Firecrawl | Market Watch scrapes each watch-list page with Firecrawl's v2 scrape endpoint (markdown plus a JSON-schema listing) and gives the listing to the LLM, which judges whether it is the same item. The scrape snapshot is hashed with sha256, and the hash goes on-chain with the agent's price attestation, so anyone can check what the agent saw. Without a key, or on localhost, it reads bundled mock pages instead. | [`scrape.ts`](https://github.com/Dijo-404/axios/blob/main/web/agent/market-watch/scrape.ts) |
| Supabase | $100 credits per member | [x] Supabase in the build: Postgres table `agent_runs` and the public Storage bucket `evidence` | Met: the recorded production Run now wrote its row and its evidence file (`evidence/c2535f82….json` above) | Supabase holds Market Watch's run log (the `agent_runs` table: extracted listing, decision, action, evidence hash, tx signature) and the scraped evidence as public files in the `evidence` Storage bucket, named by their sha256. The same sha256 is stored on-chain in each attested PricePoint, so anyone can fetch the evidence and check it against the chain. No money state lives in Supabase: the vault, receipts and payouts are on Solana. | [`0001_agent_runs.sql`](https://github.com/Dijo-404/axios/blob/main/supabase/migrations/0001_agent_runs.sql) · [`log.ts`](https://github.com/Dijo-404/axios/blob/main/web/agent/log.ts) |
| Pollar (Payments) | $500 (350 / 150) | [x] Pollar SDK: `@pollar/react`, `@pollar/core`, `@pollar/solana-wallet-standard-adapter` 0.12.0<br>[x] README explaining the idea, the user flow and the Pollar integration ([Pay with Pollar](../README.md#pay-with-pollar))<br>[x] Demo video, 2:00 max ([1:53](https://youtu.be/aB45yMEcIW4); the Pollar login modal at 1:30) | Met. A real purchase through Pollar on devnet, 29 Nov: [`QCHNoyPH…`](https://explorer.solana.com/tx/QCHNoyPHDrJ5B5EgZqeDDu16xEGGZ1dAHrgpiD92syYNMedYstsNZC7GUzjmojcPbf6GvreCtnsKcBmyvyCBcWB?cluster=devnet) (Phantom signed `buy` via `signSolanaTransaction`) | Pay with Pollar is one of three checkouts that start an Axios price-drop guarantee. The buyer signs in with Pollar's Sign In With Solana (Phantom through the Wallet Standard adapter), and Pollar's `signSolanaTransaction` signs the program's `buy` transaction, the same one the site and the Solana Pay QR use, so the purchase creates an on-chain Receipt and reserves the rebate. We do not use `sendPayment`, because a plain transfer would pay the merchant without creating the guarantee. | [`PollarCheckout.tsx`](https://github.com/Dijo-404/axios/blob/main/web/components/buyer/PollarCheckout.tsx) · [`pollarBuy.ts`](https://github.com/Dijo-404/axios/blob/main/web/components/buyer/pollarBuy.ts) |
| ElevenLabs | Listed as worth $897 per member | [x] ElevenLabs API in the build: text-to-speech (`/v1/text-to-speech`, `eleven_flash_v2_5`) in the voice console<br>[x] Live on production, tested 28 Nov (Chrome + Phantom)<br>[x] Demo clip (voice console at [0:22](https://youtu.be/aB45yMEcIW4?t=22); the narration of all three videos is ElevenLabs TTS) | Met | Axios has a voice console for merchants: say "drop the price to 16", and the app shows the price now, the total exposure and the receipts affected before anything is signed. ElevenLabs text-to-speech (`eleven_flash_v2_5`) speaks that confirmation and reads Market Watch proposals aloud; speech to text runs locally with Whisper, so audio never leaves the device. Only the merchant's click on Sign set_price builds the transaction, and every voice call needs a session signed by the on-chain merchant authority. | [`tts.ts`](https://github.com/Dijo-404/axios/blob/main/web/lib/voice/tts.ts) · [`speak/route.ts`](https://github.com/Dijo-404/axios/blob/main/web/app/api/voice/speak/route.ts) · [`VoicePanel.tsx`](https://github.com/Dijo-404/axios/blob/main/web/components/voice/VoicePanel.tsx) |
| Solana Mobile Seeker | Listed as worth $500 per member | [x] Android app with Mobile Wallet Adapter, from the official `expo-web3js-minimal` template<br>[x] Signed APK v1.1.0: [download](https://github.com/Dijo-404/axios/releases/download/seeker-v1.2.0/axios-seeker-v1.2.0.apk)<br>[x] Tested on a moto g32 (Android 13) with Phantom: MWA connect and a confirmed devnet buy (29 Nov)<br>[x] Phone clip of the wallet flow ([1:05](https://youtu.be/ktNfiwRnIEk))<br>Bonus: [x] Seeker Genesis Token badge and SKR balance (`mobile/lib/seeker.ts`) | Met, plus the SGT/SKR bonus | Axios for Seeker is the buyer app for the price-drop guarantee: connect a phone wallet with Mobile Wallet Adapter, buy with a reserved rebate, scan the shop's Solana Pay QR, see your receipts and claim. MWA `signAndSendTransactions` signs the same `buy` and `claim` transactions the website builds, on devnet, and a local notification says when a price drop makes a rebate claimable. A role picker adds a merchant mode, and the wallet sheet checks for a Seeker Genesis Token and shows a Seeker badge and the SKR balance. The APK is signed with the app's own release key, which the site's `assetlinks.json` lists so wallets can verify the app. | [`features/axios.ts`](https://github.com/Dijo-404/axios/blob/main/mobile/features/axios.ts) · [`lib/api.ts`](https://github.com/Dijo-404/axios/blob/main/mobile/lib/api.ts) · [`mobile/README.md`](https://github.com/Dijo-404/axios/blob/main/mobile/README.md) |
| Byte | $500 | — | Not built, not entered: the track is for a separate agent-playable game | — | — |

The Dev3pack India local track (in `docs/AXIOS.md`) is not in the dashboard track list. Enter it only if it shows in the track picker.

## Video plan

One video of **2:00 max** covers both limits: Best App (under 3:00) and Pollar (2:00 max). Paste the same link into every track and into the README story line. The scenes and their order follow `docs/AXIOS.md` § Demo script; only the timing is shorter.

| Time | Screen | Show |
| --- | --- | --- |
| 0:00–0:10 | `/` (landing) | "You buy a camera kit for 20. Two days later it's 16. Axios pays you the 4, because it was locked when you paid." |
| 0:10–0:30 | `/shop`, Phantom, receipt | Buy at 20 with **Pay with Pollar** (Phantom signs the program's `buy`). The receipt shows reserved 4 and a deadline; Reserved on `/merchant` rises by 4 |
| 0:30–0:45 | `/merchant` | Cut to 16, then straight back to 20: "the dodge". Price history shows `#1` = 16 and `#2` = 20, both permanent |
| 0:45–1:05 | Blink, then `/claim/<receipt>` | Claim: buyer +4 tUSDC against `#1`. Click Claim again: the program returns `NotOpen`. "The program refuses the second payout, not our server." |
| 1:05–1:15 | `/merchant` | `expire` buyer 1's 60 s receipt: Reserved drops and the vault balance is unchanged |
| 1:15–1:45 | `/agent`, keeper terminal, Explorer | **Run now**: the LLM judges the rival listing at 15 the same item; the proposal costs 4 tUSDC across 1 open receipt. Approve signs `set_price 15`. Press Enter in the keeper terminal: Claim Keeper claims buyer 2's receipt, and Explorer shows signer = keeper, destination = buyer 2's account |
| 1:45–2:00 | README, Explorer | The What's-real table, the program id and one devnet signature. "Price protection a store can't quietly take back. The money was already in the contract." |

- Cut dead time (page loads, the scrape and the LLM wait) in the edit. Keep every on-chain result on screen.
- ElevenLabs and Agentic: if it fits, do the 0:30 cut with the voice console ("drop the price to 16", the card is spoken, then **Sign set_price**), and use **Read aloud** on the proposal at 1:15.
- Seeker: record a separate phone clip of the wallet flow (open Axios, Connect, Buy, approve in Phantom). Use it for the Seeker track only.
- If the Pollar buy fails in the take, buy with the site's Buy button; the dashboard numbers are the same. The Pollar track then has no purchase in the video.
- A Pollar test purchase on devnet before the take adds a receipt, which raises Reserved by 4 and shifts the expected numbers in the checklist.

## Pre-recording checklist

The take was recorded on 28 Nov ([demo](https://youtu.be/aB45yMEcIW4)). This checklist is kept for a retake.

From `docs/AXIOS.md` § Demo script and D9, D12, D13, D17. Every PricePoint on devnet is permanent, so rehearse on localnet only (`pnpm localnet`, `pnpm demo:prep --cluster localnet`, `pnpm demo:evidence --cluster localnet --links`).

- [ ] Devnet `/merchant`: the price history shows only `#0` · 20.00 and the vault holds 200.00. Read-only check on 28 Nov: CAMKIT-01 has one transaction (the listing) and the vault holds 200 tUSDC.
- [ ] Freeze CAMKIT-01 until the cut so the on-camera points are `#1` = 16 and `#2` = 20. No `set_price`, Approve or attest on it before recording. The Vercel cron is already paused (disabled 28 Nov 11:59 UTC, D12): re-enable it in Settings → Cron Jobs only after recording. Do not open `/mock/store?price=17` (D17), and keep `web/agent/watchlist.json` at its defaults.
- [ ] Keep the keeper paused until the agent scene (1:15): `pnpm --filter web keeper --paused` (or `KEEPER_PAUSED=1`), then press Enter in its terminal on camera. If it runs earlier, it claims buyer 2's receipt at the cut to 16 (0:30). Without the agent scene, keep it off for the whole take.
- [ ] Run `pnpm demo:prep --cluster devnet` 1–7 min before pressing record. It makes buyer 1's 60 s receipt (`set_terms(2000, 60, true)` → buy → `set_terms(2000, 600, true)`, D9) and buyer 2's receipt with Claim Keeper opted in. Buyer 2's keeper receipt must be bought at most 7 min before recording, because its 600 s window must still be open when the merchant approves the cut to 15 (about 1:35). The script refuses when buyer 2's receipt would expire in under ~8 min, and warns when `point_count ≠ 1`.
- [ ] Open three tabs: buyer (`/shop`, then `/receipts` or `/claim/<receipt>`; start on `/` for the opening shot), merchant `/merchant` (then `/agent`), and Solana Explorer on devnet.
- [ ] 0:45: claim with the on-site Claim button if the Blink preview fails (D14). Then click Claim again. It is sent with `skipPreflight: true`, so confirm the wallet's "may fail" warning (D13).
- [ ] 1:15: run Market Watch with **Run now** on `/agent` (the merchant wallet signs), not with the cron. Approve signs `set_price 15`.
- [ ] After the demo claim, do **not** re-run `pnpm run setup --cluster devnet`. It tops the vault back up to 200, which adds a new fund transaction that `--links` would then report, and the dashboard numbers stop matching the video.
- [ ] Expected dashboard numbers (vault, reserved, available, total paid): after prep 200 / 8 / 192 / 0; after the buy at 20: 200 / 12 / 188 / 0; after claim 4: 196 / 8 / 188 / 4; after expire: 196 / 4 / 192 / 4; after the keeper claim: 192 / 0 / 192 / 8.
- [ ] A retake adds points (`#1` ≠ 16) and needs a fresh `pnpm demo:prep`, because the old 60 s receipt has already expired. Narrate the real indices rather than listing a new SKU.
