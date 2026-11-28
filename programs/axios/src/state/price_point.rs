use anchor_lang::prelude::*;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum PriceSource {
    Store,
    Oracle,
}

/// Seeds `["point", product, index.to_le_bytes()]`, 130 bytes. Never written after creation.
#[account]
#[derive(InitSpace)]
pub struct PricePoint {
    pub product: Pubkey,
    pub index: u64,
    pub price: u64,
    pub ts: i64,
    pub source: PriceSource,
    pub signer: Pubkey,
    pub evidence: [u8; 32],
    pub bump: u8,
}
