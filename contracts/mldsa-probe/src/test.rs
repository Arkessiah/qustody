#![cfg(test)]
//! Vectors come from `client/scripts/gen-vectors.mjs` (@noble/post-quantum), so these
//! tests also prove that an off-chain signer and the on-chain verifier agree on FIPS 204.

use super::*;
use soroban_sdk::{Bytes, BytesN, Env};

const MSG: &[u8] = include_bytes!("../test-vectors/msg.bin");

fn setup() -> (Env, MlDsaProbeClient<'static>) {
    let env = Env::default();
    let id = env.register(MlDsaProbe, ());
    let client = MlDsaProbeClient::new(&env, &id);
    (env, client)
}

fn bytes(env: &Env, b: &[u8]) -> Bytes {
    Bytes::from_slice(env, b)
}

fn fixed<const N: usize>(env: &Env, b: &[u8]) -> BytesN<N> {
    BytesN::from_array(env, &b.try_into().expect("vector has the wrong length"))
}

/// Flip one bit of a signature to obtain one that must not verify.
fn tampered<const N: usize>(env: &Env, b: &[u8]) -> BytesN<N> {
    let mut copy: [u8; N] = b.try_into().unwrap();
    copy[N / 2] ^= 0x01;
    BytesN::from_array(env, &copy)
}

macro_rules! level_tests {
    ($modname:ident, $call:ident, $try_call:ident, $pk:literal, $sig_empty:literal, $sig_ctx:literal) => {
        mod $modname {
            use super::*;
            const PK: &[u8] = include_bytes!($pk);
            const SIG_EMPTY: &[u8] = include_bytes!($sig_empty);
            const SIG_CTX: &[u8] = include_bytes!($sig_ctx);

            #[test]
            fn accepts_valid_signature_with_empty_context() {
                let (env, c) = setup();
                c.$call(
                    &fixed(&env, PK),
                    &bytes(&env, MSG),
                    &fixed(&env, SIG_EMPTY),
                    &bytes(&env, b""),
                );
            }

            #[test]
            fn accepts_valid_signature_with_context() {
                let (env, c) = setup();
                c.$call(
                    &fixed(&env, PK),
                    &bytes(&env, MSG),
                    &fixed(&env, SIG_CTX),
                    &bytes(&env, b"qustody"),
                );
            }

            #[test]
            fn rejects_tampered_signature() {
                let (env, c) = setup();
                let r = c.$try_call(
                    &fixed(&env, PK),
                    &bytes(&env, MSG),
                    &tampered(&env, SIG_EMPTY),
                    &bytes(&env, b""),
                );
                assert!(r.is_err());
            }

            #[test]
            fn rejects_other_message() {
                let (env, c) = setup();
                let r = c.$try_call(
                    &fixed(&env, PK),
                    &bytes(&env, b"qustody:probe:v2"),
                    &fixed(&env, SIG_EMPTY),
                    &bytes(&env, b""),
                );
                assert!(r.is_err());
            }

            #[test]
            fn rejects_wrong_context() {
                // Signed with context "qustody", verified with an empty one: domain separation must hold.
                let (env, c) = setup();
                let r = c.$try_call(
                    &fixed(&env, PK),
                    &bytes(&env, MSG),
                    &fixed(&env, SIG_CTX),
                    &bytes(&env, b""),
                );
                assert!(r.is_err());
            }
        }
    };
}

level_tests!(
    mldsa44,
    verify_44,
    try_verify_44,
    "../test-vectors/mldsa44.pk.bin",
    "../test-vectors/mldsa44.empty.sig.bin",
    "../test-vectors/mldsa44.qustody.sig.bin"
);
level_tests!(
    mldsa65,
    verify_65,
    try_verify_65,
    "../test-vectors/mldsa65.pk.bin",
    "../test-vectors/mldsa65.empty.sig.bin",
    "../test-vectors/mldsa65.qustody.sig.bin"
);
level_tests!(
    mldsa87,
    verify_87,
    try_verify_87,
    "../test-vectors/mldsa87.pk.bin",
    "../test-vectors/mldsa87.empty.sig.bin",
    "../test-vectors/mldsa87.qustody.sig.bin"
);
