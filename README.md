# Qustody

Post-quantum custody accounts for tokenized assets on Stellar.

Every Stellar `G…` address is an Ed25519 public key, so the key behind every classic account is already public. A quantum computer able to run Shor's algorithm could derive the private key from it and move the funds. Qustody is a Soroban smart account whose authority is an **ML-DSA** key (FIPS 204, lattice-based), verified on-chain with the native host functions added in Protocol 30 (CAP-87).

**Status: work in progress (Stellar Hacks: Full Orbit, December 2026).** This README says exactly what is finished; anything not listed here is not built yet.

## The custody account works on testnet

`contracts/qustody-account` is a Soroban smart account whose only authority is an ML-DSA-65 or ML-DSA-87 key. Its `__check_auth` verifies an ML-DSA signature over the Soroban authorization payload (which commits to the network, a nonce, an expiry ledger and the exact calls), with the FIPS 204 context `qustody/auth/v1`. There is no admin and no classical recovery key: changing the key (`rotate_key`) or the code (`upgrade`, plain Wasm hashes only) also needs the account's own ML-DSA authorization.

Done on testnet on 2026-12-21:

- Account [`CCJYG2RBIHANEWQZT2FPXJL47JBNDFP5X36HHBHRUTKGWZ77XQ4DSBZZ`](https://stellar.expert/explorer/testnet/contract/CCJYG2RBIHANEWQZT2FPXJL47JBNDFP5X36HHBHRUTKGWZ77XQ4DSBZZ) (ML-DSA-65), deployed in [`eb2f274f…`](https://stellar.expert/explorer/testnet/tx/eb2f274faa0017831b8ea42542d215edfb3023c2a7c11f8f72866e346745dcc0) and funded with 100 XLM.
- XLM moved out of it through the native asset contract, authorized only by an ML-DSA signature: [`51eef313…`](https://stellar.expert/explorer/testnet/tx/51eef313eded51b7ad8fa4730f4079c1f349c76b6fee80792dcfb54c6b3554dd). The simulation declared 3,541,123 instructions, verification included. Fee charged: 17,722 stroops (0.0018 XLM; the transaction offered up to 23,023).
- The same transfer signed with a different ML-DSA key is rejected (`Error(Auth, InvalidAction)`).
- The same flow through [OpenZeppelin Channels](https://docs.openzeppelin.com/relayer/guides/stellar-channels-guide), a managed relayer that pays the fee from its own pool: [`cc346a8c…`](https://stellar.expert/explorer/testnet/tx/cc346a8ce1d01abf045d0ab9ff00248ba2fe11d6b856271c48bf0519656e9a8f). Channels receives the host function and the auth entry already signed with ML-DSA, and submits them unchanged.

Whoever submits the transaction (a classic account or a relayer) only pays the fee.

### Creating an account needs no classical signature

`contracts/qustody-factory` deploys custody accounts. The factory is the deployer, and a contract authorizes its own deployments, so no Ed25519 key signs anything for an account to exist. The deployment salt is the SHA-256 of the key, so the account address follows from the ML-DSA key alone: a wallet knows it before deploying, can receive funds there first, and can find the account again from the seed. Someone deploying your account before you is harmless; it is the same account, controlled only by your key.

- Factory [`CBRHYWZG5ZVTT6DF6HLFLBZKYZN6W2JKBA4WSDT7X3LVMASJ47MKK673`](https://stellar.expert/explorer/testnet/contract/CBRHYWZG5ZVTT6DF6HLFLBZKYZN6W2JKBA4WSDT7X3LVMASJ47MKK673), deploying account Wasm `b7e9e550…a976`.
- An account created through it, fee paid by Channels: [`ec5b9eeb…`](https://stellar.expert/explorer/testnet/tx/ec5b9eebcf3fe537fd9f76cf4b07227b5f5c33d30855517409ce209f31abc76a). Fee charged on testnet: 28,927,198 stroops (2.89 XLM), mostly the new account's storage and its first 120 days of rent. It signs the envelope, not the account's authorization, and has no power over the funds.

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
stellar contract build   # the factory tests deploy the built account Wasm
cargo test               # 38 tests (15 probe, 15 account, 8 factory), no network needed
cd client && pnpm install
node scripts/gen-vectors.mjs && node scripts/gen-account-vectors.mjs   # regenerate the test vectors
```

Run it on testnet yourself:

```sh
cd client
node scripts/keygen.mjs --new                      # ML-DSA seed in ~/.config/qustody/ (mode 0600)
node scripts/create-account.mjs --factory CBRHYWZG5ZVTT6DF6HLFLBZKYZN6W2JKBA4WSDT7X3LVMASJ47MKK673
                                                   # via Channels; or scripts/deploy-testnet.sh <identity>
# fund the account, then:
QUSTODY_FEE_PAYER_SECRET=$(stellar keys show <identity>) \
  node scripts/transfer.mjs --account C... --to G... --amount 50000000

# or let OpenZeppelin Channels pay the fee (key from https://channels.openzeppelin.com/testnet/gen,
# saved in ~/.config/qustody/channels-testnet.key):
node scripts/transfer.mjs --relay channels --account C... --to G... --amount 50000000
```

The seed file is the account's only key. Set `QUSTODY_SEED_FILE` to keep it elsewhere.

The test vectors in `contracts/*/test-vectors/` come from fixed public seeds. They are test-only keys: anyone can rebuild the secret key, so never use them for real funds.

## Standards

- FIPS 204, ML-DSA (NIST).
- CAP-87, ML-DSA verification host functions (Stellar Protocol 30).
- RFC 9964, ML-DSA for JOSE and COSE. Planned for exporting the custody key in a standard format.

## License

Apache License 2.0. See [LICENSE](LICENSE).
