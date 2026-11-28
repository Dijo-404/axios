use anchor_lang::prelude::*;

/// Seeds `["agent", merchant, agent]`, 100 bytes.
#[account]
#[derive(InitSpace)]
pub struct AgentPolicy {
    pub merchant: Pubkey,
    pub agent: Pubkey,
    pub max_drop_bps: u16,
    pub cooldown_secs: i64,
    pub last_attest_ts: i64,
    pub attest_count: u64,
    pub active: bool,
    pub bump: u8,
}
