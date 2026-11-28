use anchor_lang::prelude::*;
use anchor_spl::token::{Token, TokenAccount};

use crate::{constants::*, state::*};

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
    todo!()
}
