//! AgentBudget: the on-chain exposure cap on the Market Watch agent.
mod common;
use common::*;

/// DEMO product plus a Market Watch agent granted 2000 bps / 60 s on merchant A.
fn agent_scenario() -> (Scenario, Keypair) {
    let s = scenario(DEMO);
    let agent = new_wallet(&s, 1, 0);
    ok(ix::grant_agent(
        &s,
        GrantAgentArgs::new(agent.pubkey(), 2000, 60),
    ));
    (s, agent)
}

fn budget_pda(s: &Scenario, agent: &Keypair) -> Pubkey {
    agent_budget_pda(&agent_policy_pda(&s.merchant, &agent.pubkey()))
}

fn budget(s: &Scenario, agent: &Keypair) -> AgentBudget {
    fetch::<AgentBudget>(s, &budget_pda(s, agent))
}

fn attest(s: &Scenario, agent: &Keypair, observed: u64) -> Tx<NewPoint> {
    ix::attest_price(s, AttestPriceArgs::new(agent, observed))
}

fn reserved(s: &Scenario) -> u64 {
    fetch::<Merchant>(s, &s.merchant).reserved
}

fn point_count(s: &Scenario) -> u64 {
    fetch::<Product>(s, &s.product).point_count
}

#[test]
fn extra_budget_unset_keeps_policy_bounds() {
    skip_if_unimplemented(|| {
        let (s, agent) = agent_scenario();
        ok(ix::buy(&s, BuyArgs::default()));
        ok(ix::buy(&s, BuyArgs::default()));
        assert_eq!(reserved(&s), tusdc(8));
        assert!(!account_exists(&s, &budget_pda(&s, &agent)));

        for _ in 0..3 {
            ok(attest(&s, &agent, tusdc(17)));
            warp(&s, 60);
        }
        assert_eq!(point_count(&s), 4);
        // Policy bounds still apply.
        expect_err(
            attest(&s, &agent, tusdc(15)),
            &[AxiosError::AttestBelowFloor.into()],
        );
    })
}

#[test]
fn extra_budget_exposure_cap() {
    skip_if_unimplemented(|| {
        let (s, agent) = agent_scenario();
        ok(ix::set_agent_budget(
            &s,
            SetAgentBudgetArgs::new(agent.pubkey(), tusdc(4), 0),
        ));
        let b = budget(&s, &agent);
        assert_eq!(b.policy, agent_policy_pda(&s.merchant, &agent.pubkey()));
        assert_eq!(b.max_reserved, tusdc(4));
        assert_eq!(b.max_attests_per_day, 0);
        assert_eq!(b.attests_today, 0);

        // reserved == max_reserved: the cap is inclusive.
        ok(ix::buy(&s, BuyArgs::default()));
        assert_eq!(reserved(&s), tusdc(4));
        ok(attest(&s, &agent, tusdc(17)));
        assert_eq!(budget(&s, &agent).attests_today, 1);

        ok(ix::buy(&s, BuyArgs::default()));
        assert_eq!(reserved(&s), tusdc(8));
        warp(&s, 60);
        expect_err(
            attest(&s, &agent, tusdc(17)),
            &[AxiosError::ExposureCapExceeded.into()],
        );
        assert_eq!(point_count(&s), 2);
        assert_eq!(budget(&s, &agent).attests_today, 1);

        // The merchant raises the cap; the agent may attest again.
        ok(ix::set_agent_budget(
            &s,
            SetAgentBudgetArgs::new(agent.pubkey(), tusdc(8), 0),
        ));
        ok(attest(&s, &agent, tusdc(17)));
        assert_eq!(point_count(&s), 3);
    })
}

#[test]
fn extra_budget_daily_limit_resets_next_day() {
    skip_if_unimplemented(|| {
        let (s, agent) = agent_scenario();
        ok(ix::set_agent_budget(
            &s,
            SetAgentBudgetArgs::new(agent.pubkey(), tusdc(1000), 2),
        ));
        // Start at the top of a UTC day so the warps below stay inside it.
        set_clock(&s, T0 - T0.rem_euclid(86_400) + 86_400);
        ok(attest(&s, &agent, tusdc(17)));
        warp(&s, 60);
        ok(attest(&s, &agent, tusdc(17)));
        warp(&s, 60);
        expect_err(
            attest(&s, &agent, tusdc(17)),
            &[AxiosError::DailyAttestLimit.into()],
        );
        let b = budget(&s, &agent);
        assert_eq!(b.attests_today, 2);
        assert_eq!(b.day_start, now(&s) - now(&s).rem_euclid(86_400));
        assert_eq!(point_count(&s), 3);

        // Re-setting the budget does not reset today's count.
        ok(ix::set_agent_budget(
            &s,
            SetAgentBudgetArgs::new(agent.pubkey(), tusdc(1000), 2),
        ));
        expect_err(
            attest(&s, &agent, tusdc(17)),
            &[AxiosError::DailyAttestLimit.into()],
        );

        warp(&s, 86_400);
        ok(attest(&s, &agent, tusdc(17)));
        let b2 = budget(&s, &agent);
        assert_eq!(b2.attests_today, 1);
        assert_eq!(b2.day_start, b.day_start + 86_400);
    })
}

#[test]
fn extra_budget_only_merchant_authority() {
    skip_if_unimplemented(|| {
        let (s, agent) = agent_scenario();
        let mallory = new_wallet(&s, 10, 0);
        expect_err(
            ix::set_agent_budget(
                &s,
                SetAgentBudgetArgs {
                    authority: Some(&mallory),
                    ..SetAgentBudgetArgs::new(agent.pubkey(), u64::MAX, 0)
                },
            ),
            &[AxiosError::Unauthorized.into()],
        );
        // The agent itself cannot loosen its own budget either.
        expect_err(
            ix::set_agent_budget(
                &s,
                SetAgentBudgetArgs {
                    authority: Some(&agent),
                    ..SetAgentBudgetArgs::new(agent.pubkey(), u64::MAX, 0)
                },
            ),
            &[AxiosError::Unauthorized.into()],
        );
        expect_err(
            ix::set_agent_budget(&s, SetAgentBudgetArgs::new(agent.pubkey(), 0, 5)),
            &[AxiosError::InvalidTerms.into()],
        );
        assert!(!account_exists(&s, &budget_pda(&s, &agent)));
    })
}

#[test]
fn extra_budget_address_cannot_be_swapped() {
    skip_if_unimplemented(|| {
        let (s, agent) = agent_scenario();
        ok(ix::set_agent_budget(
            &s,
            SetAgentBudgetArgs::new(agent.pubkey(), tusdc(4), 1),
        ));
        // A second agent with no budget: its (empty) budget PDA must not stand in for the first's.
        let other = new_wallet(&s, 1, 0);
        ok(ix::grant_agent(
            &s,
            GrantAgentArgs::new(other.pubkey(), 2000, 60),
        ));
        let other_budget = budget_pda(&s, &other);
        ok(attest(&s, &agent, tusdc(17)));
        warp(&s, 60);
        for fake in [other_budget, Pubkey::new_unique()] {
            expect_err(
                ix::attest_price(
                    &s,
                    AttestPriceArgs {
                        patch: patch(move |a: &mut axios::accounts::AttestPrice| {
                            a.agent_budget = fake
                        }),
                        ..AttestPriceArgs::new(&agent, tusdc(17))
                    },
                ),
                &[ErrorCode::ConstraintSeeds.into()],
            );
        }
        expect_err(
            attest(&s, &agent, tusdc(17)),
            &[AxiosError::DailyAttestLimit.into()],
        );
        assert_eq!(point_count(&s), 2);
    })
}

#[test]
fn extra_budget_prefunded_system_account_is_unset() {
    skip_if_unimplemented(|| {
        let (s, agent) = agent_scenario();
        // Anyone can send lamports to the PDA: it stays System-owned and empty, so no cap applies.
        airdrop(&s, &budget_pda(&s, &agent), 1);
        ok(attest(&s, &agent, tusdc(17)));
        // set_agent_budget still creates it over the lamports.
        ok(ix::set_agent_budget(&s, SetAgentBudgetArgs::new(agent.pubkey(), tusdc(10), 0)));
        assert_eq!(budget(&s, &agent).max_reserved, tusdc(10));
    })
}
