use anchor_lang::prelude::*;

use crate::{constants::*, errors::AxiosError, events::PriceAttested, math, state::*};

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
    let now = Clock::get()?.unix_timestamp;
    let a = ctx.accounts;

    // Threat 12: revoked agents cannot attest
    require!(a.policy.active, AxiosError::AgentInactive);
    require!(observed < a.product.price, AxiosError::InvalidPrice);
    let floor = math::attest_floor(a.product.price, a.policy.max_drop_bps)?;
    // I9: never below the floor
    require!(observed >= floor, AxiosError::AttestBelowFloor);
    let next = a
        .policy
        .last_attest_ts
        .checked_add(a.policy.cooldown_secs)
        .ok_or(AxiosError::MathOverflow)?;
    // I9: one point per cooldown
    require!(now >= next, AxiosError::AttestCooldown);

    // I5: the point lives at index point_count (the PDA seed), written once, then the count advances.
    let index = a.product.point_count;
    a.point.set_inner(PricePoint {
        product: a.product.key(),
        index,
        price: observed,
        ts: now,
        source: PriceSource::Oracle,
        signer: a.agent.key(),
        evidence,
        bump: ctx.bumps.point,
    });
    a.product.point_count = index.checked_add(1).ok_or(AxiosError::MathOverflow)?;
    // Does not change product.price (spec 9)

    a.policy.last_attest_ts = now;
    a.policy.attest_count = a
        .policy
        .attest_count
        .checked_add(1)
        .ok_or(AxiosError::MathOverflow)?;

    emit!(PriceAttested {
        merchant: a.merchant.key(),
        product: a.product.key(),
        point: a.point.key(),
        policy: a.policy.key(),
        agent: a.agent.key(),
        index,
        observed,
        product_price: a.product.price,
        evidence,
        ts: now,
    });
    Ok(())
}
