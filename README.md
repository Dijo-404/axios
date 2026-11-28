# Axios

A price-drop guarantee enforced by a Solana program (Dev3pack Global Hackathon, devnet). Spec: [docs/AXIOS.md](docs/AXIOS.md). Work tracker: issue #1.

<!-- section:cutoff -->
**Submission cutoff: Sun 29 Nov 2026, 12:33 IST (07:03 UTC)** (Dev3pack dashboard countdown, read 28 Nov 14:15 IST).
<!-- /section:cutoff -->

<!-- section:story -->
## Price protection a store can't quietly take back. The money was already in the contract.

Axios is a price-drop guarantee enforced by a Solana program. If the store sells an item cheaper through its own checkout during the protection window, every earlier buyer can claim the difference from money the store locked at the moment of sale. The checkout price is the oracle, so the store cannot cut a price without creating the rebate obligation.

Demo numbers (tUSDC, 6 decimals): the buyer pays 20, a 20% cap reserves 4 in the merchant vault, the store cuts the price to 16, and the buyer claims 4. A second claim fails. A store that cuts to 16 and immediately restores 20 still owes 4.

Live app: https://axios-xi-seven.vercel.app · Demo video (2:00): TBD · Program id and addresses: see the Addresses section.
<!-- /section:story -->

<!-- section:built -->
## Built during the hackathon

Everything in this repo was built during the Dev3pack Global Hackathon (Nov 2026): the Anchor program, tests, Next.js app, Blink and Solana Pay routes, Market Watch and Claim Keeper agents, scripts and CI. The first commit is [`edf3466`](https://github.com/Dijo-404/axios/commit/edf3466) on 28 Nov 2026, and the full history is on `main`. Nothing here was carried over from an earlier project. The idea credit is below in [Credits](#credits).
<!-- /section:built -->

<!-- section:addresses -->
## Devnet deployment

| What | Address |
| --- | --- |
| Program | [`9kNqDvStLdsQFWhFXwky84U4Dz53ongKeXzB9P8jDeWT`](https://explorer.solana.com/address/9kNqDvStLdsQFWhFXwky84U4Dz53ongKeXzB9P8jDeWT?cluster=devnet) |
| tUSDC mint (6 decimals, no freeze authority) | [`8BQZGGg9xiP1kXkTjbGDACLwGm4cQcQB83GN9N5ueZyX`](https://explorer.solana.com/address/8BQZGGg9xiP1kXkTjbGDACLwGm4cQcQB83GN9N5ueZyX?cluster=devnet) |
| Merchant PDA | [`7wcJsgJrL5MaAmWHf9nTErg3gWwvhsUBU2eF43Km4RMo`](https://explorer.solana.com/address/7wcJsgJrL5MaAmWHf9nTErg3gWwvhsUBU2eF43Km4RMo?cluster=devnet) |
| Vault (200 tUSDC funded) | [`Gq9zF1Sb2KXxSuoqzuEVTZK2DPec5dAWkLgfLbv24kbw`](https://explorer.solana.com/address/Gq9zF1Sb2KXxSuoqzuEVTZK2DPec5dAWkLgfLbv24kbw?cluster=devnet) |
| Product CAMKIT-01 (20 tUSDC, 2000 bps, 600 s) | [`EPoNP1uz6uzpg6E4RWQmahrmyLetqe9M94VDNmivenHz`](https://explorer.solana.com/address/EPoNP1uz6uzpg6E4RWQmahrmyLetqe9M94VDNmivenHz?cluster=devnet) |
| Market Watch agent (policy 2000 bps / 60 s) | [`2zYze2nw8kP5FCqHJynhHFhnHcP8xpZjwxLRBzD33H89`](https://explorer.solana.com/address/2zYze2nw8kP5FCqHJynhHFhnHcP8xpZjwxLRBzD33H89?cluster=devnet) |
| Claim Keeper | [`CWbRLnhYMbn8dG6yWPgRXNFCX5HGuuKPBZx6Thr3P3Es`](https://explorer.solana.com/address/CWbRLnhYMbn8dG6yWPgRXNFCX5HGuuKPBZx6Thr3P3Es?cluster=devnet) |

Deploy tx: [`2ARUGgfY…`](https://explorer.solana.com/tx/2ARUGgfYUpLHPQsAV3B5cTjKWPRYLzKFNcugdA48z5Ff3HCe7d8DUsaz5MFsZsp95LcyAMPXGSsEwfHzhKUaKDn?cluster=devnet) · Fund vault tx: [`5UpK1P7F…`](https://explorer.solana.com/tx/5UpK1P7F4ZNw3NQRxdATVgoitTaCRvUvJBcbvUeggwqbxnJ4Ws3fTnRVmP1piZ2GDQ2FY6veEADJU5V9P4CmcVQD?cluster=devnet)

Live app: https://axios-xi-seven.vercel.app (Vercel, auto-deploys from `main`)
<!-- /section:addresses -->

<!-- section:interface -->
## Interface

A light editorial design: cream canvas, near-black type, mono numbers and bold colour cards for the key figures. `/` is the landing page (the problem, how it works, the agents, ways to pay, proof). **Launch app** opens `/connect`, which connects a wallet and sends the merchant authority to `/merchant` and every other wallet to `/shop`. The app pages are `/shop` (product, checkout, Solana Pay QR, Pay with Pollar), `/receipts`, `/claim/<receipt>` (also the Blink URL), `/merchant` (vault, prices, price history) and `/agent` (Market Watch runs and proposals). Animations are off under `prefers-reduced-motion`.
<!-- /section:interface -->

<!-- section:whats-real -->
## What's real

| Claim | Real in this build? | Evidence |
| --- | --- | --- |
| Merchant vault holds tUSDC on Solana devnet | Yes | Program id, vault address, fund tx |
| Checkout price, cap and window are set by the merchant, not the buyer | Yes | `buy` reads Product; tests 16–18 |
| Max rebate reserved at sale; underfunded checkouts rejected | Yes | Test 14; Reserved on the dashboard |
| Buyer receives `min(drop, cap)` from the vault | Yes | Claim tx; tests 1, 3, 4 |
| Cutting then restoring the price still pays | Yes | Test 5; demo cut-and-restore scene |
| Second claim fails | Yes | Test 2; demo retry log |
| Unclaimed reservations return after expiry | Yes | Tests 9–10; demo expire tx |
| Agent permissions are enforced on-chain (floor, cooldown, revocation) | Yes | AgentPolicy account; tests 21–23 |
| Market Watch uses an LLM to decide whether a listing is the same item | Yes | Localnet run with real `claude-haiku-5-5` calls: rival kit at 15 judged the same item (0.95), so it proposed the cut (4 tUSDC across 1 receipt); body-only judged not the same item (0.97), so it skipped; own-channel 16.50 attested as an Oracle point with an evidence hash. Live matcher tests in `web/agent/market-watch/match.test.ts`. The listings came from the mock pages (Firecrawl cannot reach localhost) |
| The LLM can move money or sign transactions | No | It has read-only tools; plain-code policy and the agent key sign; the program bounds the result |
| Claim Keeper claims for opted-in buyers, paying only the buyer | Yes | Tests 25–27. Localnet run of `pnpm --filter web keeper`: it claimed 4.00 tUSDC into the opted-in buyer's account within about 0.5 s of `set_price 15`, and it paid only the fee (it has no tUSDC account). It never touched the undelegated receipt or another merchant's receipt. The devnet claim tx from the agent scene is added after recording |
| Cheaper prices on the store's other channels detected trustlessly | No | The agent attests with an evidence hash; this build trusts the agent's same-item judgment within the floor |
| Official USDC or mainnet | No | Custom 6-decimal tUSDC on devnet |
| Solana Pay and Pollar checkout | Yes | Transaction request [`/api/pay/[product]`](web/app/api/pay/%5Bproduct%5D/route.ts) returns the same `buy` as the site (`buildBuy`, price read at request time); QR on `/shop`. Simulated on devnet; phone-wallet scan pending. "Pay with Pollar" on `/shop` ([`PollarCheckout.tsx`](web/components/buyer/PollarCheckout.tsx)) signs that same `buy` with the buyer's own wallet via Pollar Sign In With Solana + `signSolanaTransaction`, then sends it to devnet. Built, unit-tested, and the Pollar login modal renders against the Test-mode app; a real Phantom sign on devnet is pending |
<!-- /section:whats-real -->

<!-- section:trust -->
## Trust model

For every sale made through Axios, the program guarantees funding, payout math, the cap, single payment and expiry, and it uses the store's own checkout price as the source of truth. Cheaper prices on the store's other channels reach the program only through Market Watch attestations, which are limited on-chain by a floor, a cooldown and revocation. Even a fully compromised agent cannot pay out more than the merchant already reserved, or pay anyone but the buyer.

The program guarantees funding, the payout math, the cap, replay protection and expiry for every sale made through Axios's checkout. It cannot see cheaper sales the store makes elsewhere: those reach the program only through a Market Watch attestation, and the agent's same-item judgment is the remaining trust assumption.

Full threat model: [docs/AXIOS.md](docs/AXIOS.md#threat-model).
<!-- /section:trust -->

<!-- section:agents -->
## Agents and what each key may do

Two agents do real work, and the program limits what each one can do. **Market Watch** uses an LLM to decide whether a web listing is the same item. It then either records the store's own cheaper listing on another channel (a binding price record buyers can claim against) or proposes a price cut with its exact rebate cost. **Claim Keeper** claims rebates for buyers who opted in. Neither key can send money anywhere except the buyer's account, and the merchant or buyer can revoke either one.

| Key | Can | Cannot | Enforced by |
| --- | --- | --- | --- |
| Merchant authority | List, `set_price`, `set_terms`, fund, withdraw available, grant or update agents | Touch reserved funds | `withdraw_available` check |
| Market Watch agent | `attest_price` within its floor and cooldown | Change the checkout price, move tokens, attest below the floor, act after revocation | `AgentPolicy` account |
| Claim Keeper | `claim` on receipts that name it as delegate | Pay anyone except `receipt.buyer`'s ATA; claim receipts that don't name it | `claim` constraints |
| Buyer | `buy`, `claim`, `set_claim_delegate` | Choose price, cap or window | Product snapshot |
| Anyone | `expire`, `close_receipt` | Change any amount | State checks |

Worst case if the Market Watch key leaks: one attestation per cooldown period, never below `price × (1 − max_drop_bps)`, and total payouts never above `merchant.reserved`, which the merchant already prepaid. Worst case if the Claim Keeper key leaks: buyers get their own rebates early.

Only two arrows lead to a signature: the agent key signing `attest_price`, limited by AgentPolicy, and the merchant's wallet signing `set_price`. Competitor prices stop at a proposal.

How Market Watch maps to the Agentic track ideas:

- Agent with spending limits: the `AgentPolicy` account holds a price floor (`max_drop_bps`), a cooldown and revocation (`active`), and `attest_price` checks all three on-chain.
- Verifiable AI: each attestation stores the sha256 of the scraped evidence in the on-chain PricePoint (`evidence`). The evidence JSON is public at `evidence/<sha256>.json` in the Supabase bucket, so anyone can hash it and compare.
- Confirmation before signing: a competitor price only produces a proposal. The merchant approves it on `/agent` and signs `set_price` with their own wallet.

**Market Watch** (`web/agent/market-watch/`):

- Model: `claude-haiku-5-5`, called through the Anthropic Messages API with plain `fetch` and tool use (D22). The optional `LLM_MODEL` env var overrides it.
- The LLM gets three read-only tools (`get_product`, `get_price_history`, `get_exposure` in `tools.ts`) and no signing key. Plain code (`policy.ts`) chooses attest, propose or skip, and only the agent key signs `attest_price`.
- Scraping: Firecrawl v2 (`/v2/scrape`) when `FIRECRAWL_API_KEY` is set. Without a key, or when the site URL is localhost (Firecrawl cannot reach it), it reads the mock pages `/mock/store` and `/mock/rival`. The base URL is `SITE_URL`, then the Vercel production URL, then `http://localhost:3000`.
- Run log: Supabase table `agent_runs` plus the public Storage bucket `evidence` (`evidence/<sha256>.json`), schema in `supabase/migrations/0001_agent_runs.sql`. Without `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` the log is off and the run still works.
- Run it with `pnpm --filter web agent` (one tick in-process; `--remote <baseUrl>` POSTs to a deployed tick route), with **Run now** on `/agent` (`/api/agent/run-now`, which needs a message signed by the merchant authority wallet), or with the daily Vercel cron (`GET /api/agent/tick` at 12:00 UTC on the Hobby plan). The tick route needs `Authorization: Bearer $CRON_SECRET` and returns 401 without it.

**Claim Keeper** (`web/agent/claim-keeper/`): a deterministic keeper, not an LLM.

- Run it as a local long-running process: `pnpm --filter web keeper`, with `--paused` or `KEEPER_PAUSED=1` to log without sending (Enter resumes). Vercel cannot hold its websocket.
- It listens for `PriceSet` and `PriceAttested` logs, sweeps every 60 s, and runs a final sweep before each deadline plus grace.
- It claims only receipts that name it as `claim_delegate` and belong to the merchant in `NEXT_PUBLIC_MERCHANT`. The program pays only the buyer's token account, and the keeper key pays only fees.

The program-side limits (AgentPolicy, the claim delegate, tests 21–27) are part of the core build. Whether the off-chain agents shipped is shown in What's real.
<!-- /section:agents -->

<!-- section:pollar -->
## Pay with Pollar

**The idea.** Axios is a price-drop guarantee: the merchant reserves a rebate on-chain at checkout, and if the price drops inside the window, the buyer claims the difference. Pollar is one of the ways to check out and start that guarantee.

**User flow.**

1. On the shop page (`/shop`), the buyer clicks **Pay with Pollar**.
2. Pollar's login modal opens. The buyer picks **Solana Wallet → Phantom** (Sign In With Solana).
3. The app requests the `buy` transaction for that wallet and shows the price and the maximum rebate.
4. Pollar's `signSolanaTransaction` passes the transaction to Phantom, and the buyer approves it.
5. The app sends it to devnet. The program creates the Receipt and reserves the rebate. The buyer gets the transaction link and sees the receipt on `/receipts`, where they can claim if the price drops.

**How Pollar is integrated.**

- Pollar SDK path: `@pollar/react`, `@pollar/core` and `@pollar/solana-wallet-standard-adapter` 0.12.0. A `PollarProvider` wraps only the checkout ([`PollarCheckout.tsx`](web/components/buyer/PollarCheckout.tsx)). It is configured from the Pollar dashboard (Test mode, Solana devnet, tUSDC added as a custom token) through `NEXT_PUBLIC_POLLAR_PUBLISHABLE_KEY`.
- Login uses Pollar's Sign In With Solana through the Wallet Standard adapter. Payment uses `signSolanaTransaction`, which signs the program's `buy` instruction. The transaction comes from the same builder as the site checkout and the Solana Pay QR ([`/api/pay/[product]`](web/app/api/pay/%5Bproduct%5D/route.ts)). The glue is [`pollarBuy.ts`](web/components/buyer/pollarBuy.ts), with a unit test.
- Why not `sendPayment`: a plain token transfer would pay the merchant without creating a Receipt, so the buyer would get no price protection. Only `buy` reserves the rebate.
- Email and Google logins get a Pollar-managed wallet, which cannot sign a custom program instruction on Solana. The checkout asks those users to sign in with their own wallet.

Status: built and unit-tested, and the Pollar login modal loads against the Test-mode app. A real Phantom purchase on devnet is still pending (see What's real).
<!-- /section:pollar -->

<!-- section:tests -->
## Tests

Run on `main` @ `9fdd90f` (2026-11-28 11:52 UTC), fresh checkout. Every suite passes with 0 skipped: 63 program tests and 142 web tests.

| Suite | Tests | File | Result |
| --- | --- | --- | --- |
| Program unit (math, sizes, offsets) | — | `programs/axios/src` (unit tests) | pass (17/17) |
| Harness smoke | — | `programs/axios/tests/smoke.rs` | pass (11/11) |
| Claim and payout | 1–5 + 3 extra | `programs/axios/tests/claim.rs` | pass (8/8) |
| Windows and expiry | 6–10 + 2 extra | `programs/axios/tests/windows.rs` | pass (7/7) |
| Guards | 11–19 + 2 extra | `programs/axios/tests/guards.rs` | pass (11/11) |
| Agents and delegate | 21–27 + cross-merchant | `programs/axios/tests/agents.rs` | pass (8/8) |
| Property | 20 | `programs/axios/tests/property.rs` | pass (1/1) |
| Web vitest (11 files, live LLM and localnet e2e included) | — | `web/**/*.test.ts` | pass (142/142) |

```bash
anchor build
pnpm idl:check                          # exit 0, no IDL diff
AXIOS_NO_SKIP=1 cargo test -p axios     # a harness skip fails the test
AXIOS_NO_SKIP=1 pnpm test               # = anchor test: build, then cargo test
AXIOS_E2E=1 LLM_API_KEY=... pnpm --filter web test   # needs a fresh `pnpm localnet`; without the two env vars, 4 tests skip
```

The `localnet e2e` group reads `web/.env.local`, so that file must point at localnet. Without Supabase keys, it logs nothing. The `match (live)` group makes 3 real LLM calls.

```text
     Running unittests src/lib.rs
test result: ok. 17 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s
     Running tests/agents.rs
test result: ok. 8 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 1.31s
     Running tests/claim.rs
test result: ok. 8 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.55s
     Running tests/guards.rs
test result: ok. 11 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.60s
     Running tests/property.rs
test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 2.29s
     Running tests/smoke.rs
test result: ok. 11 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.42s
     Running tests/windows.rs
test result: ok. 7 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.69s
   Doc-tests axios
test result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s
 Test Files  11 passed (11)
      Tests  142 passed (142)
```
<!-- /section:tests -->

<!-- section:dev -->
## Development

Toolchain: the versions in `Anchor.toml [toolchain]` and `rust-toolchain.toml` (see Toolchain below). Select Anchor with `avm use 1.2.2`. Node 26 and pnpm 12.23.0 (`corepack enable`) for the scripts and the web app.

### Program

```bash
pnpm install
anchor build                               # writes target/deploy/axios.so
pnpm test                                  # = anchor test: builds, then runs cargo test
cargo test -p axios --test claim           # one test file (programs/axios/tests/claim.rs)
cargo test -p axios --test claim test_02_  # one test (substring filter)
cargo test -p axios -- --nocapture         # show SKIPPED lines
AXIOS_NO_SKIP=1 cargo test -p axios        # turn skips into failures
```

Program tests are Rust, in `programs/axios/tests/*.rs`, on the in-process LiteSVM harness in `programs/axios/tests/common/mod.rs`. No validator is needed.

- The tests `include_bytes!` `target/deploy/axios.so` at compile time. Run `anchor build` first, and again after every program change, or the tests run the old `.so`. `pnpm test` does both.
- `skip_if_unimplemented` skips a test while a handler it calls is still `todo!()`. It skips only on `not yet implemented`; a wrong account or any other error fails the test. A skip reports `ok`, which is not a pass. Only `AXIOS_NO_SKIP=1` proves there are no skips.
- Call `scenario()` inside the `skip_if_unimplemented` closure, because setting it up already calls handlers.
- The LiteSVM clock starts at `T0` (`1_800_000_000`) and moves only with `set_clock` / `warp`.
- Test names are `test_NN_<slug>` (two-digit `NN`, so the filter `test_02_` cannot match tests 20–27) or `extra_<slug>`.

### Web app (`web/`)

The app reads its addresses from `web/.env.local` (gitignored, never committed). Start from the template:

```bash
pnpm install
cp .env.example web/.env.local
```

**Against the live devnet deployment**, fill in the public values from the Devnet deployment table:

```bash
NEXT_PUBLIC_RPC_URL=https://api.devnet.solana.com
NEXT_PUBLIC_PROGRAM_ID=9kNqDvStLdsQFWhFXwky84U4Dz53ongKeXzB9P8jDeWT
NEXT_PUBLIC_MINT=8BQZGGg9xiP1kXkTjbGDACLwGm4cQcQB83GN9N5ueZyX
# the Merchant PDA, not the merchant wallet
NEXT_PUBLIC_MERCHANT=7wcJsgJrL5MaAmWHf9nTErg3gWwvhsUBU2eF43Km4RMo
NEXT_PUBLIC_PRODUCT=EPoNP1uz6uzpg6E4RWQmahrmyLetqe9M94VDNmivenHz
NEXT_PUBLIC_KEEPER_PUBKEY=CWbRLnhYMbn8dG6yWPgRXNFCX5HGuuKPBZx6Thr3P3Es
```

Every page loads with these, but buying needs devnet tUSDC, which only the mint authority in the owner's `.keys/` can mint. For a full run, use localnet.

**On localnet** (everything local, no devnet transactions):

```bash
pnpm localnet               # anchor build, solana-test-validator with the program, then `pnpm run setup --cluster localnet`
pnpm --filter web dev       # second terminal: http://localhost:3000
```

`pnpm run setup --cluster localnet|devnet` (`scripts/devnet-setup.ts`) is idempotent. It creates or reuses keys in `.keys/` (gitignored), mints tUSDC (1,000 to each of `buyer1` and `buyer2`), lists CAMKIT-01, funds the vault, grants the Market Watch agent, and merges the addresses and agent keypairs into `web/.env.local`. `.keys/merchant.json` is the merchant authority that `/connect` sends to `/merchant`. Use `pnpm run setup`, not `pnpm setup` (a pnpm built-in). The devnet run is for the owner's keys only: it never airdrops (fund `.keys/deployer.json` by hand), and the program id is fixed.

Other commands: `pnpm --filter web test` (vitest), `pnpm --filter web lint`, `pnpm --filter web build`, `pnpm --filter web agent` (one Market Watch tick) and `pnpm --filter web keeper` (Claim Keeper). After a program change, run `pnpm sync-idl` to copy the IDL into `web/lib/idl`.

Optional server-only variables (in `web/.env.local` locally, in the Vercel project settings in production):

| Variable | Used for | Without it |
| --- | --- | --- |
| `LLM_API_KEY` | Market Watch's same-item judgment (Anthropic Messages API) | Market Watch cannot judge listings |
| `FIRECRAWL_API_KEY` | Live scraping of the watch list | It reads the mock pages `/mock/store` and `/mock/rival` |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Run log and evidence bucket. Apply `supabase/migrations/0001_agent_runs.sql` once (for example in the Supabase SQL editor) | No log; the run still works |
| `MARKET_WATCH_KEYPAIR`, `CLAIM_KEEPER_KEYPAIR` | Agent signing keys, base58 (setup writes them) | Market Watch cannot attest; the keeper does not start |
| `CRON_SECRET` | Bearer token for `GET /api/agent/tick` | The tick route returns 401 |
| `NEXT_PUBLIC_POLLAR_PUBLISHABLE_KEY` | Pay with Pollar (Test-mode key from dashboard.pollar.xyz) | The Pollar checkout is hidden |
| `LLM_MODEL`, `SITE_URL` | Override the model and the base URL of the watch-list pages | `claude-haiku-5-5`; the Vercel production URL, then `http://localhost:3000` |

Deploy: Vercel builds `web/` and auto-deploys from `main`. `web/vercel.json` holds the daily cron for `/api/agent/tick`.
<!-- /section:dev -->

<!-- section:versions -->
## Toolchain (pinned; do not upgrade)

| Tool | Version | Pinned in |
| --- | --- | --- |
| Anchor CLI | 1.2.2 (`avm install 1.2.2 --from-source`) | `Anchor.toml [toolchain] anchor_version` |
| Solana CLI (Agave) | 4.1.2 | `Anchor.toml [toolchain] solana_version` |
| platform-tools | v1.57 | resolved by Anchor 1.2.2 |
| Rust (workspace MSRV) | 1.89.0 | `rust-toolchain.toml` |
| Node.js | 26.x (built with v26.13.1) | `package.json engines` |
| pnpm | 12.23.0 | `package.json packageManager` |
| `@anchor-lang/core` (Anchor TS client; replaces `@coral-xyz/anchor` in Anchor 1.x) | 1.2.2 | root + `web/package.json` |
| `@solana/web3.js` | 1.99.0 | root + `web/package.json` |
| `litesvm` (Rust crate, program tests) | 0.15.0 | `programs/axios/Cargo.toml` |
| Next.js | 16.4.6 | `web/package.json` |

Program id (localnet + devnet): `9kNqDvStLdsQFWhFXwky84U4Dz53ongKeXzB9P8jDeWT`. Never run `anchor keys sync`.
<!-- /section:versions -->

<!-- section:credits -->
## Credits

Credit [RIP (Remorse Insurance Protocol)](https://ethglobal.com/showcase/rip-66ufz): buyer-paid insurance with ZK proofs on Ethereum. Axios is a merchant-funded, reserved rebate on Solana.
<!-- /section:credits -->
