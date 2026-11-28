# Axios — submission packet

Draft for the Dev3pack Global Hackathon form (hard rule 12, issue #36). Cutoff: **Sun 29 Nov 2026, 12:33 IST (07:03 UTC)**.

- Repo: https://github.com/Dijo-404/axios (branch `main`)
- Live: https://axios-xi-seven.vercel.app
- Video: TBD (under 3:00, strict: longer videos are disqualified from prizes)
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
| fund | [`5UpK1P7F…`](https://explorer.solana.com/tx/5UpK1P7F4ZNw3NQRxdATVgoitTaCRvUvJBcbvUeggwqbxnJ4Ws3fTnRVmP1piZ2GDQ2FY6veEADJU5V9P4CmcVQD?cluster=devnet) |
| buy | TBD after recording |
| set_price 16 | TBD after recording |
| set_price 20 | TBD after recording |
| claim 4 | TBD after recording |
| failed second claim (`NotOpen`) | TBD after recording |
| expire | TBD after recording |

Fill the TBD rows after the recording:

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

## Hours used

Not tracked precisely. The plan budgets 13.75 h to the cut line (end of M6) and 16 h in total with M7–M8. Owner: enter the real figure.

## Tracks to enter

Multi-track entry is allowed: "you can opt into those that your project actually uses" (#4 rules check on #1). Each track's Qualification Requirements are visible only on the logged-in dashboard. The owner reads them before entering (#4).

| Track | Enter? | Integration to describe | Snippet / link |
| --- | --- | --- | --- |
| Best App Overall on Solana | Yes | The program, the demo and the What's-real table | `programs/axios/src/lib.rs` |
| Dev3pack India — Local Track | Yes, if it shows in the dashboard track picker | Same submission | — |
| Best Agentic App on Solana | Only with the agent scene (1:35–2:15) in the video | Market Watch (`claude-haiku-5-5`, `attest_price` bounded by AgentPolicy) and Claim Keeper (deterministic, pays only the buyer) | `web/agent/market-watch/run.ts`, `web/agent/claim-keeper/index.ts` |
| Firecrawl | Only with the agent scene, and only if live Firecrawl served the recorded run (not the mock pages) | Firecrawl v2 scrape of the watch list | `web/agent/market-watch/scrape.ts` |
| Supabase | Only with the agent scene | `agent_runs` run log and the public `evidence` bucket; no money state | `supabase/migrations/0001_agent_runs.sql`, `web/agent/log.ts` |
| Best DeFi App on Solana | Only if multi-track entry holds and its requirements fit (owner verifies on #4) | Reserved on-chain rebate vault | `programs/axios/src/lib.rs` |
| Pollar (Payments) | Only if the owner confirms on the dashboard that its requirements accept this flow (#47) | "Pay with Pollar": the buyer signs in with Phantom through Pollar Sign In With Solana, and `signSolanaTransaction` signs the Axios `buy` from the Solana Pay route; the app sends it to devnet | `web/components/buyer/PollarCheckout.tsx` |

## Pre-recording checklist

From `docs/AXIOS.md` § Demo script and D9, D12, D13, D17. Every PricePoint on devnet is permanent, so rehearse on localnet only (`pnpm localnet`, `pnpm demo:prep --cluster localnet`, `pnpm demo:evidence --cluster localnet --links`).

- [ ] Devnet `/merchant`: the price history shows only `#0` · 20.00 and the vault holds 200.00. Read-only check on 28 Nov: CAMKIT-01 has one transaction (the listing) and the vault holds 200 tUSDC.
- [ ] Freeze CAMKIT-01 until the cut so the on-camera points are `#1` = 16 and `#2` = 20. No `set_price`, Approve or attest on it before recording. The Vercel cron is already paused (disabled 28 Nov 11:59 UTC, D12): re-enable it in Settings → Cron Jobs only after recording. Do not open `/mock/store?price=17` (D17), and keep `web/agent/watchlist.json` at its defaults.
- [ ] Keep the keeper paused until 1:35: `pnpm --filter web keeper --paused` (or `KEEPER_PAUSED=1`), then press Enter in its terminal on camera. If it runs earlier, it claims buyer 2's receipt at the 0:35 cut. Without the agent scene, keep it off for the whole take.
- [ ] Run `pnpm demo:prep --cluster devnet` 1–7 min before pressing record. It makes buyer 1's 60 s receipt (`set_terms(2000, 60, true)` → buy → `set_terms(2000, 600, true)`, D9) and buyer 2's receipt with Claim Keeper opted in. Buyer 2's keeper receipt must be bought at most 7 min before recording, because its 600 s window must still be open when the merchant approves the cut to 15 (about 2:00). The script refuses when buyer 2's receipt would expire in under ~8 min, and warns when `point_count ≠ 1`.
- [ ] Open three tabs: buyer (`/`, then `/receipts` or `/claim/<receipt>`), merchant `/merchant`, and Solana Explorer on devnet.
- [ ] 0:55: claim with the on-site Claim button if the Blink preview fails (D14). Then click Claim again. It is sent with `skipPreflight: true`, so confirm the wallet's "may fail" warning (D13).
- [ ] 1:35: run Market Watch with **Run now** on `/agent` (the merchant wallet signs), not with the cron. Approve signs `set_price 15`.
- [ ] After the demo claim, do **not** re-run `pnpm run setup --cluster devnet`. It tops the vault back up to 200, which adds a new fund transaction that `--links` would then report, and the dashboard numbers stop matching the video.
- [ ] Expected dashboard numbers (vault, reserved, available, total paid): after prep 200 / 8 / 192 / 0; after the buy at 20: 200 / 12 / 188 / 0; after claim 4: 196 / 8 / 188 / 4; after expire: 196 / 4 / 192 / 4; after the keeper claim: 192 / 0 / 192 / 8.
- [ ] A retake adds points (`#1` ≠ 16) and needs a fresh `pnpm demo:prep`, because the old 60 s receipt has already expired. Narrate the real indices rather than listing a new SKU.
