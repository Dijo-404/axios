use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::AssociatedToken,
    token::{Mint, Token, TokenAccount},
};

use crate::{constants::*, errors::AxiosError, state::*};

#[derive(Accounts)]
pub struct InitializeMerchant<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    pub mint: Account<'info, Mint>,
    #[account(init, payer = authority, space = 8 + Merchant::INIT_SPACE,
        seeds = [MERCHANT_SEED, authority.key().as_ref()], bump)]
    pub merchant: Account<'info, Merchant>,
    #[account(init, payer = authority,
        seeds = [VAULT_SEED, merchant.key().as_ref()], bump,
        token::mint = mint, token::authority = merchant)]
    pub vault: Account<'info, TokenAccount>,
    #[account(init_if_needed, payer = authority,
        associated_token::mint = mint, associated_token::authority = authority)]
    pub proceeds: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

pub fn handler(ctx: Context<InitializeMerchant>, claim_grace_secs: i64) -> Result<()> {
    // D3: grace outside 0..=30 days is InvalidTerms.
    require!(
        (0..=MAX_GRACE).contains(&claim_grace_secs),
        AxiosError::InvalidTerms
    );
    let merchant = &mut ctx.accounts.merchant;
    merchant.authority = ctx.accounts.authority.key();
    merchant.mint = ctx.accounts.mint.key();
    merchant.vault = ctx.accounts.vault.key();
    merchant.proceeds = ctx.accounts.proceeds.key();
    merchant.reserved = 0;
    merchant.total_paid = 0;
    merchant.claim_grace_secs = claim_grace_secs;
    merchant.bump = ctx.bumps.merchant;
    merchant.vault_bump = ctx.bumps.vault;
    Ok(())
}
