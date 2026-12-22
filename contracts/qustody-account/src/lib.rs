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
//!
//! Session keys let the owner hand out bounded spending power, for an AI agent or a hot
//! device, while the main key stays cold. A session is another ML-DSA key with a scope the
//! account enforces itself: one token, optional recipient list, a cap per payment, a budget
//! per time window and an expiry ledger. A session can only move that token out of this
//! account; it can never call the account itself (rotate, upgrade, manage sessions) or create
//! contracts. Everything else is refused by default.
//!
//! Two properties worth knowing. The window is fixed, not sliding: spending the whole budget
//! at the end of one window and again at the start of the next is possible, so the most a
//! session can move in any span of `window` ledgers is twice its budget. And the account
//! charges what a signature authorizes, which is never less than what then executes. Payments
//! to muxed (M...) destinations are refused.
use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contracterror, contractevent, contractimpl, contracttype,
    crypto::Hash,
    xdr::ToXdr,
    Address, Bytes, BytesN, ContractExecutable, Env, Symbol, TryFromVal, Vec,
};

/// FIPS 204 context string. It binds every signature to "authorize a Qustody action",
/// so a signature the same key makes for any other purpose cannot be replayed here.
pub const AUTH_CONTEXT: &[u8] = b"qustody/auth/v2";

/// Context for the proof that whoever rotates the key holds the new one.
pub const ROTATE_CONTEXT: &[u8] = b"qustody/rotate/v1";

/// Context for session signatures, which also cover the session id: a main-key signature
/// cannot pass as a session one, nor a session signature as another session's.
pub const SESSION_CONTEXT: &[u8] = b"qustody/session/v1";

/// Bounds the work __check_auth does per payment.
pub const MAX_RECIPIENTS: u32 = 16;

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

/// A bare ML-DSA signature, at the same level as the key that made it.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum PqSignature {
    MlDsa65(BytesN<3309>),
    MlDsa87(BytesN<4627>),
}

/// What `__check_auth` accepts. The first two variants are the main key's signature and
/// encode exactly like `PqSignature`, so main-key clients are unchanged from v2.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum AccountSignature {
    MlDsa65(BytesN<3309>),
    MlDsa87(BytesN<4627>),
    Session(SessionSignature),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SessionSignature {
    pub id: u32,
    pub sig: PqSignature,
}

/// What a session may do. `recipients` empty means any recipient.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SessionScope {
    pub token: Address,
    pub recipients: Vec<Address>,
    pub max_per_payment: i128,
    /// Spendable per window, in the token's smallest unit.
    pub budget: i128,
    /// Window length in ledgers; the budget refills when a window ends.
    pub window: u32,
    /// Last ledger at which the session can sign.
    pub expires: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Session {
    pub key: PqKey,
    pub scope: SessionScope,
}

/// Kept apart from `Session` so a payment rewrites a few bytes, not the 2 KB key.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Spending {
    pub window_start: u32,
    pub spent: i128,
}

#[contracttype]
enum DataKey {
    Key,
    NextSession,
    Session(u32),
    Spent(u32),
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
    /// No session with that id (never created, or revoked).
    NoSession = 4,
    /// The session's expiry ledger has passed.
    SessionExpired = 5,
    /// The signed calls include something the session's scope does not allow.
    OutOfScope = 6,
    /// The payment would exceed the session's budget for the current window.
    OverBudget = 7,
    /// The scope is malformed: the token is this account, non-positive amounts, cap over
    /// budget, zero window, past expiry, expiry beyond what storage can keep alive, or too
    /// many recipients.
    InvalidScope = 8,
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

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SessionAdded {
    #[topic]
    pub id: u32,
    pub token: Address,
    pub budget: i128,
    pub expires: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SessionRevoked {
    #[topic]
    pub id: u32,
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
        verify(&env, &new_key, &this.to_xdr(&env), proof, ROTATE_CONTEXT)
            .map_err(|_| Error::ProofLevelMismatch)?;
        write_key(&env, &new_key);
        KeyRotated {
            level: level_of(&new_key),
        }
        .publish(&env);
        Ok(())
    }

    /// Grant a session key a bounded scope; returns its id. Only the main key can do this:
    /// a session signature never authorizes a call to the account itself.
    pub fn add_session(env: Env, key: PqKey, scope: SessionScope) -> Result<u32, Error> {
        let this = env.current_contract_address();
        this.require_auth();
        let now = env.ledger().sequence();
        // A session whose "token" were this account could aim its calls at the account
        // itself; refuse it here, and __check_auth refuses such calls again regardless.
        let valid = scope.token != this
            && scope.max_per_payment > 0
            && scope.budget >= scope.max_per_payment
            && scope.window > 0
            && scope.expires > now
            // The session's entries must not archive before it expires.
            && scope.expires - now <= env.storage().max_ttl().saturating_sub(DAY_IN_LEDGERS)
            && scope.recipients.len() <= MAX_RECIPIENTS;
        if !valid {
            return Err(Error::InvalidScope);
        }
        let id: u32 = env
            .storage()
            .instance()
            .get(&DataKey::NextSession)
            .unwrap_or(0);
        env.storage()
            .instance()
            .set(&DataKey::NextSession, &(id + 1));
        let session = Session {
            key,
            scope: scope.clone(),
        };
        let spending = Spending {
            window_start: now,
            spent: 0,
        };
        env.storage()
            .persistent()
            .set(&DataKey::Session(id), &session);
        env.storage()
            .persistent()
            .set(&DataKey::Spent(id), &spending);
        // Live a day past expiry, within the network's maximum.
        let live = (scope.expires - now) + DAY_IN_LEDGERS;
        env.storage()
            .persistent()
            .extend_ttl(&DataKey::Session(id), live, live);
        env.storage()
            .persistent()
            .extend_ttl(&DataKey::Spent(id), live, live);
        SessionAdded {
            id,
            token: scope.token,
            budget: scope.budget,
            expires: scope.expires,
        }
        .publish(&env);
        Ok(id)
    }

    /// Remove a session at once. Only the main key can do this.
    pub fn revoke_session(env: Env, id: u32) -> Result<(), Error> {
        env.current_contract_address().require_auth();
        if !env.storage().persistent().has(&DataKey::Session(id)) {
            return Err(Error::NoSession);
        }
        env.storage().persistent().remove(&DataKey::Session(id));
        env.storage().persistent().remove(&DataKey::Spent(id));
        SessionRevoked { id }.publish(&env);
        Ok(())
    }

    /// A session's key and scope, and what it has spent in the current window.
    pub fn session(env: Env, id: u32) -> Option<(Session, Spending)> {
        let session: Session = env.storage().persistent().get(&DataKey::Session(id))?;
        let spending: Spending = env.storage().persistent().get(&DataKey::Spent(id))?;
        Some((session, spending))
    }

    /// What the session could spend in a payment right now: its budget minus what it has
    /// spent in the current window, or the full budget once that window is over. Zero for
    /// an expired, revoked or unknown session.
    pub fn available(env: Env, id: u32) -> i128 {
        let Some((session, spending)) = Self::session(env.clone(), id) else {
            return 0;
        };
        let now = env.ledger().sequence();
        if now > session.scope.expires {
            return 0;
        }
        if now >= spending.window_start.saturating_add(session.scope.window) {
            return session.scope.budget;
        }
        session.scope.budget - spending.spent
    }

    /// Replace the account's code. Only the current ML-DSA key can authorize this,
    /// which is what keeps the "no classical key has power" property after upgrades.
    ///
    /// Only a plain Wasm hash is accepted. An external executable reference (CAP-85)
    /// would hand control of this account's code to whoever owns that reference.
    pub fn upgrade(env: Env, wasm_hash: BytesN<32>) {
        env.current_contract_address().require_auth();
        env.deployer()
            .update_current_contract(ContractExecutable::Wasm(wasm_hash.clone()));
        Upgraded { wasm_hash }.publish(&env);
    }
}

#[contractimpl]
impl CustomAccountInterface for QustodyAccount {
    type Signature = AccountSignature;
    type Error = Error;

    /// The main key signs the payload followed by this account's address. The payload
    /// commits to the network, a nonce, an expiry ledger and the full invocation tree, so a
    /// signature authorizes exactly those calls once. Appending the address matters because
    /// the classic credential's payload does not include it: without it, a signature for one
    /// account would also satisfy any other account holding the same key.
    ///
    /// A session key signs the same plus its id, under its own context, and the calls it
    /// authorizes must fit its scope. An invalid signature makes the host function trap,
    /// which fails the authorization.
    fn __check_auth(
        env: Env,
        signature_payload: Hash<32>,
        signature: AccountSignature,
        auth_contexts: Vec<Context>,
    ) -> Result<(), Error> {
        let mut msg = Bytes::from(signature_payload.to_bytes());
        msg.append(&env.current_contract_address().to_xdr(&env));
        match signature {
            AccountSignature::MlDsa65(sig) => verify(
                &env,
                &read_key(&env)?,
                &msg,
                PqSignature::MlDsa65(sig),
                AUTH_CONTEXT,
            )?,
            AccountSignature::MlDsa87(sig) => verify(
                &env,
                &read_key(&env)?,
                &msg,
                PqSignature::MlDsa87(sig),
                AUTH_CONTEXT,
            )?,
            AccountSignature::Session(SessionSignature { id, sig }) => {
                let session: Session = env
                    .storage()
                    .persistent()
                    .get(&DataKey::Session(id))
                    .ok_or(Error::NoSession)?;
                let now = env.ledger().sequence();
                if now > session.scope.expires {
                    return Err(Error::SessionExpired);
                }
                msg.append(&Bytes::from_array(&env, &id.to_be_bytes()));
                verify(&env, &session.key, &msg, sig, SESSION_CONTEXT)?;
                let total = spend_in_scope(&env, &session.scope, &auth_contexts)?;
                charge(&env, id, &session.scope, total, now)?;
            }
        }
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
        Ok(())
    }
}

/// Sum of what the signed calls move, if every one of them is a `transfer` of the session's
/// token out of this account to an allowed recipient, within the per-payment cap. Anything
/// else, including an empty list, is out of scope.
fn spend_in_scope(env: &Env, scope: &SessionScope, contexts: &Vec<Context>) -> Result<i128, Error> {
    let this = env.current_contract_address();
    let transfer = Symbol::new(env, "transfer");
    if contexts.is_empty() {
        return Err(Error::OutOfScope);
    }
    let mut total: i128 = 0;
    for context in contexts.iter() {
        let Context::Contract(call) = context else {
            return Err(Error::OutOfScope);
        };
        if call.contract == this
            || call.contract != scope.token
            || call.fn_name != transfer
            || call.args.len() != 3
        {
            return Err(Error::OutOfScope);
        }
        let from = Address::try_from_val(env, &call.args.get_unchecked(0))
            .map_err(|_| Error::OutOfScope)?;
        let to = Address::try_from_val(env, &call.args.get_unchecked(1))
            .map_err(|_| Error::OutOfScope)?;
        let amount =
            i128::try_from_val(env, &call.args.get_unchecked(2)).map_err(|_| Error::OutOfScope)?;
        if from != this || amount <= 0 || amount > scope.max_per_payment {
            return Err(Error::OutOfScope);
        }
        if !scope.recipients.is_empty() && !scope.recipients.contains(&to) {
            return Err(Error::OutOfScope);
        }
        total = total.checked_add(amount).ok_or(Error::OutOfScope)?;
    }
    Ok(total)
}

/// Record `amount` against the session's budget, starting a new window when the last one
/// has ended. If the transaction fails later, the host rolls this write back.
fn charge(env: &Env, id: u32, scope: &SessionScope, amount: i128, now: u32) -> Result<(), Error> {
    let key = DataKey::Spent(id);
    let mut spending: Spending = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(Error::NoSession)?;
    if now >= spending.window_start.saturating_add(scope.window) {
        spending = Spending {
            window_start: now,
            spent: 0,
        };
    }
    let spent = spending
        .spent
        .checked_add(amount)
        .ok_or(Error::OverBudget)?;
    if spent > scope.budget {
        return Err(Error::OverBudget);
    }
    spending.spent = spent;
    env.storage().persistent().set(&key, &spending);
    Ok(())
}

/// Verify `sig` over `msg` with `key` under the FIPS 204 context `ctx`. Traps on a bad
/// signature; returns `LevelMismatch` when the signature and key levels differ.
fn verify(env: &Env, key: &PqKey, msg: &Bytes, sig: PqSignature, ctx: &[u8]) -> Result<(), Error> {
    let ctx = Bytes::from_slice(env, ctx);
    match (key, sig) {
        (PqKey::MlDsa65(pk), PqSignature::MlDsa65(sig)) => {
            env.crypto().ml_dsa_65_verify(pk, msg, &sig, &ctx)
        }
        (PqKey::MlDsa87(pk), PqSignature::MlDsa87(sig)) => {
            env.crypto().ml_dsa_87_verify(pk, msg, &sig, &ctx)
        }
        _ => return Err(Error::LevelMismatch),
    }
    Ok(())
}

fn read_key(env: &Env) -> Result<PqKey, Error> {
    env.storage()
        .instance()
        .get(&DataKey::Key)
        .ok_or(Error::NoKey)
}

fn write_key(env: &Env, key: &PqKey) {
    env.storage().instance().set(&DataKey::Key, key);
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn level_of(key: &PqKey) -> u32 {
    match key {
        PqKey::MlDsa65(_) => 65,
        PqKey::MlDsa87(_) => 87,
    }
}

mod test;
