use anchor_lang::prelude::*;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum ReceiptStatus {
    Open,
    Settled,
    Expired,
}

/// Seeds `["receipt", product, buyer, nonce.to_le_bytes()]`, 202 bytes.
#[account]
#[derive(InitSpace)]
pub struct Receipt {
    pub merchant: Pubkey,
    pub product: Pubkey,
    pub buyer: Pubkey,
    pub nonce: u64,
    pub price_paid: u64,
    pub max_rebate: u64,
    pub paid: u64,
    pub reserved: u64,
    pub first_point: u64,
    pub purchase_ts: i64,
    pub deadline_ts: i64,
    pub status: ReceiptStatus,
    pub bump: u8,
    /// Pubkey::default() = none. Not an Option: it must stay 32 bytes at offset 170 (D8).
    pub claim_delegate: Pubkey,
}
