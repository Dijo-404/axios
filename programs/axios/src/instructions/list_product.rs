use anchor_lang::prelude::*;

use crate::{constants::*, errors::AxiosError, state::*};

#[derive(Accounts)]
#[instruction(sku: [u8; 16])]
pub struct ListProduct<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(seeds = [MERCHANT_SEED, merchant.authority.as_ref()], bump = merchant.bump,
        has_one = authority @ AxiosError::Unauthorized)]
    pub merchant: Account<'info, Merchant>,
    #[account(init, payer = authority, space = 8 + Product::INIT_SPACE,
        seeds = [PRODUCT_SEED, merchant.key().as_ref(), sku.as_ref()], bump)]
    pub product: Account<'info, Product>,
    // D6: the listing point is always index 0.
    #[account(init, payer = authority, space = 8 + PricePoint::INIT_SPACE,
        seeds = [POINT_SEED, product.key().as_ref(), &0u64.to_le_bytes()], bump)]
    pub point: Account<'info, PricePoint>,
    pub system_program: Program<'info, System>,
}

pub fn handler(
    ctx: Context<ListProduct>,
    sku: [u8; 16],
    price: u64,
    cap_bps: u16,
    window_secs: i64,
) -> Result<()> {
    require!(price > 0, AxiosError::InvalidPrice);
    require!((MIN_CAP_BPS..=MAX_CAP_BPS).contains(&cap_bps), AxiosError::InvalidTerms);
    require!((MIN_WINDOW..=MAX_WINDOW).contains(&window_secs), AxiosError::InvalidTerms);

    let merchant = ctx.accounts.merchant.key();
    let authority = ctx.accounts.authority.key();
    let product_key = ctx.accounts.product.key();
    let point_key = ctx.accounts.point.key();

    let product = &mut ctx.accounts.product;
    product.merchant = merchant;
    product.sku = sku;
    product.price = price;
    product.cap_bps = cap_bps;
    product.window_secs = window_secs;
    product.point_count = 1; // D6: point #0 is written below
    product.active = true;
    product.bump = ctx.bumps.product;

    // I5: the listing point is index 0; point_count = 1 so the next point lands at #1.
    let point = &mut ctx.accounts.point;
    point.product = product_key;
    point.index = 0;
    point.price = price;
    point.ts = Clock::get()?.unix_timestamp;
    point.source = PriceSource::Store;
    point.signer = authority;
    point.evidence = [0u8; 32];
    point.bump = ctx.bumps.point;

    emit!(crate::events::ProductListed {
        merchant,
        product: product_key,
        point: point_key,
        authority,
        sku,
        price,
        cap_bps,
        window_secs,
    });
    Ok(())
}
