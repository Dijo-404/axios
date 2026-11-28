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
    todo!()
}
