---
name: qustody-payments
description: Pay x402-protected HTTP APIs in USDC on Stellar testnet from a Qustody post-quantum custody account, through a limited session key and the qustody MCP server. Use when an agent with the qustody MCP server connected must fetch a paid resource, check what it is allowed to spend, or explain why a payment was refused.
---

# Paying APIs from a Qustody account

The `qustody` MCP server gives you a **session key** of a Qustody account on Stellar testnet. The key is ML-DSA-65 (post-quantum). The account contract checks every payment you sign against the limits the owner set for this session, so you cannot move more than allowed even by mistake.

## Tools

- `account_status`: the account's balances and this session's limits: token, allowed recipients, cap per payment (`maxPerPayment`), budget per window (`budgetPerWindow`), what is left (`remaining`), window length and expiry. Call it before paying.
- `pay_api(url, max_usdc)`: fetches `url`; if the server answers HTTP 402 with an x402 offer in USDC on `stellar:testnet`, pays it from the account and returns the response, the amount paid and the transaction hash with an explorer link. It refuses to pay more than `max_usdc`.

## How to pay

1. Call `account_status`.
2. Set `max_usdc` to what the user agreed to pay, never above `maxPerPayment` or `remaining`.
3. Call `pay_api` and report the amount paid and the explorer link it returns.

## When a payment is refused

- **Locally, before signing** ("this request may pay at most …"): the price is above the lowest of `max_usdc`, the session's cap per payment and what is left of its budget. Tell the user the price. Retry with a higher `max_usdc` only if they approve it and it still fits `maxPerPayment` and `remaining`; above the cap, no `max_usdc` will help.
- **By the account contract** (`Error(Contract, #N)`): the payment is outside the session's scope.
  - `#4`: no such session: it was revoked (or never existed).
  - `#5`: the session expired.
  - `#6`: out of scope: wrong token, a recipient that is not allowed, or above the cap per payment.
  - `#7`: over the budget for the current window; it resets when the window ends.

  These limits are on-chain. Explain the refusal to the user; there is no way around it from the agent side.

## Setup

From the `agent/` folder of the repository: `pnpm install`, then `pnpm mcp:config` prints the command for Claude Code and the JSON for any other MCP client, with this checkout's absolute paths and the demo session (a key published on purpose, limited to 0.10 USDC per payment and 2 USDC a day, paying only the demo API's account).

Paid resources on the demo site:

- `https://qustody-site.vercel.app/api/paid/pq-brief`: 0.05 USDC.
- `https://qustody-site.vercel.app/api/paid/pq-report`: 1 USDC, above the demo session's cap, so it is refused.
