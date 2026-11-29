use anchor_lang::prelude::*;

use crate::{constants::*, errors::AxiosError, state::*};

#[derive(Accounts)]
pub struct SetAgentBudget<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(seeds = [MERCHANT_SEED, merchant.authority.as_ref()], bump = merchant.bump,
        has_one = authority @ AxiosError::Unauthorized)]
    pub merchant: Account<'info, Merchant>,
    #[account(seeds = [AGENT_SEED, merchant.key().as_ref(), policy.agent.as_ref()],
        bump = policy.bump, has_one = merchant)]
    pub policy: Account<'info, AgentPolicy>,
    #[account(init_if_needed, payer = authority, space = 8 + AgentBudget::INIT_SPACE,
        seeds = [BUDGET_SEED, policy.key().as_ref()], bump)]
    pub budget: Account<'info, AgentBudget>,
    pub system_program: Program<'info, System>,
}

pub fn handler(ctx: Context<SetAgentBudget>, max_reserved: u64, max_attests_per_day: u32) -> Result<()> {
    // 0 would block the agent as soon as anything is reserved; update_agent(active = false) is the revoke.
    require!(max_reserved > 0, AxiosError::InvalidTerms);

    // On update, day_start and attests_today keep the real usage, so re-setting cannot buy extra attests.
    let budget = &mut ctx.accounts.budget;
    budget.policy = ctx.accounts.policy.key();
    budget.max_reserved = max_reserved;
    budget.max_attests_per_day = max_attests_per_day;
    budget.bump = ctx.bumps.budget;

    emit!(crate::events::AgentBudgetSet {
        merchant: ctx.accounts.merchant.key(),
        policy: budget.policy,
        budget: budget.key(),
        authority: ctx.accounts.authority.key(),
        max_reserved,
        max_attests_per_day,
    });
    Ok(())
}
