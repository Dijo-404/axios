//! Invariant checks and the state snapshot for the property test (#26). Pulled in with `#[path]`.
#![allow(dead_code)]

use crate::common::*;

/// LiteSVM cannot list program accounts, so the test records every address it creates.
pub struct Tracked {
    pub merchant: Pubkey,
    pub vault: Pubkey,
    pub proceeds: Pubkey,
    pub products: Vec<Pubkey>,
    pub receipts: Vec<Pubkey>,
    pub policies: Vec<Pubkey>,
    pub buyer_atas: Vec<Pubkey>,
}

/// Token flows the program cannot report itself.
pub struct Model {
    pub funded: u64,
    pub withdrawn: u64,
    pub paid_to_buyers: u64,
}

pub fn check_invariants(w: &World, t: &Tracked, m: &Model) -> Result<(), String> {
    let merchant: Merchant = fetch(w, &t.merchant);
    let vault = token_balance(w, &t.vault);

    let mut open_reserved: u64 = 0;
    for key in &t.receipts {
        let r: Receipt = fetch(w, key);
        if r.status == ReceiptStatus::Open {
            open_reserved += r.reserved;
        }
        let i3 = match r.status {
            ReceiptStatus::Open => r.paid.checked_add(r.reserved) == Some(r.max_rebate),
            ReceiptStatus::Settled => r.paid == r.max_rebate && r.reserved == 0,
            ReceiptStatus::Expired => r.reserved == 0,
        };
        if !i3 {
            return Err(format!(
                "I3 violated: receipt {key} status {} paid {} reserved {} max_rebate {}",
                status_name(r.status),
                r.paid,
                r.reserved,
                r.max_rebate
            ));
        }
        if !(r.paid <= r.max_rebate && r.max_rebate <= r.price_paid) {
            return Err(format!(
                "I4 violated: receipt {key} paid {} max_rebate {} price_paid {}",
                r.paid, r.max_rebate, r.price_paid
            ));
        }
    }
    if merchant.reserved != open_reserved {
        return Err(format!(
            "I1 violated: merchant.reserved {} != sum of open receipt.reserved {open_reserved}",
            merchant.reserved
        ));
    }
    if vault < merchant.reserved {
        return Err(format!(
            "I2 violated: vault {vault} < merchant.reserved {}",
            merchant.reserved
        ));
    }
    if merchant.total_paid != m.paid_to_buyers {
        return Err(format!(
            "I7 violated: merchant.total_paid {} != paid to buyers {}",
            merchant.total_paid, m.paid_to_buyers
        ));
    }
    let expected_vault = m
        .funded
        .checked_sub(m.withdrawn)
        .and_then(|v| v.checked_sub(merchant.total_paid));
    if expected_vault != Some(vault) {
        return Err(format!(
            "I7 violated: vault {vault} != funded {} - withdrawn {} - total_paid {}",
            m.funded, m.withdrawn, merchant.total_paid
        ));
    }
    Ok(())
}

/// Raw program account data plus token amounts. SOL lamports are excluded: failing txs still pay fees.
pub fn snapshot(w: &World, t: &Tracked) -> Vec<u8> {
    let mut out = account_data(w, &t.merchant);
    for product in &t.products {
        out.extend(account_data(w, product));
        let p: Product = fetch(w, product);
        for k in 0..p.point_count {
            out.extend(account_data(w, &price_point_pda(product, k)));
        }
    }
    for key in t.receipts.iter().chain(&t.policies) {
        out.extend(account_data(w, key));
    }
    for key in [&t.vault, &t.proceeds].into_iter().chain(&t.buyer_atas) {
        out.extend(token_balance(w, key).to_le_bytes());
    }
    out
}

pub fn status_name(s: ReceiptStatus) -> &'static str {
    match s {
        ReceiptStatus::Open => "Open",
        ReceiptStatus::Settled => "Settled",
        ReceiptStatus::Expired => "Expired",
    }
}
