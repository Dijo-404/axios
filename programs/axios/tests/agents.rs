//! Agent bounds, tests 21–27 plus the D5 cross-merchant attest (#25).
mod common;
use common::*;

/// DEMO product plus a Market Watch agent granted 2000 bps / 60 s on merchant A.
fn agent_scenario() -> (Scenario, Keypair) {
    let s = scenario(DEMO);
    // The agent pays PricePoint rent.
    let agent = new_wallet(&s, 1, 0);
    ok(ix::grant_agent(
        &s,
        GrantAgentArgs::new(agent.pubkey(), 2000, 60),
    ));
    (s, agent)
}

fn policy(s: &Scenario, agent: &Keypair) -> AgentPolicy {
    fetch::<AgentPolicy>(s, &agent_policy_pda(&s.merchant, &agent.pubkey()))
}

fn product(s: &Scenario) -> Product {
    fetch::<Product>(s, &s.product)
}

fn receipt(s: &Scenario, receipt: &Pubkey) -> Receipt {
    fetch::<Receipt>(s, receipt)
}

fn attest(s: &Scenario, agent: &Keypair, observed: u64) -> Tx<NewPoint> {
    ix::attest_price(s, AttestPriceArgs::new(agent, observed))
}

/// DEMO product bought with `keeper` as claim delegate.
fn delegate_scenario() -> (Scenario, Keypair, Pubkey) {
    let s = scenario(DEMO);
    let keeper = new_wallet(&s, 10, 0);
    let Bought { receipt: r, .. } = ok(ix::buy(
        &s,
        BuyArgs {
            claim_delegate: Some(keeper.pubkey()),
            ..Default::default()
        },
    ));
    assert_eq!(receipt(&s, &r).claim_delegate, keeper.pubkey());
    (s, keeper, r)
}

#[test]
fn test_21_attest_below_floor() {
    skip_if_unimplemented(|| {
        let (s, agent) = agent_scenario();
        expect_err(
            attest(&s, &agent, tusdc(15)),
            &[AxiosError::AttestBelowFloor.into()],
        );
        assert_eq!(product(&s).point_count, 1);
        assert_eq!(policy(&s, &agent).attest_count, 0);

        // Floor is inclusive: 20 × (10000 − 2000) / 10000 = 16. A failed attest does not move the cooldown.
        let NewPoint { index, .. } = ok(attest(&s, &agent, tusdc(16)));
        assert_eq!(index, 1);
        assert_eq!(product(&s).point_count, 2);
        assert_eq!(product(&s).price, tusdc(20));
        assert_eq!(policy(&s, &agent).attest_count, 1);
    })
}

#[test]
fn test_22_cooldown() {
    skip_if_unimplemented(|| {
        let (s, agent) = agent_scenario();
        let NewPoint { point, index, .. } = ok(ix::attest_price(
            &s,
            AttestPriceArgs {
                evidence: Some([7; 32]),
                ..AttestPriceArgs::new(&agent, tusdc(17))
            },
        ));
        assert_eq!(index, 1);
        let p = fetch::<PricePoint>(&s, &point);
        assert!(p.source == PriceSource::Oracle);
        assert_eq!(p.signer, agent.pubkey());
        assert_eq!(p.price, tusdc(17));
        assert_eq!(p.evidence, [7; 32]);
        assert_eq!(p.ts, now(&s));
        assert_eq!(p.product, s.product);
        assert_eq!(p.index, 1);
        let pr = product(&s);
        assert_eq!(pr.price, tusdc(20));
        assert_eq!(pr.point_count, 2);
        let pol = policy(&s, &agent);
        assert_eq!(pol.last_attest_ts, now(&s));
        assert_eq!(pol.attest_count, 1);

        warp(&s, 59);
        expect_err(
            attest(&s, &agent, tusdc(18)),
            &[AxiosError::AttestCooldown.into()],
        );
        assert_eq!(product(&s).price, tusdc(20));
        assert_eq!(product(&s).point_count, 2);
        assert_eq!(policy(&s, &agent).attest_count, 1);

        // Exactly last_attest_ts + 60: the cooldown is inclusive.
        warp(&s, 1);
        assert_eq!(now(&s), pol.last_attest_ts + 60);
        let NewPoint { index, .. } = ok(attest(&s, &agent, tusdc(18)));
        assert_eq!(index, 2);
        assert_eq!(product(&s).price, tusdc(20));
        assert_eq!(product(&s).point_count, 3);
        let pol = policy(&s, &agent);
        assert_eq!(pol.attest_count, 2);
        assert_eq!(pol.last_attest_ts, now(&s));
    })
}

#[test]
fn test_23_revoked_agent_and_key_without_policy() {
    skip_if_unimplemented(|| {
        let (s, agent) = agent_scenario();
        ok(ix::update_agent(
            &s,
            UpdateAgentArgs::new(agent.pubkey(), 2000, 60, false),
        ));
        assert!(!policy(&s, &agent).active);
        expect_err(
            attest(&s, &agent, tusdc(17)),
            &[AxiosError::AgentInactive.into()],
        );

        let stranger = new_wallet(&s, 10, 0);
        expect_err(
            attest(&s, &stranger, tusdc(17)),
            &[ErrorCode::AccountNotInitialized.into()],
        );

        assert_eq!(product(&s).point_count, 1);
        assert!(!account_exists(&s, &price_point_pda(&s.product, 1)));
        assert_eq!(policy(&s, &agent).attest_count, 0);
    })
}

#[test]
fn test_24_oracle_point_claimable() {
    skip_if_unimplemented(|| {
        let (s, agent) = agent_scenario();
        let Bought { receipt: r, .. } = ok(ix::buy(&s, BuyArgs::default()));
        let rc = receipt(&s, &r);
        assert_eq!(rc.first_point, 1);
        assert_eq!(rc.price_paid, 20_000_000);
        assert_eq!(rc.max_rebate, 4_000_000);
        let NewPoint { index, .. } = ok(attest(&s, &agent, tusdc(17)));
        assert_eq!(index, 1);

        let buyer = token_balance(&s, &s.buyer_ata);
        let vault = token_balance(&s, &s.vault);
        let reserved = fetch::<Merchant>(&s, &s.merchant).reserved;
        ok(ix::claim(&s, ClaimArgs::new(r, 1)));
        assert_eq!(token_balance(&s, &s.buyer_ata), buyer + 3_000_000);
        assert_eq!(token_balance(&s, &s.vault), vault - 3_000_000);
        let rc = receipt(&s, &r);
        assert_eq!(rc.paid, tusdc(3));
        assert_eq!(rc.reserved, tusdc(1));
        assert!(rc.status == ReceiptStatus::Open);
        let m = fetch::<Merchant>(&s, &s.merchant);
        assert_eq!(m.total_paid, 3_000_000);
        assert_eq!(m.reserved, reserved - 3_000_000);
        assert_eq!(m.reserved, tusdc(1));
    })
}

#[test]
fn test_25_delegate_signs_claim() {
    skip_if_unimplemented(|| {
        let (s, keeper, r) = delegate_scenario();
        ok(ix::set_price(&s, SetPriceArgs::new(tusdc(16))));
        let keeper_ata = ata(&s, &keeper.pubkey());
        let buyer_tokens = token_balance(&s, &s.buyer_ata);
        let keeper_tokens = token_balance(&s, &keeper_ata);
        let keeper_lamports = lamports(&s, &keeper.pubkey());
        let buyer_lamports = lamports(&s, &s.buyer.pubkey());
        assert_eq!(keeper_tokens, 0);

        ok(ix::claim(
            &s,
            ClaimArgs {
                signer: Some(&keeper),
                ..ClaimArgs::new(r, 1)
            },
        ));

        assert_eq!(token_balance(&s, &s.buyer_ata), buyer_tokens + tusdc(4));
        assert_eq!(token_balance(&s, &keeper_ata), keeper_tokens);
        // The keeper is the only signer, so it is the fee payer and pays nothing else.
        assert_eq!(
            lamports(&s, &keeper.pubkey()),
            keeper_lamports - FEE_PER_SIGNATURE
        );
        assert_eq!(lamports(&s, &s.buyer.pubkey()), buyer_lamports);
        assert!(receipt(&s, &r).status == ReceiptStatus::Settled);
    })
}

#[test]
fn test_26_delegate_own_token_account() {
    skip_if_unimplemented(|| {
        let (s, keeper, r) = delegate_scenario();
        ok(ix::set_price(&s, SetPriceArgs::new(tusdc(16))));
        let keeper_ata = ata(&s, &keeper.pubkey());
        let balances =
            |s: &Scenario| [s.buyer_ata, keeper_ata, s.vault].map(|a| token_balance(s, &a));
        let before = balances(&s);

        // signer stays the keeper so only the buyer_ata constraint can fail.
        expect_err(
            ix::claim(
                &s,
                ClaimArgs {
                    signer: Some(&keeper),
                    patch: patch(move |a: &mut axios::accounts::Claim| a.buyer_ata = keeper_ata),
                    ..ClaimArgs::new(r, 1)
                },
            ),
            &[2015, 3014, 2009],
        );

        assert_eq!(balances(&s), before);
        assert!(receipt(&s, &r).status == ReceiptStatus::Open);
    })
}

#[test]
fn test_27_removed_delegate_and_non_buyer_set_delegate() {
    skip_if_unimplemented(|| {
        let (s, keeper, r) = delegate_scenario();
        ok(ix::set_claim_delegate(
            &s,
            SetClaimDelegateArgs::new(r, None),
        ));
        assert_eq!(receipt(&s, &r).claim_delegate, Pubkey::default());

        ok(ix::set_price(&s, SetPriceArgs::new(tusdc(16))));
        expect_err(
            ix::claim(
                &s,
                ClaimArgs {
                    signer: Some(&keeper),
                    ..ClaimArgs::new(r, 1)
                },
            ),
            &[AxiosError::Unauthorized.into()],
        );

        let mallory = new_wallet(&s, 10, 0);
        expect_err(
            ix::set_claim_delegate(
                &s,
                SetClaimDelegateArgs {
                    buyer: Some(&mallory),
                    ..SetClaimDelegateArgs::new(r, Some(mallory.pubkey()))
                },
            ),
            &[AxiosError::Unauthorized.into()],
        );
        assert_eq!(receipt(&s, &r).claim_delegate, Pubkey::default());
    })
}

#[test]
fn extra_cross_merchant_attest_fails() {
    skip_if_unimplemented(|| {
        let (s, agent) = agent_scenario();
        let m_b = new_merchant(&s, 30, DEMO.fund);
        let Listed { product: p_b, .. } = ok(ix::list_product(
            &s,
            ListProductArgs {
                authority: Some(&m_b.authority),
                merchant: Some(m_b.merchant),
                ..ListProductArgs::new("CAMKIT-01", tusdc(20), 2000, 600)
            },
        ));
        let policy_a = agent_policy_pda(&s.merchant, &agent.pubkey());
        // ConstraintHasOne, ConstraintSeeds, AccountNotInitialized: which fires first depends on Anchor's order.
        let rejected = [2001, 2006, 3012];

        // (i) B's product and merchant with A's policy swapped in.
        expect_err(
            ix::attest_price(
                &s,
                AttestPriceArgs {
                    product: Some(p_b),
                    merchant: Some(m_b.merchant),
                    patch: patch(move |a: &mut axios::accounts::AttestPrice| a.policy = policy_a),
                    ..AttestPriceArgs::new(&agent, tusdc(17))
                },
            ),
            &rejected,
        );
        // (ii) B's product; the policy derived for B does not exist.
        expect_err(
            ix::attest_price(
                &s,
                AttestPriceArgs {
                    product: Some(p_b),
                    ..AttestPriceArgs::new(&agent, tusdc(17))
                },
            ),
            &rejected,
        );
        // (iii) B's product passed with merchant A (and so A's policy).
        expect_err(
            ix::attest_price(
                &s,
                AttestPriceArgs {
                    product: Some(p_b),
                    merchant: Some(s.merchant),
                    ..AttestPriceArgs::new(&agent, tusdc(17))
                },
            ),
            &rejected,
        );

        assert_eq!(fetch::<Product>(&s, &p_b).point_count, 1);
        assert_eq!(policy(&s, &agent).attest_count, 0);
    })
}
