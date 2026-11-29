use anchor_lang::prelude::*;

#[event]
pub struct ProductListed {
    pub merchant: Pubkey,
    pub product: Pubkey,
    pub point: Pubkey,
    pub authority: Pubkey,
    pub sku: [u8; 16],
    pub price: u64,
    pub cap_bps: u16,
    pub window_secs: i64,
}

#[event]
pub struct PriceSet {
    pub merchant: Pubkey,
    pub product: Pubkey,
    pub point: Pubkey,
    pub authority: Pubkey,
    pub index: u64,
    pub old_price: u64,
    pub new_price: u64,
    pub ts: i64,
}

#[event]
pub struct PriceAttested {
    pub merchant: Pubkey,
    pub product: Pubkey,
    pub point: Pubkey,
    pub policy: Pubkey,
    pub agent: Pubkey,
    pub index: u64,
    pub observed: u64,
    pub product_price: u64,
    pub evidence: [u8; 32],
    pub ts: i64,
}

#[event]
pub struct AgentGranted {
    pub merchant: Pubkey,
    pub policy: Pubkey,
    pub agent: Pubkey,
    pub authority: Pubkey,
    pub max_drop_bps: u16,
    pub cooldown_secs: i64,
}

#[event]
pub struct AgentUpdated {
    pub merchant: Pubkey,
    pub policy: Pubkey,
    pub agent: Pubkey,
    pub authority: Pubkey,
    pub max_drop_bps: u16,
    pub cooldown_secs: i64,
    pub active: bool,
}

#[event]
pub struct ReceiptIssued {
    pub merchant: Pubkey,
    pub product: Pubkey,
    pub receipt: Pubkey,
    pub buyer: Pubkey,
    pub nonce: u64,
    pub price_paid: u64,
    pub max_rebate: u64,
    pub first_point: u64,
    pub deadline_ts: i64,
    pub claim_delegate: Pubkey,
}

#[event]
pub struct DelegateSet {
    pub merchant: Pubkey,
    pub receipt: Pubkey,
    pub buyer: Pubkey,
    /// Pubkey::default() means the delegate was removed.
    pub delegate: Pubkey,
}

#[event]
pub struct RebateClaimed {
    pub merchant: Pubkey,
    pub product: Pubkey,
    pub receipt: Pubkey,
    pub buyer: Pubkey,
    pub signer: Pubkey,
    pub point: Pubkey,
    pub point_index: u64,
    pub payout: u64,
    pub paid: u64,
    pub settled: bool,
}

#[event]
pub struct ReceiptExpired {
    pub merchant: Pubkey,
    pub product: Pubkey,
    pub receipt: Pubkey,
    pub buyer: Pubkey,
    pub cranker: Pubkey,
    pub released: u64,
}

#[event]
pub struct ReceiptClosed {
    pub merchant: Pubkey,
    pub receipt: Pubkey,
    pub buyer: Pubkey,
    pub closer: Pubkey,
}

#[event]
pub struct AgentBudgetSet {
    pub merchant: Pubkey,
    pub policy: Pubkey,
    pub budget: Pubkey,
    pub authority: Pubkey,
    pub max_reserved: u64,
    pub max_attests_per_day: u32,
}
