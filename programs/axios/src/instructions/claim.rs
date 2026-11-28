use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::{constants::*, errors::AxiosError, events::RebateClaimed, math, state::*};

#[derive(Accounts)]
pub struct Claim<'info> {
    // D1: buyer or the set delegate may sign; receipt seeds are never derived from the signer.
    #[account(constraint = signer.key() == receipt.buyer
        || (receipt.claim_delegate != Pubkey::default() && signer.key() == receipt.claim_delegate)
        @ AxiosError::Unauthorized)]
    pub signer: Signer<'info>,
    #[account(mut, seeds = [MERCHANT_SEED, merchant.authority.as_ref()], bump = merchant.bump)]
    pub merchant: Account<'info, Merchant>,
    pub product: Account<'info, Product>,
    #[account(mut, address = merchant.vault)]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut, has_one = merchant, has_one = product)]
    pub receipt: Account<'info, Receipt>,
    // Not mut: points are never written after creation (I5).
    #[account(seeds = [POINT_SEED, receipt.product.as_ref(), &point.index.to_le_bytes()], bump = point.bump)]
    pub point: Account<'info, PricePoint>,
    // Payout always goes to the buyer's ATA, whoever signs (I8).
    #[account(mut, associated_token::mint = merchant.mint, associated_token::authority = receipt.buyer)]
    pub buyer_ata: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

pub fn handler(ctx: Context<Claim>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let receipt = &ctx.accounts.receipt;
    let point = &ctx.accounts.point;

    // D4 order: NotOpen, then spec checks 1-5. Only the receipt snapshot is read, never product terms.
    // I6: Settled and Expired are final
    require!(receipt.status == ReceiptStatus::Open, AxiosError::NotOpen);
    require!(point.index >= receipt.first_point, AxiosError::PointBeforePurchase);
    require!(point.ts < receipt.deadline_ts, AxiosError::DropOutsideWindow);
    let close = receipt
        .deadline_ts
        .checked_add(ctx.accounts.merchant.claim_grace_secs)
        .ok_or(AxiosError::MathOverflow)?;
    // Strict: expire uses the complement (now >= close), so a receipt is never both claimable and expirable.
    require!(now < close, AxiosError::ClaimWindowClosed);
    // Before math::owed, which computes P - p_k.
    require!(point.price < receipt.price_paid, AxiosError::NoPriceDrop);
    // I4: owed ≤ R, so paid never exceeds max_rebate
    let owed = math::owed(receipt.price_paid, point.price, receipt.max_rebate)?;
    // D4: saturating, so a worse point after a better one is NothingToClaim, not MathOverflow.
    let payout = math::payout(owed, receipt.paid);
    require!(payout > 0, AxiosError::NothingToClaim);

    // I8: always to receipt.buyer's ATA (frozen constraint)
    let authority = ctx.accounts.merchant.authority;
    let bump = ctx.accounts.merchant.bump;
    let seeds: &[&[&[u8]]] = &[&[MERCHANT_SEED, authority.as_ref(), &[bump]]];
    token::transfer(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            Transfer {
                from: ctx.accounts.vault.to_account_info(),
                to: ctx.accounts.buyer_ata.to_account_info(),
                authority: ctx.accounts.merchant.to_account_info(),
            },
            seeds,
        ),
        payout,
    )?;

    let receipt = &mut ctx.accounts.receipt;
    let merchant = &mut ctx.accounts.merchant;
    receipt.paid = receipt.paid.checked_add(payout).ok_or(AxiosError::MathOverflow)?;
    receipt.reserved = receipt.reserved.checked_sub(payout).ok_or(AxiosError::MathOverflow)?;
    // I1: merchant.reserved drops by exactly what the receipt releases
    merchant.reserved = merchant.reserved.checked_sub(payout).ok_or(AxiosError::MathOverflow)?;
    // I7: same instruction as the transfer
    merchant.total_paid = merchant.total_paid.checked_add(payout).ok_or(AxiosError::MathOverflow)?;
    let settled = receipt.paid == receipt.max_rebate;
    if settled {
        // I3: Settled ⇒ paid = max_rebate, reserved = 0
        receipt.status = ReceiptStatus::Settled;
    }

    // I2: vault still covers every open reservation after the outgoing CPI.
    ctx.accounts.vault.reload()?;
    require!(
        ctx.accounts.vault.amount >= ctx.accounts.merchant.reserved,
        AxiosError::InsufficientAvailable
    );

    let receipt = &ctx.accounts.receipt;
    emit!(RebateClaimed {
        merchant: ctx.accounts.merchant.key(),
        product: receipt.product,
        receipt: receipt.key(),
        buyer: receipt.buyer,
        signer: ctx.accounts.signer.key(),
        point: ctx.accounts.point.key(),
        point_index: ctx.accounts.point.index,
        payout,
        paid: receipt.paid,
        settled,
    });
    Ok(())
}
