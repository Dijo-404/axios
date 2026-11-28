use anchor_lang::prelude::*;

use crate::{constants::*, state::*};

#[derive(Accounts)]
pub struct Expire<'info> {
    pub cranker: Signer<'info>,
    #[account(mut, seeds = [MERCHANT_SEED, merchant.authority.as_ref()], bump = merchant.bump)]
    pub merchant: Account<'info, Merchant>,
    #[account(mut, has_one = merchant)]
    pub receipt: Account<'info, Receipt>,
}

pub fn handler(ctx: Context<Expire>) -> Result<()> {
    todo!()
}
