//! Tests 11–19 (#24): nobody can bend the rules. D1 and D2 correct rows 11 and 12.
mod common;
use common::*;

fn receipt_exists(s: &Scenario, nonce: u64) -> bool {
    account_exists(s, &receipt_pda(&s.product, &s.buyer.pubkey(), nonce))
}

#[test]
fn test_11_third_wallet_claims_unauthorized() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        let mallory = new_wallet(&s, 10, 0);
        let Bought { receipt, .. } = ok(ix::buy(&s, BuyArgs::default()));
        ok(ix::set_price(&s, SetPriceArgs::new(tusdc(16))));
        let buyer_before = token_balance(&s, &s.buyer_ata);
        let vault_before = token_balance(&s, &s.vault);

        // D1: the signer constraint, not seeds; the wrapper still passes the buyer's ATA.
        expect_err(
            ix::claim(
                &s,
                ClaimArgs {
                    signer: Some(&mallory),
                    ..ClaimArgs::new(receipt, 1)
                },
            ),
            &[AxiosError::Unauthorized.into()],
        );

        let r = fetch::<Receipt>(&s, &receipt);
        assert!(r.status == ReceiptStatus::Open);
        assert_eq!((r.paid, r.reserved), (0, tusdc(4)));
        assert_eq!(token_balance(&s, &s.buyer_ata), buyer_before);
        assert_eq!(token_balance(&s, &s.vault), vault_before);
        assert_eq!(token_balance(&s, &ata(&s, &mallory.pubkey())), 0);
        assert_eq!(fetch::<Merchant>(&s, &s.merchant).reserved, tusdc(4));
    })
}

#[test]
fn test_12_set_price_and_attest_guards() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        let unchanged = || {
            let p = fetch::<Product>(&s, &s.product);
            assert_eq!((p.price, p.point_count), (tusdc(20), 1));
            assert!(!account_exists(&s, &price_point_pda(&s.product, 1)));
        };

        // (a) D7: a stranger signing as authority against the real merchant.
        let mallory = new_wallet(&s, 10, 0);
        expect_err(
            ix::set_price(
                &s,
                SetPriceArgs {
                    authority: Some(&mallory),
                    ..SetPriceArgs::new(tusdc(16))
                },
            ),
            &[AxiosError::Unauthorized.into()],
        );
        unchanged();

        // (b) D2: no AgentPolicy at the wrapper's default PDA.
        let stranger = new_wallet(&s, 10, 0);
        expect_err(
            ix::attest_price(&s, AttestPriceArgs::new(&stranger, tusdc(17))),
            &[ErrorCode::AccountNotInitialized.into()],
        );
        unchanged();

        // (c) D2: revoked policy.
        let agent = new_wallet(&s, 10, 0);
        let Granted { policy, .. } = ok(ix::grant_agent(
            &s,
            GrantAgentArgs::new(agent.pubkey(), 2000, 60),
        ));
        ok(ix::update_agent(
            &s,
            UpdateAgentArgs::new(agent.pubkey(), 2000, 60, false),
        ));
        expect_err(
            ix::attest_price(&s, AttestPriceArgs::new(&agent, tusdc(17))),
            &[AxiosError::AgentInactive.into()],
        );
        unchanged();
        let pol = fetch::<AgentPolicy>(&s, &policy);
        assert!(!pol.active);
        assert_eq!((pol.attest_count, pol.last_attest_ts), (0, 0));
    })
}

#[test]
fn test_13_foreign_price_point_seeds() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        let Listed {
            product: product_b, ..
        } = ok(ix::list_product(
            &s,
            ListProductArgs::new("CAMKIT-02", tusdc(20), 2000, 600),
        ));
        // B#1 is a real PricePoint, so owner and discriminator pass and only seeds fail.
        ok(ix::set_price(
            &s,
            SetPriceArgs {
                product: Some(product_b),
                ..SetPriceArgs::new(tusdc(16))
            },
        ));
        let Bought { receipt, .. } = ok(ix::buy(&s, BuyArgs::default()));
        let buyer_before = token_balance(&s, &s.buyer_ata);
        let vault_before = token_balance(&s, &s.vault);

        expect_err(
            ix::claim(
                &s,
                ClaimArgs {
                    patch: patch(move |a: &mut axios::accounts::Claim| {
                        a.point = price_point_pda(&product_b, 1)
                    }),
                    ..ClaimArgs::new(receipt, 1)
                },
            ),
            &[ErrorCode::ConstraintSeeds.into()],
        );

        let r = fetch::<Receipt>(&s, &receipt);
        assert!(r.status == ReceiptStatus::Open);
        assert_eq!((r.paid, r.reserved), (0, tusdc(4)));
        assert_eq!(token_balance(&s, &s.buyer_ata), buyer_before);
        assert_eq!(token_balance(&s, &s.vault), vault_before);
        assert_eq!(fetch::<Merchant>(&s, &s.merchant).reserved, tusdc(4));
    })
}

#[test]
fn test_14_buy_insufficient_available() {
    skip_if_unimplemented(|| {
        // D3: underfund with 3, not 0.
        let s = scenario(Demo {
            fund: tusdc(3),
            ..DEMO
        });
        let buyer_before = token_balance(&s, &s.buyer_ata);
        let proceeds_before = token_balance(&s, &s.proceeds);

        expect_err(
            ix::buy(&s, BuyArgs::default()),
            &[AxiosError::InsufficientAvailable.into()],
        );
        assert!(!receipt_exists(&s, 0));
        assert_eq!(token_balance(&s, &s.buyer_ata), buyer_before);
        assert_eq!(token_balance(&s, &s.proceeds), proceeds_before);
        assert_eq!(token_balance(&s, &s.vault), tusdc(3));
        assert_eq!(fetch::<Merchant>(&s, &s.merchant).reserved, 0);

        let funder = new_wallet(&s, 10, tusdc(1));
        ok(ix::fund_vault(
            &s,
            FundVaultArgs {
                funder: Some(&funder),
                ..FundVaultArgs::new(tusdc(1))
            },
        ));
        assert_eq!(token_balance(&s, &s.vault), tusdc(4));

        // available == max_rebate exactly: the check is >=.
        let Bought { receipt, .. } = ok(ix::buy(&s, BuyArgs::default()));
        assert_eq!(fetch::<Receipt>(&s, &receipt).max_rebate, tusdc(4));
        assert_eq!(fetch::<Merchant>(&s, &s.merchant).reserved, tusdc(4));
        assert_eq!(token_balance(&s, &s.buyer_ata), buyer_before - tusdc(20));
        assert_eq!(token_balance(&s, &s.proceeds), proceeds_before + tusdc(20));
    })
}

#[test]
fn test_15_withdraw_available_plus_one_then_exact() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        ok(ix::buy(&s, BuyArgs::default()));
        assert_eq!(token_balance(&s, &s.vault), tusdc(100));
        assert_eq!(fetch::<Merchant>(&s, &s.merchant).reserved, tusdc(4));
        let proceeds_before = token_balance(&s, &s.proceeds);

        expect_err(
            ix::withdraw_available(&s, WithdrawAvailableArgs::new(tusdc(96) + 1)),
            &[AxiosError::ExceedsAvailable.into()],
        );
        assert_eq!(token_balance(&s, &s.vault), tusdc(100));
        assert_eq!(token_balance(&s, &s.proceeds), proceeds_before);

        ok(ix::withdraw_available(
            &s,
            WithdrawAvailableArgs::new(tusdc(96)),
        ));
        let reserved = fetch::<Merchant>(&s, &s.merchant).reserved;
        assert_eq!(token_balance(&s, &s.vault), reserved);
        assert_eq!(reserved, tusdc(4));
        assert_eq!(token_balance(&s, &s.proceeds), proceeds_before + tusdc(96));
    })
}

#[test]
fn extra_non_authority_withdraw_unauthorized() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        let mallory = new_wallet(&s, 10, 0);
        let proceeds_before = token_balance(&s, &s.proceeds);

        // D7: real merchant PDA, stranger as authority.
        expect_err(
            ix::withdraw_available(
                &s,
                WithdrawAvailableArgs {
                    authority: Some(&mallory),
                    ..WithdrawAvailableArgs::new(tusdc(1))
                },
            ),
            &[AxiosError::Unauthorized.into()],
        );
        assert_eq!(token_balance(&s, &s.vault), tusdc(100));
        assert_eq!(token_balance(&s, &s.proceeds), proceeds_before);
        assert_eq!(token_balance(&s, &ata(&s, &mallory.pubkey())), 0);
    })
}

#[test]
fn test_16_stale_expected_price() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        let quote = tusdc(20);
        ok(ix::set_price(&s, SetPriceArgs::new(tusdc(16))));
        let buyer_before = token_balance(&s, &s.buyer_ata);
        let proceeds_before = token_balance(&s, &s.proceeds);
        let unchanged = || {
            assert!(!receipt_exists(&s, 0));
            assert_eq!(token_balance(&s, &s.buyer_ata), buyer_before);
            assert_eq!(token_balance(&s, &s.proceeds), proceeds_before);
            assert_eq!(fetch::<Merchant>(&s, &s.merchant).reserved, 0);
        };

        // Price cut after the quote.
        expect_err(
            ix::buy(
                &s,
                BuyArgs {
                    nonce: Some(0),
                    expected_price: Some(quote),
                    ..Default::default()
                },
            ),
            &[AxiosError::PriceChanged.into()],
        );
        unchanged();

        // Raise between quote and signature.
        ok(ix::set_price(&s, SetPriceArgs::new(tusdc(25))));
        expect_err(
            ix::buy(
                &s,
                BuyArgs {
                    nonce: Some(0),
                    expected_price: Some(tusdc(16)),
                    ..Default::default()
                },
            ),
            &[AxiosError::PriceChanged.into()],
        );
        unchanged();

        let Bought { receipt, .. } = ok(ix::buy(
            &s,
            BuyArgs {
                expected_price: Some(tusdc(25)),
                ..Default::default()
            },
        ));
        assert_eq!(fetch::<Receipt>(&s, &receipt).price_paid, tusdc(25));
        assert_eq!(token_balance(&s, &s.buyer_ata), buyer_before - tusdc(25));
        assert_eq!(token_balance(&s, &s.proceeds), proceeds_before + tusdc(25));
    })
}

#[test]
fn test_17_buy_inactive_product() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        ok(ix::set_terms(&s, SetTermsArgs::new(2000, 600, false)));
        assert!(!fetch::<Product>(&s, &s.product).active);
        let buyer_before = token_balance(&s, &s.buyer_ata);
        let proceeds_before = token_balance(&s, &s.proceeds);

        expect_err(
            ix::buy(&s, BuyArgs::default()),
            &[AxiosError::ProductInactive.into()],
        );
        assert!(!receipt_exists(&s, 0));
        assert_eq!(token_balance(&s, &s.buyer_ata), buyer_before);
        assert_eq!(token_balance(&s, &s.proceeds), proceeds_before);
        assert_eq!(fetch::<Merchant>(&s, &s.merchant).reserved, 0);

        ok(ix::set_terms(&s, SetTermsArgs::new(2000, 600, true)));
        ok(ix::buy(&s, BuyArgs::default()));
        assert_eq!(token_balance(&s, &s.buyer_ata), buyer_before - tusdc(20));
    })
}

#[test]
fn test_18_set_terms_after_purchase_keeps_receipt_terms() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        let Bought { receipt: r1, .. } = ok(ix::buy(&s, BuyArgs::default()));
        let terms = |r: &Pubkey| {
            let r = fetch::<Receipt>(&s, r);
            (r.max_rebate, r.reserved, r.deadline_ts)
        };
        assert_eq!(terms(&r1), (tusdc(4), tusdc(4), T0 + 600));

        // In list_product bounds (D3): not 0 bps, not 59 s.
        ok(ix::set_terms(&s, SetTermsArgs::new(1000, 60, true)));
        assert_eq!(terms(&r1), (tusdc(4), tusdc(4), T0 + 600));
        assert_eq!(fetch::<Merchant>(&s, &s.merchant).reserved, tusdc(4));

        let Bought { receipt: r2, .. } = ok(ix::buy(&s, BuyArgs::default()));
        assert_eq!(terms(&r2), (tusdc(2), tusdc(2), T0 + 60));
        assert_eq!(fetch::<Merchant>(&s, &s.merchant).reserved, tusdc(6));

        set_clock(&s, T0 + 100);
        let NewPoint { index, .. } = ok(ix::set_price(&s, SetPriceArgs::new(tusdc(16))));
        let before = token_balance(&s, &s.buyer_ata);
        ok(ix::claim(&s, ClaimArgs::new(r1, index)));
        assert_eq!(token_balance(&s, &s.buyer_ata), before + tusdc(4));

        expect_err(
            ix::claim(&s, ClaimArgs::new(r2, index)),
            &[AxiosError::DropOutsideWindow.into()],
        );
        assert_eq!(token_balance(&s, &s.buyer_ata), before + tusdc(4));
        let r = fetch::<Receipt>(&s, &r2);
        assert!(r.status == ReceiptStatus::Open);
        assert_eq!((r.paid, r.reserved), (0, tusdc(2)));
        assert_eq!(fetch::<Merchant>(&s, &s.merchant).reserved, tusdc(2));
    })
}

#[test]
fn test_19_close_receipt_open_then_settled() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        let Bought { receipt, .. } = ok(ix::buy(&s, BuyArgs::default()));
        let close = || {
            ix::close_receipt(
                &s,
                CloseReceiptArgs {
                    closer: Some(&s.buyer),
                    ..CloseReceiptArgs::new(receipt)
                },
            )
        };

        expect_err(close(), &[AxiosError::NotOpen.into()]);
        assert!(account_exists(&s, &receipt));
        assert!(fetch::<Receipt>(&s, &receipt).status == ReceiptStatus::Open);

        ok(ix::set_price(&s, SetPriceArgs::new(tusdc(16))));
        ok(ix::claim(&s, ClaimArgs::new(receipt, 1)));
        assert!(fetch::<Receipt>(&s, &receipt).status == ReceiptStatus::Settled);

        let rent = lamports(&s, &receipt);
        assert_eq!(rent, 2_296_800); // (128 + 202) × 6,960
        let before = lamports(&s, &s.buyer.pubkey());
        ok(close());
        assert!(!account_exists(&s, &receipt));
        // The buyer signs, so it is the fee payer.
        assert_eq!(
            lamports(&s, &s.buyer.pubkey()),
            before + rent - FEE_PER_SIGNATURE
        );
    })
}

#[test]
fn extra_third_party_closes_expired_rent_to_buyer() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        let mallory = new_wallet(&s, 10, 0);
        let Bought { receipt, .. } = ok(ix::buy(&s, BuyArgs::default()));
        let r = fetch::<Receipt>(&s, &receipt);
        set_clock(&s, r.deadline_ts + DEMO.grace_secs);
        ok(ix::expire(&s, ExpireArgs::new(receipt)));
        assert!(fetch::<Receipt>(&s, &receipt).status == ReceiptStatus::Expired);

        let rent = lamports(&s, &receipt);
        let buyer_before = lamports(&s, &s.buyer.pubkey());
        let mallory_before = lamports(&s, &mallory.pubkey());
        ok(ix::close_receipt(
            &s,
            CloseReceiptArgs {
                closer: Some(&mallory),
                ..CloseReceiptArgs::new(receipt)
            },
        ));
        assert!(!account_exists(&s, &receipt));
        assert_eq!(lamports(&s, &s.buyer.pubkey()), buyer_before + rent);
        assert_eq!(
            lamports(&s, &mallory.pubkey()),
            mallory_before - FEE_PER_SIGNATURE
        );
    })
}
