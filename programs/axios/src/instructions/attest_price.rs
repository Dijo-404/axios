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
    /// CHECK: the AgentBudget PDA for this policy, fixed by seeds so a client cannot omit or swap it.
    /// Empty (never set) means no extra cap; otherwise enforce_budget checks owner and discriminator.
    /// Last on purpose: the pre-budget program ignores a trailing account, so new clients work on both.
    #[account(mut, seeds = [BUDGET_SEED, policy.key().as_ref()], bump)]
    pub agent_budget: UncheckedAccount<'info>,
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
    enforce_budget(&a.agent_budget, a.merchant.reserved, now)?;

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

/// Exposure cap: a leaked agent key can unlock at most max_reserved of outstanding rebate, and at most
/// max_attests_per_day points per UTC day. No budget account means the policy bounds alone apply.
fn enforce_budget(info: &AccountInfo, reserved: u64, now: i64) -> Result<()> {
    if info.data_is_empty() {
        return Ok(());
    }
    require_keys_eq!(*info.owner, crate::ID, ErrorCode::AccountOwnedByWrongProgram);
    let mut budget = AgentBudget::try_deserialize(&mut &info.try_borrow_data()?[..])?;
    require!(reserved <= budget.max_reserved, AxiosError::ExposureCapExceeded);

    let day = now - now.rem_euclid(86_400);
    if budget.day_start != day {
        budget.day_start = day;
        budget.attests_today = 0;
    }
    require!(
        budget.max_attests_per_day == 0 || budget.attests_today < budget.max_attests_per_day,
        AxiosError::DailyAttestLimit
    );
    budget.attests_today = budget
        .attests_today
        .checked_add(1)
        .ok_or(AxiosError::MathOverflow)?;
    budget.try_serialize(&mut &mut info.try_borrow_mut_data()?[..])?;
    Ok(())
}
