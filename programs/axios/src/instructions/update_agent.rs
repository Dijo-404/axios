use anchor_lang::prelude::*;

use crate::{constants::*, errors::AxiosError, state::*};

#[derive(Accounts)]
pub struct UpdateAgent<'info> {
    pub authority: Signer<'info>,
    #[account(seeds = [MERCHANT_SEED, merchant.authority.as_ref()], bump = merchant.bump,
        has_one = authority @ AxiosError::Unauthorized)]
    pub merchant: Account<'info, Merchant>,
    #[account(mut, seeds = [AGENT_SEED, merchant.key().as_ref(), policy.agent.as_ref()],
        bump = policy.bump, has_one = merchant)]
    pub policy: Account<'info, AgentPolicy>,
}

pub fn handler(
    ctx: Context<UpdateAgent>,
    max_drop_bps: u16,
    cooldown_secs: i64,
    active: bool,
) -> Result<()> {
    todo!()
}
