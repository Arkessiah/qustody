# Qustody

[![ci](https://github.com/Arkessiah/qustody/actions/workflows/ci.yml/badge.svg)](https://github.com/Arkessiah/qustody/actions/workflows/ci.yml)

**POST-QUANTUM CUSTODY ACCOUNTS ON STELLAR, WITH LIMITED KEYS FOR AI AGENTS.**

Made by **[Arkessiah](https://github.com/Arkessiah)** for [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit) (December 2026).

**Status: working on Stellar testnet. Not audited; not for mainnet funds.** This README says exactly what is finished and what is not.

<p align="center"><img src="media/agent-key.gif" width="560" alt="In the wallet: the owner signs an AI agent's limits with the main key, the agent plugs in within those limits, then one signature revokes it and it disconnects."></p>
<p align="center"><sub>The real wallet on testnet: the owner signs an agent's limits with the main key, the agent plugs in, and one signature revokes it. Full demo: <a href="https://vimeo.com/1257469172">video (2:57)</a>.</sub></p>

## Links

| | |
|---|---|
| Website (English and Spanish) | https://qustody-site.vercel.app |
| Wallet, on testnet | https://qustody-site.vercel.app/app |
| Demo video (2:57) | https://vimeo.com/1257469172 |
| Code | this repository (contracts, wallet, agent, scripts) and [qustody-site](https://github.com/Arkessiah/qustody-site) (website, hosted wallet, relay, paid API, self-healing) |
| Paid APIs for agents (x402) | [`/api/paid/pq-brief`](https://qustody-site.vercel.app/api/paid/pq-brief) (0.05 USDC) and [`/api/paid/pq-report`](https://qustody-site.vercel.app/api/paid/pq-report) (1 USDC) |
| Quantum exposure check | https://qustody-site.vercel.app/en/exposure: since when any Stellar account's key has been public, mainnet or testnet |
| Live testnet status | [`/api/heal`](https://qustody-site.vercel.app/api/heal) |
| Factory on testnet | [`CCZ5AZSLQY2ZH47MWBAH3JLFRUFVPYJX5YPSQEEXLEBAIY5QCYJ3GMPI`](https://stellar.expert/explorer/testnet/contract/CCZ5AZSLQY2ZH47MWBAH3JLFRUFVPYJX5YPSQEEXLEBAIY5QCYJ3GMPI) |
| Demo account on testnet | [`CCQKIVIZ76U2GE55K5ESJ227VSRR5CFZIR4EGRXCBX22NDRWEXAF4YFR`](https://stellar.expert/explorer/testnet/contract/CCQKIVIZ76U2GE55K5ESJ227VSRR5CFZIR4EGRXCBX22NDRWEXAF4YFR) |

## Hackathon requirements

| Requirement | Where |
|---|---|
| Public repository with all the code | this repository and [qustody-site](https://github.com/Arkessiah/qustody-site), Apache-2.0 |
| What it does and who it is for | [What it does](#what-it-does), [Who it is for](#who-it-is-for), [How it would be used](#how-it-would-be-used-and-what-it-costs) |
| How to run: setup, environment variables (no secrets), one command | [How to run](#how-to-run): `./demo.sh` |
| Runs on Stellar, with contract IDs and transaction hashes | [Links](#links), [On testnet](#on-testnet), archived in [`evidence/testnet/`](evidence/testnet/index.json) |
| Honest about what is unfinished or simulated | [Not done](#not-done) and [Security review](#security-review); nothing is simulated: every figure comes from a testnet transaction |
| Demo video | [Links](#links) |

## What it does

Every Stellar `G…` address is an Ed25519 public key, so the key behind every classic account is already public. A quantum computer able to run Shor's algorithm could derive the private key from it and move the funds. Funds that sit for years are the most exposed, and moving them later means signing with the very key under attack.

Qustody is a Soroban smart account whose only authority is an **ML-DSA** key (FIPS 204, lattice-based), verified on-chain with the native host functions added in Protocol 30 (CAP-87). A web wallet creates these accounts, sends XLM and USDC from them, rotates their key, and shows every step of each signature with the real data it produced.

The account can also hand an **AI agent its own post-quantum key with limits the account enforces itself**: one asset, a cap per payment, a budget per period, optional recipients and an expiry. The agent pays APIs over **x402** through an **MCP server**, never sees the main key, and cannot change its own limits. The owner revokes it from the wallet in one signature.

## Who it is for

- **Custodians**: client assets held for years under keys that would outlive any migration window. A Qustody account has nothing classical to steal.
- **Issuers of tokenized assets**: treasury and reserve accounts behind bonds, funds or stablecoins, where a stolen key is a market event.
- **Teams running AI agents**: agents that buy data, compute or API calls need spending power without holding the treasury key. A session key gives them a budget the account enforces.
- **Long-term treasuries**: foundations, DAOs and companies that keep reserves untouched for long periods.

## How it would be used, and what it costs

**Three ways in, with what exists today:**
- **A custodian or issuer** keeps reserves in a Qustody account whose main key stays cold, and hands day-to-day spending to session keys with limits: one per operations team, desk or hot wallet. Any Stellar asset with a Stellar Asset Contract works: XLM, USDC, tokenized bonds or funds.
- **A platform that runs AI agents** gives each agent its own session key: a cap per payment, a budget per day, allowed recipients and an expiry, all enforced on-chain. The agent pays APIs over x402 through the MCP server in this repository, and the platform revokes it in one signature. No agent ever holds a treasury key.
- **A wallet** offers a "post-quantum vault" next to its classic accounts by using the factory and account contracts as they are. The address is known before deployment, so users can receive funds there first.

**What it costs on Stellar** (measured on testnet; mainnet fees should be of the same order, but that is not measured):
- creating an account: 3.23 XLM, almost all of it storage and 120 days of rent for the 1,952-byte key;
- a transfer signed with ML-DSA: 0.0018 XLM, using under 1% of a transaction's compute limit;
- an agent's x402 payment: 0.002 XLM in fees, paid by the facilitator.

**Why now:** Stellar made ML-DSA verification available to smart accounts in Protocol 30 and plans post-quantum signers for every account in 2027. Funds that must stay safe for years can move to a post-quantum account today, and agents that spend money need limits enforced by the account, not by the agent.

**Path to production:** an external audit of the two contracts; support for hardware keys once HSMs ship ML-DSA; a production relayer; then mainnet. The contracts and the agent side are open source (Apache-2.0).

## What Stellar provides, and what Qustody adds

Verifying ML-DSA signatures on-chain is Stellar's own work: it is the first stage of Stellar's public [Quantum Preparedness Plan](https://stellar.org/quantum-readiness), live on mainnet since Protocol 30, with post-quantum signers for every account planned for 2027. Qustody builds on it. What it adds is a custody account where ML-DSA is the only authority, a wallet that shows each signature as it happens, contracts that restore themselves after a testnet reset and, above all, **keys for AI agents** with limits enforced on-chain.

**How it compares.** OpenZeppelin's smart accounts for Stellar, which the Smart Account Kit uses, are a general framework: signatures are checked by separate verifier contracts and spending limits are policy contracts attached to rules, so a post-quantum verifier can be one signer next to passkeys and classical keys. Qustody is narrower on purpose. ML-DSA is built into the account's own `__check_auth` and is its only authority: no admin, no classical fallback, no verifier contract to trust. An agent's limits are part of that same check, the agent's own key is post-quantum too, and the agent side comes ready to use, with an MCP server that pays x402 APIs within those limits.

Other Stellar wallets already offer an ML-DSA signer next to passkeys (Latch, Manatee, Nido), and another project gives AI agents capped, revocable session keys under a passkey-approved treasury. What Qustody puts together is an account with no classical key at all, whose agents sign with post-quantum keys as well.

## Quantum exposure check

[qustody-site.vercel.app/en/exposure](https://qustody-site.vercel.app/en/exposure) takes any Stellar address, mainnet or testnet, and shows since when its Ed25519 public key has been on the ledger, which keys can sign for the account (with their weights and the weight a payment needs) and its balances. Try Circle's USDC issuer, one click on the page: on the ledger since 19 January 2021, its own key disabled, and four Ed25519 keys sign for it, any two of them enough for a payment.

- **The date** comes from the account's starting sequence number, which encodes the ledger it was created in (`sequence >> 32`), and from that ledger's close time in Stellar's public history archive. SDF's Horizon keeps only about a year of history, so it cannot date an older account; the archive goes back to the first ledger. Checked against Stellar Expert's creation time for this project's testnet account: same second.
- **Privacy:** the address goes from the browser to Horizon only. The site's `/api/ledger-time` receives a ledger number, never an address, and nothing is stored or put in the URL.
- **Facts only:** no risk score, no date for a quantum computer, no prices. It ends with a link to try a post-quantum account on testnet, and a note not to move mainnet funds to Qustody.

## How to run

```sh
./demo.sh        # then open http://localhost:5181
```

It builds the contracts, runs the 67 contract tests, makes sure Qustody's contracts are live on testnet (asking the site to restore them if testnet was reset), builds the wallet and serves it. If there is no OpenZeppelin Channels key yet (the relayer that pays testnet fees) it requests a free one from `https://channels.openzeppelin.com/testnet/gen` and stores it in `~/.config/qustody/channels-testnet.key` (mode 0600).

Requirements: Rust (rustup installs the pinned 1.100.1 and the `wasm32v1-none` target from `rust-toolchain.toml`), Stellar CLI 30.x (30.0.1 to reproduce the deployed Wasm byte for byte), Node 22.12 or later, pnpm.

**What runs where.** Nothing else needs starting to try the whole project:

| Piece | How to use it |
|---|---|
| Wallet | `./demo.sh` serves it at http://localhost:5181, or use the hosted one at https://qustody-site.vercel.app/app |
| Contracts | already on testnet; `./demo.sh` builds and tests them from source and checks the deployed ones are live |
| Paid APIs and relay | hosted on the website; the local wallet uses Channels directly |
| AI agent (MCP server) | `cd agent && pnpm install && pnpm demo` runs it with a published demo key ([above](#try-the-ai-agent-in-one-command)); or add `node agent/src/mcp.mjs` to any MCP client with the configuration the wallet prints when it creates an agent key (step 8 below) |
| Terminal scripts | [Command-line scripts](#command-line-scripts) |

| Environment variable | Default | Purpose |
|---|---|---|
| `QUSTODY_CHANNELS_KEY_FILE` | `~/.config/qustody/channels-testnet.key` | Channels API key, read by the wallet's dev/preview server only |
| `QUSTODY_SEED_FILE` | `~/.config/qustody/testnet-mldsa.seed` | ML-DSA seed used by the command-line scripts in `client/` |
| `QUSTODY_FEE_PAYER_SECRET` | none | Classic account that pays fees when a script runs with `--relay self` |
| `QUSTODY_ACCOUNT`, `QUSTODY_SESSION_ID`, `QUSTODY_SESSION_SEED_FILE` | none, none, `~/.config/qustody/agent-session.seed` | The agent's account, session id and session key, for the MCP server in `agent/` |
| `VITE_FACTORY_ID` | the factory above | Points a local wallet build at another factory |

This was checked as a judge would: a fresh clone from GitHub, no keys on the machine, `./demo.sh`, the wallet in Chromium and WebKit, and an account created on testnet from that clone.

### Try the AI agent in one command

```sh
cd agent && pnpm install && pnpm demo
```

No wallet, keys or test funds needed. It runs the MCP server with a session key of the demo account that is **published on purpose** ([`agent/demo/judge-agent.seed`](agent/demo/judge-agent.seed)): the account lets that key move at most 0.10 USDC per payment and 2 USDC a day, only to the paid API's account, for 60 days from 2026-12-24. Anyone holding it can do no more, which is the point. The demo:

1. reads the account and the agent's limits;
2. pays the live x402 API 0.05 USDC, signing with the agent's own ML-DSA key (a real testnet transaction, linked in the output);
3. is asked to pay 1 USDC and declines: over its cap;
4. acts as a rogue agent that skips that check and signs a 0.50 USDC payment anyway: the account contract refuses it in `__check_auth` with `Error(Contract, #6)` OutOfScope. This step only simulates, so nothing is sent.

If the day's 2 USDC has already been spent, step 2 is refused by the daily budget instead: that is the same limit at work.

### Use it from your own AI assistant

The same demo session works in any MCP client. From `agent/`, after `pnpm install`:

```sh
pnpm mcp:config
```

It prints a `claude mcp add …` command for Claude Code and the `mcpServers` JSON for Claude Desktop, Cursor or any other MCP client, with this checkout's absolute paths. Then ask the assistant in plain words, for example *"Check my Qustody account, then pay for https://qustody-site.vercel.app/api/paid/pq-brief"*: it calls `account_status`, pays 0.05 USDC with the agent's ML-DSA key and links the transaction. Asked to buy the 1 USDC report, it declines: the session's cap is 0.10 USDC per payment. Tested with Claude Code on 2026-12-25: [`cac1a117…`](https://stellar.expert/explorer/testnet/tx/cac1a117555e11836687fe3141dc111185d2b736c982fc34d8793b56957e0470) is the payment it made.

[`agent/skills/qustody-payments/SKILL.md`](agent/skills/qustody-payments/SKILL.md) is an Agent Skill for the assistant: what the two tools do, how to set `max_usdc`, and what each refusal means (`#4` revoked, `#5` expired, `#6` out of scope, `#7` over budget).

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
    H[Heal<br/>restores contracts after a reset]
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
  W -- "on load" --> H -- "fixed salt" --> F
```

- **`contracts/qustody-account`**: the custody account.
  - **Main key.** `__check_auth` verifies an ML-DSA-65 or ML-DSA-87 signature over the Soroban authorization payload followed by the account's own address, under the FIPS 204 context `qustody/auth/v2`. The payload commits to the network, a nonce, an expiry ledger and the exact invocation tree. There is no admin and no classical recovery key: `rotate_key` and `upgrade` need the account's own authorization, `rotate_key` also needs a signature from the new key (context `qustody/rotate/v1`), and `upgrade` accepts only a Wasm hash, never a CAP-85 executable reference.
  - **Session keys.** `add_session(key, scope)` and `revoke_session(id)` need the main key. A session signs the payload, the address and its id under `qustody/session/v1`, so it cannot pass for the main key, another session or another account. With a session signature the account refuses everything by default: every call in the signed tree must be a `transfer` of the session's token out of this account to an allowed recipient, within the cap per payment, and the total must fit the budget left in the current window. A session can never call the account itself or create contracts. `available(id)` tells what it can spend right now.
- **`contracts/qustody-factory`**: deploys accounts. The factory is the deployer and authorizes its own deployments, so no Ed25519 key signs anything for an account to exist. The salt is the SHA-256 of the key's XDR, so the address follows from the key: the wallet knows it before deploying and can receive funds there first.
- **`wallet/`**: Vite, React and TypeScript, in English and Spanish. The ML-DSA seed is encrypted with the user's password (PBKDF2-SHA256, 600,000 iterations, AES-256-GCM) and stays in that browser: coming back asks only for the password. The guided tour and the hover help are plain React components, with no extra dependency. The *Agents* tab creates and revokes session keys; the limits are shown in plain words and approved before the main key signs. An agent's key is shown once and never stored by the wallet.
- **`agent/`**: the agent side. `mcp.mjs` is an MCP server with `account_status` and `pay_api(url, max_usdc)`; it loads only the session key, pays x402 resources with the stock `@x402/stellar` client and a Qustody signer, and refuses locally to pay more than asked or than the session has left. `admin.mjs` manages sessions from a terminal.
- **Relay, paid API and heal** (in the site repository): the relay adds the Channels key server-side and only forwards deployments through the factory, XLM and USDC transfers, and an account's own calls (rotate, add or revoke a session) when the contract runs the Qustody account Wasm; if Channels cannot take a transaction, a fallback testnet account pays. The paid API is an x402 resource built on `@x402/core` and `@x402/stellar`. Heal is described in the next section.
- **`client/`**: Node scripts for the same flows from a terminal, and the generators of the test vectors.
- **`contracts/mldsa-probe`**: the day-0 check that Soroban verifies ML-DSA signatures made off-chain.

## Testnet resets: contracts that restore themselves

Testnet is reset a few times a year, which deletes every contract on it. Qustody brings its own back without anyone, judges included, having to do anything.

- **Same addresses after a reset.** A contract address depends only on who deploys it, a salt and the network. The factory is deployed by the site's relayer account with the fixed salt `sha256("qustody/factory/v3")`, so it always lands at `CCZ5…3GMPI`. Account addresses follow from the factory and the key, so every account can be redeployed at its old address too.
- **What it checks.** [`/api/heal`](https://qustody-site.vercel.app/api/heal) ([`lib/heal.ts`](https://github.com/Arkessiah/qustody-site/blob/main/lib/heal.ts)) reads the ledger: the deployer account, the XLM contract, the account and factory Wasm, the factory instance (it must run our factory code with our account code inside), the paid API's account and the USDC contract.
- **What it does.** `GET` returns that state. `POST` does the next missing step: funding accounts through friendbot, uploading the two Wasm (embedded in the site and checked against their SHA-256 before upload), deploying the factory with its constructor, or creating a Stellar Asset Contract. It acts only on a successful RPC answer, never on an RPC error; it takes no input; two callers at once are harmless.
- **Who triggers it.** The hosted wallet on load, which shows a notice with each step while it restores; a daily Vercel cron ([`/api/heal/cron`](https://github.com/Arkessiah/qustody-site/blob/main/app/api/heal/cron/route.ts)); and `./demo.sh` before it builds. The website shows the live state under its proof table.
- **How it was tested.** By pointing it at a fresh deployer and a new salt, so the factory did not exist: it funded the deployer, deployed the factory at the predicted address ([`c578fb49…`](https://stellar.expert/explorer/testnet/tx/c578fb49bc53f49e52d93f648060a4605eb0e5d512b8b88ce3f9723afed91e27)), handled two concurrent calls, did nothing on the next call, and an account created through that factory sent a transfer ([`96a8a6a5…`](https://stellar.expert/explorer/testnet/tx/96a8a6a5803c8f3ac7b723073ff0d5d3d9afed38ddf780f0cb02fb3b59bb362b)). The wallet's notice was checked in a browser against the same setup. The production factory itself was deployed by the same code ([`790aebbb…`](https://stellar.expert/explorer/testnet/tx/790aebbb80350a46f49ee3541d04cfc3ad364d7ac02c4166d6871b3f66ada2d2)). A real reset cannot be triggered, so it has not been tested against one.
- **What it cannot restore.** Balances and agent keys: they belong to each account's owner, who reactivates the account at the same address and sets them up again. The paid API account's USDC trustline, which needs that account's own key. USDC itself, which depends on Circle recreating its issuer. OpenZeppelin Channels and the x402 facilitator, which are external services. The transactions this README links to are archived in [`evidence/testnet/`](evidence/testnet/index.json).

## On testnet

Copies of every transaction linked below, as Horizon returned them (signed envelope and result), are kept in [`evidence/testnet/`](evidence/testnet/index.json), so they stay checkable after a reset.

The current factory and demo account are the ones in [Links](#links): the factory was deployed on 2026-12-23 ([`790aebbb…`](https://stellar.expert/explorer/testnet/tx/790aebbb80350a46f49ee3541d04cfc3ad364d7ac02c4166d6871b3f66ada2d2)) and the demo account through it ([`405fb4dd…`](https://stellar.expert/explorer/testnet/tx/405fb4ddf02b06b9bf3d9f71a8ee2000259eddc892baaded7fe09278b78f3065)). The measurements below were made on 2026-12-21 and 22 with the same account Wasm (`835bd5bde4b3b8d2fc1aa5f8a611d100a09b2cfc0c119e40caaf0e8e8e6a94fd`) through the previous factory, which had a random salt:

| What | Where |
|---|---|
| Factory used for these measurements | [`CDKDIO5YNHAPAFE5JOJLEDZ26GYZLC2QXPBLD6YH3ZBCZSNXDVUZR5R5`](https://stellar.expert/explorer/testnet/contract/CDKDIO5YNHAPAFE5JOJLEDZ26GYZLC2QXPBLD6YH3ZBCZSNXDVUZR5R5) |
| Demo account (ML-DSA-65), created through it | [`CCXSIC46HCGTOVFHTBZUJ6S76GDPRKAN6ZBFXU3QRLB3VH5UEXD6XVVG`](https://stellar.expert/explorer/testnet/contract/CCXSIC46HCGTOVFHTBZUJ6S76GDPRKAN6ZBFXU3QRLB3VH5UEXD6XVVG) |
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

## Tests and CI

- **Contracts: 67 tests** (`cargo test`): the ML-DSA probe against vectors at all three levels; the account's main-key path, rotation, upgrade guard and every session-scope rule (caps, budgets and windows, recipients, expiry, revocation, refusing any call to the account itself, replay across sessions and accounts); the factory's address derivation and deployment.
- **Wallet: 21 tests** (`pnpm test` in `wallet/`): amounts, the encrypted vault, the authorization and rotation messages checked against the contract's own signature vectors, and the agent scope encoding checked against the `SessionScope` struct read from the contract's source.
- **Agent: 7 tests** (`pnpm test` in `agent/`): the signer's main-key and session messages against the same vectors (so the wallet, the agent and the scripts provably sign the bytes `__check_auth` verifies), the session id encoding, and the shape of the signature value the contract decodes.
- **Website: 25 tests** (`pnpm test` in [qustody-site](https://github.com/Arkessiah/qustody-site)): the address derivation the self-healing relies on, the relay policy, secret handling, and the exposure check (address parsing, creation ledger, and reading a ledger's close time from a real history archive file).
- **CI** on every push ([workflow](.github/workflows/ci.yml)): `cargo fmt --check`, the contract build, a byte-for-byte check of the built Wasm against what runs on testnet, the 67 tests and `cargo clippy -D warnings`; the wallet's tests and build; the agent's tests; and a check that the agent and client modules install from their lockfiles and parse. Actions are pinned by commit and the workflow only reads the repository. The website has its own CI ([qustody-site](https://github.com/Arkessiah/qustody-site)).
- **End to end on testnet**: the walkthrough above in Chromium and WebKit, the MCP agent paying the live API, the on-ledger refusals and the self-healing path, each with the transactions linked in this README.
- **Reproducible build**: with the pinned Rust ([`rust-toolchain.toml`](rust-toolchain.toml), 1.100.1) and Stellar CLI 30.0.1, `stellar contract build` produces the account Wasm `835bd5bd…94fd` and the factory Wasm `b73f70ba…19b1` that run on testnet, so the code here is the code that runs. CI checks it against [`contracts/wasm.sha256`](contracts/wasm.sha256) on every push.

## Security review

Two independent reviews of the contracts ran during the hackathon, on 2026-12-21, and a third pass on the whole repository on 2026-12-23. How to report a vulnerability: [SECURITY.md](SECURITY.md).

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

**Whole repository** (2026-12-23). The MCP server now requires HTTPS and a positive, finite `max_usdc` before it pays; formatting and lint are enforced in CI.

The session-key tests build the invocation trees by hand and call `__check_auth` directly; the full path with a real ML-DSA signature over a host-computed payload is covered by the testnet runs above, since there is no ML-DSA signer in the Rust test environment.

Open: a single main-key signature can upgrade the account to any uploaded Wasm, and the contract does not check what that code does, so a wrong hash could leave the account unusable. Neither the wallet nor the scripts offer an upgrade. With one main key, a delay or a spending limit on that key could be removed by whoever holds it, so the protection offered is to keep the main key cold and give everyday and agent spending to session keys with limits.

Server side: the relay forwards only Qustody's own calls and has a per-IP rate limit; secrets (the Channels key and the relayer account) live only in the server's environment; the paid API and the heal endpoint take no secrets from the caller.

Superseded versions remain on testnet but the clients no longer sign for them: v1 (Wasm `b7e9e550…a976`, factory `CBRHYWZG…K673`) and v2 (Wasm `d0cdec38…e781`, factory `CCOEE62U…UX2J`).

## Not done

- No audit. Testnet only.
- One main key per account; no co-signers.
- The wallet keeps the seed in the browser, encrypted with a password. No hardware key support yet.
- Fees are paid by a relayer (or an x402 facilitator), so creating an account depends on a relayer's testnet quota.
- Session windows are fixed, not sliding (see above).
- After a testnet reset, balances, agent keys and USDC are not restored (see [Testnet resets](#testnet-resets-contracts-that-restore-themselves)).
- Exporting the key in a standard format (RFC 9964, JOSE/COSE) is planned, not built.

### Next: agents that delegate to sub-agents (designed, not built)

An agent that runs other agents should be able to hand each one a narrower key of its own, without going back to the owner. The design: a `delegate_session` call that a session key may make on its own account, the one exception to "a session can never call the account", and only to narrow. The contract would check that the child's scope fits inside the parent's: same token, recipients a subset, a cap and expiry no higher, a budget no larger than what the parent has left. The child would store its parent, so its spending also counts against the parent's budget, and `__check_auth` would walk the chain, so revoking a parent cuts off every key below it in one signature. A small fixed depth would bound the cost. Every key in the chain stays ML-DSA. It changes the account contract, so it is left for after the hackathon rather than rushed into the deployed code.

## Command-line scripts

```sh
cd client && pnpm install
node scripts/keygen.mjs --new                       # ML-DSA seed in ~/.config/qustody/ (mode 0600)
node scripts/create-account.mjs --factory CCZ5AZSLQY2ZH47MWBAH3JLFRUFVPYJX5YPSQEEXLEBAIY5QCYJ3GMPI
node scripts/transfer.mjs --relay channels --account C... --to G... --amount 50000000
node scripts/transfer.mjs --relay channels --token CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA ...   # USDC
node scripts/gen-vectors.mjs && node scripts/gen-account-vectors.mjs   # regenerate the test vectors

cd ../agent && pnpm install
node src/admin.mjs add --account C... --token <SAC> --recipient G... --max 0.5 --budget 2 --new-session-seed
node src/admin.mjs show --account C... --id 0
QUSTODY_FEE_PAYER_SECRET=S... node src/onchain-refusals.mjs budget|revoke --account C... --session-id N --session-seed <file> --to G... --amount 0.4
QUSTODY_ACCOUNT=C... QUSTODY_SESSION_ID=0 node src/mcp-smoke.mjs https://qustody-site.vercel.app/api/paid/pq-brief 0.1
```

To use the MCP server from an MCP client, register `node <path>/agent/src/mcp.mjs` with the three `QUSTODY_*` agent variables; the wallet prints that configuration when it creates the session, and `pnpm mcp:config` prints it for the demo session.

The test vectors in `contracts/*/test-vectors/` come from fixed public seeds. They are test-only keys: anyone can rebuild the secret key, so never use them for real funds.

## Day 0: does Soroban verify ML-DSA signatures made off-chain?

Yes. `contracts/mldsa-probe` forwards to `ml_dsa_44_verify`, `ml_dsa_65_verify` and `ml_dsa_87_verify`. Signatures are produced off-chain with [`@noble/post-quantum`](https://github.com/paulmillr/noble-post-quantum) 0.8.0 (pure ML-DSA, FIPS 204) and checked on-chain: contract [`CCWWRXWH…Z7MK`](https://stellar.expert/explorer/testnet/contract/CCWWRXWHWJU7SP44QKV3FI5NHR2NV7DNIDDZUHN2J6EGN4FTFHNTZ7MK). Measured on 2026-12-20; the network limit is 400M instructions per transaction.

| Level | Public key / signature | Instructions | Fee proposed | Transaction |
|---|---|---|---|---|
| ML-DSA-44 | 1312 B / 2420 B | 2,066,267 | 15,329 stroops | [`c14232fe…`](https://stellar.expert/explorer/testnet/tx/c14232fe62352367e22bc29e2b303d8f1462f596136061e96459b1fa2d874715) |
| ML-DSA-65 | 1952 B / 3309 B | 3,124,042 | 19,319 stroops | [`6a3dec7e…`](https://stellar.expert/explorer/testnet/tx/6a3dec7e4e5996be46340c8adae12b5557c6a49dab26619e1b4322fb0fa1adde) |
| ML-DSA-87 | 2592 B / 4627 B | 4,850,431 | 24,526 stroops | [`5b72b7a2…`](https://stellar.expert/explorer/testnet/tx/5b72b7a25fe1b6259630bb6de19f1c4d05b35bad20887bcd9d1f7bd71bbe3bf4) |

## How it was built

Everything here was built during the hackathon, from 2026-12-20 to the deadline; the commit history of both repositories shows each step.

- **Day 0 (20 Dec):** checked that Soroban verifies ML-DSA signatures made off-chain, at all three levels, and measured the cost.
- **21 Dec:** the custody account, the factory, the wallet, rotation, USDC, then session keys for agents, the MCP server and the paid x402 API; two security reviews, with their fixes; the first version of the website.
- **22 Dec:** the website in English and Spanish, wallet polish (guided tour, progress bar, full address with copy), and the demo video.
- **23 Dec:** contracts that restore themselves after a testnet reset, a clean-clone test, a review of the whole repository, CI hardening and the archived evidence.
- **24–25 Dec:** the repositories made public and the submission; a higher daily budget for the demo agent; `pnpm mcp:config` and an Agent Skill so any MCP assistant can pay with the demo session; the quantum exposure check; and the comparison with related work.

**The parts:** Soroban contracts in Rust (`contracts/`); the wallet in React and TypeScript (`wallet/`); the agent side, an MCP server that pays over x402 (`agent/`); terminal scripts (`client/`); and the website on Next.js and Vercel, which hosts the wallet, the relay, the paid API and the self-healing endpoint ([qustody-site](https://github.com/Arkessiah/qustody-site)).

**The demo video** was made in code as well. The scenes are HTML and GSAP animations rendered to video with HyperFrames, around screen recordings of the real wallet on testnet captured with Playwright. The soundtrack was composed as a MIDI score written in code (key, tempo, chords and arrangement per section, aligned to the scenes) and rendered with FluidSynth and a free SoundFont; no generative music model was used. The narration is synthesized speech (Kokoro text-to-speech), and every on-screen element and caption is timed to the word it illustrates. The final mix is normalized to −14 LUFS and the cut was checked frame by frame for jumps.

## Standards

- FIPS 204, ML-DSA (NIST).
- CAP-87, ML-DSA verification host functions (Stellar Protocol 30).
- Stellar's Quantum Preparedness Plan: https://stellar.org/quantum-readiness
- RFC 9964, ML-DSA for JOSE and COSE (planned key export).

## About the author

**Antonio Maroto ([Arkessiah](https://github.com/Arkessiah))**, CTO of [Avocate](https://avocate.io). Qustody is his original idea, conceived and built for Stellar Hacks: Full Orbit.

## License

Apache License 2.0. See [LICENSE](LICENSE).
