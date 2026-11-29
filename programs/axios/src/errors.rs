use anchor_lang::prelude::*;

// Spec order is frozen: Anchor numbers these 6000..=6017 and the tests match on the codes. New codes append only.
#[error_code]
pub enum AxiosError {
    #[msg("Signer is not authorized")]
    Unauthorized,
    #[msg("Agent policy is inactive")]
    AgentInactive,
    #[msg("Attested price is below the policy floor")]
    AttestBelowFloor,
    #[msg("Agent attestation cooldown has not elapsed")]
    AttestCooldown,
    #[msg("Invalid terms")]
    InvalidTerms,
    #[msg("Invalid price")]
    InvalidPrice,
    #[msg("Product price changed")]
    PriceChanged,
    #[msg("Product is inactive")]
    ProductInactive,
    #[msg("Insufficient available vault balance")]
    InsufficientAvailable,
    #[msg("Receipt is not open")]
    NotOpen,
    #[msg("Price point predates the purchase")]
    PointBeforePurchase,
    #[msg("Price drop is outside the protection window")]
    DropOutsideWindow,
    #[msg("Claim window is closed")]
    ClaimWindowClosed,
    #[msg("No price drop")]
    NoPriceDrop,
    #[msg("Nothing to claim")]
    NothingToClaim,
    #[msg("Receipt has not expired yet")]
    NotExpiredYet,
    #[msg("Amount exceeds available vault balance")]
    ExceedsAvailable,
    #[msg("Math overflow")]
    MathOverflow,
    #[msg("Merchant reserved exceeds the agent's exposure cap")]
    ExposureCapExceeded,
    #[msg("Agent daily attestation limit reached")]
    DailyAttestLimit,
    #[msg("Price session is revoked")]
    SessionInactive,
    #[msg("Price session has expired")]
    SessionExpired,
    #[msg("Price is below the session floor")]
    SessionBelowFloor,
    #[msg("Price session cooldown has not elapsed")]
    SessionCooldown,
    #[msg("Price session uses exhausted")]
    SessionUsesExhausted,
    #[msg("A price session can only cut the price")]
    SessionCannotRaise,
}
