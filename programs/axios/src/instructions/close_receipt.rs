use anchor_lang::prelude::*;

use crate::{constants::*, errors::AxiosError, events::ReceiptClosed, state::*};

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
    let receipt = &ctx.accounts.receipt;
    // I6: Settled and Expired are final; only they may be deleted.
    require!(receipt.status != ReceiptStatus::Open, AxiosError::NotOpen);

    // Data is still readable here; Anchor's `close = buyer` refunds rent and zeroes it on exit.
    emit!(ReceiptClosed {
        merchant: ctx.accounts.merchant.key(),
        receipt: receipt.key(),
        buyer: receipt.buyer,
        closer: ctx.accounts.closer.key(),
    });
    Ok(())
}
