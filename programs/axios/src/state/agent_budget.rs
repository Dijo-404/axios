use anchor_lang::prelude::*;

/// Seeds `["budget", agent_policy]`, 65 bytes. Optional exposure cap on one agent, set by the merchant.
/// A separate account so the live AgentPolicy layout stays unchanged.
#[account]
#[derive(InitSpace)]
pub struct AgentBudget {
    pub policy: Pubkey,
    /// tUSDC base units: the agent may attest only while merchant.reserved <= max_reserved.
    pub max_reserved: u64,
    /// 0 = unlimited.
    pub max_attests_per_day: u32,
    /// Start of the current UTC day window.
    pub day_start: i64,
    pub attests_today: u32,
    pub bump: u8,
}
