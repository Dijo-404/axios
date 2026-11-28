//! Spec tests 1–5 plus NoPriceDrop / NothingToClaim (#22). docs/AXIOS.md § Test plan.
mod common;
use common::*;

fn buy(s: &Scenario) -> Pubkey {
    ok(ix::buy(s, BuyArgs::default())).receipt
}

/// Returns the new point's index.
fn set_price(s: &Scenario, price: u64) -> u64 {
    ok(ix::set_price(s, SetPriceArgs::new(price))).index
}

fn claim(s: &Scenario, receipt: Pubkey, k: u64) -> Tx<Sent> {
    ix::claim(s, ClaimArgs::new(receipt, k))
}

/// Claims point `k`; asserts the vault paid exactly the buyer's gain and I3. Returns the gain.
fn claim_ok(s: &Scenario, receipt: Pubkey, k: u64) -> u64 {
    let (buyer0, vault0) = (token_balance(s, &s.buyer_ata), token_balance(s, &s.vault));
    ok(claim(s, receipt, k));
    let gain = token_balance(s, &s.buyer_ata) - buyer0;
    assert_eq!(vault0 - token_balance(s, &s.vault), gain, "vault pays the buyer's gain");
    let r: Receipt = fetch(s, &receipt);
    assert_eq!(r.paid + r.reserved, r.max_rebate, "I3: paid + reserved == max_rebate");
    gain
}

#[derive(Debug, PartialEq)]
struct Snap {
    vault: u64,
    buyer: u64,
    proceeds: u64,
    paid: u64,
    reserved: u64,
    status: u8,
    merchant_reserved: u64,
    total_paid: u64,
}

fn snap(s: &Scenario, receipt: Pubkey) -> Snap {
    let r: Receipt = fetch(s, &receipt);
    let m: Merchant = fetch(s, &s.merchant);
    Snap {
        vault: token_balance(s, &s.vault),
        buyer: token_balance(s, &s.buyer_ata),
        proceeds: token_balance(s, &s.proceeds),
        paid: r.paid,
        reserved: r.reserved,
        status: r.status as u8,
        merchant_reserved: m.reserved,
        total_paid: m.total_paid,
    }
}

/// Claim `k` gives `err` and leaves balances, receipt and merchant untouched.
fn claim_fails(s: &Scenario, receipt: Pubkey, k: u64, err: AxiosError) {
    let before = snap(s, receipt);
    expect_err(claim(s, receipt, k), &[err.into()]);
    assert_eq!(snap(s, receipt), before, "a failed claim changes nothing");
}

/// Test 1's steps and checks; returns the settled receipt.
fn happy_path(s: &Scenario) -> Pubkey {
    assert_eq!(token_balance(s, &s.vault), tusdc(100));

    let (proceeds0, buyer0) = (token_balance(s, &s.proceeds), token_balance(s, &s.buyer_ata));
    let receipt = buy(s);
    assert_eq!(token_balance(s, &s.proceeds) - proceeds0, tusdc(20));
    assert_eq!(buyer0 - token_balance(s, &s.buyer_ata), tusdc(20));
    assert_eq!(fetch::<Merchant>(s, &s.merchant).reserved, tusdc(4));
    let r: Receipt = fetch(s, &receipt);
    assert_eq!(r.price_paid, tusdc(20));
    assert_eq!(r.max_rebate, tusdc(4));
    assert_eq!(r.paid, 0);
    assert_eq!(r.reserved, tusdc(4));
    assert_eq!(r.first_point, 1);
    assert!(r.status == ReceiptStatus::Open);

    assert_eq!(set_price(s, tusdc(16)), 1);

    assert_eq!(claim_ok(s, receipt, 1), tusdc(4));
    let m: Merchant = fetch(s, &s.merchant);
    assert_eq!(m.reserved, 0);
    assert_eq!(m.total_paid, tusdc(4));
    let r: Receipt = fetch(s, &receipt);
    assert_eq!(r.paid, tusdc(4));
    assert_eq!(r.reserved, 0);
    assert!(r.status == ReceiptStatus::Settled);
    receipt
}

#[test]
fn test_01_happy_path() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        happy_path(&s);
    })
}

#[test]
fn test_02_claim_again() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        let receipt = happy_path(&s);
        claim_fails(&s, receipt, 1, AxiosError::NotOpen);
    })
}

#[test]
fn test_03_cap_binds() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        let receipt = buy(&s);
        let k = set_price(&s, tusdc(12));
        assert_eq!(claim_ok(&s, receipt, k), tusdc(4), "cap pays 4, not the gap of 8");
        assert!(fetch::<Receipt>(&s, &receipt).status == ReceiptStatus::Settled);
    })
}

#[test]
fn test_04_incremental() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        let receipt = buy(&s);

        let k1 = set_price(&s, tusdc(18));
        assert_eq!(k1, 1);
        assert_eq!(claim_ok(&s, receipt, k1), tusdc(2));
        let r: Receipt = fetch(&s, &receipt);
        assert!(r.status == ReceiptStatus::Open);
        assert_eq!(r.paid, tusdc(2));
        assert_eq!(r.reserved, tusdc(2));
        assert_eq!(fetch::<Merchant>(&s, &s.merchant).reserved, tusdc(2));

        let k2 = set_price(&s, tusdc(16));
        assert_eq!(k2, 2);
        assert_eq!(claim_ok(&s, receipt, k2), tusdc(2));
        let r: Receipt = fetch(&s, &receipt);
        assert!(r.status == ReceiptStatus::Settled);
        assert_eq!(r.reserved, 0);
        let m: Merchant = fetch(&s, &s.merchant);
        assert_eq!(m.reserved, 0);
        assert_eq!(m.total_paid, tusdc(4));
    })
}

#[test]
fn test_05_cut_restore_claim_point_1() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        let receipt = buy(&s);
        let cut = set_price(&s, tusdc(16));
        assert_eq!(cut, 1);
        assert_eq!(set_price(&s, tusdc(20)), 2);
        assert_eq!(fetch::<Product>(&s, &s.product).price, tusdc(20));

        assert_eq!(claim_ok(&s, receipt, cut), tusdc(4));
        assert!(fetch::<Receipt>(&s, &receipt).status == ReceiptStatus::Settled);
    })
}

#[test]
fn extra_price_only_rises_no_price_drop() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        let receipt = buy(&s);
        let k = set_price(&s, tusdc(22));
        claim_fails(&s, receipt, k, AxiosError::NoPriceDrop);
        let r: Receipt = fetch(&s, &receipt);
        assert!(r.status == ReceiptStatus::Open);
        assert_eq!(r.paid, 0);
        assert_eq!(r.reserved, tusdc(4));
    })
}

#[test]
fn extra_same_point_twice_nothing_to_claim() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        let receipt = buy(&s);
        let k = set_price(&s, tusdc(18));
        assert_eq!(claim_ok(&s, receipt, k), tusdc(2));
        claim_fails(&s, receipt, k, AxiosError::NothingToClaim);
        assert_eq!(fetch::<Receipt>(&s, &receipt).paid, tusdc(2));
    })
}

#[test]
fn extra_worse_point_after_better_nothing_to_claim() {
    skip_if_unimplemented(|| {
        let s = scenario(DEMO);
        let receipt = buy(&s);
        let worse = set_price(&s, tusdc(18));
        let better = set_price(&s, tusdc(17));
        assert_eq!(claim_ok(&s, receipt, better), tusdc(3));
        let r: Receipt = fetch(&s, &receipt);
        assert!(r.status == ReceiptStatus::Open);
        assert_eq!(r.reserved, tusdc(1));
        // owed 2 < paid 3: saturating, so NothingToClaim and not MathOverflow (D4).
        claim_fails(&s, receipt, worse, AxiosError::NothingToClaim);
    })
}
