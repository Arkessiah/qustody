#![cfg(test)]
//! Signatures come from `client/scripts/gen-account-vectors.mjs` (@noble/post-quantum),
//! so `__check_auth` is tested against an independent ML-DSA implementation. They sign the
//! payload followed by the account address, so accounts are deployed at the fixed addresses
//! listed in test-vectors/addresses.txt.

extern crate std;

use super::*;
use soroban_sdk::{
    testutils::{Address as _, AuthorizedFunction, AuthorizedInvocation, MockAuth, MockAuthInvoke},
    vec, Address, BytesN, Env, IntoVal, Symbol,
};

const PAYLOAD: &[u8] = include_bytes!("../test-vectors/payload.bin");
const PK65_A: &[u8] = include_bytes!("../test-vectors/mldsa65.a.pk.bin");
const SIG65_A: &[u8] = include_bytes!("../test-vectors/mldsa65.a.sig.bin");
const SIG65_A_WRONGCTX: &[u8] = include_bytes!("../test-vectors/mldsa65.a.wrongctx.sig.bin");
const PK65_B: &[u8] = include_bytes!("../test-vectors/mldsa65.b.pk.bin");
const SIG65_B: &[u8] = include_bytes!("../test-vectors/mldsa65.b.sig.bin");
const PK87_A: &[u8] = include_bytes!("../test-vectors/mldsa87.a.pk.bin");
const PROOF65_A: &[u8] = include_bytes!("../test-vectors/mldsa65.a.rotate-proof.bin");
const PROOF65_B: &[u8] = include_bytes!("../test-vectors/mldsa65.b.rotate-proof.bin");
const PROOF87_B: &[u8] = include_bytes!("../test-vectors/mldsa87.b.rotate-proof.bin");
const ADDR_A: &str = "CCQ2DINBUGQ2DINBUGQ2DINBUGQ2DINBUGQ2DINBUGQ2DINBUGQ2CNSG";
const ADDR_B: &str = "CCZLFMVSWKZLFMVSWKZLFMVSWKZLFMVSWKZLFMVSWKZLFMVSWKZLEB3K";
const SIG87_A: &[u8] = include_bytes!("../test-vectors/mldsa87.a.sig.bin");

fn fixed<const N: usize>(env: &Env, b: &[u8]) -> BytesN<N> {
    BytesN::from_array(env, &b.try_into().expect("vector has the wrong length"))
}

fn key65(env: &Env, pk: &[u8]) -> PqKey {
    PqKey::MlDsa65(fixed(env, pk))
}

fn sig65(env: &Env, sig: &[u8]) -> PqSignature {
    PqSignature::MlDsa65(fixed(env, sig))
}

fn deploy(env: &Env, key: &PqKey) -> Address {
    deploy_at(env, ADDR_A, key)
}

fn deploy_at(env: &Env, strkey: &str, key: &PqKey) -> Address {
    env.register_at(
        &Address::from_str(env, strkey),
        QustodyAccount,
        (key.clone(),),
    )
}

/// Proof that the holder of key B controls it, for rotating the account at A.
fn proof_b(env: &Env) -> PqSignature {
    sig65(env, PROOF65_B)
}

/// Run `__check_auth` the way the host does, with a chosen payload and signature.
fn check(
    env: &Env,
    account: &Address,
    payload: &[u8],
    sig: &PqSignature,
) -> Result<(), Result<Error, soroban_sdk::InvokeError>> {
    env.try_invoke_contract_check_auth::<Error>(
        account,
        &fixed(env, payload),
        sig.into_val(env),
        &vec![env],
    )
}

#[test]
fn accepts_valid_mldsa65_signature() {
    let env = Env::default();
    let account = deploy(&env, &key65(&env, PK65_A));
    assert_eq!(
        check(&env, &account, PAYLOAD, &sig65(&env, SIG65_A)),
        Ok(())
    );
}

#[test]
fn accepts_valid_mldsa87_signature() {
    let env = Env::default();
    let account = deploy(&env, &PqKey::MlDsa87(fixed(&env, PK87_A)));
    let sig = PqSignature::MlDsa87(fixed(&env, SIG87_A));
    assert_eq!(check(&env, &account, PAYLOAD, &sig), Ok(()));
}

#[test]
fn rejects_tampered_signature() {
    let env = Env::default();
    let account = deploy(&env, &key65(&env, PK65_A));
    let mut bad: [u8; 3309] = SIG65_A.try_into().unwrap();
    bad[1000] ^= 0x01;
    let sig = PqSignature::MlDsa65(BytesN::from_array(&env, &bad));
    assert!(check(&env, &account, PAYLOAD, &sig).is_err());
}

#[test]
fn rejects_signature_over_another_payload() {
    let env = Env::default();
    let account = deploy(&env, &key65(&env, PK65_A));
    let mut other: [u8; 32] = PAYLOAD.try_into().unwrap();
    other[0] ^= 0x01;
    assert!(check(&env, &account, &other, &sig65(&env, SIG65_A)).is_err());
}

#[test]
fn rejects_signature_made_for_another_context() {
    // Valid ML-DSA signature by the right key over the right payload, but signed for a
    // different purpose (FIPS 204 context): domain separation must reject it.
    let env = Env::default();
    let account = deploy(&env, &key65(&env, PK65_A));
    assert!(check(&env, &account, PAYLOAD, &sig65(&env, SIG65_A_WRONGCTX)).is_err());
}

#[test]
fn rejects_signature_from_another_key() {
    let env = Env::default();
    let account = deploy(&env, &key65(&env, PK65_A));
    assert!(check(&env, &account, PAYLOAD, &sig65(&env, SIG65_B)).is_err());
}

#[test]
fn rejects_level_mismatch() {
    let env = Env::default();
    let account = deploy(&env, &key65(&env, PK65_A));
    let sig = PqSignature::MlDsa87(fixed(&env, SIG87_A));
    assert_eq!(
        check(&env, &account, PAYLOAD, &sig),
        Err(Ok(Error::LevelMismatch))
    );
}

#[test]
fn rotate_key_without_any_authorization_fails() {
    let env = Env::default();
    let account = deploy(&env, &key65(&env, PK65_A));
    let client = QustodyAccountClient::new(&env, &account);
    assert!(client
        .try_rotate_key(&key65(&env, PK65_B), &proof_b(&env))
        .is_err());
    assert_eq!(client.key(), key65(&env, PK65_A));
}

#[test]
fn classical_address_cannot_rotate_key() {
    // A classical account (the deployer, an operator, anyone) authorizing the call is not
    // enough: only the account itself, i.e. its ML-DSA key, can rotate.
    let env = Env::default();
    let account = deploy(&env, &key65(&env, PK65_A));
    let client = QustodyAccountClient::new(&env, &account);
    let classical = Address::generate(&env);
    let new_key = key65(&env, PK65_B);
    env.mock_auths(&[MockAuth {
        address: &classical,
        invoke: &MockAuthInvoke {
            contract: &account,
            fn_name: "rotate_key",
            args: (new_key.clone(), proof_b(&env)).into_val(&env),
            sub_invokes: &[],
        },
    }]);
    assert!(client.try_rotate_key(&new_key, &proof_b(&env)).is_err());
    assert_eq!(client.key(), key65(&env, PK65_A));
}

#[test]
fn classical_address_cannot_upgrade() {
    let env = Env::default();
    let account = deploy(&env, &key65(&env, PK65_A));
    let client = QustodyAccountClient::new(&env, &account);
    let classical = Address::generate(&env);
    let hash = BytesN::from_array(&env, &[7u8; 32]);
    env.mock_auths(&[MockAuth {
        address: &classical,
        invoke: &MockAuthInvoke {
            contract: &account,
            fn_name: "upgrade",
            args: (hash.clone(),).into_val(&env),
            sub_invokes: &[],
        },
    }]);
    assert!(client.try_upgrade(&hash).is_err());
}

#[test]
fn rotation_requires_exactly_the_accounts_own_authorization() {
    // mock_all_auths records which addresses had to authorize; the only one must be the
    // account itself, whose authorization can only come from its ML-DSA key.
    let env = Env::default();
    env.mock_all_auths();
    let account = deploy(&env, &key65(&env, PK65_A));
    let client = QustodyAccountClient::new(&env, &account);
    let new_key = key65(&env, PK65_B);
    client.rotate_key(&new_key, &proof_b(&env));
    assert_eq!(
        env.auths(),
        std::vec![(
            account.clone(),
            AuthorizedInvocation {
                function: AuthorizedFunction::Contract((
                    account.clone(),
                    Symbol::new(&env, "rotate_key"),
                    (new_key.clone(), proof_b(&env)).into_val(&env),
                )),
                sub_invocations: std::vec![],
            }
        )]
    );
    assert_eq!(client.key(), new_key);
}

#[test]
fn upgrade_without_any_authorization_fails() {
    let env = Env::default();
    let account = deploy(&env, &key65(&env, PK65_A));
    let client = QustodyAccountClient::new(&env, &account);
    assert!(client
        .try_upgrade(&BytesN::from_array(&env, &[7u8; 32]))
        .is_err());
}

#[test]
fn after_rotation_only_the_new_key_signs() {
    let env = Env::default();
    env.mock_all_auths();
    let account = deploy(&env, &key65(&env, PK65_A));
    QustodyAccountClient::new(&env, &account).rotate_key(&key65(&env, PK65_B), &proof_b(&env));
    assert!(
        check(&env, &account, PAYLOAD, &sig65(&env, SIG65_A)).is_err(),
        "old key must stop working"
    );
    assert_eq!(
        check(&env, &account, PAYLOAD, &sig65(&env, SIG65_B)),
        Ok(())
    );
}

#[test]
fn signature_for_one_account_is_rejected_by_another_with_the_same_key() {
    // The classic credential's payload does not include the account address. The account
    // appends it before verifying, so a signature for A cannot be replayed at B.
    let env = Env::default();
    let key = key65(&env, PK65_A);
    let a = deploy_at(&env, ADDR_A, &key);
    let b = deploy_at(&env, ADDR_B, &key);
    assert_eq!(check(&env, &a, PAYLOAD, &sig65(&env, SIG65_A)), Ok(()));
    assert!(check(&env, &b, PAYLOAD, &sig65(&env, SIG65_A)).is_err());
}

#[test]
fn rotation_needs_a_proof_made_by_the_new_key() {
    // Rotating to key B with a proof signed by key A would leave the account under a key
    // nobody can prove they hold; it is refused and the old key stays.
    let env = Env::default();
    env.mock_all_auths();
    let account = deploy(&env, &key65(&env, PK65_A));
    let client = QustodyAccountClient::new(&env, &account);
    assert!(client
        .try_rotate_key(&key65(&env, PK65_B), &sig65(&env, PROOF65_A))
        .is_err());
    assert_eq!(client.key(), key65(&env, PK65_A));
}

#[test]
fn rotation_proof_must_match_the_new_key_level() {
    let env = Env::default();
    env.mock_all_auths();
    let account = deploy(&env, &key65(&env, PK65_A));
    let client = QustodyAccountClient::new(&env, &account);
    let proof87 = PqSignature::MlDsa87(fixed(&env, PROOF87_B));
    assert_eq!(
        client.try_rotate_key(&key65(&env, PK65_B), &proof87),
        Err(Ok(Error::ProofLevelMismatch))
    );
}

// Token integration. A real network run (client/scripts/transfer.mjs) proves the full path
// with an ML-DSA signature over the host-computed payload; here we pin down the two facts
// that path relies on: the token asks the custody account itself, and nothing moves without it.

fn token_held_by_account(
    env: &Env,
    account: &Address,
    amount: i128,
) -> soroban_sdk::token::Client<'static> {
    let issuer = Address::generate(env);
    let sac = env.register_stellar_asset_contract_v2(issuer);
    soroban_sdk::token::StellarAssetClient::new(env, &sac.address())
        .mock_all_auths()
        .mint(account, &amount);
    soroban_sdk::token::Client::new(env, &sac.address())
}

#[test]
fn token_transfer_out_needs_exactly_the_accounts_authorization() {
    let env = Env::default();
    let account = deploy(&env, &key65(&env, PK65_A));
    let token = token_held_by_account(&env, &account, 1_000);
    let to = Address::generate(&env);

    env.mock_all_auths();
    token.transfer(&account, &to, &400);

    assert_eq!(
        env.auths(),
        std::vec![(
            account.clone(),
            AuthorizedInvocation {
                function: AuthorizedFunction::Contract((
                    token.address.clone(),
                    Symbol::new(&env, "transfer"),
                    (account.clone(), to.clone(), 400_i128).into_val(&env),
                )),
                sub_invocations: std::vec![],
            }
        )]
    );
    assert_eq!(token.balance(&account), 600);
    assert_eq!(token.balance(&to), 400);
}

#[test]
fn token_transfer_out_without_authorization_fails() {
    let env = Env::default();
    let account = deploy(&env, &key65(&env, PK65_A));
    let token = token_held_by_account(&env, &account, 1_000);
    let to = Address::generate(&env);

    assert!(token.try_transfer(&account, &to, &400).is_err());
    assert_eq!(token.balance(&account), 1_000);
}

// ---- Session keys -------------------------------------------------------------------------
// Session signatures are produced by gen-account-vectors.mjs over payload || XDR(address) ||
// id (big-endian u32), under "qustody/session/v1". The account's main key is A; the session
// key is B unless a test says otherwise.

mod sessions {
    use super::*;
    use soroban_sdk::auth::{ContractContext, CreateContractHostFnContext};
    use soroban_sdk::testutils::Ledger as _;

    const S65_B_0: &[u8] = include_bytes!("../test-vectors/mldsa65.b.session0.sig.bin");
    const S65_B_1: &[u8] = include_bytes!("../test-vectors/mldsa65.b.session1.sig.bin");
    const S65_B_0_AT_B: &[u8] = include_bytes!("../test-vectors/mldsa65.b.session0.at-b.sig.bin");
    const S65_A_0: &[u8] = include_bytes!("../test-vectors/mldsa65.a.session0.sig.bin");
    const S87_B_0: &[u8] = include_bytes!("../test-vectors/mldsa87.b.session0.sig.bin");

    struct Fixture {
        env: Env,
        account: Address,
        token: Address,
        shop: Address,
    }

    fn scope(f: &Fixture, recipients: Vec<Address>) -> SessionScope {
        SessionScope {
            token: f.token.clone(),
            recipients,
            max_per_payment: 100,
            budget: 250,
            window: 100,
            expires: 1_000,
        }
    }

    /// Account at A with main key A and session 0 for key B: 100 per payment, 250 per
    /// 100-ledger window, to `shop` only.
    fn fixture() -> Fixture {
        let env = Env::default();
        env.mock_all_auths();
        let account = deploy(&env, &key65(&env, PK65_A));
        let f = Fixture {
            token: Address::generate(&env),
            shop: Address::generate(&env),
            account,
            env,
        };
        let id = QustodyAccountClient::new(&f.env, &f.account).add_session(
            &key65(&f.env, PK65_B),
            &scope(&f, vec![&f.env, f.shop.clone()]),
        );
        assert_eq!(id, 0);
        f
    }

    fn session_sig(env: &Env, id: u32, sig: &[u8]) -> AccountSignature {
        AccountSignature::Session(SessionSignature {
            id,
            sig: sig65(env, sig),
        })
    }

    fn call(env: &Env, contract: &Address, fn_name: &str, args: Vec<soroban_sdk::Val>) -> Context {
        Context::Contract(ContractContext {
            contract: contract.clone(),
            fn_name: Symbol::new(env, fn_name),
            args,
        })
    }

    fn transfer(f: &Fixture, from: &Address, to: &Address, amount: i128) -> Context {
        call(
            &f.env,
            &f.token,
            "transfer",
            (from.clone(), to.clone(), amount).into_val(&f.env),
        )
    }

    fn pay(
        f: &Fixture,
        sig: &AccountSignature,
        calls: Vec<Context>,
    ) -> Result<(), Result<Error, soroban_sdk::InvokeError>> {
        f.env.try_invoke_contract_check_auth::<Error>(
            &f.account,
            &fixed(&f.env, PAYLOAD),
            sig.into_val(&f.env),
            &calls,
        )
    }

    fn pay_shop(f: &Fixture, amount: i128) -> Result<(), Result<Error, soroban_sdk::InvokeError>> {
        pay(
            f,
            &session_sig(&f.env, 0, S65_B_0),
            vec![&f.env, transfer(f, &f.account, &f.shop, amount)],
        )
    }

    #[test]
    fn pays_within_scope_and_records_the_spend() {
        let f = fixture();
        assert_eq!(pay_shop(&f, 100), Ok(()));
        let (_, spending) = QustodyAccountClient::new(&f.env, &f.account)
            .session(&0)
            .unwrap();
        assert_eq!(spending.spent, 100);
    }

    #[test]
    fn budget_accumulates_across_payments() {
        let f = fixture();
        assert_eq!(pay_shop(&f, 100), Ok(()));
        assert_eq!(pay_shop(&f, 100), Ok(()));
        assert_eq!(pay_shop(&f, 100), Err(Ok(Error::OverBudget)));
        assert_eq!(
            pay_shop(&f, 50),
            Ok(()),
            "exactly the remaining 50 still fits"
        );
    }

    #[test]
    fn budget_refills_when_the_window_ends() {
        let f = fixture();
        pay_shop(&f, 100).unwrap();
        pay_shop(&f, 100).unwrap();
        assert_eq!(pay_shop(&f, 100), Err(Ok(Error::OverBudget)));
        f.env.ledger().set_sequence_number(100);
        assert_eq!(pay_shop(&f, 100), Ok(()));
    }

    #[test]
    fn several_transfers_in_one_tree_count_together() {
        let f = fixture();
        let t = transfer(&f, &f.account, &f.shop, 100);
        let three = vec![&f.env, t.clone(), t.clone(), t.clone()];
        assert_eq!(
            pay(&f, &session_sig(&f.env, 0, S65_B_0), three),
            Err(Ok(Error::OverBudget))
        );
        let two = vec![&f.env, t.clone(), t];
        assert_eq!(pay(&f, &session_sig(&f.env, 0, S65_B_0), two), Ok(()));
    }

    #[test]
    fn refuses_more_than_the_per_payment_cap() {
        let f = fixture();
        assert_eq!(pay_shop(&f, 101), Err(Ok(Error::OutOfScope)));
    }

    #[test]
    fn refuses_zero_or_negative_amounts() {
        let f = fixture();
        assert_eq!(pay_shop(&f, 0), Err(Ok(Error::OutOfScope)));
        assert_eq!(pay_shop(&f, -5), Err(Ok(Error::OutOfScope)));
    }

    #[test]
    fn refuses_another_recipient_token_or_payer() {
        let f = fixture();
        let sig = session_sig(&f.env, 0, S65_B_0);
        let stranger = Address::generate(&f.env);
        assert_eq!(
            pay(
                &f,
                &sig,
                vec![&f.env, transfer(&f, &f.account, &stranger, 10)]
            ),
            Err(Ok(Error::OutOfScope))
        );
        let other_token = call(
            &f.env,
            &stranger,
            "transfer",
            (f.account.clone(), f.shop.clone(), 10_i128).into_val(&f.env),
        );
        assert_eq!(
            pay(&f, &sig, vec![&f.env, other_token]),
            Err(Ok(Error::OutOfScope))
        );
        assert_eq!(
            pay(&f, &sig, vec![&f.env, transfer(&f, &stranger, &f.shop, 10)]),
            Err(Ok(Error::OutOfScope))
        );
    }

    #[test]
    fn refuses_other_token_functions() {
        let f = fixture();
        let sig = session_sig(&f.env, 0, S65_B_0);
        for name in ["approve", "transfer_from", "burn", "set_admin"] {
            let c = call(
                &f.env,
                &f.token,
                name,
                (f.account.clone(), f.shop.clone(), 10_i128).into_val(&f.env),
            );
            assert_eq!(
                pay(&f, &sig, vec![&f.env, c]),
                Err(Ok(Error::OutOfScope)),
                "{name}"
            );
        }
    }

    #[test]
    fn can_never_call_the_account_itself() {
        // rotate_key, upgrade and session management all go through the account's own auth;
        // a session signature must never satisfy it.
        let f = fixture();
        let sig = session_sig(&f.env, 0, S65_B_0);
        for name in ["rotate_key", "upgrade", "add_session", "revoke_session"] {
            let c = call(&f.env, &f.account, name, vec![&f.env]);
            assert_eq!(
                pay(&f, &sig, vec![&f.env, c]),
                Err(Ok(Error::OutOfScope)),
                "{name}"
            );
        }
    }

    #[test]
    fn refuses_a_tree_that_hides_an_account_call_after_a_valid_payment() {
        let f = fixture();
        let calls = vec![
            &f.env,
            transfer(&f, &f.account, &f.shop, 10),
            call(&f.env, &f.account, "upgrade", vec![&f.env]),
        ];
        assert_eq!(
            pay(&f, &session_sig(&f.env, 0, S65_B_0), calls),
            Err(Ok(Error::OutOfScope))
        );
    }

    #[test]
    fn refuses_contract_creation_and_empty_trees() {
        let f = fixture();
        let sig = session_sig(&f.env, 0, S65_B_0);
        let create = Context::CreateContractHostFn(CreateContractHostFnContext {
            executable: ContractExecutable::Wasm(BytesN::from_array(&f.env, &[1u8; 32])),
            salt: BytesN::from_array(&f.env, &[2u8; 32]),
        });
        assert_eq!(
            pay(&f, &sig, vec![&f.env, create]),
            Err(Ok(Error::OutOfScope))
        );
        assert_eq!(pay(&f, &sig, vec![&f.env]), Err(Ok(Error::OutOfScope)));
    }

    #[test]
    fn stops_after_expiry() {
        let f = fixture();
        f.env.ledger().set_sequence_number(1_000);
        assert_eq!(
            pay_shop(&f, 10),
            Ok(()),
            "the expiry ledger itself still counts"
        );
        f.env.ledger().set_sequence_number(1_001);
        assert_eq!(pay_shop(&f, 10), Err(Ok(Error::SessionExpired)));
    }

    #[test]
    fn stops_after_revocation() {
        let f = fixture();
        QustodyAccountClient::new(&f.env, &f.account).revoke_session(&0);
        assert_eq!(pay_shop(&f, 10), Err(Ok(Error::NoSession)));
        assert!(QustodyAccountClient::new(&f.env, &f.account)
            .session(&0)
            .is_none());
    }

    #[test]
    fn a_signature_is_bound_to_its_session_id() {
        let f = fixture();
        let client = QustodyAccountClient::new(&f.env, &f.account);
        assert_eq!(
            client.add_session(
                &key65(&f.env, PK65_B),
                &scope(&f, vec![&f.env, f.shop.clone()])
            ),
            1
        );
        let t = vec![&f.env, transfer(&f, &f.account, &f.shop, 10)];
        assert!(
            pay(&f, &session_sig(&f.env, 1, S65_B_0), t.clone()).is_err(),
            "id 0 signature used as id 1"
        );
        assert_eq!(pay(&f, &session_sig(&f.env, 1, S65_B_1), t), Ok(()));
    }

    #[test]
    fn main_and_session_signatures_do_not_pass_for_each_other() {
        // Give key A (the main key) a session too, so only the domain separation differs.
        let f = fixture();
        QustodyAccountClient::new(&f.env, &f.account).add_session(
            &key65(&f.env, PK65_A),
            &scope(&f, vec![&f.env, f.shop.clone()]),
        );
        let t = vec![&f.env, transfer(&f, &f.account, &f.shop, 10)];
        let main_as_session = AccountSignature::Session(SessionSignature {
            id: 1,
            sig: sig65(&f.env, SIG65_A),
        });
        assert!(pay(&f, &main_as_session, t.clone()).is_err());
        let session_as_main = AccountSignature::MlDsa65(fixed(&f.env, S65_A_0));
        assert!(pay(&f, &session_as_main, t).is_err());
    }

    #[test]
    fn a_session_signature_for_one_account_fails_at_another() {
        let env = Env::default();
        env.mock_all_auths();
        let shop = Address::generate(&env);
        let token = Address::generate(&env);
        let b = deploy_at(&env, ADDR_B, &key65(&env, PK65_A));
        let scope = SessionScope {
            token: token.clone(),
            recipients: vec![&env, shop.clone()],
            max_per_payment: 100,
            budget: 250,
            window: 100,
            expires: 1_000,
        };
        QustodyAccountClient::new(&env, &b).add_session(&key65(&env, PK65_B), &scope);
        let calls = vec![
            &env,
            Context::Contract(ContractContext {
                contract: token,
                fn_name: Symbol::new(&env, "transfer"),
                args: (b.clone(), shop, 10_i128).into_val(&env),
            }),
        ];
        let made_for_a = AccountSignature::Session(SessionSignature {
            id: 0,
            sig: sig65(&env, S65_B_0),
        });
        let made_for_b = AccountSignature::Session(SessionSignature {
            id: 0,
            sig: sig65(&env, S65_B_0_AT_B),
        });
        let check = |s: &AccountSignature| {
            env.try_invoke_contract_check_auth::<Error>(
                &b,
                &fixed(&env, PAYLOAD),
                s.into_val(&env),
                &calls,
            )
        };
        assert!(check(&made_for_a).is_err());
        assert_eq!(check(&made_for_b), Ok(()));
    }

    #[test]
    fn empty_recipient_list_means_any_recipient() {
        let f = fixture();
        let client = QustodyAccountClient::new(&f.env, &f.account);
        client.revoke_session(&0);
        assert_eq!(
            client.add_session(&key65(&f.env, PK65_B), &scope(&f, vec![&f.env])),
            1
        );
        let anyone = Address::generate(&f.env);
        let calls = vec![&f.env, transfer(&f, &f.account, &anyone, 10)];
        assert_eq!(pay(&f, &session_sig(&f.env, 1, S65_B_1), calls), Ok(()));
    }

    #[test]
    fn session_level_must_match_its_key() {
        let f = fixture();
        let sig = AccountSignature::Session(SessionSignature {
            id: 0,
            sig: PqSignature::MlDsa87(fixed(&f.env, S87_B_0)),
        });
        assert_eq!(
            pay(
                &f,
                &sig,
                vec![&f.env, transfer(&f, &f.account, &f.shop, 10)]
            ),
            Err(Ok(Error::LevelMismatch))
        );
    }

    #[test]
    fn rejects_malformed_scopes() {
        let f = fixture();
        let client = QustodyAccountClient::new(&f.env, &f.account);
        let good = scope(&f, vec![&f.env]);
        let mut bad = std::vec![
            SessionScope {
                budget: 50,
                ..good.clone()
            },
            SessionScope {
                max_per_payment: 0,
                ..good.clone()
            },
            SessionScope {
                window: 0,
                ..good.clone()
            },
            SessionScope {
                expires: 0,
                ..good.clone()
            },
        ];
        let mut many = vec![&f.env];
        for _ in 0..(MAX_RECIPIENTS + 1) {
            many.push_back(Address::generate(&f.env));
        }
        bad.push(SessionScope {
            recipients: many,
            ..good.clone()
        });
        bad.push(SessionScope {
            token: f.account.clone(),
            ..good.clone()
        });
        for s in bad {
            assert_eq!(
                client.try_add_session(&key65(&f.env, PK65_B), &s),
                Err(Ok(Error::InvalidScope))
            );
        }
    }

    #[test]
    fn the_exact_cap_and_the_exact_budget_are_allowed() {
        let f = fixture();
        assert_eq!(pay_shop(&f, 100), Ok(()));
        assert_eq!(pay_shop(&f, 100), Ok(()));
        assert_eq!(pay_shop(&f, 50), Ok(()));
        assert_eq!(
            QustodyAccountClient::new(&f.env, &f.account).available(&0),
            0
        );
        assert_eq!(pay_shop(&f, 1), Err(Ok(Error::OverBudget)));
    }

    #[test]
    fn the_window_ends_exactly_window_ledgers_after_it_starts() {
        let f = fixture();
        let client = QustodyAccountClient::new(&f.env, &f.account);
        pay_shop(&f, 100).unwrap();
        pay_shop(&f, 100).unwrap();
        f.env.ledger().set_sequence_number(99);
        assert_eq!(client.available(&0), 50);
        assert_eq!(pay_shop(&f, 100), Err(Ok(Error::OverBudget)));
        f.env.ledger().set_sequence_number(100);
        assert_eq!(
            client.available(&0),
            250,
            "a new window starts with the full budget"
        );
        assert_eq!(pay_shop(&f, 100), Ok(()));
    }

    #[test]
    fn available_is_zero_when_expired_revoked_or_unknown() {
        let f = fixture();
        let client = QustodyAccountClient::new(&f.env, &f.account);
        assert_eq!(client.available(&7), 0);
        f.env.ledger().set_sequence_number(1_001);
        assert_eq!(client.available(&0), 0);
        f.env.ledger().set_sequence_number(10);
        client.revoke_session(&0);
        assert_eq!(client.available(&0), 0);
    }

    #[test]
    fn an_unknown_session_id_is_refused() {
        let f = fixture();
        let calls = vec![&f.env, transfer(&f, &f.account, &f.shop, 10)];
        assert_eq!(
            pay(&f, &session_sig(&f.env, 7, S65_B_0), calls),
            Err(Ok(Error::NoSession))
        );
    }

    #[test]
    fn huge_amounts_cannot_overflow_the_count() {
        let f = fixture();
        let client = QustodyAccountClient::new(&f.env, &f.account);
        client.revoke_session(&0);
        let wide = SessionScope {
            max_per_payment: i128::MAX,
            budget: i128::MAX,
            ..scope(&f, vec![&f.env, f.shop.clone()])
        };
        assert_eq!(client.add_session(&key65(&f.env, PK65_B), &wide), 1);
        let t = transfer(&f, &f.account, &f.shop, i128::MAX);
        let calls = vec![&f.env, t.clone(), t];
        assert_eq!(
            pay(&f, &session_sig(&f.env, 1, S65_B_1), calls),
            Err(Ok(Error::OutOfScope))
        );
    }

    #[test]
    fn expiry_cannot_outlive_storage() {
        let f = fixture();
        let too_far = SessionScope {
            expires: f.env.storage().max_ttl(),
            ..scope(&f, vec![&f.env])
        };
        let r = QustodyAccountClient::new(&f.env, &f.account)
            .try_add_session(&key65(&f.env, PK65_B), &too_far);
        assert_eq!(r, Err(Ok(Error::InvalidScope)));
    }

    #[test]
    fn only_the_account_itself_manages_sessions() {
        let env = Env::default();
        let account = deploy(&env, &key65(&env, PK65_A));
        let client = QustodyAccountClient::new(&env, &account);
        let scope = SessionScope {
            token: Address::generate(&env),
            recipients: vec![&env],
            max_per_payment: 1,
            budget: 1,
            window: 1,
            expires: 10,
        };
        assert!(client
            .try_add_session(&key65(&env, PK65_B), &scope)
            .is_err());
        env.mock_all_auths();
        client.add_session(&key65(&env, PK65_B), &scope);
        env.set_auths(&[]);
        assert!(client.try_revoke_session(&0).is_err());
    }
}
