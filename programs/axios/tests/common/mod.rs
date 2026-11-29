//! Shared LiteSVM harness (D32). Frozen API: see issue #21. Add optional fields only; never rename.
// Compiled into every test binary; each uses a different subset.
#![allow(dead_code, unused_imports)]

use std::{
    cell::{Cell, RefCell},
    fmt,
    ops::Deref,
    panic::{catch_unwind, panic_any, resume_unwind, AssertUnwindSafe},
};

use anchor_lang::{
    prelude::Clock,
    solana_program::{
        instruction::Instruction, program_pack::Pack, system_instruction, system_program,
    },
    AccountDeserialize, InstructionData, ToAccountMetas,
};
use anchor_spl::{
    associated_token::{self, get_associated_token_address, spl_associated_token_account},
    token::{self, spl_token},
};
use axios::constants::*;
use litesvm::LiteSVM;
use solana_message::{Message, VersionedMessage};
use solana_transaction::{versioned::VersionedTransaction, InstructionError, TransactionError};

pub use anchor_lang::{error::ErrorCode, prelude::Pubkey};
pub use anchor_spl::token::{Mint, TokenAccount};
pub use axios::{errors::AxiosError, state::*};
pub use ix::{
    AttestPriceArgs, BuyArgs, ClaimArgs, CloseReceiptArgs, ExpireArgs, FundVaultArgs,
    GrantAgentArgs, InitializeMerchantArgs, ListProductArgs, SetClaimDelegateArgs, SetPriceArgs,
    SetAgentBudgetArgs, SetTermsArgs, UpdateAgentArgs, WithdrawAvailableArgs,
};
pub use solana_keypair::Keypair;
pub use solana_signer::Signer;

// ---------------------------------------------------------------- SVM, clock, send, balances

pub const T0: i64 = 1_800_000_000;
pub const FEE_PER_SIGNATURE: u64 = 5_000;
const LAMPORTS_PER_SOL: u64 = 1_000_000_000;

pub fn start_svm() -> LiteSVM {
    let mut svm = LiteSVM::new();
    svm.add_program(
        axios::id(),
        include_bytes!(concat!(env!("CARGO_TARGET_TMPDIR"), "/../deploy/axios.so")),
    )
    .expect("load target/deploy/axios.so");
    let mut clock: Clock = svm.get_sysvar();
    clock.unix_timestamp = T0;
    svm.set_sysvar(&clock);
    svm
}

pub fn airdrop(w: &World, pubkey: &Pubkey, sol: u64) {
    let mut svm = w.svm.borrow_mut();
    // Identical airdrops under one blockhash would be rejected as AlreadyProcessed.
    svm.expire_blockhash();
    svm.airdrop(pubkey, sol * LAMPORTS_PER_SOL)
        .unwrap_or_else(|e| panic!("airdrop to {pubkey} failed: {e:?}"));
}

pub fn now(w: &World) -> i64 {
    w.svm.borrow().get_sysvar::<Clock>().unix_timestamp
}

pub fn set_clock(w: &World, unix_ts: i64) {
    let mut svm = w.svm.borrow_mut();
    let mut clock: Clock = svm.get_sysvar();
    clock.unix_timestamp = unix_ts;
    svm.set_sysvar(&clock);
}

pub fn warp(w: &World, secs: i64) {
    set_clock(w, now(w) + secs);
}

#[derive(Debug)]
pub struct Sent {
    pub logs: Vec<String>,
}

pub fn send(w: &World, ixs: &[Instruction], signers: &[&Keypair]) -> Tx<Sent> {
    let mut svm = w.svm.borrow_mut();
    // Without this, a byte-identical retry (claim twice, expire twice) fails AlreadyProcessed.
    svm.expire_blockhash();
    let msg = Message::new_with_blockhash(ixs, Some(&signers[0].pubkey()), &svm.latest_blockhash());
    let tx = VersionedTransaction::try_new(VersionedMessage::Legacy(msg), signers)
        .expect("sign transaction");
    match svm.send_transaction(tx) {
        Ok(meta) => Ok(Sent { logs: meta.logs }),
        Err(failed) => {
            let code = match failed.err {
                TransactionError::InstructionError(_, InstructionError::Custom(n)) => Some(n),
                _ => None,
            };
            let mut logs = failed.meta.logs;
            logs.push(format!("(transaction error: {:?})", failed.err));
            Err(TxErr { code, logs })
        }
    }
}

pub fn token_balance(w: &World, token_account: &Pubkey) -> u64 {
    fetch::<TokenAccount>(w, token_account).amount
}

pub fn lamports(w: &World, pubkey: &Pubkey) -> u64 {
    w.svm.borrow().get_account(pubkey).map_or(0, |a| a.lamports)
}

// ---------------------------------------------------------------- errors and skips

pub type Tx<T> = Result<T, TxErr>;

pub struct TxErr {
    pub code: Option<u32>,
    pub logs: Vec<String>,
}

impl TxErr {
    /// First `Error Code: (\w+)\. Error Number: (\d+)\.` in the logs.
    pub fn name(&self) -> Option<String> {
        self.logs.iter().find_map(|line| {
            let rest = &line[line.find("Error Code: ")? + "Error Code: ".len()..];
            let (name, number) = rest.split_once(". Error Number: ")?;
            let digits = &number[..number.find('.')?];
            let word = !name.is_empty() && name.chars().all(|c| c.is_alphanumeric() || c == '_');
            let num = !digits.is_empty() && digits.chars().all(|c| c.is_ascii_digit());
            (word && num).then(|| name.to_string())
        })
    }

    pub fn is_not_implemented(&self) -> bool {
        self.logs.join("\n").contains("not yet implemented")
    }
}

impl fmt::Display for TxErr {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let name = self.name().unwrap_or_else(|| "?".into());
        writeln!(
            f,
            "transaction failed: code {:?} ({name}), last logs:",
            self.code
        )?;
        for line in &self.logs[self.logs.len().saturating_sub(15)..] {
            writeln!(f, "  {line}")?;
        }
        Ok(())
    }
}

impl fmt::Debug for TxErr {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        fmt::Display::fmt(self, f)
    }
}

pub fn ok<T>(r: Tx<T>) -> T {
    match r {
        Ok(v) => v,
        Err(e) if e.is_not_implemented() => skip(),
        Err(e) => panic!("{e}"),
    }
}

pub fn expect_err<T>(r: Tx<T>, expected: &[u32]) -> TxErr {
    let e = match r {
        Ok(_) => panic!("expected error {expected:?}, but the transaction succeeded"),
        Err(e) => e,
    };
    if e.is_not_implemented() {
        skip();
    }
    if !e.code.is_some_and(|c| expected.contains(&c)) {
        panic!("expected error {expected:?}, got {e}");
    }
    e
}

pub struct Skipped;

pub fn skip() -> ! {
    panic_any(Skipped)
}

pub fn skip_if_unimplemented(body: impl FnOnce()) {
    let Err(payload) = catch_unwind(AssertUnwindSafe(body)) else {
        return;
    };
    if !payload.is::<Skipped>() {
        resume_unwind(payload);
    }
    let test = std::thread::current().name().unwrap_or("?").to_string();
    if std::env::var("AXIOS_NO_SKIP").as_deref() == Ok("1") {
        panic!("not yet implemented (AXIOS_NO_SKIP=1 forbids skips): {test}");
    }
    eprintln!("SKIPPED (not yet implemented): {test}");
}

// ---------------------------------------------------------------- PDAs and accounts

pub fn sku_bytes(sku: &str) -> [u8; 16] {
    let b = sku.as_bytes();
    assert!(b.len() <= 16, "sku {sku:?} is longer than 16 bytes");
    let mut out = [0u8; 16];
    out[..b.len()].copy_from_slice(b);
    out
}

fn pda(seeds: &[&[u8]]) -> Pubkey {
    Pubkey::find_program_address(seeds, &axios::id()).0
}

pub fn merchant_pda(authority: &Pubkey) -> Pubkey {
    pda(&[MERCHANT_SEED, authority.as_ref()])
}

pub fn vault_pda(merchant: &Pubkey) -> Pubkey {
    pda(&[VAULT_SEED, merchant.as_ref()])
}

pub fn product_pda(merchant: &Pubkey, sku: &str) -> Pubkey {
    pda(&[PRODUCT_SEED, merchant.as_ref(), &sku_bytes(sku)])
}

pub fn price_point_pda(product: &Pubkey, index: u64) -> Pubkey {
    pda(&[POINT_SEED, product.as_ref(), &index.to_le_bytes()])
}

pub fn receipt_pda(product: &Pubkey, buyer: &Pubkey, nonce: u64) -> Pubkey {
    pda(&[
        RECEIPT_SEED,
        product.as_ref(),
        buyer.as_ref(),
        &nonce.to_le_bytes(),
    ])
}

pub fn agent_policy_pda(merchant: &Pubkey, agent: &Pubkey) -> Pubkey {
    pda(&[AGENT_SEED, merchant.as_ref(), agent.as_ref()])
}

pub fn agent_budget_pda(policy: &Pubkey) -> Pubkey {
    pda(&[BUDGET_SEED, policy.as_ref()])
}

pub fn fetch<T: AccountDeserialize>(w: &World, pubkey: &Pubkey) -> T {
    T::try_deserialize(&mut account_data(w, pubkey).as_slice())
        .unwrap_or_else(|e| panic!("cannot decode account {pubkey}: {e}"))
}

pub fn account_data(w: &World, pubkey: &Pubkey) -> Vec<u8> {
    w.svm
        .borrow()
        .get_account(pubkey)
        .unwrap_or_else(|| panic!("account {pubkey} not found"))
        .data
}

pub fn account_exists(w: &World, pubkey: &Pubkey) -> bool {
    w.svm
        .borrow()
        .get_account(pubkey)
        .is_some_and(|a| a.lamports > 0)
}

// ---------------------------------------------------------------- fixtures

pub const fn tusdc(n: u64) -> u64 {
    n * 1_000_000
}

pub struct Demo {
    pub sku: &'static str,
    pub price: u64,
    pub cap_bps: u16,
    pub window_secs: i64,
    pub grace_secs: i64,
    pub fund: u64,
    pub buyer_tusdc: u64,
}

pub const DEMO: Demo = Demo {
    sku: "CAMKIT-01",
    price: tusdc(20),
    cap_bps: 2000,
    window_secs: 600,
    grace_secs: 30,
    fund: tusdc(100),
    buyer_tusdc: tusdc(1000),
};

pub struct World {
    pub svm: RefCell<LiteSVM>,
    pub payer: Keypair,
    pub mint: Pubkey,
    pub mint_authority: Keypair,
}

pub fn create_world() -> World {
    let mint = Keypair::new();
    let w = World {
        svm: RefCell::new(start_svm()),
        payer: Keypair::new(),
        mint: mint.pubkey(),
        mint_authority: Keypair::new(),
    };
    airdrop(&w, &w.payer.pubkey(), 100);
    let len = spl_token::state::Mint::LEN;
    let rent = w.svm.borrow().minimum_balance_for_rent_exemption(len);
    let create = system_instruction::create_account(
        &w.payer.pubkey(),
        &w.mint,
        rent,
        len as u64,
        &token::ID,
    );
    let init = spl_token::instruction::initialize_mint2(
        &token::ID,
        &w.mint,
        &w.mint_authority.pubkey(),
        None,
        6,
    )
    .unwrap();
    ok(send(&w, &[create, init], &[&w.payer, &mint]));
    w
}

pub fn ata(w: &World, owner: &Pubkey) -> Pubkey {
    get_associated_token_address(owner, &w.mint)
}

pub fn mint_to(w: &World, owner: &Pubkey, amount: u64) {
    let create =
        spl_associated_token_account::instruction::create_associated_token_account_idempotent(
            &w.payer.pubkey(),
            owner,
            &w.mint,
            &token::ID,
        );
    let mint = spl_token::instruction::mint_to(
        &token::ID,
        &w.mint,
        &ata(w, owner),
        &w.mint_authority.pubkey(),
        &[],
        amount,
    )
    .unwrap();
    ok(send(w, &[create, mint], &[&w.payer, &w.mint_authority]));
}

pub fn new_wallet(w: &World, sol: u64, tusdc: u64) -> Keypair {
    let k = Keypair::new();
    airdrop(w, &k.pubkey(), sol);
    mint_to(w, &k.pubkey(), tusdc);
    k
}

pub struct MerchantCtx {
    pub authority: Keypair,
    pub merchant: Pubkey,
    pub vault: Pubkey,
    pub proceeds: Pubkey,
}

pub fn new_merchant(w: &World, grace_secs: i64, fund: u64) -> MerchantCtx {
    let authority = new_wallet(w, 10, 0);
    let Initialized {
        merchant,
        vault,
        proceeds,
        ..
    } = ok(ix::initialize_merchant(
        w,
        InitializeMerchantArgs::new(&authority, grace_secs),
    ));
    // D3: fund_vault(0) fails InvalidTerms.
    if fund > 0 {
        mint_to(w, &authority.pubkey(), fund);
        ok(ix::fund_vault_from(w, &authority, merchant, fund, None));
    }
    MerchantCtx {
        authority,
        merchant,
        vault,
        proceeds,
    }
}

pub struct Scenario {
    pub world: World,
    pub authority: Keypair,
    pub merchant: Pubkey,
    pub vault: Pubkey,
    pub proceeds: Pubkey,
    pub sku: String,
    pub product: Pubkey,
    pub buyer: Keypair,
    pub buyer_ata: Pubkey,
    next_nonce: Cell<u64>,
}

impl Deref for Scenario {
    type Target = World;
    fn deref(&self) -> &World {
        &self.world
    }
}

pub fn scenario(d: Demo) -> Scenario {
    let world = create_world();
    let m = new_merchant(&world, d.grace_secs, d.fund);
    let Listed { product, .. } = ok(ix::list_product_from(
        &world,
        &m.authority,
        m.merchant,
        ListProductArgs::new(d.sku, d.price, d.cap_bps, d.window_secs),
    ));
    let buyer = new_wallet(&world, 10, d.buyer_tusdc);
    let buyer_ata = ata(&world, &buyer.pubkey());
    Scenario {
        world,
        authority: m.authority,
        merchant: m.merchant,
        vault: m.vault,
        proceeds: m.proceeds,
        sku: d.sku.to_string(),
        product,
        buyer,
        buyer_ata,
        next_nonce: Cell::new(0),
    }
}

// ---------------------------------------------------------------- instruction wrappers

pub type Patch<A> = Option<Box<dyn FnOnce(&mut A)>>;

pub fn patch<A>(f: impl FnOnce(&mut A) + 'static) -> Patch<A> {
    Some(Box::new(f))
}

#[derive(Debug)]
pub struct Initialized {
    pub merchant: Pubkey,
    pub vault: Pubkey,
    pub proceeds: Pubkey,
    pub logs: Vec<String>,
}

#[derive(Debug)]
pub struct Granted {
    pub policy: Pubkey,
    pub logs: Vec<String>,
}

#[derive(Debug)]
pub struct Listed {
    pub product: Pubkey,
    pub point0: Pubkey,
    pub logs: Vec<String>,
}

#[derive(Debug)]
pub struct NewPoint {
    pub point: Pubkey,
    pub index: u64,
    pub logs: Vec<String>,
}

#[derive(Debug)]
pub struct Bought {
    pub receipt: Pubkey,
    pub nonce: u64,
    pub logs: Vec<String>,
}

pub mod ix {
    use super::*;
    use axios::{accounts, instruction};

    /// Applies the patch last, sends, and hands back the accounts actually sent.
    fn run<A: ToAccountMetas>(
        w: &World,
        data: impl InstructionData,
        mut accts: A,
        patch: Patch<A>,
        signers: &[&Keypair],
    ) -> Tx<(A, Vec<String>)> {
        if let Some(p) = patch {
            p(&mut accts);
        }
        let ix =
            Instruction::new_with_bytes(axios::id(), &data.data(), accts.to_account_metas(None));
        send(w, &[ix], signers).map(|s| (accts, s.logs))
    }

    fn sent<A>(r: Tx<(A, Vec<String>)>) -> Tx<Sent> {
        r.map(|(_, logs)| Sent { logs })
    }

    // initialize_merchant

    pub struct InitializeMerchantArgs<'a> {
        pub authority: &'a Keypair,
        pub grace_secs: i64,
        pub patch: Patch<accounts::InitializeMerchant>,
    }

    impl<'a> InitializeMerchantArgs<'a> {
        pub fn new(authority: &'a Keypair, grace_secs: i64) -> Self {
            Self {
                authority,
                grace_secs,
                patch: None,
            }
        }
    }

    pub fn initialize_merchant(w: &World, a: InitializeMerchantArgs) -> Tx<Initialized> {
        let merchant = merchant_pda(&a.authority.pubkey());
        let accts = accounts::InitializeMerchant {
            authority: a.authority.pubkey(),
            mint: w.mint,
            merchant,
            vault: vault_pda(&merchant),
            proceeds: ata(w, &a.authority.pubkey()),
            token_program: token::ID,
            associated_token_program: associated_token::ID,
            system_program: system_program::ID,
        };
        let data = instruction::InitializeMerchant {
            claim_grace_secs: a.grace_secs,
        };
        let (acc, logs) = run(w, data, accts, a.patch, &[a.authority])?;
        Ok(Initialized {
            merchant: acc.merchant,
            vault: acc.vault,
            proceeds: acc.proceeds,
            logs,
        })
    }

    // fund_vault

    pub struct FundVaultArgs<'a> {
        pub amount: u64,
        pub funder: Option<&'a Keypair>,
        pub merchant: Option<Pubkey>,
        pub patch: Patch<accounts::FundVault>,
    }

    impl FundVaultArgs<'_> {
        pub fn new(amount: u64) -> Self {
            Self {
                amount,
                funder: None,
                merchant: None,
                patch: None,
            }
        }
    }

    pub fn fund_vault(s: &Scenario, a: FundVaultArgs) -> Tx<Sent> {
        let funder = a.funder.unwrap_or(&s.authority);
        fund_vault_from(
            s,
            funder,
            a.merchant.unwrap_or(s.merchant),
            a.amount,
            a.patch,
        )
    }

    pub(super) fn fund_vault_from(
        w: &World,
        funder: &Keypair,
        merchant: Pubkey,
        amount: u64,
        patch: Patch<accounts::FundVault>,
    ) -> Tx<Sent> {
        let accts = accounts::FundVault {
            funder: funder.pubkey(),
            merchant,
            vault: vault_pda(&merchant),
            funder_ata: ata(w, &funder.pubkey()),
            token_program: token::ID,
        };
        sent(run(
            w,
            instruction::FundVault { amount },
            accts,
            patch,
            &[funder],
        ))
    }

    // withdraw_available

    pub struct WithdrawAvailableArgs<'a> {
        pub amount: u64,
        pub authority: Option<&'a Keypair>,
        pub merchant: Option<Pubkey>,
        pub patch: Patch<accounts::WithdrawAvailable>,
    }

    impl WithdrawAvailableArgs<'_> {
        pub fn new(amount: u64) -> Self {
            Self {
                amount,
                authority: None,
                merchant: None,
                patch: None,
            }
        }
    }

    pub fn withdraw_available(s: &Scenario, a: WithdrawAvailableArgs) -> Tx<Sent> {
        let authority = a.authority.unwrap_or(&s.authority);
        let merchant = a.merchant.unwrap_or(s.merchant);
        let m: Merchant = fetch(s, &merchant);
        let accts = accounts::WithdrawAvailable {
            authority: authority.pubkey(),
            merchant,
            vault: m.vault,
            proceeds: m.proceeds,
            token_program: token::ID,
        };
        let data = instruction::WithdrawAvailable { amount: a.amount };
        sent(run(s, data, accts, a.patch, &[authority]))
    }

    // grant_agent

    pub struct GrantAgentArgs<'a> {
        pub agent: Pubkey,
        pub max_drop_bps: u16,
        pub cooldown_secs: i64,
        pub authority: Option<&'a Keypair>,
        pub merchant: Option<Pubkey>,
        pub patch: Patch<accounts::GrantAgent>,
    }

    impl GrantAgentArgs<'_> {
        pub fn new(agent: Pubkey, max_drop_bps: u16, cooldown_secs: i64) -> Self {
            Self {
                agent,
                max_drop_bps,
                cooldown_secs,
                authority: None,
                merchant: None,
                patch: None,
            }
        }
    }

    pub fn grant_agent(s: &Scenario, a: GrantAgentArgs) -> Tx<Granted> {
        let authority = a.authority.unwrap_or(&s.authority);
        let merchant = a.merchant.unwrap_or(s.merchant);
        let accts = accounts::GrantAgent {
            authority: authority.pubkey(),
            merchant,
            policy: agent_policy_pda(&merchant, &a.agent),
            system_program: system_program::ID,
        };
        let data = instruction::GrantAgent {
            agent: a.agent,
            max_drop_bps: a.max_drop_bps,
            cooldown_secs: a.cooldown_secs,
        };
        let (acc, logs) = run(s, data, accts, a.patch, &[authority])?;
        Ok(Granted {
            policy: acc.policy,
            logs,
        })
    }

    // update_agent

    pub struct UpdateAgentArgs<'a> {
        pub agent: Pubkey,
        pub max_drop_bps: u16,
        pub cooldown_secs: i64,
        pub active: bool,
        pub authority: Option<&'a Keypair>,
        pub merchant: Option<Pubkey>,
        pub patch: Patch<accounts::UpdateAgent>,
    }

    impl UpdateAgentArgs<'_> {
        pub fn new(agent: Pubkey, max_drop_bps: u16, cooldown_secs: i64, active: bool) -> Self {
            Self {
                agent,
                max_drop_bps,
                cooldown_secs,
                active,
                authority: None,
                merchant: None,
                patch: None,
            }
        }
    }

    pub fn update_agent(s: &Scenario, a: UpdateAgentArgs) -> Tx<Sent> {
        let authority = a.authority.unwrap_or(&s.authority);
        let merchant = a.merchant.unwrap_or(s.merchant);
        let accts = accounts::UpdateAgent {
            authority: authority.pubkey(),
            merchant,
            policy: agent_policy_pda(&merchant, &a.agent),
        };
        let data = instruction::UpdateAgent {
            max_drop_bps: a.max_drop_bps,
            cooldown_secs: a.cooldown_secs,
            active: a.active,
        };
        sent(run(s, data, accts, a.patch, &[authority]))
    }

    // set_agent_budget

    pub struct SetAgentBudgetArgs<'a> {
        pub agent: Pubkey,
        pub max_reserved: u64,
        pub max_attests_per_day: u32,
        pub authority: Option<&'a Keypair>,
        pub merchant: Option<Pubkey>,
        pub patch: Patch<accounts::SetAgentBudget>,
    }

    impl SetAgentBudgetArgs<'_> {
        pub fn new(agent: Pubkey, max_reserved: u64, max_attests_per_day: u32) -> Self {
            Self {
                agent,
                max_reserved,
                max_attests_per_day,
                authority: None,
                merchant: None,
                patch: None,
            }
        }
    }

    pub fn set_agent_budget(s: &Scenario, a: SetAgentBudgetArgs) -> Tx<Sent> {
        let authority = a.authority.unwrap_or(&s.authority);
        let merchant = a.merchant.unwrap_or(s.merchant);
        let policy = agent_policy_pda(&merchant, &a.agent);
        let accts = accounts::SetAgentBudget {
            authority: authority.pubkey(),
            merchant,
            policy,
            budget: agent_budget_pda(&policy),
            system_program: system_program::ID,
        };
        let data = instruction::SetAgentBudget {
            max_reserved: a.max_reserved,
            max_attests_per_day: a.max_attests_per_day,
        };
        sent(run(s, data, accts, a.patch, &[authority]))
    }

    // list_product

    pub struct ListProductArgs<'a> {
        pub sku: &'a str,
        pub price: u64,
        pub cap_bps: u16,
        pub window_secs: i64,
        pub authority: Option<&'a Keypair>,
        pub merchant: Option<Pubkey>,
        pub patch: Patch<accounts::ListProduct>,
    }

    impl<'a> ListProductArgs<'a> {
        pub fn new(sku: &'a str, price: u64, cap_bps: u16, window_secs: i64) -> Self {
            Self {
                sku,
                price,
                cap_bps,
                window_secs,
                authority: None,
                merchant: None,
                patch: None,
            }
        }
    }

    pub fn list_product(s: &Scenario, a: ListProductArgs) -> Tx<Listed> {
        let authority = a.authority.unwrap_or(&s.authority);
        list_product_from(s, authority, a.merchant.unwrap_or(s.merchant), a)
    }

    pub(super) fn list_product_from(
        w: &World,
        authority: &Keypair,
        merchant: Pubkey,
        a: ListProductArgs,
    ) -> Tx<Listed> {
        let product = product_pda(&merchant, a.sku);
        let accts = accounts::ListProduct {
            authority: authority.pubkey(),
            merchant,
            product,
            point: price_point_pda(&product, 0),
            system_program: system_program::ID,
        };
        let data = instruction::ListProduct {
            sku: sku_bytes(a.sku),
            price: a.price,
            cap_bps: a.cap_bps,
            window_secs: a.window_secs,
        };
        let (acc, logs) = run(w, data, accts, a.patch, &[authority])?;
        Ok(Listed {
            product: acc.product,
            point0: acc.point,
            logs,
        })
    }

    // set_price

    pub struct SetPriceArgs<'a> {
        pub new_price: u64,
        pub product: Option<Pubkey>,
        pub authority: Option<&'a Keypair>,
        pub merchant: Option<Pubkey>,
        pub patch: Patch<accounts::SetPrice>,
    }

    impl SetPriceArgs<'_> {
        pub fn new(new_price: u64) -> Self {
            Self {
                new_price,
                product: None,
                authority: None,
                merchant: None,
                patch: None,
            }
        }
    }

    pub fn set_price(s: &Scenario, a: SetPriceArgs) -> Tx<NewPoint> {
        let authority = a.authority.unwrap_or(&s.authority);
        let product = a.product.unwrap_or(s.product);
        let p: Product = fetch(s, &product);
        let accts = accounts::SetPrice {
            authority: authority.pubkey(),
            merchant: a.merchant.unwrap_or(p.merchant),
            product,
            point: price_point_pda(&product, p.point_count),
            system_program: system_program::ID,
        };
        let data = instruction::SetPrice {
            new_price: a.new_price,
        };
        let (acc, logs) = run(s, data, accts, a.patch, &[authority])?;
        Ok(NewPoint {
            point: acc.point,
            index: p.point_count,
            logs,
        })
    }

    // set_terms

    pub struct SetTermsArgs<'a> {
        pub cap_bps: u16,
        pub window_secs: i64,
        pub active: bool,
        pub product: Option<Pubkey>,
        pub authority: Option<&'a Keypair>,
        pub merchant: Option<Pubkey>,
        pub patch: Patch<accounts::SetTerms>,
    }

    impl SetTermsArgs<'_> {
        pub fn new(cap_bps: u16, window_secs: i64, active: bool) -> Self {
            Self {
                cap_bps,
                window_secs,
                active,
                product: None,
                authority: None,
                merchant: None,
                patch: None,
            }
        }
    }

    pub fn set_terms(s: &Scenario, a: SetTermsArgs) -> Tx<Sent> {
        let authority = a.authority.unwrap_or(&s.authority);
        let accts = accounts::SetTerms {
            authority: authority.pubkey(),
            merchant: a.merchant.unwrap_or(s.merchant),
            product: a.product.unwrap_or(s.product),
        };
        let data = instruction::SetTerms {
            cap_bps: a.cap_bps,
            window_secs: a.window_secs,
            active: a.active,
        };
        sent(run(s, data, accts, a.patch, &[authority]))
    }

    // attest_price

    pub struct AttestPriceArgs<'a> {
        pub agent: &'a Keypair,
        pub observed: u64,
        pub evidence: Option<[u8; 32]>,
        pub product: Option<Pubkey>,
        pub merchant: Option<Pubkey>,
        pub patch: Patch<accounts::AttestPrice>,
    }

    impl<'a> AttestPriceArgs<'a> {
        pub fn new(agent: &'a Keypair, observed: u64) -> Self {
            Self {
                agent,
                observed,
                evidence: None,
                product: None,
                merchant: None,
                patch: None,
            }
        }
    }

    pub fn attest_price(s: &Scenario, a: AttestPriceArgs) -> Tx<NewPoint> {
        let product = a.product.unwrap_or(s.product);
        let p: Product = fetch(s, &product);
        let merchant = a.merchant.unwrap_or(p.merchant);
        let accts = accounts::AttestPrice {
            agent: a.agent.pubkey(),
            merchant,
            product,
            policy: agent_policy_pda(&merchant, &a.agent.pubkey()),
            agent_budget: agent_budget_pda(&agent_policy_pda(&merchant, &a.agent.pubkey())),
            point: price_point_pda(&product, p.point_count),
            system_program: system_program::ID,
        };
        let data = instruction::AttestPrice {
            observed: a.observed,
            evidence: a.evidence.unwrap_or([0; 32]),
        };
        let (acc, logs) = run(s, data, accts, a.patch, &[a.agent])?;
        Ok(NewPoint {
            point: acc.point,
            index: p.point_count,
            logs,
        })
    }

    // buy

    #[derive(Default)]
    pub struct BuyArgs<'a> {
        pub buyer: Option<&'a Keypair>,
        pub product: Option<Pubkey>,
        pub nonce: Option<u64>,
        pub expected_price: Option<u64>,
        pub claim_delegate: Option<Pubkey>,
        pub patch: Patch<accounts::Buy>,
    }

    pub fn buy(s: &Scenario, a: BuyArgs) -> Tx<Bought> {
        let buyer = a.buyer.unwrap_or(&s.buyer);
        let product = a.product.unwrap_or(s.product);
        let p: Product = fetch(s, &product);
        let m: Merchant = fetch(s, &p.merchant);
        let nonce = a
            .nonce
            .unwrap_or_else(|| s.next_nonce.replace(s.next_nonce.get() + 1));
        let accts = accounts::Buy {
            buyer: buyer.pubkey(),
            merchant: p.merchant,
            product,
            vault: m.vault,
            buyer_ata: ata(s, &buyer.pubkey()),
            proceeds: m.proceeds,
            receipt: receipt_pda(&product, &buyer.pubkey(), nonce),
            token_program: token::ID,
            system_program: system_program::ID,
        };
        let data = instruction::Buy {
            nonce,
            expected_price: a.expected_price.unwrap_or(p.price),
            claim_delegate: a.claim_delegate,
        };
        let (acc, logs) = run(s, data, accts, a.patch, &[buyer])?;
        Ok(Bought {
            receipt: acc.receipt,
            nonce,
            logs,
        })
    }

    // set_claim_delegate

    pub struct SetClaimDelegateArgs<'a> {
        pub receipt: Pubkey,
        pub delegate: Option<Pubkey>,
        pub buyer: Option<&'a Keypair>,
        pub patch: Patch<accounts::SetClaimDelegate>,
    }

    impl SetClaimDelegateArgs<'_> {
        pub fn new(receipt: Pubkey, delegate: Option<Pubkey>) -> Self {
            Self {
                receipt,
                delegate,
                buyer: None,
                patch: None,
            }
        }
    }

    pub fn set_claim_delegate(s: &Scenario, a: SetClaimDelegateArgs) -> Tx<Sent> {
        let buyer = a.buyer.unwrap_or(&s.buyer);
        let r: Receipt = fetch(s, &a.receipt);
        let accts = accounts::SetClaimDelegate {
            buyer: buyer.pubkey(),
            merchant: r.merchant,
            receipt: a.receipt,
        };
        let data = instruction::SetClaimDelegate {
            delegate: a.delegate,
        };
        sent(run(s, data, accts, a.patch, &[buyer]))
    }

    // claim

    pub struct ClaimArgs<'a> {
        pub receipt: Pubkey,
        pub point_index: u64,
        pub signer: Option<&'a Keypair>,
        pub patch: Patch<accounts::Claim>,
    }

    impl ClaimArgs<'_> {
        pub fn new(receipt: Pubkey, point_index: u64) -> Self {
            Self {
                receipt,
                point_index,
                signer: None,
                patch: None,
            }
        }
    }

    pub fn claim(s: &Scenario, a: ClaimArgs) -> Tx<Sent> {
        let signer = a.signer.unwrap_or(&s.buyer);
        let r: Receipt = fetch(s, &a.receipt);
        let accts = accounts::Claim {
            signer: signer.pubkey(),
            merchant: r.merchant,
            product: r.product,
            vault: vault_pda(&r.merchant),
            receipt: a.receipt,
            point: price_point_pda(&r.product, a.point_index),
            buyer_ata: ata(s, &r.buyer),
            token_program: token::ID,
        };
        sent(run(s, instruction::Claim {}, accts, a.patch, &[signer]))
    }

    // expire

    pub struct ExpireArgs<'a> {
        pub receipt: Pubkey,
        pub cranker: Option<&'a Keypair>,
        pub patch: Patch<accounts::Expire>,
    }

    impl ExpireArgs<'_> {
        pub fn new(receipt: Pubkey) -> Self {
            Self {
                receipt,
                cranker: None,
                patch: None,
            }
        }
    }

    pub fn expire(s: &Scenario, a: ExpireArgs) -> Tx<Sent> {
        let cranker = a.cranker.unwrap_or(&s.payer);
        let r: Receipt = fetch(s, &a.receipt);
        let accts = accounts::Expire {
            cranker: cranker.pubkey(),
            merchant: r.merchant,
            receipt: a.receipt,
        };
        sent(run(s, instruction::Expire {}, accts, a.patch, &[cranker]))
    }

    // close_receipt

    pub struct CloseReceiptArgs<'a> {
        pub receipt: Pubkey,
        pub closer: Option<&'a Keypair>,
        pub patch: Patch<accounts::CloseReceipt>,
    }

    impl CloseReceiptArgs<'_> {
        pub fn new(receipt: Pubkey) -> Self {
            Self {
                receipt,
                closer: None,
                patch: None,
            }
        }
    }

    pub fn close_receipt(s: &Scenario, a: CloseReceiptArgs) -> Tx<Sent> {
        let closer = a.closer.unwrap_or(&s.payer);
        let r: Receipt = fetch(s, &a.receipt);
        let accts = accounts::CloseReceipt {
            closer: closer.pubkey(),
            merchant: r.merchant,
            buyer: r.buyer,
            receipt: a.receipt,
        };
        sent(run(
            s,
            instruction::CloseReceipt {},
            accts,
            a.patch,
            &[closer],
        ))
    }
}
