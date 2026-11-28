//! Proves the harness against the bare skeleton (#21).
mod common;
use common::*;

use anchor_lang::solana_program::system_instruction;
use std::panic::{catch_unwind, AssertUnwindSafe};

fn sample_err(line: &str) -> TxErr {
    TxErr {
        code: None,
        logs: vec!["Program 9kNq invoke [1]".into(), line.into()],
    }
}

fn panics_with_skipped(f: impl FnOnce()) -> bool {
    catch_unwind(AssertUnwindSafe(f))
        .err()
        .is_some_and(|p| p.is::<Skipped>())
}

#[test]
fn smoke_program_is_executable() {
    let w = create_world();
    let program = w
        .svm
        .borrow()
        .get_account(&axios::id())
        .expect("program account");
    assert!(program.executable);
}

#[test]
fn smoke_mint_has_6_decimals_and_no_freeze_authority() {
    let w = create_world();
    let mint = fetch::<Mint>(&w, &w.mint);
    assert_eq!(mint.decimals, 6);
    assert!(mint.freeze_authority.is_none());
    assert_eq!(mint.mint_authority, Some(w.mint_authority.pubkey()).into());
}

#[test]
fn smoke_new_wallet_holds_tusdc() {
    let w = create_world();
    let k = new_wallet(&w, 10, tusdc(1000));
    assert_eq!(token_balance(&w, &ata(&w, &k.pubkey())), 1_000_000_000);
    assert_eq!(lamports(&w, &k.pubkey()), 10_000_000_000);
}

#[test]
fn smoke_clock() {
    let w = create_world();
    assert_eq!(now(&w), T0);
    warp(&w, 60);
    assert_eq!(now(&w), T0 + 60);
    set_clock(&w, T0 + 1_000);
    assert_eq!(now(&w), T0 + 1_000);
}

#[test]
fn smoke_fee_per_signature() {
    let w = create_world();
    let (from, to) = (new_wallet(&w, 1, 0), new_wallet(&w, 1, 0));
    let before = lamports(&w, &from.pubkey());
    let ix = system_instruction::transfer(&from.pubkey(), &to.pubkey(), 1);
    ok(send(&w, &[ix], &[&from]));
    assert_eq!(lamports(&w, &from.pubkey()), before - 1 - FEE_PER_SIGNATURE);
}

#[test]
fn smoke_identical_transactions_both_land() {
    let w = create_world();
    let (from, to) = (new_wallet(&w, 1, 0), new_wallet(&w, 1, 0));
    let ix = system_instruction::transfer(&from.pubkey(), &to.pubkey(), 1);
    ok(send(&w, &[ix.clone()], &[&from]));
    ok(send(&w, &[ix], &[&from]));
}

#[test]
fn smoke_tx_err_parsing_and_expect_err() {
    let not_open = TxErr {
        code: Some(6009),
        ..sample_err("Program log: AnchorError occurred. Error Code: NotOpen. Error Number: 6009. Error Message: Receipt is not open.")
    };
    assert_eq!(not_open.name().as_deref(), Some("NotOpen"));
    assert!(!not_open.is_not_implemented());
    expect_err(Err::<(), _>(not_open), &[AxiosError::NotOpen.into()]);

    let seeds = TxErr {
        code: Some(2006),
        ..sample_err("Program log: AnchorError caused by account: point. Error Code: ConstraintSeeds. Error Number: 2006. Error Message: A seeds constraint was violated.")
    };
    assert_eq!(seeds.name().as_deref(), Some("ConstraintSeeds"));
    expect_err(Err::<(), _>(seeds), &[ErrorCode::ConstraintSeeds.into()]);

    let uninit = || {
        TxErr {
        code: Some(3012),
        ..sample_err("Program log: AnchorError caused by account: policy. Error Code: AccountNotInitialized. Error Number: 3012. Error Message: The program expected this account to be already initialized.")
    }
    };
    assert_eq!(uninit().name().as_deref(), Some("AccountNotInitialized"));
    expect_err(
        Err::<(), _>(uninit()),
        &[ErrorCode::AccountNotInitialized.into()],
    );
    expect_err(Err::<(), _>(uninit()), &[3012]);

    let owner = TxErr {
        code: Some(2015),
        ..sample_err("Program log: AnchorError caused by account: buyer_ata. Error Code: ConstraintTokenOwner. Error Number: 2015. Error Message: A token owner constraint was violated.")
    };
    assert_eq!(owner.name().as_deref(), Some("ConstraintTokenOwner"));
    expect_err(Err::<(), _>(owner), &[2015, 3014, 2009]);

    // Wrong code and Ok both fail the assertion (with a normal panic, not a skip).
    let wrong = catch_unwind(|| expect_err(Err::<(), _>(uninit()), &[2006]));
    assert!(wrong.is_err_and(|p| !p.is::<Skipped>()));
    assert!(catch_unwind(|| expect_err(Ok::<(), TxErr>(()), &[3012])).is_err());

    let todo = || {
        TxErr {
        code: None,
        ..sample_err("Program log: panicked at programs/axios/src/instructions/claim.rs:30:5: not yet implemented")
    }
    };
    assert!(todo().is_not_implemented());
    assert_eq!(todo().name(), None);
    assert!(panics_with_skipped(|| {
        expect_err(Err::<(), _>(todo()), &[3012]);
    }));
    assert!(panics_with_skipped(|| ok(Err::<(), _>(todo()))));
    assert!(catch_unwind(|| ok(Err::<(), _>(uninit()))).is_err_and(|p| !p.is::<Skipped>()));
}

#[test]
fn smoke_axios_error_codes() {
    assert_eq!(u32::from(AxiosError::NotOpen), 6009);
    assert_eq!(
        format!(
            "custom program error: {:#x}",
            u32::from(AxiosError::NotOpen)
        ),
        "custom program error: 0x1779"
    );
    assert_eq!(u32::from(ErrorCode::AccountNotInitialized), 3012);
}

#[test]
fn smoke_initialize_merchant_accounts_pass_constraints() {
    let w = create_world();
    let authority = new_wallet(&w, 10, 0);
    if let Err(e) = ix::initialize_merchant(&w, InitializeMerchantArgs::new(&authority, 30)) {
        assert!(e.is_not_implemented(), "{e}");
    }
}

#[test]
fn smoke_scenario_account_sizes() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        assert_eq!(account_data(&s, &s.merchant).len(), 162);
        assert_eq!(account_data(&s, &s.product).len(), 84);
        assert_eq!(account_data(&s, &price_point_pda(&s.product, 0)).len(), 130);
        assert_eq!(token_balance(&s, &s.vault), tusdc(100));
        assert_eq!(fetch::<Product>(&s, &s.product).point_count, 1);
    })
}

#[test]
fn smoke_buy_opens_receipt() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        let Bought { receipt, .. } = ok(ix::buy(&s, BuyArgs::default()));
        assert_eq!(account_data(&s, &receipt).len(), 202);
        assert_eq!(fetch::<Merchant>(&s, &s.merchant).reserved, tusdc(4));
        let r = fetch::<Receipt>(&s, &receipt);
        assert_eq!(r.first_point, 1);
        assert!(r.status == ReceiptStatus::Open);
        assert_eq!(r.claim_delegate, Pubkey::default());
    })
}
