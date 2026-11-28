use anchor_lang::prelude::*;

use crate::{constants::*, errors::AxiosError, state::*};

#[derive(Accounts)]
pub struct SetTerms<'info> {
    pub authority: Signer<'info>,
    #[account(seeds = [MERCHANT_SEED, merchant.authority.as_ref()], bump = merchant.bump,
        has_one = authority @ AxiosError::Unauthorized)]
    pub merchant: Account<'info, Merchant>,
    #[account(mut, has_one = merchant)]
    pub product: Account<'info, Product>,
}

pub fn handler(ctx: Context<SetTerms>, cap_bps: u16, window_secs: i64, active: bool) -> Result<()> {
    require!((MIN_CAP_BPS..=MAX_CAP_BPS).contains(&cap_bps), AxiosError::InvalidTerms);
    require!((MIN_WINDOW..=MAX_WINDOW).contains(&window_secs), AxiosError::InvalidTerms);

    // Threat 9: receipts snapshot their terms; this affects future buys only
    let product = &mut ctx.accounts.product;
    product.cap_bps = cap_bps;
    product.window_secs = window_secs;
    product.active = active;
    Ok(())
}
