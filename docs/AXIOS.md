# Axios — Technical Spec

28 Nov 2026 · Dev3pack Global Hackathon (Solana, devnet) · save as `docs/AXIOS.md`

**Errata applied (D1–D32).** The spec errata decisions in [#3](https://github.com/Dijo-404/axios/issues/3) are patched in place below. Where this text and #3 disagree, #3 wins.

## Pitch and what changed from v1

Axios is a price-drop guarantee enforced by a Solana program. If the store sells an item cheaper through its own checkout during the protection window, every earlier buyer can claim the difference from money the store locked at the moment of sale. The checkout price is the oracle, so the store cannot cut a price without creating the rebate obligation.

Demo numbers (tUSDC, 6 decimals): the buyer pays 20, a 20% cap reserves 4 in the merchant vault, the store cuts the price to 16, and the buyer claims 4. A second claim fails. A store that cuts to 16 and immediately restores 20 still owes 4.

| Design point | v1 spec | v2 (this doc) |
| --- | --- | --- |
| Who sets price, cap, deadline | Buyer, as instruction arguments | Merchant, in a `Product` account the program reads |
| Price source | Merchant signs an update per receipt | Every checkout price change appends an immutable `PricePoint` |
| Cut, then restore the price | Dodges the rebate | Buyer claims against any point after purchase |
| Claims | One-shot | Incremental up to the cap; Claim Keeper can claim for opted-in buyers |
| Drops on other channels | Not covered | Market Watch agent attests the store's own listings, limited by an on-chain AgentPolicy |
| Receipt address | Client-chosen id per merchant | Seeds include buyer and nonce; a collision only hurts the caller |
| Receipt rent | Never returned | `close_receipt` refunds the buyer |

## Tracks targeted

Axios is built for Best App Overall on Solana, with the agent layer added to compete for Best Agentic as well. It should also qualify for the India local track. Prize amounts below are from the dashboard's Tracks & Prizes page (28 Nov 2026). Before submitting, open each track's "Qualification Requirements" section and check whether one project can enter several tracks.

| Track | Prize | How Axios competes | Priority |
| --- | --- | --- | --- |
| Best App Overall on Solana | 2,500 / 1,500 / 1,000 USDC | The core program, demo and What's-real table | Must |
| Dev3pack India — Local Track (top 1) | 500 USDC | Same submission from an India team | Must (check rules) |
| Best Agentic App on Solana | 250 USDC | Market Watch (LLM) and Claim Keeper, each limited by on-chain rules (the program checks its own price records, and an agent can propose but never move funds) | Should (M7–M8) |
| Firecrawl | Listed as worth $1,197 per team member | Market Watch scrapes listings with Firecrawl | Should, with M7 |
| Supabase | Listed as worth $100 per team member | Agent run log and evidence snapshots only; money state stays on-chain | Should, with M7 |
| Pollar (Payments) | $500 | Only if a Pollar checkout is added after M8; requirements unverified | Stretch |
| Best DeFi App on Solana | 250 USDC | Arguable fit (merchant liquidity, rebates); enter only if multiple tracks are allowed | Optional |
| ElevenLabs | Listed as worth $897 per team member | Optional spoken payout notice from Claim Keeper | Skip unless time |
| Byte (Gaming), Solana Mobile | $500 / listed as worth $500 per team member | No fit | Skip |

## Architecture

```mermaid
flowchart TB
  subgraph Signers
    AG[Agent keys]
    MW[Merchant wallet]
    BW[Buyer wallet]
  end
  subgraph PA [Program accounts]
    P["Product<br/>price · cap · window"]
    PP["PricePoints (immutable)<br/>0: 20 listing · 1: 16 · 2: 20"]
    M["Merchant PDA<br/>reserved · total_paid · claim_grace_secs"]
    V["Vault (tUSDC)<br/>owned by Merchant PDA · balance ≥ reserved"]
    R["Receipt<br/>price_paid · max_rebate · paid · reserved<br/>first_point · deadline_ts · claim_delegate<br/>Open → Settled or Expired"]
    POL["AgentPolicy<br/>max_drop_bps · cooldown · active"]
  end
  BA[Buyer tUSDC ATA]
  AG -- "attest_price (checked by AgentPolicy)" --> PP
  POL -.-> AG
  MW -- "list_product · set_price · set_terms" --> P
  MW -- "grant_agent · update_agent" --> POL
  MW -- "initialize_merchant · fund_vault · withdraw_available" --> M
  P --- PP
  M --- V
  BW -- "buy · claim · set_claim_delegate" --> R
  R -. "claim reads 1 point, index ≥ first_point" .-> PP
  V == "payout (claim only)" ==> BA
```

A sale goes from the buyer to the merchant's proceeds account, never into the vault. `buy` adds the cap to `merchant.reserved`, and `claim` or `expire` subtracts what the receipt releases.

## Account layouts

Six account kinds. All are Anchor accounts with `#[derive(InitSpace)]`, Borsh-packed with no padding, an 8-byte discriminator at offset 0, and little-endian integers. The offsets below are the `memcmp` offsets the client uses. "merchant" in seeds, fields and `NEXT_PUBLIC_MERCHANT` always means the Merchant PDA, not the authority wallet.

**Merchant**: seeds `["merchant", authority]`, 162 bytes. Agent permissions moved to AgentPolicy, so there is no oracle field.

| Offset | Field | Type | Notes |
| --- | --- | --- | --- |
| 0 | discriminator | [u8; 8] | `sha256("account:Merchant")[..8]` |
| 8 | authority | Pubkey | Merchant wallet |
| 40 | mint | Pubkey | tUSDC mint; every token account is checked against it |
| 72 | vault | Pubkey | Vault PDA token account |
| 104 | proceeds | Pubkey | Merchant's own tUSDC ATA; sales land here, not in the vault |
| 136 | reserved | u64 | Sum of `reserved` over Open receipts |
| 144 | total_paid | u64 | Lifetime rebates paid |
| 152 | claim_grace_secs | i64 | Claim period after the window ends; demo 30 |
| 160 | bump | u8 |  |
| 161 | vault_bump | u8 |  |

**Vault**: an SPL token account at PDA `["vault", merchant]`, with `token::mint = merchant.mint` and `token::authority = merchant` (the Merchant PDA signs outflows with seeds `["merchant", authority, bump]`). Standard 165-byte token account. No instruction closes it.

**Product**: seeds `["product", merchant, sku]`, 84 bytes.

| Offset | Field | Type | Notes |
| --- | --- | --- | --- |
| 8 | merchant | Pubkey |  |
| 40 | sku | [u8; 16] | `CAMKIT-01`, zero-padded |
| 56 | price | u64 | Checkout price in base units; the program charges this |
| 64 | cap_bps | u16 | Max rebate as basis points of price; 2000 = 20% |
| 66 | window_secs | i64 | Protection window from purchase |
| 74 | point_count | u64 | Next `PricePoint` index |
| 82 | active | bool | Buys rejected when false |
| 83 | bump | u8 |  |

**PricePoint**: seeds `["point", product, index.to_le_bytes()]`, 130 bytes. Created once and never written again.

| Offset | Field | Type | Notes |
| --- | --- | --- | --- |
| 8 | product | Pubkey |  |
| 40 | index | u64 | 0 = listing price |
| 48 | price | u64 |  |
| 56 | ts | i64 | `Clock::unix_timestamp` at creation |
| 64 | source | `PriceSource` (fieldless enum, 1 byte) | 0 = Store (checkout price), 1 = Oracle (observed elsewhere) |
| 65 | signer | Pubkey | Authority or oracle that created it |
| 97 | evidence | [u8; 32] | SHA-256 of the agent's snapshot; zero for Store points |
| 129 | bump | u8 |  |

**Receipt**: seeds `["receipt", product, buyer, nonce.to_le_bytes()]`, 202 bytes.

| Offset | Field | Type | Notes |
| --- | --- | --- | --- |
| 8 | merchant | Pubkey |  |
| 40 | product | Pubkey | `memcmp` here to find receipts hit by a price change |
| 72 | buyer | Pubkey | `memcmp` here to list a wallet's receipts |
| 104 | nonce | u64 | Client-random |
| 112 | price_paid | u64 | Copied from `product.price` |
| 120 | max_rebate | u64 | Snapshot of the cap at purchase |
| 128 | paid | u64 | Paid out so far |
| 136 | reserved | u64 | `max_rebate - paid` while Open |
| 144 | first_point | u64 | `product.point_count` at purchase; older points are ineligible |
| 152 | purchase_ts | i64 |  |
| 160 | deadline_ts | i64 | `purchase_ts + window_secs` |
| 168 | status | `ReceiptStatus` (fieldless enum, 1 byte) | 0 Open, 1 Settled, 2 Expired |
| 169 | bump | u8 |  |
| 170 | claim_delegate | Pubkey | May sign `claim`; payout still goes only to the buyer. `Pubkey::default()` = none. A `Pubkey`, not an `Option`: an `Option` would make the account 203 bytes and break the offset-170 `memcmp`. Claim Keeper filters on this offset |

**AgentPolicy**: seeds `["agent", merchant, agent]`, 100 bytes. One per agent key. The merchant creates and updates it.

| Offset | Field | Type | Notes |
| --- | --- | --- | --- |
| 8 | merchant | Pubkey |  |
| 40 | agent | Pubkey | The Market Watch signing key |
| 72 | max_drop_bps | u16 | An attested price must be ≥ `price × (10000 − max_drop_bps) / 10000`; ≤ 5000 |
| 74 | cooldown_secs | i64 | Minimum gap between this agent's attestations |
| 82 | last_attest_ts | i64 |  |
| 90 | attest_count | u64 | Shown on the dashboard |
| 98 | active | bool | false = revoked |
| 99 | bump | u8 |  |

**Rent** (rent-exempt minimum = (128 + size) × 6,960 lamports):

| Account | Size (bytes) | Rent (SOL) | Paid by | Reclaimed |
| --- | --- | --- | --- | --- |
| Receipt | 202 | 0.00230 | Buyer | Yes, `close_receipt` |
| Vault (token account) | 165 | 0.00204 | Merchant | No |
| Merchant | 162 | 0.00202 | Merchant | No |
| PricePoint | 130 | 0.00180 | Signer of the price change | No (audit trail) |
| AgentPolicy | 100 | 0.00159 | Merchant | No |
| Product | 84 | 0.00148 | Merchant | No |

**Token rules.** Classic SPL Token program only, not Token-2022, so transfer fees and transfer hooks cannot change amounts. The tUSDC mint has 6 decimals and no freeze authority. Its mint authority is a script keypair kept in gitignored `.keys/`.

## Instructions

Fourteen instructions. Only two move tokens out of the vault: `claim`, which pays the receipt's buyer, and `withdraw_available`, which pays out only the unreserved balance. Every token CPI goes through `anchor_spl::token::transfer` (checked against the classic Token program id). Every arithmetic step uses `checked_*` and fails with `MathOverflow`.

**Merchant setup**

1. `initialize_merchant(claim_grace_secs: i64)`: signer `authority`. Inits Merchant and Vault and records `proceeds` (the authority's ATA, created if missing). Requires 0 ≤ grace ≤ 30 days.
2. `fund_vault(amount: u64)`: any signer. Transfers from the funder's ATA to the vault. Requires `amount > 0`. Leaves `reserved` unchanged.
3. `withdraw_available(amount: u64)`: signer `authority`. Requires `amount ≤ vault.amount − merchant.reserved`. The Merchant PDA signs the transfer to `proceeds`. After the CPI, `vault.reload()` and assert `vault.amount ≥ merchant.reserved` (`ExceedsAvailable` if it fails). `amount = 0` is allowed as a no-op.
4. `grant_agent(agent: Pubkey, max_drop_bps: u16, cooldown_secs: i64)`: signer `authority`. Inits AgentPolicy `["agent", merchant, agent]` with `active = true`. Requires `max_drop_bps ≤ 5000` and `cooldown_secs ≥ 0`. Emits `AgentGranted`.
5. `update_agent(max_drop_bps: u16, cooldown_secs: i64, active: bool)`: signer `authority`. Same bounds. `active = false` revokes the agent immediately. Emits `AgentUpdated`.

**Catalog and price**

6. `list_product(sku: [u8;16], price: u64, cap_bps: u16, window_secs: i64)`: signer `authority`. Inits Product and PricePoint #0 (source Store) and sets `point_count = 1`. Requires `price > 0`, `1 ≤ cap_bps ≤ 5000`, and `60 ≤ window_secs ≤ 90 days`. The 60-second minimum exists for the demo.
7. `set_price(new_price: u64)`: signer `authority`. Requires `new_price > 0` and `new_price != product.price`. Inits PricePoint #`point_count` (source Store, `ts = now`), sets `product.price`, then `point_count += 1`. Emits `PriceSet`.
8. `set_terms(cap_bps: u16, window_secs: i64, active: bool)`: signer `authority`. Same bounds as `list_product`. Affects future receipts only, because each receipt snapshots its terms.
9. `attest_price(observed: u64, evidence: [u8;32])`: signer `agent`. Product is `mut`. Requires the AgentPolicy derived from seeds `["agent", product.merchant, signer]` with `has_one = merchant` to exist and be active, so merchant A's agent cannot attest on merchant B's product. Requires `observed < product.price`, `observed ≥ product.price × (10000 − max_drop_bps) / 10000` (u128, rounded down), and `now ≥ last_attest_ts + cooldown_secs`. Inits PricePoint #`point_count` (source Oracle, `signer = agent`, `evidence`), then sets `point_count += 1`, `last_attest_ts = now` and `attest_count += 1`. Does **not** change `product.price`. Emits `PriceAttested`.

**Buyer lifecycle**

10. `buy(nonce: u64, expected_price: u64, claim_delegate: Option<Pubkey>)`: signer `buyer`. Inits Receipt.
    - Requires `product.active` and `expected_price == product.price`. The second check is a slippage guard so the merchant cannot raise the price between quote and signature.
    - Computes `max_rebate = price × cap_bps / 10000` (u128 floor) and requires it to be > 0.
    - Requires `vault.amount − merchant.reserved ≥ max_rebate`, otherwise `InsufficientAvailable`.
    - Transfers `price` from the buyer's ATA to `merchant.proceeds`, then `merchant.reserved += max_rebate`.
    - Writes `price_paid`, `max_rebate`, `paid = 0`, `reserved = max_rebate`, `first_point = product.point_count`, `purchase_ts = now`, `deadline_ts = now + window_secs`, `status = Open`, and `claim_delegate` (`None` → `Pubkey::default()`). Emits `ReceiptIssued`.
11. `set_claim_delegate(delegate: Option<Pubkey>)`: signer `buyer`. Requires the receipt to be Open. `None` removes the delegate. Emits `DelegateSet`.
12. `claim()`: the signer must be `receipt.buyer`, or `receipt.claim_delegate` when it is set; otherwise `Unauthorized`. Receipt seeds are never derived from the signer, because that would break the delegate path. Accounts: Receipt, Product, Merchant, Vault, `buyer_ata`, and one PricePoint. `buyer_ata` is constrained to `associated_token::mint = merchant.mint, associated_token::authority = receipt.buyer`, so a delegate cannot redirect the payout. The point is re-derived from seeds `["point", receipt.product, point.index]`, so a point from another product fails the seeds check. The eligibility rules and payout math are in the next section. Transfers `payout` from the vault to `buyer_ata` (after the CPI, `vault.reload()` and assert `vault.amount ≥ merchant.reserved`, else `InsufficientAvailable`), then sets `paid += payout`, `receipt.reserved −= payout`, `merchant.reserved −= payout`, `merchant.total_paid += payout`. Sets status Settled when `paid == max_rebate`. Emits `RebateClaimed` with the signer, so the dashboard shows who claimed.
13. `expire()`: any signer (a permissionless crank). Requires `status == Open` and `now ≥ deadline_ts + claim_grace_secs`. Sets `merchant.reserved −= receipt.reserved`, `receipt.reserved = 0`, `status = Expired`. Moves no tokens. Emits `ReceiptExpired`.
14. `close_receipt()`: any signer. Requires `status != Open`. Anchor `close = buyer` sends the rent back to the buyer.

**Errors:** `Unauthorized`, `AgentInactive`, `AttestBelowFloor`, `AttestCooldown`, `InvalidTerms`, `InvalidPrice`, `PriceChanged`, `ProductInactive`, `InsufficientAvailable`, `NotOpen`, `PointBeforePurchase`, `DropOutsideWindow`, `ClaimWindowClosed`, `NoPriceDrop`, `NothingToClaim`, `NotExpiredYet`, `ExceedsAvailable`, `MathOverflow`. The enum is frozen in this order. `InvalidTerms` covers grace outside 0..=30 days, `cap_bps` outside 1..=5000, `window_secs` outside 60..=90 days, `max_drop_bps` > 5000, `cooldown_secs` < 0, `fund_vault` amount == 0, and `buy` with `max_rebate` == 0. `InvalidPrice` covers list price == 0, `new_price` == 0 or equal to the current price, and attest `observed ≥ product.price`. A non-authority signer on an authority instruction gets `Unauthorized`.

**Events:** `ProductListed`, `PriceSet`, `PriceAttested`, `AgentGranted`, `AgentUpdated`, `ReceiptIssued`, `DelegateSet`, `RebateClaimed`, `ReceiptExpired`, `ReceiptClosed`. Each event carries the account keys, amounts and signer, so the dashboard and Claim Keeper can rebuild history from logs without a database. The event field table in #8 is frozen.

## Payout math, windows and receipt states

A buyer is owed the gap between what they paid and any eligible later price, capped at the amount reserved at purchase. Each claim pays only what has not been paid yet. Let P = `price_paid`, c = `cap_bps`, R = `max_rebate`, and p_k = the price of point k:

```latex
R = \left\lfloor \frac{P \cdot c}{10000} \right\rfloor \qquad \text{owed}(k) = \min(P - p_k,\ R) \qquad \text{payout} = \max\big(0,\ \text{owed}(k) - \text{paid}\big)
```

The program computes `payout = owed.saturating_sub(paid)`, so a worse point after a better one gives 0 (`NothingToClaim`), not `MathOverflow`.

`claim` first checks the signer [`Unauthorized`, a constraint] and then `status == Open` [`NotOpen`]. Point k is eligible for a receipt only if all of these hold, checked next in this order (the error each check returns is in brackets):

1. `k ≥ receipt.first_point` — the point was created after the purchase [`PointBeforePurchase`].
2. `point.ts < receipt.deadline_ts` — the drop happened inside the window [`DropOutsideWindow`].
3. `now < deadline_ts + claim_grace_secs` — the claim period is still open [`ClaimWindowClosed`].
4. `p_k < P` [`NoPriceDrop`].
5. `payout > 0` [`NothingToClaim`].

The client passes the cheapest eligible point. The program does not need to prove it is the cheapest, because choosing a worse point only costs the buyer. Because points are immutable, restoring the price after a cut does not cancel what is owed.

| Scenario | Paid | Cap | Point used | Owed | Payout | Status after |
| --- | --- | --- | --- | --- | --- | --- |
| Demo | 20 | 4 | 16 | 4 | 4 | Settled |
| Cap binds | 20 | 4 | 12 | 4 (gap 8) | 4 | Settled |
| Partial, then deeper | 20 | 4 | 18, then 16 | 2, then 4 | 2, then 2 | Open, then Settled |
| Cut, then restore to 20 | 20 | 4 | 16 (older point) | 4 | 4 | Settled |
| Price only rises | 20 | 4 | 22 | — | `NoPriceDrop` | Open |
| Cut after the window | 20 | 4 | 16, ts ≥ deadline | — | `DropOutsideWindow` | Open until `expire` |
| Second claim after settling | 20 | 4 | any | — | `NotOpen` | Settled |

**States.** A receipt is born Open. It becomes Settled when `paid == max_rebate`, or Expired when `expire` runs after `deadline_ts + claim_grace_secs`. Settled and Expired are final; `close_receipt` deletes the account and refunds the rent. A receipt that got a partial payout and then expires releases only what is still reserved (`max_rebate − paid`).

**Units.** Amounts are u64 base units, so 20 tUSDC = 20_000_000. The cap is computed in u128 and rounded down, so rounding always favors the vault. Demo values: price 20_000_000, cap_bps 2000, R = 4_000_000, window 600 s for the main receipt and 60 s for the receipt that will expire, grace 30 s. The window comes only from Product, so `scripts/demo-prep.ts` makes the 60 s receipt with `set_terms(2000, 60, true)` → buy → `set_terms(2000, 600, true)`.

## Invariants

These nine properties hold after every instruction. Each one is written as a `require!` comment where it is enforced, and the property test asserts all of them after every step.

| Id | Invariant | Enforced by |
| --- | --- | --- |
| I1 | `merchant.reserved` = Σ `receipt.reserved` over the merchant's Open receipts | `buy` adds R; `claim` and `expire` subtract exactly what the receipt releases |
| I2 | `vault.amount ≥ merchant.reserved` | `buy` checks available funds; `withdraw_available` caps at available, then reloads and asserts |
| I3 | While Open: `paid + reserved = max_rebate`. Settled: `paid = max_rebate`, `reserved = 0`. Expired: `reserved = 0` | Paired updates in `claim` and `expire` |
| I4 | `paid ≤ max_rebate ≤ price_paid` | `cap_bps ≤ 5000`; payout = owed − paid, with owed ≤ R |
| I5 | For each product, point indices run 0 to `point_count − 1` with no gaps; `ts` never decreases; points are never modified after creation | Points created only at `point_count`; no instruction writes an existing point |
| I6 | Status moves only Open→Settled or Open→Expired | `claim` and `expire` require Open |
| I7 | Total tokens paid from the vault to buyers = `merchant.total_paid` | Incremented in the same instruction as the transfer |
| I8 | Tokens leave the vault only through `claim` (always to `receipt.buyer`'s ATA, whoever signs) and `withdraw_available` (≤ available) | No other instruction signs with the Merchant PDA; `buyer_ata` authority constraint |
| I9 | Every Oracle point satisfies `observed ≥ floor(product.price × (10000 − max_drop_bps) / 10000)`, checked at attest time only, and the gap between an agent's points is ≥ `cooldown_secs` | `attest_price` checks against AgentPolicy |

## Threat model

The program guarantees funding, the payout math, the cap, replay protection and expiry for every sale made through Axios's checkout. It cannot see cheaper sales the store makes elsewhere: those reach the program only through a Market Watch attestation, and the agent's same-item judgment is the remaining trust assumption.

| # | Attack | Mitigation | Residual risk |
| --- | --- | --- | --- |
| 1 | Buyer picks their own price, cap or deadline | Terms are read from Product and snapshotted into the Receipt | None |
| 2 | Buyer claims twice | `paid` accumulator; `payout > 0`; Settled is final | None |
| 3 | Someone claims another buyer's receipt | Signer must be the buyer or the named delegate; payout goes to the buyer's ATA regardless | None |
| 4 | Buyer passes a forged or foreign PricePoint | Seeds re-derived from `receipt.product` + index; account owner and discriminator checked | None |
| 5 | Buyer uses a price from before their purchase | `index ≥ first_point` | None |
| 6 | Merchant withdraws reserved funds | `withdraw_available` ≤ vault − reserved; vault cannot be closed | None |
| 7 | Merchant cuts the price, then restores it | Points are immutable; any eligible point stays claimable | None |
| 8 | Merchant raises the price between quote and signature | `expected_price` guard in `buy` | None |
| 9 | Merchant lowers cap or window for existing buyers | Receipts snapshot `max_rebate` and `deadline_ts` | None |
| 10 | Merchant sells the same item under a new SKU at a lower price | Not prevented; all products are public and auditable | Yes. Future fix: an `item_group` seed so linked SKUs share one price history |
| 11 | Merchant sells cheaper off-chain | Market Watch attests the store's own other listings, with an evidence hash anyone can re-check | Yes: the agent's same-item judgment, bounded by floor and cooldown |
| 12 | Market Watch key leaks, or the LLM is fooled by a crafted page | At most one point per cooldown, never below the floor; payouts never exceed `merchant.reserved`; `update_agent(active = false)` revokes it. Competitor pages can only create proposals, never points | Bounded by reservations |
| 13 | Prompt injection in scraped HTML tells the agent to attest | The LLM has no signing tool; plain-code policy decides; `own_channel` URLs are a fixed list chosen by the merchant | Only within row 12's bounds |
| 14 | Claim Keeper key leaks | It can only call `claim`, which pays the buyer's own ATA | Buyers get their rebate early |
| 15 | Attacker buys repeatedly to lock up the vault | Each buy pays the full price to the merchant and reserves only cap% of it; merchant can set `active = false` | Merchant liquidity only |
| 16 | Token tricks (transfer fee, hook, freeze) | Classic SPL Token only; mint checked on every account; tUSDC has no freeze authority | None |
| 17 | Price-point spam | Only the authority or an active agent can create points; agents are rate-limited; the signer pays the rent | None |
| 18 | Clock drift around deadlines | `unix_timestamp` can drift by seconds; windows ≥ 60 s and the grace period absorb it | Seconds at the boundary |

## Off-chain: client, Blink, Solana Pay, agent

No database for money state. Every screen reads program accounts directly, and every server route only builds unsigned transactions that the program fully re-validates. A server bug can therefore make a buyer pick a worse price point, but it cannot pay anyone. Supabase stores only agent run logs and evidence snapshots.

**Client reads** (Next.js App Router, `@anchor-lang/core@1.2.2`, `@solana/wallet-adapter-react`)

- Anchor 1.2.2 ships its TS client as `@anchor-lang/core` (`@coral-xyz/anchor` stops at 0.32.1). `@solana/wallet-adapter-wallets` is not installed: Wallet Standard already detects Phantom and Solflare (`wallets = []`).
- Client lib fetchers take the Program first (`fetchReceiptsByBuyer(program, buyer)`). `rebateCost().receiptsAffected` is a `number`; every other amount is a `bigint`.

- A wallet's receipts: `program.account.receipt.all([{ memcmp: { offset: 72, bytes: buyer.toBase58() } }])`. Anchor adds the discriminator filter automatically.
- A product's history: `program.account.pricePoint.all([{ memcmp: { offset: 8, bytes: product.toBase58() } }])`. The best point is the lowest `price` among points with `index ≥ first_point` and `ts < deadline_ts`. Show the claimable amount as `min(P − p, R) − paid`.
- Live state: `connection.onAccountChange` on Merchant, Product and the open Receipt, plus a refetch after every confirmed signature. Build history from events with Anchor's `EventParser` over `getSignaturesForAddress(merchant)` (the Merchant PDA; every instruction includes it, so this sees all history).
- Merchant dashboard: Vault, Reserved, Available (= vault − reserved), Total paid, the price-history table (index, price, source, signer, evidence, explorer link), and a receipts table.

**Blink for `claim`** ([Solana Actions spec](https://solana.com/docs/advanced/actions))

- `GET /api/actions/claim/[receipt]` returns an `ActionGetResponse`: icon, title "Claim your Axios rebate", description "Paid 20 · lowest price 16 · claimable 4 tUSDC", and label "Claim 4 tUSDC". When nothing is claimable it sets `disabled: true` and explains why. The Blink stays disabled after a claim; the demo's failing second claim goes through the on-site Claim button with `skipPreflight: true`, because wallets simulate and refuse failing transactions.
- `POST` with body `{ account }` builds `claim()` with the best point, sets `feePayer = account` and a fresh blockhash, and returns `{ type: "transaction", transaction: <base64> }`.
- `OPTIONS` and every response send `ACTIONS_CORS_HEADERS` from `@solana/actions`, plus `X-Action-Version` and `X-Blockchain-Ids` set to the devnet id (`BLOCKCHAIN_IDS.devnet` in the package). Check these names against the installed package version.
- `public/actions.json` at the domain root, with the rule `{ pathPattern: "/claim/*", apiPath: "/api/actions/claim/*" }`. It must send the same CORS headers.
- Debug with the [Blinks Inspector](https://www.blinks.xyz/inspector). If a wallet will not preview the Blink, the on-site Claim button calls the same transaction builder.

**Solana Pay checkout** (optional, only if hours remain after M8)

- A transaction request URL `solana:https://<host>/api/pay/[product]`. `GET` returns `{ label, icon }`. `POST { account }` returns a `buy(nonce, expected_price)` transaction, with `expected_price = product.price` read at request time and `nonce` from 8 random bytes.
- The product page shows it as a QR code, so a phone wallet can check out. Blink and Pay share one `lib/tx.ts` builder module.

**Agents** are specified in the Agent layer section below.

**Environment** (`.env.example`): `NEXT_PUBLIC_RPC_URL`, `NEXT_PUBLIC_PROGRAM_ID`, `NEXT_PUBLIC_MINT`, `NEXT_PUBLIC_MERCHANT`, `NEXT_PUBLIC_PRODUCT`, `NEXT_PUBLIC_KEEPER_PUBKEY`. Server-only: `FIRECRAWL_API_KEY`, `LLM_API_KEY` (Anthropic), `LLM_MODEL` (optional, default `claude-haiku-5-5`), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `MARKET_WATCH_KEYPAIR`, `CLAIM_KEEPER_KEYPAIR`, `CRON_SECRET`. Secrets are never committed; the keypairs are base58 strings in Vercel env, devnet only.

## Agent layer

Two agents do real work, and the program limits what each one can do. **Market Watch** uses an LLM to decide whether a web listing is the same item. It then either records the store's own cheaper listing on another channel (a binding price record buyers can claim against) or proposes a price cut with its exact rebate cost. **Claim Keeper** claims rebates for buyers who opted in. Neither key can send money anywhere except the buyer's account, and the merchant or buyer can revoke either one.

### What each key may do

| Key | Can | Cannot | Enforced by |
| --- | --- | --- | --- |
| Merchant authority | List, `set_price`, `set_terms`, fund, withdraw available, grant or update agents | Touch reserved funds | `withdraw_available` check |
| Market Watch agent | `attest_price` within its floor and cooldown | Change the checkout price, move tokens, attest below the floor, act after revocation | `AgentPolicy` account |
| Claim Keeper | `claim` on receipts that name it as delegate | Pay anyone except `receipt.buyer`'s ATA; claim receipts that don't name it | `claim` constraints |
| Buyer | `buy`, `claim`, `set_claim_delegate` | Choose price, cap or window | Product snapshot |
| Anyone | `expire`, `close_receipt` | Change any amount | State checks |

Worst case if the Market Watch key leaks: one attestation per cooldown period, never below `price × (10000 − max_drop_bps) / 10000`, and total payouts never above `merchant.reserved`, which the merchant already prepaid. Worst case if the Claim Keeper key leaks: buyers get their own rebates early.

### Market Watch (merchant side, uses an LLM)

Runs from a cron route, `/api/agent/tick` (Vercel Cron sends GET; POST also works; both require `Authorization: Bearer $CRON_SECRET`), or `pnpm agent` locally. On the Vercel Hobby plan the cron runs daily (every 5 minutes needs a paid plan), so the demo uses the "Run now" button or `pnpm agent`. "Run now" calls `/api/agent/run-now`, which requires a message signed by the merchant authority wallet, because an open endpoint would let anyone spend LLM and Firecrawl credits.

1. **Load the watch list** from `agent/watchlist.json`. Each entry has the form `{ sku, url, kind: "own_channel" | "competitor" }`. The SKU is resolved to the Product PDA through `pda.ts`, and URLs are relative to the site URL, so the file works on localnet and devnet.
2. **Scrape** each URL with Firecrawl, asking for markdown plus JSON extraction with the schema `{ title, price, currency, condition, seller, model_number, bundle }`. Without a Firecrawl key, read a local mock page instead (`/mock/store`, `/mock/rival`). The own-channel mock defaults to a price ≥ the product price; `?price=17` switches it to 17.
3. **Match (the LLM step).** Call the Anthropic Messages API via fetch with tool use, model `claude-haiku-5-5` (override with `LLM_MODEL`; pin it in the README). Any provider works if its output passes the zod schema. Send the product spec and the extracted listing. The model can call three read-only tools: `get_product`, `get_price_history`, `get_exposure(product, candidate_price)`. It returns JSON validated with zod: `{ same_item: boolean, confidence: 0..1, reasons: string[], observed_base_units: u64 }`. This is the part rules cannot do well: body-only versus a 2-lens kit, refurbished versus new, a different seller on the same marketplace. The LLM has no signing key. The policy recomputes base units from the scraped `price` in code (bigint, 6 decimals) and skips the run if the LLM's `observed_base_units` differs.
4. **Policy (plain code, not the LLM).** Choose exactly one action:
   - **Attest** when `kind = own_channel`, `same_item`, `confidence ≥ 0.85`, `observed < product.price`, and `observed` is at or above the on-chain floor, unless a point created since the last Store point already has price ≤ `observed` (then skip, so the same listing is not re-attested every tick). Hash the snapshot to get `evidence` and sign `attest_price(observed, evidence)` with the agent key. The program re-checks the floor and cooldown.
   - **Propose** when `kind = competitor`, `same_item` and `observed < product.price`. Write a proposal `{ new_price, exposure, receipts_affected, rationale }` to `agent_runs.decision` (jsonb) with `action = 'propose'`. The merchant clicks Approve, which signs `set_price` in their wallet. A competitor's price never becomes a price record unless the merchant signs.
   - **Skip** in every other case, logging the reasons.
5. **Log** each run to the Supabase table `agent_runs` (`id, product, url, kind, extracted jsonb, decision jsonb, action, evidence_hash, tx_sig, created_at`). Store the canonical snapshot JSON in the public Supabase Storage bucket `evidence/<sha256>.json`, so anyone can re-hash it and compare it with `PricePoint.evidence`.

**Rebate cost of a price cut.** Before any proposal, the agent computes from on-chain receipts what a cut to price p would cost. The dashboard draws this as a step chart over candidate prices:

```latex
\text{cost}(p) = \sum_{i \,\in\, \text{Open},\ t_{now} < \text{deadline}_i} \max\!\big(0,\ \min(P_i - p,\ R_i) - \text{paid}_i\big) \;\le\; \text{merchant.reserved}
```

The upper bound follows from I1 and I3: a cut can only spend money that is already reserved. The demo line: "cutting to 15 costs 4 tUSDC across 1 open receipt." The proposal headline is this total exposure at p, with the marginal cost against the current best point shown under it.

### Claim Keeper (buyer side, no LLM)

- **Opt-in.** A checkout checkbox, "Let Claim Keeper claim for me", passes `claim_delegate = KEEPER_PUBKEY` to `buy`. A buyer can opt in or out later with `set_claim_delegate`.
- **Trigger.** `connection.onLogs(programId)` parses `PriceSet` and `PriceAttested` events. For each affected product, find delegated receipts with `receipt.all([{memcmp: {offset: 170, bytes: KEEPER}}, {memcmp: {offset: 40, bytes: product}}])`. For every Open receipt with claimable > 0, send `claim` using the best point. A 60-second sweep catches missed logs, and a final sweep runs 2 minutes before each `deadline_ts + grace`.
- **Limits.** The program pays only `receipt.buyer`'s ATA. The keeper wallet holds devnet SOL for fees only, about 5,000 lamports per signature.
- **Honest label.** This is a deterministic keeper, not an LLM, and the README says so. Optionally, ElevenLabs can speak a payout notice ("Your 4 tUSDC rebate arrived"); skip it unless time is left.

**Agent keys.** Keep `MARKET_WATCH_KEYPAIR` and `CLAIM_KEEPER_KEYPAIR` as server-side secrets (Vercel env, never committed). Solana's Agent Skills page lists [Solana Keychain](https://solana.com/skills) for server-side signing behind KMS or managed wallets. It's a production path, not needed for the demo.

### Agent flow

```mermaid
flowchart LR
  WL["Watch list<br/>own or competitor URL"] --> FC["Firecrawl scrape<br/>(mock page if no key)"]
  FC --> LLM["LLM matcher<br/>same item? confidence<br/>read-only tools, no key"]
  LLM --> POLC{"Policy code<br/>(deterministic)"}
  POLC -- "no match / low confidence" --> SKIP["Skip and log<br/>agent_runs"]
  POLC -- "competitor, same item" --> PROP["Propose price cut<br/>with rebate cost(p)"]
  POLC -- "own listing, conf ≥ 0.85" --> ATT["attest_price<br/>floor + cooldown checked on-chain"]
  PROP --> APR["Merchant approves<br/>wallet signs set_price"]
  APR --> NPP["New PricePoint"]
  ATT --> NPP
  NPP --> CK["Claim Keeper (no LLM)<br/>claims delegated receipts"]
  CK == "payout" ==> BUY["Buyer tUSDC account<br/>only payout destination"]
```

Only two arrows lead to a signature: the agent key signing `attest_price`, limited by AgentPolicy, and the merchant's wallet signing `set_price`. Competitor prices stop at a proposal.

## Test plan

M2 is done when tests 1–19 and the agent tests 21–27 pass. Test 20 is the property test, third on the cut list after Solana Pay and Pollar. Program tests use the Rust `litesvm` crate 0.15, as the Anchor 1.2.2 template does, so tests can set the Clock sysvar directly: `programs/axios/tests/*.rs`, `include_bytes!` of `target/deploy/axios.so`, instructions built with `axios::instruction::X {}.data()` + `axios::accounts::X {..}.to_account_metas(None)`. The npm `litesvm` cannot load programs built with platform-tools v1.57. Run with `anchor test` (root `pnpm test`); web/lib unit tests stay on vitest. Never skip the window tests.

| # | Test | Expected result |
| --- | --- | --- |
| 1 | Happy path: fund 100, buy at 20 (cap 2000 bps), `set_price(16)`, claim with point #1 | Buyer +4, vault −4, `reserved` 0, status Settled, proceeds +20 |
| 2 | Claim again after test 1 | `NotOpen` |
| 3 | Cap binds: price cut to 12 | Pays 4, not 8; vault −4 |
| 4 | Incremental: cut to 18 and claim, then cut to 16 and claim | 2, then 2; Open, then Settled |
| 5 | Cut to 16, restore to 20, claim with point #1 | Pays 4 |
| 6 | Claim with a point from before the purchase | `PointBeforePurchase` |
| 7 | Cut made after `deadline_ts` | `DropOutsideWindow` |
| 8 | In-window cut, claim during the grace period / claim after the grace period | Succeeds / `ClaimWindowClosed` |
| 9 | `expire` before deadline + grace, then after | `NotExpiredYet`, then OK; reserved released; vault and buyer balances unchanged |
| 10 | `expire` twice; claim after expiry | `NotOpen` both times |
| 11 | A third wallet claims the buyer's receipt | `Unauthorized` |
| 12 | Non-authority `set_price`; `attest_price` from a key with no AgentPolicy; `attest_price` with a revoked policy | `Unauthorized`, `AccountNotInitialized` (Anchor 3012), `AgentInactive` |
| 13 | Claim with a PricePoint from a different product | Seeds constraint error |
| 14 | `buy` when available < max rebate | `InsufficientAvailable` |
| 15 | Withdraw available + 1, then exactly available | `ExceedsAvailable`, then OK; vault = reserved afterwards |
| 16 | `buy` with a stale `expected_price` | `PriceChanged` |
| 17 | `buy` on an inactive product | `ProductInactive` |
| 18 | `set_terms` after a purchase | Existing receipt keeps its `max_rebate` and `deadline_ts` |
| 19 | `close_receipt` while Open, then after Settled | `NotOpen`, then OK with rent returned to the buyer |
| 20 | Property test: 200 seeded random steps across 3 buyers and 2 products (buy, set_price, attest, claim with a random point, expire, warp, withdraw) | Invariants I1–I4 and I7 hold after every step; failing ops leave state unchanged |

**Agent tests** (program-level; the off-chain agents get a mock-page script in M7):

| # | Test | Expected result |
| --- | --- | --- |
| 21 | Agent (policy 2000 bps) attests 15 when the price is 20 (floor 16) | `AttestBelowFloor` |
| 22 | Agent attests 17, then attests again inside the cooldown; warp past the cooldown and retry | OK, then `AttestCooldown`, then OK; `attest_count` = 2 |
| 23 | `update_agent(active = false)`, then attest; attest from a key with no policy | `AgentInactive`; `AccountNotInitialized` (3012) |
| 24 | An Oracle point at 17 is claimable like a Store point | Buyer paid 20, cap 4, receives 3 |
| 25 | The delegate signs `claim` | Payout lands in the buyer's ATA; the delegate's token balance is unchanged and it pays only the fee |
| 26 | The delegate passes its own token account as `buyer_ata` | Constraint error (ATA authority): any of ConstraintTokenOwner (2015), AccountNotAssociatedTokenAccount (3014) or ConstraintAssociated (2009), depending on the Anchor version |
| 27 | `set_claim_delegate(None)`, then the old delegate claims; a non-buyer calls `set_claim_delegate` | `Unauthorized` both times |
| — | Cross-merchant: merchant A's agent attests on merchant B's product | Rejected (`has_one`, seeds or `AccountNotInitialized`) |

Put the passing summary from `anchor test` in the M2 commit body.

## Milestones, hours, cut line

The cut line is the end of M6, at 13.75 focused hours. The agent rules on the program side (AgentPolicy, the claim delegate, tests 21–27) are built in M1–M2, so the core submission already shows bounded agents. The two off-chain agents (M7–M8) bring the total to the 16-hour cap. The Dev3pack cutoff hour is still unverified: read it from the dashboard and put it at the top of the README before starting. BotFolio (Sunday 29 Nov, 9:00 PM IST) keeps priority.

| Id | Milestone | Hours | Cumulative |
| --- | --- | --- | --- |
| M0 | `anchor init`, `create-next-app`, `.env.example`, `.gitignore` (`.keys/`, `.env*`), MIT license, branch `main` (GitHub default, only integration branch, Vercel production branch). The program id is generated once (`.keys/axios-program.json`, held by the owner) and committed for localnet and devnet; nobody runs `anchor keys sync`, and deploy reuses the keypair | 0.5 | 0.5 |
| M1 | Program: 6 account kinds, 14 instructions (including AgentPolicy and the claim delegate), errors, events, invariant comments | 5.0 | 5.5 |
| M2 | Tests 1–19 and 21–27 green; test 20 if it fits in 30 min | 2.25 | 7.75 |
| M3 | Devnet deploy; `scripts/devnet-setup.ts` (mint tUSDC, fund 2 wallets with 1,000 each, init merchant, fund vault 200, list CAMKIT-01 at 20 with 2000 bps and 600 s, grant the Market Watch agent 2000 bps / 60 s, transfer devnet SOL from the deployer (no airdrops) to the buyers (0.1 each), Market Watch (0.1), the keeper (0.5) and the merchant authority (0.2, for init rent and `set_price` points), give the merchant authority ≥ 200 tUSDC for `fund_vault`, write `.env.local`); the script is idempotent | 1.0 | 8.75 |
| M4 | Buyer page (with the Claim Keeper opt-in) and merchant dashboard: price history with source and signer, Reserved/Available, receipts table, 60-second demo receipt (`scripts/demo-prep.ts`, via `set_terms`) | 3.0 | 11.75 |
| M5 | Blink claim route, `actions.json`, on-site Claim button, a shared `lib/tx.ts` | 0.75 | 12.5 |
| M6 | README (story, links, What's-real table, trust model, agent rules table, versions, RIP credit), Vercel deploy, demo dry-run and recording, submission form | 1.25 | **13.75 — cut line** |
| M7 | Market Watch: Firecrawl or mock pages, LLM matcher with zod output, policy code, attest and proposal paths, rebate-cost step chart, Supabase run log and evidence bucket, "Run now" button | 1.5 | 15.25 |
| M8 | Claim Keeper: `onLogs` listener plus 60 s sweep, delegated-receipt query, auto-claim, dashboard badge "claimed by Claim Keeper" | 0.5 | 15.75 |
| Buffer | Deploy flakes, demo retakes | 0.25 | 16.0 |

**If time runs short, cut in this order:** Solana Pay, Pollar, test 20, live Firecrawl (keep the mock pages: the LLM match still runs), the rebate-cost chart (keep the number), the Blink wallet preview (keep the on-site Claim button), then M8. Never cut M1–M3, tests 1–19 and 21–27, the cut-and-restore scene or the What's-real table. If the cut line is reached after hour 14, record the demo without the agent scene and finish the agents only if the Dev3pack cutoff allows.

## Demo script (under 3:00)

Judges should remember two scenes: the cut-and-restore at 0:35, where the store tries to dodge the rebate and the program still pays, and the agent scene at 1:35, where an AI proposes a price cut, a keeper pays the buyer, and nobody can redirect the money. Before recording, prepare a receipt with a 60-second window for buyer 1 (ready to expire on camera) and a receipt for buyer 2 with Claim Keeper opted in. Keep the keeper paused until 1:35. Keep the buyer wallet, the merchant dashboard and Solana Explorer (devnet) in three tabs.

| Time | Screen | Say / show |
| --- | --- | --- |
| 0:00–0:15 | Product page | "You buy a camera kit for 20. Two days later it's 16. Axios pays you the 4, because it was locked when you paid." |
| 0:15–0:35 | Buyer wallet → receipt | Buy at 20. The receipt shows reserved 4 and a deadline; the dashboard's Reserved rises by 4 |
| 0:35–0:55 | Merchant dashboard | Cut to 16, then immediately back to 20: "the dodge". Price history shows #1 = 16 and #2 = 20, both permanent |
| 0:55–1:20 | Blink, then on-site Claim button | Claim: buyer +4 tUSDC, against point #1. The Blink is now disabled; click the on-site Claim button again (sent with `skipPreflight: true`): the program returns `NotOpen`. "The program refuses the second payout, not our server." |
| 1:20–1:35 | Dashboard | `expire` the 60-second receipt: Reserved drops and the vault balance is unchanged |
| 1:35–2:15 | Agent panel | "Run now". Market Watch reads a rival listing at 15; the LLM says same item (confidence 0.93) and lists its reasons. The proposal reads: cut to 15 costs 4 tUSDC across 1 open receipt (total exposure; the marginal cost against the current best point is shown under it), with the step chart. The merchant approves. Start the keeper: Claim Keeper claims buyer 2's receipt within seconds. Explorer shows the signer = keeper and the destination = buyer 2's account. "The AI suggests and the keeper acts. Neither can send money anywhere but the buyer." |
| 2:15–2:40 | README | The What's-real table and the agent rules table, the program id, one devnet signature |
| 2:40–3:00 | Explorer | "Price protection a store can't quietly take back. The money was already in the contract." |

## What's-real table (paste into README)

| Claim | Real in this build? | Evidence |
| --- | --- | --- |
| Merchant vault holds tUSDC on Solana devnet | Yes | Program id, vault address, fund tx |
| Checkout price, cap and window are set by the merchant, not the buyer | Yes | `buy` reads Product; tests 16–18 |
| Max rebate reserved at sale; underfunded checkouts rejected | Yes | Test 14; Reserved on the dashboard |
| Buyer receives `min(drop, cap)` from the vault | Yes | Claim tx; tests 1, 3, 4 |
| Cutting then restoring the price still pays | Yes | Test 5; demo 0:35 |
| Second claim fails | Yes | Test 2; demo retry log |
| Unclaimed reservations return after expiry | Yes | Tests 9–10; demo expire tx |
| Agent permissions are enforced on-chain (floor, cooldown, revocation) | Yes | AgentPolicy account; tests 21–23 |
| Market Watch uses an LLM to decide whether a listing is the same item | Only if M7 shipped | `agent_runs` log with model output; evidence hash on any Oracle point |
| The LLM can move money or sign transactions | No | It has read-only tools; plain-code policy and the agent key sign; the program bounds the result |
| Claim Keeper claims for opted-in buyers, paying only the buyer | Only if M8 shipped (the program side is always real) | Tests 25–27; demo 1:35 claim tx |
| Cheaper prices on the store's other channels detected trustlessly | No | The agent attests with an evidence hash; this build trusts the agent's same-item judgment within the floor |
| Official USDC or mainnet | No | Custom 6-decimal tUSDC on devnet |
| Solana Pay or Pollar checkout | Only if shipped | Link the route or delete this row |

Trust model, one paragraph for the README: for every sale made through Axios, the program guarantees funding, payout math, the cap, single payment and expiry, and it uses the store's own checkout price as the source of truth. Cheaper prices on the store's other channels reach the program only through Market Watch attestations, which are limited on-chain by a floor, a cooldown and revocation. Even a fully compromised agent cannot pay out more than the merchant already reserved, or pay anyone but the buyer.

Credit [RIP (Remorse Insurance Protocol)](https://ethglobal.com/showcase/rip-66ufz): buyer-paid insurance with ZK proofs on Ethereum. Axios is a merchant-funded, reserved rebate on Solana.

## Prompt to paste into Claude Code

Export this doc as Markdown to `docs/AXIOS.md` in an empty repo. Run `git init`, open Claude Code, switch to Plan Mode, and paste:

```text
You are building Axios, a Solana devnet app with two bounded agents, from scratch in this repo.
Read docs/AXIOS.md completely before planning. It is the frozen spec: do not reopen scope.

Hard rules:
1. Plan Mode first. Produce a plan that follows milestones M0-M8, names every file, and wait for my approval.
2. main is the GitHub default and only integration branch (task branches PR into it). Commit after each milestone (feat(mN): ...). Never squash.
3. Never commit keys, seed phrases or .env files. Keypairs go in gitignored .keys/. Ship .env.example only.
4. Local validator and devnet only. Stop and ask before any mainnet command or anything that spends real funds.
5. Implement the accounts byte-for-byte as in "Account layouts" (Merchant 162, Product 84, PricePoint 130, Receipt 202, AgentPolicy 100) and add a test that asserts each account's size.
6. Implement all 14 instructions, the errors and the events exactly as named. Price, cap and window come only from Product. The buyer passes only nonce, expected_price and an optional claim_delegate.
7. claim takes one PricePoint, re-derived from ["point", receipt.product, index], checks Unauthorized then NotOpen, then applies the five eligibility checks in order, with payout = owed.saturating_sub(paid). The signer may be the buyer or the delegate; buyer_ata must be the buyer's ATA.
8. attest_price checks AgentPolicy (seeds ["agent", product.merchant, agent], has_one = merchant): active, floor (max_drop_bps), cooldown. It increments point_count and never changes product.price.
9. Checked math everywhere. Reload the vault after outgoing CPIs and assert vault.amount >= merchant.reserved.
10. Classic SPL Token only. The tUSDC mint has 6 decimals and no freeze authority.
11. M2 is not done until tests 1-19 and 21-27 pass. Program tests use the Rust litesvm crate (programs/axios/tests/*.rs) to control the clock.
12. Cut line = end of M6 (~13.75 h). Stop there and print the submission packet: repo URL, live URL, program id, mint, explorer links (fund, buy, set_price 16, set_price 20, claim 4, failed second claim recorded by scripts/demo-evidence.ts, expire), test summary, hours used.
13. M7 Market Watch and M8 Claim Keeper only after I say so (gate issue #5; every M7/M8 issue is blocked by it). The LLM gets read-only tools and returns zod-validated JSON; plain code decides; only the agent key signs attest_price; competitor pages only create proposals. Use mock pages if FIRECRAWL_API_KEY is missing.
14. Supabase only for the agent_runs table and the evidence bucket. No ZK, yield, cNFTs or Solana Mobile. ElevenLabs only if I ask.
15. Pinned: Anchor 1.2.2 (TS client @anchor-lang/core@1.2.2), Solana 4.1.2, platform-tools v1.57, Rust 1.89.0, Node 26, pnpm 12.23.0. Record them in the README. Do not chase upgrades.
16. After each milestone print: commit hash, what was tested, hours left before the cut line, next step.
```
