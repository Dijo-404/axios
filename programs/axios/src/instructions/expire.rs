use anchor_lang::prelude::*;

use crate::{constants::*, errors::AxiosError, events::ReceiptExpired, state::*};

#[derive(Accounts)]
pub struct Expire<'info> {
    pub cranker: Signer<'info>,
    #[account(mut, seeds = [MERCHANT_SEED, merchant.authority.as_ref()], bump = merchant.bump)]
    pub merchant: Account<'info, Merchant>,
    #[account(mut, has_one = merchant)]
    pub receipt: Account<'info, Receipt>,
}

pub fn handler(ctx: Context<Expire>) -> Result<()> {
    let merchant = &mut ctx.accounts.merchant;
    let receipt = &mut ctx.accounts.receipt;

    // I6: only Open -> Expired; checked before the time so a second expire returns NotOpen.
    require!(receipt.status == ReceiptStatus::Open, AxiosError::NotOpen);

    let now = Clock::get()?.unix_timestamp;
    let ends = receipt
        .deadline_ts
        .checked_add(merchant.claim_grace_secs)
        .ok_or(AxiosError::MathOverflow)?;
    // `>=` pairs with claim's `<`, so a receipt is never both claimable and expirable.
    require!(now >= ends, AxiosError::NotExpiredYet);

    // I1: release exactly what the receipt still holds (max_rebate - paid), not max_rebate.
    let released = receipt.reserved;
    merchant.reserved = merchant
        .reserved
        .checked_sub(released)
        .ok_or(AxiosError::MathOverflow)?;

    // I3: Expired => reserved = 0; paid and max_rebate stay as they were. No token moves.
    receipt.reserved = 0;
    receipt.status = ReceiptStatus::Expired;

    emit!(ReceiptExpired {
        merchant: merchant.key(),
        product: receipt.product,
        receipt: receipt.key(),
        buyer: receipt.buyer,
        cranker: ctx.accounts.cranker.key(),
        released,
    });
    Ok(())
}
