//! Merchant session keys: grant_session / revoke_session / set_price_session.
mod common;
use anchor_lang::{
    solana_program::{instruction::Instruction, system_program},
    InstructionData, ToAccountMetas,
};
use axios::{accounts, instruction, state::SESSION_SEED};
use common::*;

const HOUR: i64 = 3_600;

fn session_pda(merchant: &Pubkey, key: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[SESSION_SEED, merchant.as_ref(), key.as_ref()], &axios::id()).0
}

fn ixn(data: impl InstructionData, accts: impl ToAccountMetas) -> Instruction {
    Instruction::new_with_bytes(axios::id(), &data.data(), accts.to_account_metas(None))
}

fn grant_as(s: &Scenario, signer: &Keypair, key: &Pubkey, bps: u16, min: u64, exp: i64) -> Tx<Sent> {
    grant_full(s, signer, key, bps, min, exp, 0, 0)
}

#[allow(clippy::too_many_arguments)]
fn grant_full(
    s: &Scenario,
    signer: &Keypair,
    key: &Pubkey,
    bps: u16,
    min: u64,
    exp: i64,
    cooldown_secs: i64,
    max_uses: u32,
) -> Tx<Sent> {
    let accts = accounts::GrantSession {
        authority: signer.pubkey(),
        merchant: s.merchant,
        session: session_pda(&s.merchant, key),
        system_program: system_program::ID,
    };
    let data = instruction::GrantSession {
        session_key: *key,
        max_cut_bps: bps,
        min_price: min,
        expires_at: exp,
        cooldown_secs,
        max_uses,
    };
    send(s, &[ixn(data, accts)], &[signer])
}

fn grant(s: &Scenario, key: &Pubkey, bps: u16, min: u64) {
    ok(grant_as(s, &s.authority, key, bps, min, now(s) + HOUR));
}

fn revoke(s: &Scenario, key: &Pubkey) -> Tx<Sent> {
    let accts = accounts::RevokeSession {
        authority: s.authority.pubkey(),
        merchant: s.merchant,
        session: session_pda(&s.merchant, key),
    };
    send(s, &[ixn(instruction::RevokeSession {}, accts)], &[&s.authority])
}

/// `session_owner` picks the session PDA; `signer` signs as session_key.
fn session_set_as(s: &Scenario, signer: &Keypair, session_owner: &Pubkey, price: u64) -> Tx<u64> {
    let p: Product = fetch(s, &s.product);
    let accts = accounts::SetPriceSession {
        session_key: signer.pubkey(),
        merchant: s.merchant,
        session: session_pda(&s.merchant, session_owner),
        product: s.product,
        point: price_point_pda(&s.product, p.point_count),
        system_program: system_program::ID,
    };
    let data = instruction::SetPriceSession { new_price: price };
    send(s, &[ixn(data, accts)], &[signer]).map(|_| p.point_count)
}

fn session_set(s: &Scenario, key: &Keypair, price: u64) -> Tx<u64> {
    session_set_as(s, key, &key.pubkey(), price)
}

fn hot_key(s: &Scenario) -> Keypair {
    new_wallet(s, 2, 0)
}

#[test]
fn grant_and_cut_within_band() {
    let s = scenario(DEMO);
    let key = hot_key(&s);
    grant(&s, &key.pubkey(), 2000, tusdc(10));
    let sess: PriceSession = fetch(&s, &session_pda(&s.merchant, &key.pubkey()));
    assert_eq!(
        (sess.merchant, sess.session_key, sess.max_cut_bps, sess.min_price, sess.active, sess.uses),
        (s.merchant, key.pubkey(), 2000, tusdc(10), true, 0)
    );

    // 20 -> 16 is exactly the 20% band.
    let k = ok(session_set(&s, &key, tusdc(16)));
    let point: PricePoint = fetch(&s, &price_point_pda(&s.product, k));
    assert_eq!((point.price, point.signer), (tusdc(16), key.pubkey()));
    assert!(point.source == PriceSource::Store);
    assert_eq!(fetch::<Product>(&s, &s.product).price, tusdc(16));
    let sess: PriceSession = fetch(&s, &session_pda(&s.merchant, &key.pubkey()));
    assert_eq!(sess.uses, 1);

    assert_eq!(sess.last_set_ts, now(&s));
}

#[test]
fn raise_refused() {
    let s = scenario(DEMO);
    let key = hot_key(&s);
    grant(&s, &key.pubkey(), 2000, tusdc(1));
    // A stolen hot key cannot push the price up, nor re-post the same price.
    expect_err(session_set(&s, &key, tusdc(21)), &[AxiosError::SessionCannotRaise.into()]);
    expect_err(session_set(&s, &key, tusdc(20)), &[AxiosError::SessionCannotRaise.into()]);
    assert_eq!(fetch::<Product>(&s, &s.product).price, tusdc(20));
    // The authority can still raise via set_price.
    ok(ix::set_price(&s, SetPriceArgs::new(tusdc(22))));
}

#[test]
fn cooldown_refused_then_allowed_after_warp() {
    let s = scenario(DEMO);
    let key = hot_key(&s);
    ok(grant_full(&s, &s.authority, &key.pubkey(), 2000, tusdc(1), now(&s) + HOUR, 600, 0));
    ok(session_set(&s, &key, tusdc(19)));
    expect_err(session_set(&s, &key, tusdc(18)), &[AxiosError::SessionCooldown.into()]);
    warp(&s, 599);
    expect_err(session_set(&s, &key, tusdc(18)), &[AxiosError::SessionCooldown.into()]);
    warp(&s, 1);
    ok(session_set(&s, &key, tusdc(18)));
    assert_eq!(fetch::<Product>(&s, &s.product).price, tusdc(18));
}

#[test]
fn max_uses_exhausted() {
    let s = scenario(DEMO);
    let key = hot_key(&s);
    ok(grant_full(&s, &s.authority, &key.pubkey(), 2000, tusdc(1), now(&s) + HOUR, 0, 2));
    ok(session_set(&s, &key, tusdc(19)));
    ok(session_set(&s, &key, tusdc(18)));
    expect_err(session_set(&s, &key, tusdc(17)), &[AxiosError::SessionUsesExhausted.into()]);
    let sess: PriceSession = fetch(&s, &session_pda(&s.merchant, &key.pubkey()));
    assert_eq!((sess.uses, sess.max_uses), (2, 2));
    assert_eq!(fetch::<Product>(&s, &s.product).price, tusdc(18));
}

#[test]
fn cut_beyond_band_refused() {
    let s = scenario(DEMO);
    let key = hot_key(&s);
    grant(&s, &key.pubkey(), 2000, tusdc(1));
    expect_err(session_set(&s, &key, tusdc(16) - 1), &[AxiosError::SessionBelowFloor.into()]);
    assert_eq!(fetch::<Product>(&s, &s.product).price, tusdc(20));
}

#[test]
fn below_min_price_refused() {
    let s = scenario(DEMO);
    let key = hot_key(&s);
    grant(&s, &key.pubkey(), 5000, tusdc(15));
    expect_err(session_set(&s, &key, tusdc(14)), &[AxiosError::SessionBelowFloor.into()]);
    ok(session_set(&s, &key, tusdc(15)));
}

#[test]
fn expired_refused() {
    let s = scenario(DEMO);
    let key = hot_key(&s);
    grant(&s, &key.pubkey(), 2000, tusdc(1));
    warp(&s, HOUR);
    expect_err(session_set(&s, &key, tusdc(19)), &[AxiosError::SessionExpired.into()]);
    // A re-grant renews it.
    grant(&s, &key.pubkey(), 2000, tusdc(1));
    ok(session_set(&s, &key, tusdc(19)));
}

#[test]
fn revoked_refused() {
    let s = scenario(DEMO);
    let key = hot_key(&s);
    grant(&s, &key.pubkey(), 2000, tusdc(1));
    ok(revoke(&s, &key.pubkey()));
    let sess: PriceSession = fetch(&s, &session_pda(&s.merchant, &key.pubkey()));
    assert!(!sess.active);
    expect_err(session_set(&s, &key, tusdc(19)), &[AxiosError::SessionInactive.into()]);
}

#[test]
fn wrong_signer_refused() {
    let s = scenario(DEMO);
    let key = hot_key(&s);
    let thief = hot_key(&s);
    grant(&s, &key.pubkey(), 2000, tusdc(1));
    // Thief's own session PDA does not exist.
    expect_err(
        session_set(&s, &thief, tusdc(19)),
        &[ErrorCode::AccountNotInitialized.into()],
    );
    // Thief passes the real session: its seeds do not match the signer.
    expect_err(
        session_set_as(&s, &thief, &key.pubkey(), tusdc(19)),
        &[ErrorCode::ConstraintSeeds.into()],
    );
    // The merchant authority itself is not a session key either.
    expect_err(
        session_set_as(&s, &s.authority, &key.pubkey(), tusdc(19)),
        &[ErrorCode::ConstraintSeeds.into()],
    );
}

#[test]
fn non_authority_cannot_grant_or_revoke() {
    let s = scenario(DEMO);
    let key = hot_key(&s);
    let stranger = hot_key(&s);
    expect_err(
        grant_as(&s, &stranger, &stranger.pubkey(), 2000, 1, now(&s) + HOUR),
        &[AxiosError::Unauthorized.into()],
    );
    grant(&s, &key.pubkey(), 2000, tusdc(1));
    let accts = accounts::RevokeSession {
        authority: stranger.pubkey(),
        merchant: s.merchant,
        session: session_pda(&s.merchant, &key.pubkey()),
    };
    expect_err(
        send(&s, &[ixn(instruction::RevokeSession {}, accts)], &[&stranger]),
        &[AxiosError::Unauthorized.into()],
    );
}

#[test]
fn grant_validation() {
    let s = scenario(DEMO);
    let key = hot_key(&s).pubkey();
    let a = &s.authority;
    let t = now(&s);
    let bad = [AxiosError::InvalidTerms.into()];
    expect_err(grant_as(&s, a, &key, 10_001, 1, t + HOUR), &bad);
    expect_err(grant_as(&s, a, &key, 2000, 0, t + HOUR), &bad);
    expect_err(grant_as(&s, a, &key, 2000, 1, t), &bad);
    expect_err(grant_full(&s, a, &key, 2000, 1, t + HOUR, -1, 0), &bad);
    ok(grant_as(&s, a, &key, 10_000, 1, t + 1));
}

#[test]
fn session_cut_pays_same_rebate_as_set_price() {
    // Same buy then the same cut, once via set_price and once via a session key.
    let run = |via_session: bool| {
        let s = scenario(DEMO);
        let key = hot_key(&s);
        grant(&s, &key.pubkey(), 2000, tusdc(1));
        let receipt = ok(ix::buy(&s, BuyArgs::default())).receipt;
        let k = if via_session {
            ok(session_set(&s, &key, tusdc(17)))
        } else {
            ok(ix::set_price(&s, SetPriceArgs::new(tusdc(17)))).index
        };
        let point: PricePoint = fetch(&s, &price_point_pda(&s.product, k));
        let before = token_balance(&s, &s.buyer_ata);
        ok(ix::claim(&s, ClaimArgs::new(receipt, k)));
        let gain = token_balance(&s, &s.buyer_ata) - before;
        let r: Receipt = fetch(&s, &receipt);
        (k, point.price, point.ts, gain, r.paid, r.reserved, r.status as u8)
    };
    let direct = run(false);
    let session = run(true);
    assert_eq!(direct, session);
    assert_eq!(direct.3, tusdc(3));
}

#[test]
fn band_rounds_toward_the_merchant() {
    // 101 base units, 1% band: the exact floor is 99.99, so 99 (a 1.98% cut) is refused.
    let s = scenario(DEMO);
    let key = hot_key(&s);
    ok(ix::set_price(&s, SetPriceArgs::new(101)));
    grant(&s, &key.pubkey(), 100, 1);
    expect_err(session_set(&s, &key, 99), &[AxiosError::SessionBelowFloor.into()]);
    ok(session_set(&s, &key, 100));
}

#[test]
fn foreign_product_refused() {
    let s = scenario(DEMO);
    let key = hot_key(&s);
    grant(&s, &key.pubkey(), 2000, tusdc(1));
    let m_b = new_merchant(&s, 30, 0);
    let Listed { product: product_b, .. } = ok(ix::list_product(
        &s,
        ListProductArgs {
            authority: Some(&m_b.authority),
            merchant: Some(m_b.merchant),
            ..ListProductArgs::new("CAMKIT-02", tusdc(20), 2000, 600)
        },
    ));
    let set = |merchant: Pubkey, product: Pubkey| {
        let accts = accounts::SetPriceSession {
            session_key: key.pubkey(),
            merchant,
            session: session_pda(&s.merchant, &key.pubkey()),
            product,
            point: price_point_pda(&product, 1),
            system_program: system_program::ID,
        };
        send(&s, &[ixn(instruction::SetPriceSession { new_price: tusdc(19) }, accts)], &[&key])
    };
    // A's session against B's product, under either merchant.
    expect_err(set(s.merchant, product_b), &[ErrorCode::ConstraintHasOne.into()]);
    expect_err(set(m_b.merchant, product_b), &[ErrorCode::ConstraintSeeds.into()]);
    assert_eq!(fetch::<Product>(&s, &product_b).price, tusdc(20));
}
