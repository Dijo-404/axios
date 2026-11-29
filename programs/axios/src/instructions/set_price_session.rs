//! Merchant session keys: the authority (which can be a Squads vault) grants a hot key a bounded
//! set_price right, so day-to-day price changes never need the cold key.
use anchor_lang::prelude::*;

use crate::{
    constants::*, errors::AxiosError, instructions::set_price::record_store_price, state::*,
};

#[derive(Accounts)]
#[instruction(session_key: Pubkey)]
pub struct GrantSession<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(seeds = [MERCHANT_SEED, merchant.authority.as_ref()], bump = merchant.bump,
        has_one = authority @ AxiosError::Unauthorized)]
    pub merchant: Account<'info, Merchant>,
    #[account(init_if_needed, payer = authority, space = 8 + PriceSession::INIT_SPACE,
        seeds = [SESSION_SEED, merchant.key().as_ref(), session_key.as_ref()], bump)]
    pub session: Account<'info, PriceSession>,
    pub system_program: Program<'info, System>,
}

pub fn grant_handler(
    ctx: Context<GrantSession>,
    session_key: Pubkey,
    max_cut_bps: u16,
    min_price: u64,
    expires_at: i64,
) -> Result<()> {
    require!(u64::from(max_cut_bps) <= BPS_DENOM, AxiosError::InvalidTerms);
    require!(min_price > 0, AxiosError::InvalidTerms);
    require!(expires_at > Clock::get()?.unix_timestamp, AxiosError::InvalidTerms);

    // A re-grant updates the bounds and reactivates; `uses` keeps counting.
    let session = &mut ctx.accounts.session;
    session.merchant = ctx.accounts.merchant.key();
    session.session_key = session_key;
    session.max_cut_bps = max_cut_bps;
    session.min_price = min_price;
    session.expires_at = expires_at;
    session.active = true;
    session.bump = ctx.bumps.session;
    Ok(())
}

#[derive(Accounts)]
pub struct RevokeSession<'info> {
    pub authority: Signer<'info>,
    #[account(seeds = [MERCHANT_SEED, merchant.authority.as_ref()], bump = merchant.bump,
        has_one = authority @ AxiosError::Unauthorized)]
    pub merchant: Account<'info, Merchant>,
    #[account(mut, has_one = merchant)]
    pub session: Account<'info, PriceSession>,
}

pub fn revoke_handler(ctx: Context<RevokeSession>) -> Result<()> {
    ctx.accounts.session.active = false;
    Ok(())
}

#[derive(Accounts)]
pub struct SetPriceSession<'info> {
    #[account(mut)]
    pub session_key: Signer<'info>,
    #[account(seeds = [MERCHANT_SEED, merchant.authority.as_ref()], bump = merchant.bump)]
    pub merchant: Account<'info, Merchant>,
    #[account(mut, seeds = [SESSION_SEED, merchant.key().as_ref(), session_key.key().as_ref()],
        bump = session.bump, has_one = merchant, has_one = session_key @ AxiosError::Unauthorized)]
    pub session: Account<'info, PriceSession>,
    #[account(mut, has_one = merchant)]
    pub product: Account<'info, Product>,
    #[account(init, payer = session_key, space = 8 + PricePoint::INIT_SPACE,
        seeds = [POINT_SEED, product.key().as_ref(), &product.point_count.to_le_bytes()], bump)]
    pub point: Account<'info, PricePoint>,
    pub system_program: Program<'info, System>,
}

pub fn set_price_handler(ctx: Context<SetPriceSession>, new_price: u64) -> Result<()> {
    let session = &mut ctx.accounts.session;
    require!(session.active, AxiosError::SessionInactive);
    require!(
        Clock::get()?.unix_timestamp < session.expires_at,
        AxiosError::SessionExpired
    );
    require!(new_price >= session.min_price, AxiosError::SessionBelowFloor);
    // Exact band check, new * 10_000 >= price * (10_000 - bps): no rounding lets a cut exceed the
    // band (attest_floor rounds the floor down). u64 * 10_000 cannot overflow u128.
    let keep = u128::from(BPS_DENOM - u64::from(session.max_cut_bps));
    require!(
        u128::from(new_price) * u128::from(BPS_DENOM) >= u128::from(ctx.accounts.product.price) * keep,
        AxiosError::SessionBelowFloor
    );
    session.uses = session.uses.checked_add(1).ok_or(AxiosError::MathOverflow)?;

    record_store_price(
        ctx.accounts.merchant.key(),
        &mut ctx.accounts.product,
        &mut ctx.accounts.point,
        ctx.bumps.point,
        ctx.accounts.session_key.key(),
        new_price,
    )
}
