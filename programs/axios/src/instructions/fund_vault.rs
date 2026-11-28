use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::{constants::*, errors::AxiosError, state::*};

#[derive(Accounts)]
pub struct FundVault<'info> {
    pub funder: Signer<'info>,
    #[account(seeds = [MERCHANT_SEED, merchant.authority.as_ref()], bump = merchant.bump)]
    pub merchant: Account<'info, Merchant>,
    #[account(mut, address = merchant.vault)]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut, token::mint = merchant.mint, token::authority = funder)]
    pub funder_ata: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

pub fn handler(ctx: Context<FundVault>, amount: u64) -> Result<()> {
    // D3: a zero deposit is InvalidTerms.
    require!(amount > 0, AxiosError::InvalidTerms);
    // Funder signs; merchant.reserved is untouched.
    token::transfer(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            Transfer {
                from: ctx.accounts.funder_ata.to_account_info(),
                to: ctx.accounts.vault.to_account_info(),
                authority: ctx.accounts.funder.to_account_info(),
            },
        ),
        amount,
    )
}
