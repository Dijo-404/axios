use anchor_lang::prelude::*;

#[constant]
pub const MERCHANT_SEED: &[u8] = b"merchant";
#[constant]
pub const VAULT_SEED: &[u8] = b"vault";
#[constant]
pub const PRODUCT_SEED: &[u8] = b"product";
#[constant]
pub const POINT_SEED: &[u8] = b"point";
#[constant]
pub const RECEIPT_SEED: &[u8] = b"receipt";
#[constant]
pub const AGENT_SEED: &[u8] = b"agent";
#[constant]
pub const BUDGET_SEED: &[u8] = b"budget";

#[constant]
pub const BPS_DENOM: u64 = 10_000;
#[constant]
pub const MIN_CAP_BPS: u16 = 1;
#[constant]
pub const MAX_CAP_BPS: u16 = 5_000;
#[constant]
pub const MIN_WINDOW: i64 = 60;
#[constant]
pub const MAX_WINDOW: i64 = 90 * 86_400;
#[constant]
pub const MAX_GRACE: i64 = 30 * 86_400;
#[constant]
pub const MAX_DROP_BPS: u16 = 5_000;
