pub mod agent_budget;
pub mod agent_policy;
pub mod merchant;
pub mod price_point;
pub mod price_session;
pub mod product;
pub mod receipt;

pub use agent_budget::*;
pub use agent_policy::*;
pub use merchant::*;
pub use price_point::*;
pub use price_session::*;
pub use product::*;
pub use receipt::*;

#[cfg(test)]
mod tests {
    use super::*;
    use anchor_lang::prelude::*;

    #[test]
    fn account_sizes() {
        assert_eq!(8 + Merchant::INIT_SPACE, 162);
        assert_eq!(8 + Product::INIT_SPACE, 84);
        assert_eq!(8 + PricePoint::INIT_SPACE, 130);
        assert_eq!(8 + Receipt::INIT_SPACE, 202);
        assert_eq!(8 + AgentPolicy::INIT_SPACE, 100);
        assert_eq!(8 + PriceSession::INIT_SPACE, 116);
        assert_eq!(8 + AgentBudget::INIT_SPACE, 65);
    }

    #[test]
    fn memcmp_offsets() {
        let (merchant, product, buyer, delegate) = (
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
        );
        let receipt = Receipt {
            merchant,
            product,
            buyer,
            nonce: 1,
            price_paid: 2,
            max_rebate: 3,
            paid: 4,
            reserved: 5,
            first_point: 6,
            purchase_ts: 7,
            deadline_ts: 8,
            status: ReceiptStatus::Expired,
            bump: 9,
            claim_delegate: delegate,
        };
        let mut buf = Vec::new();
        receipt.try_serialize(&mut buf).unwrap();
        assert_eq!(buf.len(), 202);
        assert_eq!(buf[..8], *Receipt::DISCRIMINATOR);
        assert_eq!(buf[8..40], merchant.to_bytes());
        assert_eq!(buf[40..72], product.to_bytes());
        assert_eq!(buf[72..104], buyer.to_bytes());
        assert_eq!(buf[168], 2);
        assert_eq!(buf[170..202], delegate.to_bytes());

        let point = PricePoint {
            product,
            index: 1,
            price: 2,
            ts: 3,
            source: PriceSource::Oracle,
            signer: merchant,
            evidence: [7; 32],
            bump: 4,
        };
        let mut buf = Vec::new();
        point.try_serialize(&mut buf).unwrap();
        assert_eq!(buf.len(), 130);
        assert_eq!(buf[8..40], product.to_bytes());
        assert_eq!(buf[64], 1);
    }
}
