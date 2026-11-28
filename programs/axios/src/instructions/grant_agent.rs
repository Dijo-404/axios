use anchor_lang::prelude::*;

use crate::{constants::*, errors::AxiosError, state::*};

#[derive(Accounts)]
#[instruction(agent: Pubkey)]
pub struct GrantAgent<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(seeds = [MERCHANT_SEED, merchant.authority.as_ref()], bump = merchant.bump,
        has_one = authority @ AxiosError::Unauthorized)]
    pub merchant: Account<'info, Merchant>,
    #[account(init, payer = authority, space = 8 + AgentPolicy::INIT_SPACE,
        seeds = [AGENT_SEED, merchant.key().as_ref(), agent.as_ref()], bump)]
    pub policy: Account<'info, AgentPolicy>,
    pub system_program: Program<'info, System>,
}

pub fn handler(
    ctx: Context<GrantAgent>,
    agent: Pubkey,
    max_drop_bps: u16,
    cooldown_secs: i64,
) -> Result<()> {
    // D3: out-of-range bounds are InvalidTerms. max_drop_bps is u16, so only the upper bound needs a check.
    require!(max_drop_bps <= MAX_DROP_BPS, AxiosError::InvalidTerms);
    require!(cooldown_secs >= 0, AxiosError::InvalidTerms);

    let policy = &mut ctx.accounts.policy;
    // D5/D7: the Merchant PDA, which attest_price checks with has_one = merchant.
    policy.merchant = ctx.accounts.merchant.key();
    policy.agent = agent;
    policy.max_drop_bps = max_drop_bps;
    policy.cooldown_secs = cooldown_secs;
    // 0, not now: the first attestation must not wait a full cooldown.
    policy.last_attest_ts = 0;
    policy.attest_count = 0;
    policy.active = true;
    policy.bump = ctx.bumps.policy;

    emit!(crate::events::AgentGranted {
        merchant: policy.merchant,
        policy: policy.key(),
        agent,
        authority: ctx.accounts.authority.key(),
        max_drop_bps,
        cooldown_secs,
    });
    Ok(())
}
