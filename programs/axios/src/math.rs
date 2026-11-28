use anchor_lang::prelude::*;

use crate::errors::AxiosError;

// Bodies by #13: u128 intermediates, round down, overflow -> AxiosError::MathOverflow.

pub fn max_rebate(price: u64, cap_bps: u16) -> Result<u64> {
    u128::from(price)
        .checked_mul(u128::from(cap_bps))
        .and_then(|v| v.checked_div(10_000))
        .and_then(|v| u64::try_from(v).ok())
        .ok_or_else(|| error!(AxiosError::MathOverflow))
}

pub fn owed(price_paid: u64, point_price: u64, max_rebate: u64) -> Result<u64> {
    // point_price > price_paid errors; the claim handler returns NoPriceDrop before calling this.
    price_paid
        .checked_sub(point_price)
        .map(|gap| gap.min(max_rebate))
        .ok_or_else(|| error!(AxiosError::MathOverflow))
}

/// owed.saturating_sub(paid)
pub fn payout(owed: u64, paid: u64) -> u64 {
    // D4: a worse point after a better one gives 0 (NothingToClaim), not MathOverflow.
    owed.saturating_sub(paid)
}

pub fn attest_floor(price: u64, max_drop_bps: u16) -> Result<u64> {
    10_000u128
        .checked_sub(u128::from(max_drop_bps))
        .and_then(|keep| keep.checked_mul(u128::from(price)))
        .and_then(|v| v.checked_div(10_000))
        .and_then(|v| u64::try_from(v).ok())
        .ok_or_else(|| error!(AxiosError::MathOverflow))
}

#[cfg(test)]
mod tests {
    use super::*;

    const P: u64 = 20_000_000;
    const R: u64 = 4_000_000;

    fn overflow() -> Error {
        AxiosError::MathOverflow.into()
    }

    #[test]
    fn demo() {
        assert_eq!(max_rebate(P, 2000).unwrap(), R);
        let o = owed(P, 16_000_000, R).unwrap();
        assert_eq!(o, 4_000_000);
        let pay = payout(o, 0);
        assert_eq!(pay, 4_000_000);
        assert_eq!(0 + pay, R); // Settled
    }

    #[test]
    fn cap_binds() {
        assert_eq!(owed(P, 12_000_000, R).unwrap(), 4_000_000);
    }

    #[test]
    fn partial_then_deeper() {
        let o1 = owed(P, 18_000_000, R).unwrap();
        let p1 = payout(o1, 0);
        assert_eq!((o1, p1), (2_000_000, 2_000_000));
        let o2 = owed(P, 16_000_000, R).unwrap();
        let p2 = payout(o2, p1);
        assert_eq!((o2, p2), (4_000_000, 2_000_000));
        assert_eq!(p1 + p2, R);
    }

    #[test]
    fn cut_then_restore() {
        assert_eq!(owed(P, 16_000_000, R).unwrap(), 4_000_000);
        assert_eq!(owed(P, 20_000_000, R).unwrap(), 0);
    }

    #[test]
    fn price_only_rises() {
        assert_eq!(owed(P, 22_000_000, R).unwrap_err(), overflow());
    }

    #[test]
    fn second_claim_after_settling() {
        assert_eq!(payout(4_000_000, 4_000_000), 0);
        assert_eq!(payout(0, 4_000_000), 0);
    }

    #[test]
    fn worse_point_after_better() {
        let paid = payout(owed(P, 16_000_000, R).unwrap(), 0);
        assert_eq!(paid, 4_000_000);
        assert_eq!(payout(owed(P, 18_000_000, R).unwrap(), paid), 0);
    }

    #[test]
    fn same_point_twice() {
        assert_eq!(payout(2_000_000, 2_000_000), 0);
    }

    #[test]
    fn oracle_points() {
        assert_eq!(owed(P, 17_000_000, R).unwrap(), 3_000_000);
        assert_eq!(owed(P, 15_000_000, R).unwrap(), 4_000_000);
    }

    #[test]
    fn demo_floor() {
        let floor = attest_floor(P, 2000).unwrap();
        assert_eq!(floor, 16_000_000);
        assert!(15_000_000 < floor);
        assert!(17_000_000 >= floor);
    }

    #[test]
    fn rounds_down() {
        assert_eq!(max_rebate(19_999_999, 2000).unwrap(), 3_999_999);
        assert_eq!(attest_floor(19_999_999, 2000).unwrap(), 15_999_999);
    }

    #[test]
    fn tiny_price() {
        assert_eq!(max_rebate(1, 2000).unwrap(), 0);
        assert_eq!(max_rebate(4, 2500).unwrap(), 1);
    }

    #[test]
    fn max_rebate_extremes() {
        assert_eq!(max_rebate(u64::MAX, 5000).unwrap(), 9_223_372_036_854_775_807);
        assert_eq!(max_rebate(u64::MAX, 10_000).unwrap(), u64::MAX);
        assert_eq!(max_rebate(u64::MAX, u16::MAX).unwrap_err(), overflow());
    }

    #[test]
    fn floor_extremes() {
        assert_eq!(attest_floor(u64::MAX, 0).unwrap(), u64::MAX);
        assert_eq!(attest_floor(u64::MAX, 5000).unwrap(), 9_223_372_036_854_775_807);
        assert_eq!(attest_floor(100, 10_000).unwrap(), 0);
        assert_eq!(attest_floor(100, 10_001).unwrap_err(), overflow());
    }

    #[test]
    fn owed_extremes() {
        assert_eq!(owed(u64::MAX, 0, u64::MAX).unwrap(), u64::MAX);
        assert_eq!(owed(u64::MAX, 0, 5).unwrap(), 5);
    }
}
