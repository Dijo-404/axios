use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::AssociatedToken,
    token::{Mint, Token, TokenAccount},
};

use crate::{constants::*, state::*};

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
    todo!()
}
