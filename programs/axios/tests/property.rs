//! Test 20 (#26): a seeded random walk over the buyer, merchant and agent instructions.
//! Before each step an oracle computes the exact outcome (the error in spec/D4 order, or success
//! and the payout) from state read before the step, and the program must match it. After every
//! step I1-I4 and I7 must hold, and every failing step must leave state unchanged.
//! Rerun a failure with `PROPERTY_SEED=<seed> AXIOS_NO_SKIP=1 cargo test -p axios --test property`.
mod common;
#[path = "common/invariants.rs"]
mod invariants;
use common::*;
use invariants::*;

use std::collections::{BTreeMap, VecDeque};

const DEFAULT_SEED: u64 = 0xA710_5EED;
const DEFAULT_STEPS: u64 = 200;
const LOG_LEN: usize = 20;

/// splitmix64: seedable and dependency-free (no `rand` crate).
struct Rng(u64);

impl Rng {
    fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }

    /// `lo..=hi`; modulo bias is irrelevant at these sizes.
    fn range(&mut self, lo: u64, hi: u64) -> u64 {
        lo + self.next() % (hi - lo + 1)
    }

    fn below(&mut self, n: usize) -> usize {
        (self.next() % n as u64) as usize
    }

    fn chance(&mut self, pct: u64) -> bool {
        self.next() % 100 < pct
    }
}

fn env_u64(name: &str, default: u64) -> u64 {
    match std::env::var(name) {
        Ok(v) => v
            .parse()
            .unwrap_or_else(|_| panic!("{name} must be a u64, got {v:?}")),
        Err(_) => default,
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
enum Op {
    Buy,
    SetPrice,
    Attest,
    Claim,
    Expire,
    Warp,
    Withdraw,
}

const WEIGHTS: [(Op, u64); 7] = [
    (Op::Buy, 20),
    (Op::SetPrice, 15),
    (Op::Attest, 10),
    (Op::Claim, 25),
    (Op::Expire, 10),
    (Op::Warp, 15),
    (Op::Withdraw, 5),
];

fn pick_op(rng: &mut Rng) -> Op {
    let mut roll = rng.next() % WEIGHTS.iter().map(|(_, w)| w).sum::<u64>();
    for (op, w) in WEIGHTS {
        if roll < w {
            return op;
        }
        roll -= w;
    }
    unreachable!()
}

/// `price * bps / 10000` in u128, rounded down (spec: max_rebate and the attest floor).
fn bps_of(price: u64, bps: u16) -> u64 {
    (u128::from(price) * u128::from(bps) / 10_000) as u64
}

/// The first failing check, in order, or `Ok(())` when none fails.
fn first_err(checks: &[(bool, AxiosError)]) -> Result<(), AxiosError> {
    checks
        .iter()
        .find(|(failed, _)| *failed)
        .map_or(Ok(()), |(_, e)| Err(*e))
}

fn fail(seed: u64, step: u64, log: &VecDeque<String>, msg: &str) -> ! {
    let ops: Vec<&str> = log.iter().map(String::as_str).collect();
    panic!(
        "property test failed (PROPERTY_SEED={seed}, step {step}): {msg}\nlast {} ops:\n  {}",
        ops.len(),
        ops.join("\n  ")
    );
}

#[test]
fn test_20_property() {
    skip_if_unimplemented(|| {
        let seed = env_u64("PROPERTY_SEED", DEFAULT_SEED);
        let steps = env_u64("PROPERTY_STEPS", DEFAULT_STEPS);
        let mut rng = Rng(seed);

        // Setup: product A from DEMO (20 / 2000 bps / 600 s), product B with max cap and the min window.
        let s = scenario(Demo {
            fund: tusdc(200),
            ..DEMO
        });
        let b = ok(ix::list_product(
            &s,
            ListProductArgs::new("CAMKIT-02", tusdc(12), 5000, 60),
        ));
        let (b1, b2) = (
            new_wallet(&s, 10, tusdc(1000)),
            new_wallet(&s, 10, tusdc(1000)),
        );
        let buyers: [&Keypair; 3] = [&s.buyer, &b1, &b2];
        let agent = new_wallet(&s, 1, 0);
        let granted = ok(ix::grant_agent(
            &s,
            GrantAgentArgs::new(agent.pubkey(), 2000, 60),
        ));
        // (product, listing price): set_price draws from 50%..120% of the listing price.
        let products = [(s.product, tusdc(20)), (b.product, tusdc(12))];

        let mut t = Tracked {
            merchant: s.merchant,
            vault: s.vault,
            proceeds: s.proceeds,
            products: products.iter().map(|(p, _)| *p).collect(),
            receipts: vec![],
            policies: vec![granted.policy],
            buyer_atas: buyers.iter().map(|k| ata(&s, &k.pubkey())).collect(),
        };
        let mut m = Model {
            funded: tusdc(200),
            withdrawn: 0,
            paid_to_buyers: 0,
        };
        let mut log: VecDeque<String> = VecDeque::new();
        check_invariants(&s, &t, &m)
            .unwrap_or_else(|e| fail(seed, 0, &log, &format!("after setup: {e}")));
        let mut counts: BTreeMap<Op, [u32; 2]> = BTreeMap::new();

        for step in 0..steps {
            let mut op = pick_op(&mut rng);
            if t.receipts.is_empty() && matches!(op, Op::Claim | Op::Expire) {
                op = Op::Buy;
            }
            let before = snapshot(&s, &t);
            let merchant: Merchant = fetch(&s, &s.merchant);
            let available = token_balance(&s, &s.vault).saturating_sub(merchant.reserved);
            let at = now(&s);
            // A check that fails on a successful op (wrong payout); reported after logging the op.
            let mut check: Result<(), String> = Ok(());

            // `want` is the exact outcome the spec requires, from state read before the step.
            let (args, res, want): (String, Tx<()>, Result<(), AxiosError>) = match op {
                Op::Buy => {
                    let bi = rng.below(3);
                    let pi = rng.below(2);
                    let (product, _) = products[pi];
                    let p: Product = fetch(&s, &product);
                    let expected = if rng.chance(90) { p.price } else { p.price + 1 };
                    let nonce = rng.next();
                    let r = bps_of(p.price, p.cap_bps);
                    let want = first_err(&[
                        (!p.active, AxiosError::ProductInactive),
                        (expected != p.price, AxiosError::PriceChanged),
                        (r == 0, AxiosError::InvalidTerms),
                        (available < r, AxiosError::InsufficientAvailable),
                    ]);
                    let res = ix::buy(
                        &s,
                        BuyArgs {
                            buyer: Some(buyers[bi]),
                            product: Some(product),
                            nonce: Some(nonce),
                            expected_price: Some(expected),
                            ..Default::default()
                        },
                    );
                    let res = res.map(|bought| t.receipts.push(bought.receipt));
                    (
                        format!(
                            "buyer {bi} product {pi} expected {expected} (price {} R {r} available {available}) nonce {nonce}",
                            p.price
                        ),
                        res,
                        want,
                    )
                }
                Op::SetPrice => {
                    let pi = rng.below(2);
                    let (product, listing) = products[pi];
                    let new_price = rng.range((listing / 2).max(1), listing * 12 / 10);
                    let old = fetch::<Product>(&s, &product).price;
                    let res = ix::set_price(
                        &s,
                        SetPriceArgs {
                            product: Some(product),
                            ..SetPriceArgs::new(new_price)
                        },
                    );
                    (
                        format!("product {pi} {new_price} (was {old})"),
                        res.map(|_| ()),
                        first_err(&[(
                            new_price == 0 || new_price == old,
                            AxiosError::InvalidPrice,
                        )]),
                    )
                }
                Op::Attest => {
                    let pi = rng.below(2);
                    let (product, _) = products[pi];
                    let price = fetch::<Product>(&s, &product).price;
                    let observed = rng.range((price * 7 / 10).max(1), price * 105 / 100);
                    let pol: AgentPolicy = fetch(&s, &granted.policy);
                    let floor = bps_of(price, 10_000 - pol.max_drop_bps);
                    let want = first_err(&[
                        (!pol.active, AxiosError::AgentInactive),
                        (observed >= price, AxiosError::InvalidPrice),
                        (observed < floor, AxiosError::AttestBelowFloor),
                        (
                            at < pol.last_attest_ts + pol.cooldown_secs,
                            AxiosError::AttestCooldown,
                        ),
                    ]);
                    let res = ix::attest_price(
                        &s,
                        AttestPriceArgs {
                            product: Some(product),
                            ..AttestPriceArgs::new(&agent, observed)
                        },
                    );
                    (
                        format!(
                            "product {pi} observed {observed} (price {price} floor {floor} last {}) at {at}",
                            pol.last_attest_ts
                        ),
                        res.map(|_| ()),
                        want,
                    )
                }
                Op::Claim => {
                    // Mostly receipts still in their claim period: late in the walk most are past it.
                    let live: Vec<Pubkey> = t
                        .receipts
                        .iter()
                        .copied()
                        .filter(|k| {
                            let r: Receipt = fetch(&s, k);
                            r.status == ReceiptStatus::Open
                                && at < r.deadline_ts + merchant.claim_grace_secs
                        })
                        .collect();
                    let pool = if !live.is_empty() && rng.chance(75) {
                        &live
                    } else {
                        &t.receipts
                    };
                    let receipt = pool[rng.below(pool.len())];
                    let r: Receipt = fetch(&s, &receipt);
                    let p: Product = fetch(&s, &r.product);
                    // Mostly points after the purchase, so the later checks and successes get exercised.
                    let k = if r.first_point < p.point_count && rng.chance(80) {
                        rng.range(r.first_point, p.point_count - 1)
                    } else {
                        rng.range(0, p.point_count - 1)
                    };
                    let point: PricePoint = fetch(&s, &price_point_pda(&r.product, k));
                    // payout = min(P - p_k, R) - paid; checks in D4 order: NotOpen, then spec 1-5.
                    let payout = r
                        .price_paid
                        .saturating_sub(point.price)
                        .min(r.max_rebate)
                        .saturating_sub(r.paid);
                    let want = first_err(&[
                        (r.status != ReceiptStatus::Open, AxiosError::NotOpen),
                        (k < r.first_point, AxiosError::PointBeforePurchase),
                        (point.ts >= r.deadline_ts, AxiosError::DropOutsideWindow),
                        (
                            at >= r.deadline_ts + merchant.claim_grace_secs,
                            AxiosError::ClaimWindowClosed,
                        ),
                        (point.price >= r.price_paid, AxiosError::NoPriceDrop),
                        (payout == 0, AxiosError::NothingToClaim),
                    ]);
                    let signer = *buyers
                        .iter()
                        .find(|kp| kp.pubkey() == r.buyer)
                        .expect("receipt buyer is a tracked buyer");
                    let buyer_ata = ata(&s, &r.buyer);
                    let bal_before = token_balance(&s, &buyer_ata);
                    let res = ix::claim(
                        &s,
                        ClaimArgs {
                            signer: Some(signer),
                            ..ClaimArgs::new(receipt, k)
                        },
                    );
                    // An unexpected success is caught below; only an expected one is measured here.
                    if res.is_ok() && want.is_ok() {
                        let delta = token_balance(&s, &buyer_ata).wrapping_sub(bal_before);
                        if delta == payout {
                            m.paid_to_buyers += delta;
                        } else {
                            check = Err(format!(
                                "claim paid {delta}, formula gives {payout} (P {} p_k {} R {} paid {})",
                                r.price_paid, point.price, r.max_rebate, r.paid
                            ));
                        }
                    }
                    (
                        format!(
                            "receipt {receipt} ({}, P {} R {} paid {} first_point {} deadline {}) point #{k} (price {} ts {}) at {at}",
                            status_name(r.status), r.price_paid, r.max_rebate, r.paid,
                            r.first_point, r.deadline_ts, point.price, point.ts
                        ),
                        res.map(|_| ()),
                        want,
                    )
                }
                Op::Expire => {
                    let receipt = t.receipts[rng.below(t.receipts.len())];
                    let r: Receipt = fetch(&s, &receipt);
                    let want = first_err(&[
                        (r.status != ReceiptStatus::Open, AxiosError::NotOpen),
                        (
                            at < r.deadline_ts + merchant.claim_grace_secs,
                            AxiosError::NotExpiredYet,
                        ),
                    ]);
                    let res = ix::expire(&s, ExpireArgs::new(receipt));
                    (
                        format!(
                            "receipt {receipt} ({}, deadline {}) at {at}",
                            status_name(r.status),
                            r.deadline_ts
                        ),
                        res.map(|_| ()),
                        want,
                    )
                }
                Op::Warp => {
                    let open: Vec<Receipt> = t
                        .receipts
                        .iter()
                        .map(|k| fetch::<Receipt>(&s, k))
                        .filter(|r| r.status == ReceiptStatus::Open)
                        .collect();
                    // 40%: land on a window or grace boundary of an open receipt. The clock never goes back.
                    let target = if !open.is_empty() && !rng.chance(60) {
                        let d = open[rng.below(open.len())].deadline_ts;
                        let g = merchant.claim_grace_secs;
                        [d - 1, d, d + g - 1, d + g][rng.below(4)]
                    } else {
                        at
                    };
                    let to = if target > at {
                        target
                    } else {
                        at + rng.range(1, 30) as i64
                    };
                    set_clock(&s, to);
                    (format!("{at} -> {to} (+{}s)", to - at), Ok(()), Ok(()))
                }
                Op::Withdraw => {
                    // Never 0 (a D29 no-op). At most a tenth of available, so the vault never drains.
                    let amount = if rng.chance(25) {
                        available + rng.range(1, tusdc(2))
                    } else {
                        rng.range(1, (available / 10).max(1))
                    };
                    let want = first_err(&[(amount > available, AxiosError::ExceedsAvailable)]);
                    let res = ix::withdraw_available(&s, WithdrawAvailableArgs::new(amount));
                    if res.is_ok() && want.is_ok() {
                        m.withdrawn += amount;
                    }
                    (
                        format!("{amount} (available {available})"),
                        res.map(|_| ()),
                        want,
                    )
                }
            };

            let outcome = match &res {
                Ok(()) => "ok".to_string(),
                Err(e) => e.name().unwrap_or_else(|| format!("code {:?}", e.code)),
            };
            let wanted = want.map_or_else(|e| format!("{e:?}"), |()| "ok".to_string());
            log.push_back(format!(
                "#{step} {op:?} {args} -> {outcome} (want {wanted})"
            ));
            if log.len() > LOG_LEN {
                log.pop_front();
            }
            counts.entry(op).or_default()[usize::from(res.is_err())] += 1;

            match (&res, want) {
                // Before classifying, or a todo!() handler would look like a wrong error.
                (Err(e), _) if e.is_not_implemented() => skip(),
                (Ok(()), Ok(())) => {}
                (Ok(()), Err(w)) => fail(
                    seed,
                    step,
                    &log,
                    &format!("{op:?} succeeded, the spec requires {w:?}"),
                ),
                (Err(e), Ok(())) => fail(
                    seed,
                    step,
                    &log,
                    &format!("{op:?} failed, the spec requires success: {e}"),
                ),
                (Err(e), Err(w)) if e.code != Some(u32::from(w)) => fail(
                    seed,
                    step,
                    &log,
                    &format!("{op:?} failed with the wrong error, the spec requires {w:?}: {e}"),
                ),
                (Err(_), Err(_)) => {
                    if snapshot(&s, &t) != before {
                        fail(seed, step, &log, &format!("failed {op:?} changed state"));
                    }
                }
            }
            if let Err(msg) = check.and_then(|()| check_invariants(&s, &t, &m)) {
                fail(seed, step, &log, &msg);
            }
        }

        eprintln!("property test: seed {seed}, {steps} steps, outcomes per op [ok, err]:");
        for (op, [okc, errc]) in &counts {
            eprintln!("  {op:?}: {okc} ok, {errc} err");
        }
        if seed == DEFAULT_SEED && steps == DEFAULT_STEPS {
            for (op, _) in WEIGHTS.iter().filter(|(op, _)| *op != Op::Warp) {
                assert!(
                    counts.get(op).is_some_and(|c| c[0] > 0),
                    "vacuous run: {op:?} never succeeded with the default seed: {counts:?}"
                );
            }
            let claims_ok = counts.get(&Op::Claim).map_or(0, |c| c[0]);
            assert!(
                claims_ok >= 5,
                "vacuous run: only {claims_ok} successful claims with the default seed: {counts:?}"
            );
            assert!(
                counts.values().any(|c| c[1] > 0),
                "vacuous run: no op failed with the default seed: {counts:?}"
            );
        }
    });
}
