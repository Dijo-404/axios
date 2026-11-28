use anchor_lang::prelude::*;

use crate::{constants::*, state::*};

#[derive(Accounts)]
pub struct CloseReceipt<'info> {
    pub closer: Signer<'info>,
    #[account(seeds = [MERCHANT_SEED, merchant.authority.as_ref()], bump = merchant.bump,
        address = receipt.merchant)]
    pub merchant: Account<'info, Merchant>,
    /// CHECK: rent destination; validated by receipt has_one = buyer
    #[account(mut)]
    pub buyer: UncheckedAccount<'info>,
    #[account(mut, close = buyer, has_one = buyer)]
    pub receipt: Account<'info, Receipt>,
}

pub fn handler(ctx: Context<CloseReceipt>) -> Result<()> {
    todo!()
}
