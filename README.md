# Qustody

[![ci](https://github.com/Arkessiah/qustody/actions/workflows/ci.yml/badge.svg)](https://github.com/Arkessiah/qustody/actions/workflows/ci.yml)

Post-quantum custody accounts for tokenized assets on Stellar.

Every Stellar `G…` address is an Ed25519 public key, so the key behind every classic account is already public. A quantum computer able to run Shor's algorithm could derive the private key from it and move the funds. Qustody is a Soroban smart account whose only authority is an **ML-DSA** key (FIPS 204, lattice-based), verified on-chain with the native host functions added in Protocol 30 (CAP-87). A web wallet creates these accounts, sends XLM and USDC from them, rotates their key, and shows every step of each signature.

**Status: working on Stellar testnet (Stellar Hacks: Full Orbit, December 2026). Not audited; not for mainnet funds.** This README says exactly what is finished and what is not.

**Live on testnet: https://qustody-site.vercel.app** (wallet at [`/app`](https://qustody-site.vercel.app/app)).

## How to run

```sh
./demo.sh        # then open http://localhost:5181
```

It builds the contracts, runs the 41 contract tests, builds the wallet and serves it. If there is no OpenZeppelin Channels key yet (the relayer that pays testnet fees) it requests a free one from `https://channels.openzeppelin.com/testnet/gen` and stores it in `~/.config/qustody/channels-testnet.key` (mode 0600).

Requirements: Rust with the `wasm32v1-none` target, Stellar CLI 30.x, Node 22.12 or later, pnpm.

| Environment variable | Default | Purpose |
|---|---|---|
| `QUSTODY_CHANNELS_KEY_FILE` | `~/.config/qustody/channels-testnet.key` | Channels API key, read by the wallet's dev/preview server only |
| `QUSTODY_SEED_FILE` | `~/.config/qustody/testnet-mldsa.seed` | ML-DSA seed used by the command-line scripts in `client/` |
| `QUSTODY_FEE_PAYER_SECRET` | none | Classic account that pays fees when a script runs with `--relay self` |

### Walkthrough for judges

1. **Create a wallet.** Pick a password. The browser generates an ML-DSA-65 key; write down the 32-byte recovery seed it shows.
2. **Look at the rosette.** It is drawn from your 1,952-byte public key: a different key gives a different figure.
3. **Get test XLM, then activate the account.** The address was known before the account existed, because the factory derives it from the key. Activation deploys it with no classical signature; Channels pays.
4. **Send XLM (or USDC) to any address.** The view below the wallet walks through six stages: key, account, payload, signature, on-chain verification, settlement. In step-by-step mode it waits on each one. Every value on screen comes from this transaction: the call being authorized, the nonce, the expiry ledger, the 32-byte payload, the 3,309-byte signature, the instructions the verification used, the fee charged.
5. **Open the transaction in the explorer** and check those values.
6. **Send again with "Try it as an attacker".** The payload is signed with a different, valid ML-DSA key. The account's `__check_auth` rejects it, nothing reaches the ledger and no fee is spent.
7. **Rotate the key.** The current key signs the change and the new key proves it is held. The rosette changes, the old key stops working, and the next transfer is signed with the new one.

Tested end to end on testnet in Chromium and WebKit (Safari's engine), at desktop and phone widths.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    W[Wallet<br/>ML-DSA key, encrypted in localStorage]
  end
  subgraph Server
    R[Relay proxy<br/>adds the Channels API key]
  end
  subgraph Stellar testnet
    F[qustody-factory]
    A[qustody-account<br/>__check_auth: ML-DSA]
    T[XLM / USDC<br/>Stellar Asset Contracts]
  end
  C[OpenZeppelin Channels<br/>pays the fee]

  W -- "1. simulate: which auth is needed" --> T
  W -- "2. sign payload + account address" --> W
  W -- "3. {func, signed auth}" --> R --> C --> T
  T -- "require_auth(account)" --> A
  F -- "deploys, salt = sha256(key)" --> A
```

- **`contracts/qustody-account`**: the custody account. `__check_auth` verifies an ML-DSA-65 or ML-DSA-87 signature over the Soroban authorization payload followed by the account's own address, under the FIPS 204 context `qustody/auth/v2`. The payload commits to the network, a nonce, an expiry ledger and the exact invocation tree. There is no admin and no classical recovery key: `rotate_key` and `upgrade` need the account's own authorization, `rotate_key` also needs a signature from the new key (context `qustody/rotate/v1`), and `upgrade` accepts only a Wasm hash, never a CAP-85 executable reference.
- **`contracts/qustody-factory`**: deploys accounts. The factory is the deployer and authorizes its own deployments, so no Ed25519 key signs anything for an account to exist. The salt is the SHA-256 of the key's XDR, so the address follows from the key: the wallet knows it before deploying and can receive funds there first. Deploying someone else's account first is harmless: it is the same account, controlled only by that key.
- **`wallet/`**: Vite, React and TypeScript. The ML-DSA seed is encrypted with the user's password (PBKDF2-SHA256, 600,000 iterations, AES-256-GCM). After a rotation the vault also stores the account address, which no longer follows from the new key.
- **Relay**: the wallet never holds the Channels key. In development a Vite proxy adds it; the hosted site uses a server function that only relays account deployments through the factory, XLM and USDC transfers, and `rotate_key` on contracts running the Qustody account Wasm.
- **`client/`**: Node scripts for the same flows from a terminal, and the generators of the test vectors.
- **`contracts/mldsa-probe`**: the day-0 check that Soroban verifies ML-DSA signatures made off-chain.

## On testnet

Current version (account Wasm `d0cdec384c8362c4191fc1219c00c7b62887836d1df525fdc6a927c1f992e781`), measured on 2026-12-21:

| What | Where |
|---|---|
| Factory | [`CCOEE62UULF5DHNI5T7A6IVW3PLMEZAM2BCIOGHWGAFGSQJMM3GZUX2J`](https://stellar.expert/explorer/testnet/contract/CCOEE62UULF5DHNI5T7A6IVW3PLMEZAM2BCIOGHWGAFGSQJMM3GZUX2J) |
| Demo account (ML-DSA-65), created through the factory | [`CBCAU4QLNIEQWLUK2MBDZANTQW7JNQDCNN6P2L6Z7TBGKHXRHO2G35PI`](https://stellar.expert/explorer/testnet/contract/CBCAU4QLNIEQWLUK2MBDZANTQW7JNQDCNN6P2L6Z7TBGKHXRHO2G35PI) |
| XLM transfer authorized only by ML-DSA: 3,564,925 instructions declared, 17,741 stroops (0.0018 XLM) charged | [`a10be0f8…`](https://stellar.expert/explorer/testnet/tx/a10be0f897d86d5de8710e53ed01217377357b85dd65741d1d55fe530d72acea) |
| USDC transfer relayed by OpenZeppelin Channels | [`669ea210…`](https://stellar.expert/explorer/testnet/tx/669ea210dee2afe1bd9ab1b9eb85e4b546ee807f78bfebd9db3e673b4e28865e) |
| Account created by the factory through Channels: 30,697,412 stroops (3.07 XLM), mostly storage for the key and 120 days of rent | [`da7ee0c2…`](https://stellar.expert/explorer/testnet/tx/da7ee0c2236f67ea2b46174503bb6a0ab5e29e39234bd9628d34e03a387a387a) |
| Key rotated from the wallet, then a transfer signed with the new key | [`8e1767de…`](https://stellar.expert/explorer/testnet/tx/8e1767de6d6351e9a45a887892bd92c0621e359a5b12569383807ace2633379e) |

A transfer signed with a different ML-DSA key is rejected with `Error(Auth, InvalidAction)`.

Whoever submits a transaction (a classic account or a relayer) only pays the fee: it signs the envelope, not the account's authorization, and has no power over the funds.

The first account deployed after a new account Wasm is uploaded costs much more (about 75 XLM on testnet): extending the account's TTL also extends its code entry, which starts at the minimum TTL. Later accounts find the code already extended.

## Security review

The contracts were reviewed on 2026-12-21 before this version. Findings and what changed:

- **Fixed: a signature for one account was valid on another account holding the same key.** The classic authorization credential's payload does not include the account address. The account now verifies the payload followed by its own address; `signature_for_one_account_is_rejected_by_another_with_the_same_key` covers it.
- **Fixed: rotating to a key nobody holds would lock the account.** `rotate_key` now requires a signature by the new key over the account address.
- **Fixed: the factory's own TTL was never extended.** Each deployment now extends it.
- **Open, by design for now:** a single signature can upgrade the account to any uploaded Wasm, including one that freezes it. The wallet never asks for an upgrade, and in step-by-step mode it shows the call before signing. A delay or a two-step upgrade is the next step before mainnet.
- **Open:** the account code entry's TTL is extended only together with the instance. Archived entries can be restored, at the cost of an extra transaction.

The first version (account Wasm `b7e9e550…a976`, factory [`CBRHYWZG…K673`](https://stellar.expert/explorer/testnet/contract/CBRHYWZG5ZVTT6DF6HLFLBZKYZN6W2JKBA4WSDT7X3LVMASJ47MKK673)) is superseded; its accounts remain on testnet but the wallet no longer signs for them.

## Not done

- No audit. Testnet only.
- One key per account: no co-signers, spending limits or time locks.
- The seed lives in the browser, encrypted with a password. No hardware key support yet.
- Fees are paid by a relayer, so creating an account depends on Channels' free testnet quota.
- Exporting the key in a standard format (RFC 9964, JOSE/COSE) is planned, not built.

## Command-line scripts

```sh
cd client && pnpm install
node scripts/keygen.mjs --new                       # ML-DSA seed in ~/.config/qustody/ (mode 0600)
node scripts/create-account.mjs --factory CCOEE62UULF5DHNI5T7A6IVW3PLMEZAM2BCIOGHWGAFGSQJMM3GZUX2J
node scripts/transfer.mjs --relay channels --account C... --to G... --amount 50000000
node scripts/transfer.mjs --relay channels --token CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA ...   # USDC
node scripts/gen-vectors.mjs && node scripts/gen-account-vectors.mjs   # regenerate the test vectors
```

The test vectors in `contracts/*/test-vectors/` come from fixed public seeds. They are test-only keys: anyone can rebuild the secret key, so never use them for real funds.

## Day 0: does Soroban verify ML-DSA signatures made off-chain?

Yes. `contracts/mldsa-probe` forwards to `ml_dsa_44_verify`, `ml_dsa_65_verify` and `ml_dsa_87_verify`. Signatures are produced off-chain with [`@noble/post-quantum`](https://github.com/paulmillr/noble-post-quantum) 0.8.0 (pure ML-DSA, FIPS 204) and checked on-chain: contract [`CCWWRXWH…Z7MK`](https://stellar.expert/explorer/testnet/contract/CCWWRXWHWJU7SP44QKV3FI5NHR2NV7DNIDDZUHN2J6EGN4FTFHNTZ7MK). Measured on 2026-12-20; the network limit is 400M instructions per transaction.

| Level | Public key / signature | Instructions | Fee proposed | Transaction |
|---|---|---|---|---|
| ML-DSA-44 | 1312 B / 2420 B | 2,066,267 | 15,329 stroops | [`c14232fe…`](https://stellar.expert/explorer/testnet/tx/c14232fe62352367e22bc29e2b303d8f1462f596136061e96459b1fa2d874715) |
| ML-DSA-65 | 1952 B / 3309 B | 3,124,042 | 19,319 stroops | [`6a3dec7e…`](https://stellar.expert/explorer/testnet/tx/6a3dec7e4e5996be46340c8adae12b5557c6a49dab26619e1b4322fb0fa1adde) |
| ML-DSA-87 | 2592 B / 4627 B | 4,850,431 | 24,526 stroops | [`5b72b7a2…`](https://stellar.expert/explorer/testnet/tx/5b72b7a25fe1b6259630bb6de19f1c4d05b35bad20887bcd9d1f7bd71bbe3bf4) |

## Standards

- FIPS 204, ML-DSA (NIST).
- CAP-87, ML-DSA verification host functions (Stellar Protocol 30).
- RFC 9964, ML-DSA for JOSE and COSE (planned key export).

## License

Apache License 2.0. See [LICENSE](LICENSE).
