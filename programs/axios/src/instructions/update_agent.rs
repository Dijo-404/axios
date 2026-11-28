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
    // D3: same bounds as grant_agent.
    require!(max_drop_bps <= MAX_DROP_BPS, AxiosError::InvalidTerms);
    require!(cooldown_secs >= 0, AxiosError::InvalidTerms);

    // Only the bounds and the switch change: last_attest_ts and attest_count keep the agent's real history.
    // active = false revokes at once; active = true re-enables.
    let policy = &mut ctx.accounts.policy;
    policy.max_drop_bps = max_drop_bps;
    policy.cooldown_secs = cooldown_secs;
    policy.active = active;

    emit!(crate::events::AgentUpdated {
        merchant: policy.merchant,
        policy: policy.key(),
        agent: policy.agent,
        authority: ctx.accounts.authority.key(),
        max_drop_bps,
        cooldown_secs,
        active,
    });
    Ok(())
}
