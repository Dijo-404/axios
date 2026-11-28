//! Tests 6-10: point before purchase, window, grace, expire (#23). Every boundary at exact seconds.
mod common;
use common::*;

fn buy(s: &Scenario) -> (Pubkey, Receipt) {
    let Bought { receipt, .. } = ok(ix::buy(s, BuyArgs::default()));
    (receipt, fetch::<Receipt>(s, &receipt))
}

fn receipt(s: &Scenario, receipt: &Pubkey) -> Receipt {
    fetch::<Receipt>(s, receipt)
}

fn merchant_reserved(s: &Scenario) -> u64 {
    fetch::<Merchant>(s, &s.merchant).reserved
}

fn set_price(s: &Scenario, price: u64) -> NewPoint {
    ok(ix::set_price(s, SetPriceArgs::new(price)))
}

fn claim(s: &Scenario, receipt: Pubkey, k: u64) -> Tx<Sent> {
    ix::claim(s, ClaimArgs::new(receipt, k))
}

fn expire(s: &Scenario, receipt: Pubkey) -> Tx<Sent> {
    ix::expire(s, ExpireArgs::new(receipt))
}

#[test]
fn test_06_point_before_purchase() {
    skip_if_unimplemented(|| {
        // (a) Point #0 is the listing, created before the purchase.
        let s = scenario(DEMO);
        let (rc, r) = buy(&s);
        assert_eq!(r.first_point, 1);
        let before = account_data(&s, &rc);
        expect_err(claim(&s, rc, 0), &[AxiosError::PointBeforePurchase.into()]);
        assert_eq!(account_data(&s, &rc), before);

        // (b) An old lower price (#1) from before a later purchase at 20.
        let s = scenario(DEMO);
        assert_eq!(set_price(&s, tusdc(16)).index, 1);
        assert_eq!(set_price(&s, tusdc(20)).index, 2);
        let (rc, r) = buy(&s);
        assert_eq!(r.price_paid, tusdc(20));
        assert_eq!(r.first_point, 3);
        let before = account_data(&s, &rc);
        expect_err(claim(&s, rc, 1), &[AxiosError::PointBeforePurchase.into()]);
        assert_eq!(account_data(&s, &rc), before);
    })
}

#[test]
fn test_07_cut_after_deadline_drop_outside_window() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        let (rc, r) = buy(&s);
        assert_eq!(r.purchase_ts, T0);
        assert_eq!(r.deadline_ts, r.purchase_ts + 600);
        set_clock(&s, r.deadline_ts);
        let NewPoint { point, index, .. } = set_price(&s, tusdc(16));
        assert_eq!(fetch::<PricePoint>(&s, &point).ts, r.deadline_ts);
        // now == deadline is inside grace, so only check 2 can fail.
        expect_err(claim(&s, rc, index), &[AxiosError::DropOutsideWindow.into()]);
        let r = receipt(&s, &rc);
        assert!(r.status == ReceiptStatus::Open);
        assert_eq!(r.paid, 0);
        assert_eq!(r.reserved, tusdc(4));
    })
}

#[test]
fn extra_cut_at_deadline_minus_1_in_window() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        let (rc, r) = buy(&s);
        set_clock(&s, r.deadline_ts - 1);
        let NewPoint { point, index, .. } = set_price(&s, tusdc(16));
        assert_eq!(fetch::<PricePoint>(&s, &point).ts, r.deadline_ts - 1);
        let bal = token_balance(&s, &s.buyer_ata);
        ok(claim(&s, rc, index));
        assert_eq!(token_balance(&s, &s.buyer_ata), bal + tusdc(4));
        assert!(receipt(&s, &rc).status == ReceiptStatus::Settled);
    })
}

#[test]
fn test_08_claim_in_grace_then_window_closed() {
    skip_if_unimplemented(|| {
        // (a) Last second of grace: deadline + 29.
        let s = scenario(DEMO);
        let (rc, r) = buy(&s);
        let NewPoint { index, .. } = set_price(&s, tusdc(16));
        set_clock(&s, r.deadline_ts + 29);
        let bal = token_balance(&s, &s.buyer_ata);
        ok(claim(&s, rc, index));
        assert_eq!(token_balance(&s, &s.buyer_ata), bal + tusdc(4));
        assert!(receipt(&s, &rc).status == ReceiptStatus::Settled);

        // (b) deadline + 30: claim closed.
        let s = scenario(DEMO);
        let (rc, r) = buy(&s);
        let NewPoint { index, .. } = set_price(&s, tusdc(16));
        set_clock(&s, r.deadline_ts + 30);
        let bal = token_balance(&s, &s.buyer_ata);
        expect_err(claim(&s, rc, index), &[AxiosError::ClaimWindowClosed.into()]);
        let r = receipt(&s, &rc);
        assert!(r.status == ReceiptStatus::Open);
        assert_eq!(r.reserved, tusdc(4));
        assert_eq!(r.paid, 0);
        assert_eq!(token_balance(&s, &s.buyer_ata), bal);
    })
}

#[test]
fn test_09_expire_before_then_after() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        let (rc, r) = buy(&s);
        assert_eq!(merchant_reserved(&s), tusdc(4));
        let vault = token_balance(&s, &s.vault);
        let buyer = token_balance(&s, &s.buyer_ata);

        set_clock(&s, r.deadline_ts + 29);
        expect_err(expire(&s, rc), &[AxiosError::NotExpiredYet.into()]);
        assert!(receipt(&s, &rc).status == ReceiptStatus::Open);
        assert_eq!(merchant_reserved(&s), tusdc(4));

        set_clock(&s, r.deadline_ts + 30);
        ok(expire(&s, rc));
        assert_eq!(merchant_reserved(&s), 0);
        let r = receipt(&s, &rc);
        assert_eq!(r.reserved, 0);
        assert_eq!(r.paid, 0);
        assert!(r.status == ReceiptStatus::Expired);
        assert_eq!(token_balance(&s, &s.vault), vault);
        assert_eq!(token_balance(&s, &s.buyer_ata), buyer);
    })
}

#[test]
fn extra_partial_payout_then_expire() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        let (rc, r) = buy(&s);
        let NewPoint { index, .. } = set_price(&s, tusdc(18));
        let bal = token_balance(&s, &s.buyer_ata);
        ok(claim(&s, rc, index));
        assert_eq!(token_balance(&s, &s.buyer_ata), bal + tusdc(2));
        assert_eq!(merchant_reserved(&s), tusdc(2));
        assert!(receipt(&s, &rc).status == ReceiptStatus::Open);

        let vault = token_balance(&s, &s.vault);
        set_clock(&s, r.deadline_ts + 30);
        ok(expire(&s, rc));
        assert_eq!(merchant_reserved(&s), 0);
        let r = receipt(&s, &rc);
        assert_eq!(r.paid, tusdc(2));
        assert_eq!(r.reserved, 0);
        assert!(r.status == ReceiptStatus::Expired);
        assert_eq!(token_balance(&s, &s.vault), vault);
    })
}

#[test]
fn test_10_expire_twice_claim_after_expiry() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        let (rc, r) = buy(&s);
        let NewPoint { index, .. } = set_price(&s, tusdc(16));
        let vault = token_balance(&s, &s.vault);
        let buyer = token_balance(&s, &s.buyer_ata);

        set_clock(&s, r.deadline_ts + 30);
        ok(expire(&s, rc));
        expect_err(expire(&s, rc), &[AxiosError::NotOpen.into()]);
        // D4: status is checked before the claim window, so NotOpen, not ClaimWindowClosed.
        expect_err(claim(&s, rc, index), &[AxiosError::NotOpen.into()]);

        let r = receipt(&s, &rc);
        assert!(r.status == ReceiptStatus::Expired);
        assert_eq!(merchant_reserved(&s), 0);
        assert_eq!(token_balance(&s, &s.vault), vault);
        assert_eq!(token_balance(&s, &s.buyer_ata), buyer);
    })
}
