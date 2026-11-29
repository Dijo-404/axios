pub mod constants;
pub mod errors;
pub mod events;
pub mod instructions;
pub mod math;
pub mod state;

use anchor_lang::prelude::*;

// Every module exports `handler`, so handlers are called by full path below.
pub use instructions::*;

declare_id!("9kNqDvStLdsQFWhFXwky84U4Dz53ongKeXzB9P8jDeWT");

#[program]
pub mod axios {
    use super::*;

    pub fn initialize_merchant(ctx: Context<InitializeMerchant>, claim_grace_secs: i64) -> Result<()> {
        instructions::initialize_merchant::handler(ctx, claim_grace_secs)
    }

    pub fn fund_vault(ctx: Context<FundVault>, amount: u64) -> Result<()> {
        instructions::fund_vault::handler(ctx, amount)
    }

    pub fn withdraw_available(ctx: Context<WithdrawAvailable>, amount: u64) -> Result<()> {
        instructions::withdraw_available::handler(ctx, amount)
    }

    pub fn grant_agent(
        ctx: Context<GrantAgent>,
        agent: Pubkey,
        max_drop_bps: u16,
        cooldown_secs: i64,
    ) -> Result<()> {
        instructions::grant_agent::handler(ctx, agent, max_drop_bps, cooldown_secs)
    }

    pub fn update_agent(
        ctx: Context<UpdateAgent>,
        max_drop_bps: u16,
        cooldown_secs: i64,
        active: bool,
    ) -> Result<()> {
        instructions::update_agent::handler(ctx, max_drop_bps, cooldown_secs, active)
    }

    pub fn set_agent_budget(
        ctx: Context<SetAgentBudget>,
        max_reserved: u64,
        max_attests_per_day: u32,
    ) -> Result<()> {
        instructions::set_agent_budget::handler(ctx, max_reserved, max_attests_per_day)
    }

    pub fn list_product(
        ctx: Context<ListProduct>,
        sku: [u8; 16],
        price: u64,
        cap_bps: u16,
        window_secs: i64,
    ) -> Result<()> {
        instructions::list_product::handler(ctx, sku, price, cap_bps, window_secs)
    }

    pub fn set_price(ctx: Context<SetPrice>, new_price: u64) -> Result<()> {
        instructions::set_price::handler(ctx, new_price)
    }

    pub fn set_terms(ctx: Context<SetTerms>, cap_bps: u16, window_secs: i64, active: bool) -> Result<()> {
        instructions::set_terms::handler(ctx, cap_bps, window_secs, active)
    }

    pub fn attest_price(ctx: Context<AttestPrice>, observed: u64, evidence: [u8; 32]) -> Result<()> {
        instructions::attest_price::handler(ctx, observed, evidence)
    }

    pub fn buy(
        ctx: Context<Buy>,
        nonce: u64,
        expected_price: u64,
        claim_delegate: Option<Pubkey>,
    ) -> Result<()> {
        instructions::buy::handler(ctx, nonce, expected_price, claim_delegate)
    }

    pub fn set_claim_delegate(ctx: Context<SetClaimDelegate>, delegate: Option<Pubkey>) -> Result<()> {
        instructions::set_claim_delegate::handler(ctx, delegate)
    }

    pub fn claim(ctx: Context<Claim>) -> Result<()> {
        instructions::claim::handler(ctx)
    }

    pub fn expire(ctx: Context<Expire>) -> Result<()> {
        instructions::expire::handler(ctx)
    }

    pub fn close_receipt(ctx: Context<CloseReceipt>) -> Result<()> {
        instructions::close_receipt::handler(ctx)
    }

    pub fn grant_session(
        ctx: Context<GrantSession>,
        session_key: Pubkey,
        max_cut_bps: u16,
        min_price: u64,
        expires_at: i64,
        cooldown_secs: i64,
        max_uses: u32,
    ) -> Result<()> {
        instructions::set_price_session::grant_handler(
            ctx,
            session_key,
            max_cut_bps,
            min_price,
            expires_at,
            cooldown_secs,
            max_uses,
        )
    }

    pub fn revoke_session(ctx: Context<RevokeSession>) -> Result<()> {
        instructions::set_price_session::revoke_handler(ctx)
    }

    pub fn set_price_session(ctx: Context<SetPriceSession>, new_price: u64) -> Result<()> {
        instructions::set_price_session::set_price_handler(ctx, new_price)
    }
}
