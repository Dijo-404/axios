use anchor_lang::prelude::*;

use crate::{constants::*, errors::AxiosError, state::*};

#[derive(Accounts)]
pub struct SetClaimDelegate<'info> {
    pub buyer: Signer<'info>,
    #[account(seeds = [MERCHANT_SEED, merchant.authority.as_ref()], bump = merchant.bump,
        address = receipt.merchant)]
    pub merchant: Account<'info, Merchant>,
    #[account(mut, has_one = buyer @ AxiosError::Unauthorized)]
    pub receipt: Account<'info, Receipt>,
}

pub fn handler(ctx: Context<SetClaimDelegate>, delegate: Option<Pubkey>) -> Result<()> {
    todo!()
}
