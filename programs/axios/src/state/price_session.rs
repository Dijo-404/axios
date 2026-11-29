use anchor_lang::prelude::*;

#[constant]
pub const SESSION_SEED: &[u8] = b"session";

/// Seeds `["session", merchant, session_key]`, 116 bytes. A hot key allowed bounded price changes.
#[account]
#[derive(InitSpace)]
pub struct PriceSession {
    pub merchant: Pubkey,
    pub session_key: Pubkey,
    /// Max cut per call, relative to the product's current price.
    pub max_cut_bps: u16,
    /// Absolute floor for any price the session sets.
    pub min_price: u64,
    pub expires_at: i64,
    pub active: bool,
    pub uses: u32,
    /// Min seconds between session price changes.
    pub cooldown_secs: i64,
    pub last_set_ts: i64,
    /// Lifetime cap on `uses`; 0 = unlimited.
    pub max_uses: u32,
    pub bump: u8,
}
