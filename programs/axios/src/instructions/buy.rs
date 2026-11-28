use anchor_lang::prelude::*;
use anchor_spl::token::{Token, TokenAccount};

use crate::{constants::*, state::*};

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
    todo!()
}
