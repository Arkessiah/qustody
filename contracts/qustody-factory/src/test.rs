#![cfg(test)]
//! Needs the account Wasm: run `stellar contract build` before `cargo test`.

extern crate std;

use super::*;
use qustody_account::{PqKey as AccountKey, PqSignature, QustodyAccountClient};
use soroban_sdk::{testutils::Events as _, vec, Event as _, IntoVal};

const ACCOUNT_WASM: &[u8] =
    include_bytes!("../../../target/wasm32v1-none/release/qustody_account.wasm");
const PAYLOAD: &[u8] = include_bytes!("../../qustody-account/test-vectors/payload.bin");
const PK65_A: &[u8] = include_bytes!("../../qustody-account/test-vectors/mldsa65.a.pk.bin");
const SIG65_A: &[u8] = include_bytes!("../../qustody-account/test-vectors/mldsa65.a.sig.bin");
const PK65_B: &[u8] = include_bytes!("../../qustody-account/test-vectors/mldsa65.b.pk.bin");
const PK87_A: &[u8] = include_bytes!("../../qustody-account/test-vectors/mldsa87.a.pk.bin");

fn fixed<const N: usize>(env: &Env, b: &[u8]) -> BytesN<N> {
    BytesN::from_array(env, &b.try_into().unwrap())
}

fn setup(env: &Env) -> QustodyFactoryClient<'static> {
    let hash = env.deployer().upload_contract_wasm(ACCOUNT_WASM);
    let id = env.register(QustodyFactory, (hash,));
    QustodyFactoryClient::new(env, &id)
}

#[test]
fn key_encodes_exactly_like_the_accounts() {
    let env = Env::default();
    let ours = PqKey::MlDsa65(fixed(&env, PK65_A)).to_xdr(&env);
    let theirs = AccountKey::MlDsa65(fixed(&env, PK65_A)).to_xdr(&env);
    assert_eq!(ours, theirs);
    let ours = PqKey::MlDsa87(fixed(&env, PK87_A)).to_xdr(&env);
    let theirs = AccountKey::MlDsa87(fixed(&env, PK87_A)).to_xdr(&env);
    assert_eq!(ours, theirs);
}

#[test]
fn deploys_without_any_authorization() {
    // No mock_auths at all: a classical signature is never needed for an account to exist.
    let env = Env::default();
    let factory = setup(&env);
    let account = factory.deploy(&PqKey::MlDsa65(fixed(&env, PK65_A)));
    assert!(env.auths().is_empty());
    let stored = QustodyAccountClient::new(&env, &account).key();
    assert_eq!(stored, AccountKey::MlDsa65(fixed(&env, PK65_A)));
}

#[test]
fn address_is_known_before_deploying() {
    let env = Env::default();
    let factory = setup(&env);
    let key = PqKey::MlDsa65(fixed(&env, PK65_A));
    let predicted = factory.address_of(&key);
    assert_eq!(factory.deploy(&key), predicted);
}

#[test]
fn different_keys_get_different_addresses() {
    let env = Env::default();
    let factory = setup(&env);
    let a = factory.address_of(&PqKey::MlDsa65(fixed(&env, PK65_A)));
    let b = factory.address_of(&PqKey::MlDsa65(fixed(&env, PK65_B)));
    let c = factory.address_of(&PqKey::MlDsa87(fixed(&env, PK87_A)));
    assert_ne!(a, b);
    assert_ne!(a, c);
    assert_ne!(b, c);
}

#[test]
fn second_deploy_for_the_same_key_fails() {
    let env = Env::default();
    let factory = setup(&env);
    let key = PqKey::MlDsa65(fixed(&env, PK65_A));
    factory.deploy(&key);
    assert!(factory.try_deploy(&key).is_err());
}

#[test]
fn deployed_account_rejects_a_signature_bound_to_another_address() {
    // SIG65_A signs the payload for the account at a fixed test address. The account the
    // factory deploys for the same key lives elsewhere, so the signature is worthless there.
    let env = Env::default();
    let factory = setup(&env);
    let account = factory.deploy(&PqKey::MlDsa65(fixed(&env, PK65_A)));
    let sig = PqSignature::MlDsa65(fixed(&env, SIG65_A));
    let res = env.try_invoke_contract_check_auth::<qustody_account::Error>(
        &account,
        &fixed(&env, PAYLOAD),
        sig.into_val(&env),
        &vec![&env],
    );
    assert!(res.is_err());
}

#[test]
fn deploy_emits_the_account_and_level() {
    let env = Env::default();
    let factory = setup(&env);
    let account = factory.deploy(&PqKey::MlDsa87(fixed(&env, PK87_A)));
    assert_eq!(
        env.events().all().filter_by_contract(&factory.address),
        [AccountDeployed { account, level: 87 }.to_xdr(&env, &factory.address)]
    );
}

#[test]
fn remembers_the_account_code() {
    let env = Env::default();
    let factory = setup(&env);
    assert_eq!(
        factory.account_wasm(),
        env.deployer().upload_contract_wasm(ACCOUNT_WASM)
    );
}
