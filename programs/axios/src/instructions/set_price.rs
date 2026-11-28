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
    let product = &mut ctx.accounts.product;
    require!(new_price > 0, AxiosError::InvalidPrice);
    require!(new_price != product.price, AxiosError::InvalidPrice);

    let old_price = product.price;
    // I5: points created only at point_count; read before the increment so index matches the PDA seed.
    let index = product.point_count;
    let ts = Clock::get()?.unix_timestamp;
    let point = &mut ctx.accounts.point;
    point.product = product.key();
    point.index = index;
    point.price = new_price;
    point.ts = ts;
    point.source = PriceSource::Store;
    point.signer = ctx.accounts.authority.key();
    point.evidence = [0u8; 32];
    point.bump = ctx.bumps.point;

    product.price = new_price;
    product.point_count = index.checked_add(1).ok_or(AxiosError::MathOverflow)?;

    emit!(crate::events::PriceSet {
        merchant: ctx.accounts.merchant.key(),
        product: product.key(),
        point: point.key(),
        authority: ctx.accounts.authority.key(),
        index,
        old_price,
        new_price,
        ts,
    });
    Ok(())
}
