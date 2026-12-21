#![no_std]
//! Qustody custody account.
//!
//! A Soroban smart account whose only authority is an ML-DSA key (FIPS 204). Every
//! authorization the account gives, including changing its own key or code, goes
//! through `__check_auth`, which verifies an ML-DSA signature with the Protocol 30
//! host functions (CAP-87).
//!
//! There is deliberately no admin, owner or recovery address: any classical (Ed25519)
//! key with power over the account would be the weak point a quantum attacker uses
//! instead of the ML-DSA key. The deployer has no rights after the constructor runs.
use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contracterror, contractevent, contractimpl, contracttype,
    crypto::Hash,
    xdr::ToXdr,
    Bytes, BytesN, ContractExecutable, Env, Vec,
};

/// FIPS 204 context string. It binds every signature to "authorize a Qustody action",
/// so a signature the same key makes for any other purpose cannot be replayed here.
pub const AUTH_CONTEXT: &[u8] = b"qustody/auth/v2";

/// Context for the proof that whoever rotates the key holds the new one.
pub const ROTATE_CONTEXT: &[u8] = b"qustody/rotate/v1";

/// Ledger close time is 5 s (network setting checked on 2026-12-20).
const DAY_IN_LEDGERS: u32 = 17_280;
/// Extend the account's TTL whenever it is used and less than 30 days remain.
/// An archived account can still be restored, but restoring costs a transaction.
const TTL_THRESHOLD: u32 = 30 * DAY_IN_LEDGERS;
const TTL_EXTEND_TO: u32 = 120 * DAY_IN_LEDGERS;

/// The account's verifying key. ML-DSA-65 (NIST category 3) is the default;
/// ML-DSA-87 (category 5) is the parameter set CNSA 2.0 asks for.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum PqKey {
    MlDsa65(BytesN<1952>),
    MlDsa87(BytesN<2592>),
}

/// A signature over the Soroban signature payload, at the same level as the key.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum PqSignature {
    MlDsa65(BytesN<3309>),
    MlDsa87(BytesN<4627>),
}

#[contracttype]
enum DataKey {
    Key,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// The signature's parameter set does not match the account key's.
    LevelMismatch = 1,
    /// The account has no key. Cannot happen after a successful constructor.
    NoKey = 2,
    /// The proof of possession for a new key is at a different level than the key.
    ProofLevelMismatch = 3,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct KeyRotated {
    /// 65 or 87.
    pub level: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Upgraded {
    pub wasm_hash: BytesN<32>,
}

#[contract]
pub struct QustodyAccount;

#[contractimpl]
impl QustodyAccount {
    pub fn __constructor(env: Env, key: PqKey) {
        write_key(&env, &key);
    }

    /// The current verifying key.
    pub fn key(env: Env) -> Result<PqKey, Error> {
        read_key(&env)
    }

    /// Replace the verifying key. Only the current ML-DSA key can authorize this, and
    /// `proof` must be a signature by the new key over this account's address (context
    /// `ROTATE_CONTEXT`): rotating to a key nobody holds would lock the account for good.
    pub fn rotate_key(env: Env, new_key: PqKey, proof: PqSignature) -> Result<(), Error> {
        let this = env.current_contract_address();
        this.require_auth();
        verify(&env, &new_key, &this.to_xdr(&env), proof, ROTATE_CONTEXT).map_err(|_| Error::ProofLevelMismatch)?;
        write_key(&env, &new_key);
        KeyRotated { level: level_of(&new_key) }.publish(&env);
        Ok(())
    }

    /// Replace the account's code. Only the current ML-DSA key can authorize this,
    /// which is what keeps the "no classical key has power" property after upgrades.
    ///
    /// Only a plain Wasm hash is accepted. An external executable reference (CAP-85)
    /// would hand control of this account's code to whoever owns that reference.
    pub fn upgrade(env: Env, wasm_hash: BytesN<32>) {
        env.current_contract_address().require_auth();
        env.deployer().update_current_contract(ContractExecutable::Wasm(wasm_hash.clone()));
        Upgraded { wasm_hash }.publish(&env);
    }
}

#[contractimpl]
impl CustomAccountInterface for QustodyAccount {
    type Signature = PqSignature;
    type Error = Error;

    /// Verify the ML-DSA signature over the payload followed by this account's address.
    /// The payload commits to the network, a nonce, an expiry ledger and the full invocation
    /// tree, so the signature authorizes exactly those calls once. Appending the address
    /// matters because the classic credential's payload does not include it: without it, a
    /// signature for one account would also satisfy any other account holding the same key.
    /// An invalid signature makes the host function trap, which fails the authorization.
    fn __check_auth(
        env: Env,
        signature_payload: Hash<32>,
        signature: PqSignature,
        _auth_contexts: Vec<Context>,
    ) -> Result<(), Error> {
        let key = read_key(&env)?;
        let mut msg = Bytes::from(signature_payload.to_bytes());
        msg.append(&env.current_contract_address().to_xdr(&env));
        verify(&env, &key, &msg, signature, AUTH_CONTEXT)?;
        env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
        Ok(())
    }
}

/// Verify `sig` over `msg` with `key` under the FIPS 204 context `ctx`. Traps on a bad
/// signature; returns `LevelMismatch` when the signature and key levels differ.
fn verify(env: &Env, key: &PqKey, msg: &Bytes, sig: PqSignature, ctx: &[u8]) -> Result<(), Error> {
    let ctx = Bytes::from_slice(env, ctx);
    match (key, sig) {
        (PqKey::MlDsa65(pk), PqSignature::MlDsa65(sig)) => env.crypto().ml_dsa_65_verify(pk, msg, &sig, &ctx),
        (PqKey::MlDsa87(pk), PqSignature::MlDsa87(sig)) => env.crypto().ml_dsa_87_verify(pk, msg, &sig, &ctx),
        _ => return Err(Error::LevelMismatch),
    }
    Ok(())
}

fn read_key(env: &Env) -> Result<PqKey, Error> {
    env.storage().instance().get(&DataKey::Key).ok_or(Error::NoKey)
}

fn write_key(env: &Env, key: &PqKey) {
    env.storage().instance().set(&DataKey::Key, key);
    env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn level_of(key: &PqKey) -> u32 {
    match key {
        PqKey::MlDsa65(_) => 65,
        PqKey::MlDsa87(_) => 87,
    }
}

mod test;
