use anchor_lang::prelude::*;

use crate::{constants::*, errors::AxiosError, state::*};

#[derive(Accounts)]
pub struct SetPrice<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(seeds = [MERCHANT_SEED, merchant.authority.as_ref()], bump = merchant.bump,
        has_one = authority @ AxiosError::Unauthorized)]
    pub merchant: Account<'info, Merchant>,
    #[account(mut, has_one = merchant)]
    pub product: Account<'info, Product>,
    #[account(init, payer = authority, space = 8 + PricePoint::INIT_SPACE,
        seeds = [POINT_SEED, product.key().as_ref(), &product.point_count.to_le_bytes()], bump)]
    pub point: Account<'info, PricePoint>,
    pub system_program: Program<'info, System>,
}

pub fn handler(ctx: Context<SetPrice>, new_price: u64) -> Result<()> {
    record_store_price(
        ctx.accounts.merchant.key(),
        &mut ctx.accounts.product,
        &mut ctx.accounts.point,
        ctx.bumps.point,
        ctx.accounts.authority.key(),
        new_price,
    )
}

/// Shared by set_price and set_price_session: one Store PricePoint and one PriceSet event, so
/// claims, rebates and the keeper treat both paths the same. `signer` is whoever signed.
pub fn record_store_price(
    merchant: Pubkey,
    product: &mut Account<Product>,
    point: &mut Account<PricePoint>,
    point_bump: u8,
    signer: Pubkey,
    new_price: u64,
) -> Result<()> {
    require!(new_price > 0, AxiosError::InvalidPrice);
    require!(new_price != product.price, AxiosError::InvalidPrice);

    let old_price = product.price;
    // I5: points created only at point_count; read before the increment so index matches the PDA seed.
    let index = product.point_count;
    let ts = Clock::get()?.unix_timestamp;
    point.product = product.key();
    point.index = index;
    point.price = new_price;
    point.ts = ts;
    point.source = PriceSource::Store;
    point.signer = signer;
    point.evidence = [0u8; 32];
    point.bump = point_bump;

    product.price = new_price;
    product.point_count = index.checked_add(1).ok_or(AxiosError::MathOverflow)?;

    emit!(crate::events::PriceSet {
        merchant,
        product: product.key(),
        point: point.key(),
        authority: signer,
        index,
        old_price,
        new_price,
        ts,
    });
    Ok(())
}
