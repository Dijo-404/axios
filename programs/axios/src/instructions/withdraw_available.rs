use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::{constants::*, errors::AxiosError, state::*};

#[derive(Accounts)]
pub struct WithdrawAvailable<'info> {
    pub authority: Signer<'info>,
    #[account(seeds = [MERCHANT_SEED, merchant.authority.as_ref()], bump = merchant.bump,
        has_one = authority @ AxiosError::Unauthorized, has_one = vault, has_one = proceeds)]
    pub merchant: Account<'info, Merchant>,
    #[account(mut)]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut)]
    pub proceeds: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

pub fn handler(ctx: Context<WithdrawAvailable>, amount: u64) -> Result<()> {
    let available = ctx
        .accounts
        .vault
        .amount
        .checked_sub(ctx.accounts.merchant.reserved)
        .ok_or(AxiosError::MathOverflow)?;
    // I2: never withdraw into the reserved balance. D29: amount == 0 is an allowed no-op.
    require!(amount <= available, AxiosError::ExceedsAvailable);

    let authority = ctx.accounts.merchant.authority;
    let bump = ctx.accounts.merchant.bump;
    let seeds: &[&[&[u8]]] = &[&[MERCHANT_SEED, authority.as_ref(), &[bump]]];
    // I8: the Merchant PDA signs vault outflows only here and in claim; destination is merchant.proceeds (has_one).
    token::transfer(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            Transfer {
                from: ctx.accounts.vault.to_account_info(),
                to: ctx.accounts.proceeds.to_account_info(),
                authority: ctx.accounts.merchant.to_account_info(),
            },
            seeds,
        ),
        amount,
    )?;

    ctx.accounts.vault.reload()?;
    // I2: vault.amount >= merchant.reserved after the outflow (D29: ExceedsAvailable).
    require!(
        ctx.accounts.vault.amount >= ctx.accounts.merchant.reserved,
        AxiosError::ExceedsAvailable
    );
    Ok(())
}
