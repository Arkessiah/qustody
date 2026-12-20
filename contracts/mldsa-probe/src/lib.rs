#![no_std]
//! Day-0 probe: does Soroban verify ML-DSA (FIPS 204) signatures produced off-chain,
//! and what does each parameter set cost? It holds no state and guards nothing; it
//! only forwards to the Protocol 30 host functions (CAP-87).
//!
//! Every function traps when the signature does not verify, which is how the host
//! function reports failure. A successful call means the signature is valid.
use soroban_sdk::{contract, contractimpl, Bytes, BytesN, Env};

#[contract]
pub struct MlDsaProbe;

#[contractimpl]
impl MlDsaProbe {
    /// ML-DSA-44 (NIST category 2).
    pub fn verify_44(env: Env, pk: BytesN<1312>, msg: Bytes, sig: BytesN<2420>, ctx: Bytes) {
        env.crypto().ml_dsa_44_verify(&pk, &msg, &sig, &ctx);
    }

    /// ML-DSA-65 (NIST category 3).
    pub fn verify_65(env: Env, pk: BytesN<1952>, msg: Bytes, sig: BytesN<3309>, ctx: Bytes) {
        env.crypto().ml_dsa_65_verify(&pk, &msg, &sig, &ctx);
    }

    /// ML-DSA-87 (NIST category 5, the level CNSA 2.0 asks for).
    pub fn verify_87(env: Env, pk: BytesN<2592>, msg: Bytes, sig: BytesN<4627>, ctx: Bytes) {
        env.crypto().ml_dsa_87_verify(&pk, &msg, &sig, &ctx);
    }
}

mod test;
