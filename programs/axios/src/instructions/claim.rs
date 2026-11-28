use anchor_lang::prelude::*;
use anchor_spl::token::{Token, TokenAccount};

use crate::{constants::*, errors::AxiosError, state::*};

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
    todo!()
}
