use anchor_lang::prelude::*;
use anchor_spl::token::{Token, TokenAccount};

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
    todo!()
}
