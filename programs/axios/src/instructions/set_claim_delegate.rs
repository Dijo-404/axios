use anchor_lang::prelude::*;

use crate::{constants::*, errors::AxiosError, events::DelegateSet, state::*};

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
    let receipt = &mut ctx.accounts.receipt;
    // Buyer already checked by has_one buyer @ Unauthorized.
    require!(receipt.status == ReceiptStatus::Open, AxiosError::NotOpen);
    // D8: None removes the delegate; Some(Pubkey::default()) is the same as None.
    receipt.claim_delegate = delegate.unwrap_or_default();

    emit!(DelegateSet {
        merchant: receipt.merchant,
        receipt: receipt.key(),
        buyer: receipt.buyer,
        delegate: receipt.claim_delegate,
    });
    Ok(())
}
