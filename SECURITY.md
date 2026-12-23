# Security

Qustody runs on Stellar **testnet** only. The contracts have not been audited; do not hold mainnet funds with them.

## What it is meant to guarantee

- The only authority over an account is its ML-DSA key. There is no admin, owner or recovery address, and no classical (Ed25519) key with power over the funds.
- Every signature is bound to the account address, under a context string per purpose (authorization, rotation, session), so it cannot be replayed on another account or for another purpose.
- A session key for an agent can only `transfer` its one token out of the account, to allowed recipients, within its cap per payment and its budget per window, until it expires or is revoked. It can never call the account itself.
- Whoever submits a transaction (relayer, facilitator) only pays the fee and has no power over the funds.

The reasoning, the reviews that ran, their findings and the known properties are in the README: [Security review](README.md#security-review) and [Not done](README.md#not-done).

## Known limits

- Session windows are fixed, not sliding: up to twice the budget can move across a window boundary.
- Rotating the main key does not revoke sessions; revoke them as well.
- `upgrade` accepts any uploaded Wasm the main key signs for; a wrong hash could leave the account unusable.
- The wallet keeps the seed in the browser, encrypted with the user's password.

## Reporting a vulnerability

Please report it privately through GitHub's **Report a vulnerability** button, on this repository's Security tab, rather than in a public issue. Include the contract or file, what an attacker can do and, if possible, a testnet transaction or a failing test.
