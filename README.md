# Qustody

Post-quantum custody accounts for tokenized assets on Stellar.

Every Stellar `G…` address is an Ed25519 public key, so the key behind every classic account is already public. A quantum computer able to run Shor's algorithm could derive the private key from it and move the funds. Qustody is a Soroban smart account whose authority is an **ML-DSA** key (FIPS 204, lattice-based), verified on-chain with the native host functions added in Protocol 30 (CAP-87).

**Status: work in progress (Stellar Hacks: Full Orbit, December 2026).** What exists today is the day-0 probe below. The custody account itself is not built yet; this README will say exactly what is finished and what is simulated as it lands.

## Day 0: does Soroban verify ML-DSA signatures made off-chain?

Yes. `contracts/mldsa-probe` forwards to `ml_dsa_44_verify`, `ml_dsa_65_verify` and `ml_dsa_87_verify`. Signatures are produced off-chain with [`@noble/post-quantum`](https://github.com/paulmillr/noble-post-quantum) 0.8.0 (pure ML-DSA, FIPS 204) and checked on-chain.

- Unit tests: 15 passing. Valid signatures verify at all three levels, with and without a FIPS 204 context. Tampered signatures, a different message and a wrong context are rejected.
- Testnet deployment: contract [`CCWWRXWHWJU7SP44QKV3FI5NHR2NV7DNIDDZUHN2J6EGN4FTFHNTZ7MK`](https://stellar.expert/explorer/testnet/contract/CCWWRXWHWJU7SP44QKV3FI5NHR2NV7DNIDDZUHN2J6EGN4FTFHNTZ7MK).

Measured on testnet on 2026-12-20. The figures are the resources the simulation declared for the whole invocation. The network limit is 400M instructions per transaction.

| Level | Public key / signature | Instructions | Fee proposed | Transaction |
|---|---|---|---|---|
| ML-DSA-44 | 1312 B / 2420 B | 2,066,267 | 15,329 stroops | [`c14232fe…`](https://stellar.expert/explorer/testnet/tx/c14232fe62352367e22bc29e2b303d8f1462f596136061e96459b1fa2d874715) |
| ML-DSA-65 | 1952 B / 3309 B | 3,124,042 | 19,319 stroops | [`6a3dec7e…`](https://stellar.expert/explorer/testnet/tx/6a3dec7e4e5996be46340c8adae12b5557c6a49dab26619e1b4322fb0fa1adde) |
| ML-DSA-87 | 2592 B / 4627 B | 4,850,431 | 24,526 stroops | [`5b72b7a2…`](https://stellar.expert/explorer/testnet/tx/5b72b7a25fe1b6259630bb6de19f1c4d05b35bad20887bcd9d1f7bd71bbe3bf4) |

## How to run

Requirements: Rust with the `wasm32v1-none` target, Stellar CLI 30.x, Node 22.12 or later, pnpm.

```sh
cargo test                                   # 15 probe tests, no network needed
cd client && pnpm install && node scripts/gen-vectors.mjs   # regenerate the test vectors
```

The test vectors in `contracts/mldsa-probe/test-vectors/` come from a fixed public seed. They are test-only keys: anyone can rebuild the secret key, so never use them for real funds.

## Standards

- FIPS 204, ML-DSA (NIST).
- CAP-87, ML-DSA verification host functions (Stellar Protocol 30).
- RFC 9964, ML-DSA for JOSE and COSE. Planned for exporting the custody key in a standard format.

## License

Apache License 2.0. See [LICENSE](LICENSE).
