use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::{constants::*, errors::AxiosError, events::ReceiptIssued, math, state::*};

#[derive(Accounts)]
#[instruction(nonce: u64)]
pub struct Buy<'info> {
    #[account(mut)]
    pub buyer: Signer<'info>,
    #[account(mut, seeds = [MERCHANT_SEED, merchant.authority.as_ref()], bump = merchant.bump)]
    pub merchant: Account<'info, Merchant>,
    #[account(has_one = merchant)]
    pub product: Account<'info, Product>,
    #[account(address = merchant.vault)]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut, token::mint = merchant.mint, token::authority = buyer)]
    pub buyer_ata: Account<'info, TokenAccount>,
    #[account(mut, address = merchant.proceeds)]
    pub proceeds: Account<'info, TokenAccount>,
    #[account(init, payer = buyer, space = 8 + Receipt::INIT_SPACE,
        seeds = [RECEIPT_SEED, product.key().as_ref(), buyer.key().as_ref(), &nonce.to_le_bytes()],
        bump)]
    pub receipt: Account<'info, Receipt>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn handler(
    ctx: Context<Buy>,
    nonce: u64,
    expected_price: u64,
    claim_delegate: Option<Pubkey>,
) -> Result<()> {
    let product = &ctx.accounts.product;
    // Threat 1: terms come only from product at execution time, never from args.
    require!(product.active, AxiosError::ProductInactive);
    // Threat 8: slippage guard
    require!(expected_price == product.price, AxiosError::PriceChanged);

    let max_rebate = math::max_rebate(product.price, product.cap_bps)?;
    // I4: max_rebate <= price_paid because cap_bps <= 5000. D3: zero cap is InvalidTerms.
    require!(max_rebate > 0, AxiosError::InvalidTerms);

    let available = ctx
        .accounts
        .vault
        .amount
        .checked_sub(ctx.accounts.merchant.reserved)
        .ok_or(AxiosError::MathOverflow)?;
    // I2: vault.amount >= merchant.reserved still holds after reserving max_rebate.
    require!(available >= max_rebate, AxiosError::InsufficientAvailable);

    // The sale goes to merchant.proceeds, never the vault; the vault balance is unchanged.
    token::transfer(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            Transfer {
                from: ctx.accounts.buyer_ata.to_account_info(),
                to: ctx.accounts.proceeds.to_account_info(),
                authority: ctx.accounts.buyer.to_account_info(),
            },
        ),
        product.price,
    )?;

    let merchant = &mut ctx.accounts.merchant;
    // I1: buy adds R
    merchant.reserved = merchant
        .reserved
        .checked_add(max_rebate)
        .ok_or(AxiosError::MathOverflow)?;

    let now = Clock::get()?.unix_timestamp;
    let receipt = &mut ctx.accounts.receipt;
    receipt.merchant = merchant.key();
    receipt.product = product.key();
    receipt.buyer = ctx.accounts.buyer.key();
    receipt.nonce = nonce;
    receipt.price_paid = product.price;
    receipt.max_rebate = max_rebate;
    // I3: paid + reserved = max_rebate
    receipt.paid = 0;
    receipt.reserved = max_rebate;
    // Points up to and including the current price's point predate the purchase.
    receipt.first_point = product.point_count;
    receipt.purchase_ts = now;
    // Threat 9 / D9: window_secs snapshotted now; later set_terms does not touch this receipt.
    receipt.deadline_ts = now
        .checked_add(product.window_secs)
        .ok_or(AxiosError::MathOverflow)?;
    receipt.status = ReceiptStatus::Open;
    receipt.bump = ctx.bumps.receipt;
    // D8: None -> Pubkey::default() (no delegate).
    receipt.claim_delegate = claim_delegate.unwrap_or_default();

    emit!(ReceiptIssued {
        merchant: receipt.merchant,
        product: receipt.product,
        receipt: receipt.key(),
        buyer: receipt.buyer,
        nonce,
        price_paid: receipt.price_paid,
        max_rebate,
        first_point: receipt.first_point,
        deadline_ts: receipt.deadline_ts,
        claim_delegate: receipt.claim_delegate,
    });
    Ok(())
}
