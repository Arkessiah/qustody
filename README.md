# Qustody

[![ci](https://github.com/Arkessiah/qustody/actions/workflows/ci.yml/badge.svg)](https://github.com/Arkessiah/qustody/actions/workflows/ci.yml)

Post-quantum custody accounts for tokenized assets on Stellar.

Every Stellar `G…` address is an Ed25519 public key, so the key behind every classic account is already public. A quantum computer able to run Shor's algorithm could derive the private key from it and move the funds. Qustody is a Soroban smart account whose only authority is an **ML-DSA** key (FIPS 204, lattice-based), verified on-chain with the native host functions added in Protocol 30 (CAP-87). A web wallet creates these accounts, sends XLM and USDC from them, rotates their key, and shows every step of each signature.

The ML-DSA verification itself is Stellar's: it is the first stage of Stellar's public [Quantum Preparedness Plan](https://stellar.org/quantum-readiness), live on mainnet since Protocol 30. Qustody builds on it. What it adds is the account and wallet around that key and, above all, the keys for AI agents below.

The account can also hand an **AI agent its own post-quantum key with limits the account enforces itself**: one asset, a cap per payment, a budget per period, optional recipients and an expiry. The agent pays APIs over **x402** through an **MCP server**, never sees the main key, and cannot change its own limits. The owner revokes it from the wallet in one signature.

**Status: working on Stellar testnet (Stellar Hacks: Full Orbit, December 2026). Not audited; not for mainnet funds.** This README says exactly what is finished and what is not.

**Live on testnet: https://qustody-site.vercel.app** (wallet at [`/app`](https://qustody-site.vercel.app/app)).

## How to run

```sh
./demo.sh        # then open http://localhost:5181
```

It builds the contracts, runs the 67 contract tests, builds the wallet and serves it. If there is no OpenZeppelin Channels key yet (the relayer that pays testnet fees) it requests a free one from `https://channels.openzeppelin.com/testnet/gen` and stores it in `~/.config/qustody/channels-testnet.key` (mode 0600).

Requirements: Rust with the `wasm32v1-none` target, Stellar CLI 30.x, Node 22.12 or later, pnpm.

| Environment variable | Default | Purpose |
|---|---|---|
| `QUSTODY_CHANNELS_KEY_FILE` | `~/.config/qustody/channels-testnet.key` | Channels API key, read by the wallet's dev/preview server only |
| `QUSTODY_SEED_FILE` | `~/.config/qustody/testnet-mldsa.seed` | ML-DSA seed used by the command-line scripts in `client/` |
| `QUSTODY_FEE_PAYER_SECRET` | none | Classic account that pays fees when a script runs with `--relay self` |
| `QUSTODY_ACCOUNT`, `QUSTODY_SESSION_ID`, `QUSTODY_SESSION_SEED_FILE` | none, none, `~/.config/qustody/agent-session.seed` | The agent's account, session id and session key, for the MCP server in `agent/` |

### Walkthrough for judges

The wallet has a **Tour** button that walks through each area, and every button explains itself on hover or keyboard focus. A bar at the top tracks the account from key to first payment and shows what is running at that moment (for example "Transfer · 3/6 Payload").

1. **Create a wallet.** Pick a password. The browser generates an ML-DSA-65 key; write down the 32-byte recovery seed it shows.
2. **Look at the rosette.** It is drawn from your 1,952-byte public key: a different key gives a different figure.
3. **Get test XLM, then activate the account.** The address is shown in full with a one-click copy. It was known before the account existed, because the factory derives it from the key. Activation deploys it with no classical signature; Channels pays.
4. **Send XLM (or USDC) to any address.** The view below the wallet walks through six stages: key, account, payload, signature, on-chain verification, settlement. In step-by-step mode it waits on each one. Every value on screen comes from this transaction: the call being authorized, the nonce, the expiry ledger, the 32-byte payload, the 3,309-byte signature (drawn as a grid of its bytes, with the FIPS 204 fields c̃, z and h told apart), the instructions the verification used, the fee charged.
5. **Open the transaction in the explorer** and check those values.
6. **Send again with "Try it as an attacker".** The payload is signed with a different, valid ML-DSA key. The account's `__check_auth` rejects it, nothing reaches the ledger and no fee is spent.
7. **Rotate the key.** The current key signs the change and the new key proves it is held. The rosette changes, the old key stops working, and the next transfer is signed with the new one.
8. **Give an agent a key.** Open *Agents*, set its limits and add the allowed recipients one at a time (they are numbered; the contract takes up to 16), read the summary ("can spend at most 0.50 USDC per payment and 2.00 USDC every day, only to …, until …"), approve and sign with the main key. An animation shows the agent plugging in only once the main key has signed, and unplugging when it is revoked. The wallet shows the agent's key once, with the MCP configuration to paste. Then point an MCP client at `agent/src/mcp.mjs` and ask it to fetch `https://qustody-site.vercel.app/api/paid/pq-brief`, a paid API that costs 0.05 USDC: it pays with the session key. Ask for `https://qustody-site.vercel.app/api/paid/pq-report`, which costs 1 USDC, and it refuses: that is over its 0.5 cap. Revoke it from the wallet and the next payment is refused.

All eight steps were tested end to end on testnet in Chromium and WebKit (Safari's engine); steps 1–7 also at phone widths.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    W[Wallet<br/>main ML-DSA key, encrypted in localStorage]
  end
  subgraph Agent machine
    M[MCP server<br/>session ML-DSA key only]
  end
  subgraph Server
    R[Relay proxy<br/>adds the Channels API key]
    P[Paid API<br/>x402, 0.05 USDC]
  end
  subgraph Stellar testnet
    F[qustody-factory]
    A[qustody-account<br/>__check_auth: ML-DSA + session scope]
    T[XLM / USDC<br/>Stellar Asset Contracts]
  end
  C[OpenZeppelin Channels<br/>pays the fee]
  X[x402 facilitator<br/>verifies and settles]

  W -- "signed auth" --> R --> C --> T
  M -- "HTTP 402, then signed payment" --> P --> X --> T
  T -- "require_auth(account)" --> A
  F -- "deploys, salt = sha256(key)" --> A
```

- **`contracts/qustody-account`**: the custody account.
  - **Main key.** `__check_auth` verifies an ML-DSA-65 or ML-DSA-87 signature over the Soroban authorization payload followed by the account's own address, under the FIPS 204 context `qustody/auth/v2`. The payload commits to the network, a nonce, an expiry ledger and the exact invocation tree. There is no admin and no classical recovery key: `rotate_key` and `upgrade` need the account's own authorization, `rotate_key` also needs a signature from the new key (context `qustody/rotate/v1`), and `upgrade` accepts only a Wasm hash, never a CAP-85 executable reference.
  - **Session keys.** `add_session(key, scope)` and `revoke_session(id)` need the main key. A session signs the payload, the address and its id under `qustody/session/v1`, so it cannot pass for the main key, another session or another account. With a session signature the account refuses everything by default: every call in the signed tree must be a `transfer` of the session's token out of this account to an allowed recipient, within the cap per payment, and the total must fit the budget left in the current window. A session can never call the account itself or create contracts. `available(id)` tells what it can spend right now.
- **`contracts/qustody-factory`**: deploys accounts. The factory is the deployer and authorizes its own deployments, so no Ed25519 key signs anything for an account to exist. The salt is the SHA-256 of the key's XDR, so the address follows from the key: the wallet knows it before deploying and can receive funds there first.
- **`wallet/`**: Vite, React and TypeScript, in English and Spanish. The ML-DSA seed is encrypted with the user's password (PBKDF2-SHA256, 600,000 iterations, AES-256-GCM) and stays in that browser: coming back asks only for the password. The guided tour and the hover help are plain React components, with no extra dependency. The *Agents* tab creates and revokes session keys; the limits are shown in plain words and approved before the main key signs. An agent's key is shown once and never stored by the wallet.
- **`agent/`**: the agent side. `mcp.mjs` is an MCP server with `account_status` and `pay_api(url, max_usdc)`; it loads only the session key, pays x402 resources with the stock `@x402/stellar` client and a Qustody signer, and refuses locally to pay more than asked or than the session has left. `admin.mjs` manages sessions from a terminal.
- **Relay and paid API** (in the site repository): the relay adds the Channels key server-side and only forwards deployments through the factory, XLM and USDC transfers, and an account's own calls (rotate, add or revoke a session) when the contract runs the Qustody account Wasm; if Channels cannot take a transaction, a fallback testnet account pays. The paid API is an x402 resource built on `@x402/core` and `@x402/stellar`.
- **`client/`**: Node scripts for the same flows from a terminal, and the generators of the test vectors.
- **`contracts/mldsa-probe`**: the day-0 check that Soroban verifies ML-DSA signatures made off-chain.

## On testnet

Testnet is reset from time to time, which erases its history. Copies of every transaction linked below, as Horizon returned them (signed envelope and result), are kept in [`evidence/testnet/`](evidence/testnet/index.json).

Current version (account Wasm `835bd5bde4b3b8d2fc1aa5f8a611d100a09b2cfc0c119e40caaf0e8e8e6a94fd`), measured on 2026-12-21 and 22:

| What | Where |
|---|---|
| Factory | [`CDKDIO5YNHAPAFE5JOJLEDZ26GYZLC2QXPBLD6YH3ZBCZSNXDVUZR5R5`](https://stellar.expert/explorer/testnet/contract/CDKDIO5YNHAPAFE5JOJLEDZ26GYZLC2QXPBLD6YH3ZBCZSNXDVUZR5R5) |
| Demo account (ML-DSA-65), created through the factory | [`CCXSIC46HCGTOVFHTBZUJ6S76GDPRKAN6ZBFXU3QRLB3VH5UEXD6XVVG`](https://stellar.expert/explorer/testnet/contract/CCXSIC46HCGTOVFHTBZUJ6S76GDPRKAN6ZBFXU3QRLB3VH5UEXD6XVVG) |
| XLM transfer signed by the main key: 3,670,655 instructions declared, 17,783 stroops (0.0018 XLM) charged | [`661d77be…`](https://stellar.expert/explorer/testnet/tx/661d77bef31c06ce4fd9e26f35f3ae8c50a527ea015e10ac1c35a54863bb3e0f) |
| Account created by the factory through Channels: 32,322,799 stroops (3.23 XLM), mostly storage for the key and 120 days of rent | [`0bc6d49d…`](https://stellar.expert/explorer/testnet/tx/0bc6d49d5083472d272645a67d85196fe96ed675e771661b10ab5a92ea69b74b) |
| Agent session added from the wallet (0.5 USDC per payment, 2 USDC per day, one recipient, 7 days) | [`5c8580ff…`](https://stellar.expert/explorer/testnet/tx/5c8580ffde4d24e16864dfb404bf42b8959becf203b4173f34454bf2fd865d8d) |
| The agent paying the live x402 API with its session key, through the MCP server: 20,021 stroops charged to the facilitator | [`ec720fea…`](https://stellar.expert/explorer/testnet/tx/ec720feaacbf67eb99394da3b441f95f7d6fb49eea252040072ae3742307d81b) |
| A session revoked from the wallet; the agent's next payment was refused | [`2d91db7d…`](https://stellar.expert/explorer/testnet/tx/2d91db7d20af07615fede142494818ce0048d117bac8e4e40b2dc0c0e9db6ce3) |

A transfer signed with a different ML-DSA key is rejected with `Error(Auth, InvalidAction)`. A session payment above its cap or beyond its budget is refused the same way: the account returns an error from `__check_auth` and the host rejects the authorization during simulation, so normally it never reaches the ledger.

To leave refusals on the ledger, with a hash, `agent/src/onchain-refusals.mjs` prepares payments that are valid when signed and become invalid before they are submitted, so the recorded failure is the account's policy and not a bad footprint. Both ran the full `__check_auth` (about 3.57 million instructions) and failed there:

| Refusal | Transaction | Recorded error |
|---|---|---|
| Two payments of 0.4 USDC from a session with a 0.5 budget, both signed while each fitted: the first settles, the second no longer fits | [`4d393a11…`](https://stellar.expert/explorer/testnet/tx/4d393a11b8c54ee2e8e4c1c4ab649f34bba53e298512f41427a705b92bd3f384) settled, then [`f5c73021…`](https://stellar.expert/explorer/testnet/tx/f5c730215918892b3c24e742de657b4aff0cd473d799a356360c4de13bd8e3a4) failed | `Error(Contract, #7)` OverBudget, "failed account authentication" |
| A payment signed by a session, then the session revoked by the main key ([`d2c962b3…`](https://stellar.expert/explorer/testnet/tx/d2c962b30f9dfc03c8ebf3815080b220fdc6d3e95211f2fdcb0a5db26ae99a20)) before the payment was submitted | [`034a05db…`](https://stellar.expert/explorer/testnet/tx/034a05db03fe4aa43878c7f3484687e6bbabfa731144e48683e57389a886a5f7) failed | `Error(Contract, #4)` NoSession, "failed account authentication" |

The recorded errors are in each transaction's diagnostic events.

Whoever submits a transaction (a classic account, a relayer or an x402 facilitator) only pays the fee: it signs the envelope, not the account's authorization, and has no power over the funds.

The first account deployed after a new account Wasm is uploaded costs much more on testnet (about 75 XLM for v2): extending the account's TTL also extends its code entry, which starts at the testnet's minimum TTL. Later accounts find the code already extended. On mainnet the minimum persistent TTL is about 120 days, so this surcharge should not appear (inferred from the network settings, not measured).

## Security review

Two independent reviews of the contracts ran during the hackathon, on 2026-12-21.

**Version 2** (main key only). Findings and changes:
- **Fixed: a signature for one account was valid on another account holding the same key.** The classic authorization credential's payload does not include the account address. The account now verifies the payload followed by its own address; `signature_for_one_account_is_rejected_by_another_with_the_same_key` covers it.
- **Fixed: rotating to a key nobody holds would lock the account.** `rotate_key` now requires a signature by the new key over the account address.
- **Fixed: the factory's own TTL was never extended.** Each deployment now extends it.

**Version 3** (session keys). No critical or high findings. The review confirmed, reading the host code, that `__check_auth` receives the whole signed tree flattened (nested calls included), that the spending counter rolls back with a failed transaction, and that session signatures cannot be replayed across sessions, ids or accounts. Changes made: an `available(id)` view, and session expiry bounded by what storage can keep alive. Known properties, documented in the contract:
- The window is fixed, not sliding: a session can spend its whole budget at the end of one window and again at the start of the next, so at most twice its budget in any span of one window.
- The account charges what a signature authorizes, which is never less than what then executes.
- Payments to muxed (`M…`) destinations are refused.
- A session should be scoped to a Stellar Asset Contract (the wallet offers only XLM and USDC); a malicious token contract could give `transfer` a different meaning.
- Rotating the main key does not revoke sessions: each keeps its own key and limits. After rotating because the old key may be exposed, revoke the sessions too.
- The address follows from the key the account was created with. After a rotation the new seed alone no longer finds it, so the wallet shows the address next to the new seed: keep both.

The session-key tests build the invocation trees by hand and call `__check_auth` directly; the full path with a real ML-DSA signature over a host-computed payload is covered by the testnet runs above, since there is no ML-DSA signer in the Rust test environment.

Open: a single main-key signature can upgrade the account to any uploaded Wasm, and the contract does not check what that code does, so a wrong hash could leave the account unusable. Neither the wallet nor the scripts offer an upgrade. With one main key, a delay or a spending limit on that key could be removed by whoever holds it, so the protection offered is to keep the main key cold and give everyday and agent spending to session keys with limits.

The build is reproducible: `stellar contract build` from this repository produces the account Wasm `835bd5bd…94fd` that the testnet factory deploys, so the code here is the code that runs.

Superseded versions remain on testnet but the clients no longer sign for them: v1 (Wasm `b7e9e550…a976`, factory `CBRHYWZG…K673`) and v2 (Wasm `d0cdec38…e781`, factory `CCOEE62U…UX2J`).

## Not done

- No audit. Testnet only.
- One main key per account; no co-signers.
- The wallet keeps the seed in the browser, encrypted with a password. No hardware key support yet.
- Fees are paid by a relayer (or an x402 facilitator), so creating an account depends on a relayer's testnet quota.
- Session windows are fixed, not sliding (see above).
- Exporting the key in a standard format (RFC 9964, JOSE/COSE) is planned, not built.

## Command-line scripts

```sh
cd client && pnpm install
node scripts/keygen.mjs --new                       # ML-DSA seed in ~/.config/qustody/ (mode 0600)
node scripts/create-account.mjs --factory CDKDIO5YNHAPAFE5JOJLEDZ26GYZLC2QXPBLD6YH3ZBCZSNXDVUZR5R5
node scripts/transfer.mjs --relay channels --account C... --to G... --amount 50000000
node scripts/transfer.mjs --relay channels --token CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA ...   # USDC
node scripts/gen-vectors.mjs && node scripts/gen-account-vectors.mjs   # regenerate the test vectors

cd ../agent && pnpm install
node src/admin.mjs add --account C... --token <SAC> --recipient G... --max 0.5 --budget 2 --new-session-seed
node src/admin.mjs show --account C... --id 0
QUSTODY_FEE_PAYER_SECRET=S... node src/onchain-refusals.mjs budget|revoke --account C... --session-id N --session-seed <file> --to G... --amount 0.4
QUSTODY_ACCOUNT=C... QUSTODY_SESSION_ID=0 node src/mcp-smoke.mjs https://qustody-site.vercel.app/api/paid/pq-brief 0.1
```

To use the MCP server from an MCP client, register `node <path>/agent/src/mcp.mjs` with the three `QUSTODY_*` agent variables; the wallet prints that configuration when it creates the session.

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
- Stellar's Quantum Preparedness Plan: https://stellar.org/quantum-readiness
- RFC 9964, ML-DSA for JOSE and COSE (planned key export).

## License

Apache License 2.0. See [LICENSE](LICENSE).
