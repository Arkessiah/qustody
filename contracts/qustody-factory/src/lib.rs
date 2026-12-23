#![no_std]
//! Qustody account factory.
//!
//! Deploys custody accounts without any classical signature: the factory is the deployer,
//! and a contract authorizes its own deployments, so nobody has to sign with an Ed25519 key
//! for an account to exist. Anyone may call `deploy` and pay the fee (a relayer, usually).
//!
//! The account's address is derived from its key: the deployment salt is the SHA-256 of the
//! key's XDR. A wallet therefore knows the address before deploying, can receive funds there
//! first, and can find the account again from the ML-DSA seed alone, as long as the key has
//! not been rotated (the address stays the one derived from the first key).
//!
//! Someone could deploy the account for your key before you do. That is harmless: the
//! account they create is identical and only your key controls it.
//!
//! There is no admin. The account code is fixed at construction; new code means a new factory.
use soroban_sdk::{
    contract, contractevent, contractimpl, contracttype, xdr::ToXdr, Address, BytesN,
    ContractExecutable, Env,
};

/// Same shape, and therefore the same XDR, as `PqKey` in the account contract.
/// A test in this crate checks the two encode identically.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum PqKey {
    MlDsa65(BytesN<1952>),
    MlDsa87(BytesN<2592>),
}

/// Same policy as the accounts: 5-second ledgers, extend below 30 days to 120.
const DAY_IN_LEDGERS: u32 = 17_280;
const TTL_THRESHOLD: u32 = 30 * DAY_IN_LEDGERS;
const TTL_EXTEND_TO: u32 = 120 * DAY_IN_LEDGERS;

#[contracttype]
enum DataKey {
    AccountWasm,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AccountDeployed {
    #[topic]
    pub account: Address,
    /// 65 or 87.
    pub level: u32,
}

#[contract]
pub struct QustodyFactory;

#[contractimpl]
impl QustodyFactory {
    /// `account_wasm` is the hash of an already uploaded qustody-account Wasm.
    pub fn __constructor(env: Env, account_wasm: BytesN<32>) {
        env.storage()
            .instance()
            .set(&DataKey::AccountWasm, &account_wasm);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
    }

    /// The account code this factory deploys.
    pub fn account_wasm(env: Env) -> BytesN<32> {
        wasm_hash(&env)
    }

    /// The address `deploy(key)` gives, whether or not it is deployed yet.
    pub fn address_of(env: Env, key: PqKey) -> Address {
        env.deployer()
            .with_current_contract(salt(&env, &key))
            .deployed_address()
    }

    /// Deploy the custody account for `key`. Fails if it already exists; the wallet treats
    /// that as "already deployed" and uses `address_of`.
    pub fn deploy(env: Env, key: PqKey) -> Address {
        let level = match &key {
            PqKey::MlDsa65(_) => 65,
            PqKey::MlDsa87(_) => 87,
        };
        let account = env
            .deployer()
            .with_current_contract(salt(&env, &key))
            .deploy_contract(ContractExecutable::Wasm(wasm_hash(&env)), (key,));
        AccountDeployed {
            account: account.clone(),
            level,
        }
        .publish(&env);
        // Each deployment keeps the factory alive, so it does not archive while in use.
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
        account
    }
}

fn wasm_hash(env: &Env) -> BytesN<32> {
    // Set by the constructor, so always present.
    env.storage().instance().get(&DataKey::AccountWasm).unwrap()
}

fn salt(env: &Env, key: &PqKey) -> BytesN<32> {
    env.crypto().sha256(&key.clone().to_xdr(env)).into()
}

mod test;
