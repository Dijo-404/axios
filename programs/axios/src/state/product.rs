use anchor_lang::prelude::*;

/// Seeds `["product", merchant, sku]`, 84 bytes.
#[account]
#[derive(InitSpace)]
pub struct Product {
    pub merchant: Pubkey,
    pub sku: [u8; 16],
    pub price: u64,
    pub cap_bps: u16,
    pub window_secs: i64,
    pub point_count: u64,
    pub active: bool,
    pub bump: u8,
}
