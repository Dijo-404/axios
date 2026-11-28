use anchor_lang::prelude::*;

// Bodies by #13: u128 intermediates, round down, overflow -> AxiosError::MathOverflow.

pub fn max_rebate(price: u64, cap_bps: u16) -> Result<u64> {
    todo!()
}

pub fn owed(price_paid: u64, point_price: u64, max_rebate: u64) -> Result<u64> {
    todo!()
}

/// owed.saturating_sub(paid)
pub fn payout(owed: u64, paid: u64) -> u64 {
    todo!()
}

pub fn attest_floor(price: u64, max_drop_bps: u16) -> Result<u64> {
    todo!()
}
