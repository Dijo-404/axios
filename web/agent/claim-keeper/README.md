# Claim Keeper

A deterministic keeper with no LLM. It claims rebates on receipts that name it as `claim_delegate`. It only looks at receipts of `NEXT_PUBLIC_MERCHANT`, and it pays only the buyer.

## Two ways to run it

| Mode | Command | When it claims |
| --- | --- | --- |
| Local process | `pnpm --filter web keeper [--paused]` | Within seconds of a `PriceSet` or `PriceAttested` log (websocket), plus a full sweep every 60 s and a final sweep 2 minutes before each receipt's claim period closes |
| Scheduled | `pnpm --filter web keeper --once` | One full sweep, then it exits. `.github/workflows/claim-keeper.yml` runs it every 5 minutes (and on demand from the Actions tab) |

`--once` uses the same sweep code and the same eligibility rules as the local process. It prints one JSON line at the end:

```json
{"keeper":"…","merchant":"…","paused":false,"checked":3,"claimed":[{"receipt":"…","buyer":"…","tusdc":"4.00","pointIndex":"2","signature":"…"}],"skipped":[{"receipt":"…","buyer":"…","reason":"receipt is settled"}],"errors":[]}
```

It exits 0 when a claim or a sweep RPC call fails, because those show up in `skipped` and `errors`. It exits 1 on a config error, such as a missing variable or a keypair that does not match `NEXT_PUBLIC_KEEPER_PUBKEY`, and when the startup reads (merchant account, keeper balance) fail.

## Turn on the schedule

The workflow keeps the public devnet values as plain `env`. The keeper key is the only secret:

```bash
gh secret set CLAIM_KEEPER_KEYPAIR   # paste the base58 secret key, the same value as in web/.env.local
```

Without the secret, the job logs a notice and exits 0, so forks do not fail every 5 minutes. A concurrency group stops two sweeps from running at once. GitHub can delay scheduled runs at busy times, so the 5-minute cadence is a best effort. A drop near the end of the window can be claimed only until `deadline_ts + claim_grace_secs`, so the merchant's grace period must be longer than the gap between runs. The devnet demo uses a 30 s grace, so for the demo run the local process, which claims within seconds. The schedule suits merchants with a grace period of an hour or more.

## Trust model

The keeper key cannot redirect money. `claim` pays only `receipt.buyer`'s token account, which the program derives on-chain, and the key only signs and pays the transaction fee. A leaked key can at worst spend its own fee SOL claiming rebates that buyers were owed anyway. Keep only a small amount of devnet SOL on it.

## Next step: on-chain scheduling with Tuk Tuk

A 5-minute cron is coarse. It also depends on GitHub. The next step is [Tuk Tuk](https://github.com/helium/tuktuk), Helium's on-chain task scheduler on Solana. At checkout, the app would queue one task per receipt for shortly before `deadline_ts + claim_grace_secs`. A cranker then runs the claim at that time, with no off-chain process to keep alive.
