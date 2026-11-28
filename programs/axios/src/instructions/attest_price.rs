use anchor_lang::prelude::*;

use crate::{constants::*, state::*};

#[derive(Accounts)]
pub struct AttestPrice<'info> {
    #[account(mut)]
    pub agent: Signer<'info>,
    #[account(seeds = [MERCHANT_SEED, merchant.authority.as_ref()], bump = merchant.bump)]
    pub merchant: Account<'info, Merchant>,
    #[account(mut, has_one = merchant)]
    pub product: Account<'info, Product>,
    // D5: policy derived from product.merchant, so another merchant's agent cannot attest here.
    #[account(mut, seeds = [AGENT_SEED, product.merchant.as_ref(), agent.key().as_ref()],
        bump = policy.bump, has_one = merchant)]
    pub policy: Account<'info, AgentPolicy>,
    #[account(init, payer = agent, space = 8 + PricePoint::INIT_SPACE,
        seeds = [POINT_SEED, product.key().as_ref(), &product.point_count.to_le_bytes()], bump)]
    pub point: Account<'info, PricePoint>,
    pub system_program: Program<'info, System>,
}

pub fn handler(ctx: Context<AttestPrice>, observed: u64, evidence: [u8; 32]) -> Result<()> {
    todo!()
}
