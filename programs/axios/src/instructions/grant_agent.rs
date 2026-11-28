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
    todo!()
}
