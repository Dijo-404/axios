use anchor_lang::prelude::*;

/// Seeds `["merchant", authority]`, 162 bytes.
#[account]
#[derive(InitSpace)]
pub struct Merchant {
    pub authority: Pubkey,
    pub mint: Pubkey,
    pub vault: Pubkey,
    pub proceeds: Pubkey,
    pub reserved: u64,
    pub total_paid: u64,
    pub claim_grace_secs: i64,
    pub bump: u8,
    pub vault_bump: u8,
}
