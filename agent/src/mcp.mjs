#!/usr/bin/env node
// MCP server that lets an AI agent spend from a Qustody account through a session key.
//
// The server only ever loads the session seed. The account's main key stays with its owner,
// and the account contract itself enforces the session's scope (token, recipients, cap per
// payment, budget per window, expiry): whatever this process or the agent does, it cannot
// move more than the owner allowed, or touch the account's key or code.
//
// Configuration (environment):
//   QUSTODY_ACCOUNT            the custody account, C...
//   QUSTODY_SESSION_ID         the session id the owner created
//   QUSTODY_SESSION_SEED_FILE  default ~/.config/qustody/agent-session.seed
//   QUSTODY_RPC_URL            default Stellar testnet RPC
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { Account, Address, Asset, BASE_FEE, Keypair, Networks, Operation, TransactionBuilder, rpc, scValToNative, xdr } from '@stellar/stellar-sdk';
import { x402Client } from '@x402/core/client';
import { wrapFetchWithPayment } from '@x402/fetch';
import { ExactStellarScheme } from '@x402/stellar/exact/client';
import { loadSeed, qustodySigner, seedPath } from './signer.mjs';

const NETWORK_ID = 'stellar:testnet';
const USDC = 'CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA';
const XLM = Asset.native().contractId(Networks.TESTNET);
const LEDGER_SECONDS = 5;

const account = process.env.QUSTODY_ACCOUNT;
const sessionId = Number(process.env.QUSTODY_SESSION_ID ?? NaN);
if (!account || !Number.isInteger(sessionId)) {
  throw new Error('set QUSTODY_ACCOUNT and QUSTODY_SESSION_ID');
}
const seed = loadSeed(process.env.QUSTODY_SESSION_SEED_FILE ?? seedPath('agent-session.seed'));
const server = new rpc.Server(process.env.QUSTODY_RPC_URL ?? 'https://soroban-testnet.stellar.org');

async function read(contract, fn, args = []) {
  const tx = new TransactionBuilder(new Account(Keypair.random().publicKey(), '0'), {
    fee: BASE_FEE,
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(Operation.invokeContractFunction({ contract, function: fn, args }))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  return scValToNative(sim.result.retval);
}

const toUnits = (usdc) => BigInt(Math.round(Number(usdc) * 1e7));
const fromUnits = (n) => (Number(n) / 1e7).toFixed(7).replace(/\.?0+$/, '');

/** The session's scope and what is left to spend right now, as the contract sees it. */
async function sessionStatus() {
  const value = await read(account, 'session', [xdr.ScVal.scvU32(sessionId)]);
  if (!value) return { active: false, reason: 'the owner revoked this session or it never existed' };
  const [{ scope }, spending] = value;
  const { sequence } = await server.getLatestLedger();
  const windowOver = sequence >= spending.window_start + scope.window;
  const spent = windowOver ? 0n : BigInt(spending.spent);
  return {
    active: sequence <= scope.expires,
    token: scope.token === USDC ? 'USDC' : scope.token,
    recipients: scope.recipients.length ? scope.recipients : 'any',
    maxPerPayment: fromUnits(scope.max_per_payment),
    budgetPerWindow: fromUnits(scope.budget),
    spentThisWindow: fromUnits(spent),
    remaining: fromUnits(BigInt(scope.budget) - spent),
    windowHours: (scope.window * LEDGER_SECONDS) / 3600,
    expiresInHours: Math.max(0, ((scope.expires - sequence) * LEDGER_SECONDS) / 3600).toFixed(1),
  };
}

const tools = [
  {
    name: 'account_status',
    description:
      'Balances of the post-quantum custody account and the limits of this agent session (cap per payment, budget left in the current window, expiry). Call it before paying.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'pay_api',
    description:
      'Fetch a URL that may require an x402 payment in USDC on Stellar testnet, paying from the custody account with this session key. Refuses to pay more than max_usdc. The account contract also refuses anything outside the session limits.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'HTTPS URL of the paid resource' },
        max_usdc: { type: 'number', description: 'Most you accept to pay for this request, in USDC' },
      },
      required: ['url', 'max_usdc'],
      additionalProperties: false,
    },
  },
];

async function accountStatus() {
  const id = new Address(account).toScVal();
  const [xlm, usdc, session] = await Promise.all([read(XLM, 'balance', [id]), read(USDC, 'balance', [id]), sessionStatus()]);
  return { account, balances: { XLM: fromUnits(xlm), USDC: fromUnits(usdc) }, session };
}

async function payApi({ url, max_usdc }) {
  // HTTPS only, except a local server while developing.
  const target = new URL(url);
  const local = target.hostname === 'localhost' || target.hostname === '127.0.0.1';
  if (target.protocol !== 'https:' && !(local && target.protocol === 'http:')) throw new Error('url must be https');
  // The model fills this in: reject NaN, Infinity and non-positive amounts before they reach BigInt.
  if (typeof max_usdc !== 'number' || !Number.isFinite(max_usdc) || max_usdc <= 0) throw new Error('max_usdc must be a positive number');
  const status = await sessionStatus();
  if (!status.active) throw new Error(`session not usable: ${status.reason ?? 'expired'}`);
  const cap = [toUnits(max_usdc), toUnits(status.maxPerPayment), toUnits(status.remaining)].reduce((a, b) => (a < b ? a : b));

  let paid = null;
  // The selector is the local guard; on-chain, the session scope is the real one.
  const client = new x402Client((_version, options) => {
    const ok = options.find((o) => o.network === NETWORK_ID && o.asset === USDC && BigInt(o.amount) <= cap);
    if (!ok) {
      const asked = options.map((o) => `${fromUnits(o.amount)} of ${o.asset === USDC ? 'USDC' : o.asset} on ${o.network}`).join(', ');
      throw new Error(`refused: the resource asks ${asked}; this request may pay at most ${fromUnits(cap)} USDC`);
    }
    paid = fromUnits(ok.amount);
    return ok;
  }).setSpendControls(false);
  client.register(NETWORK_ID, new ExactStellarScheme(qustodySigner({ account, seed, sessionId })));
  const res = await wrapFetchWithPayment(fetch, client)(url);
  const text = await res.text();
  const receipt = res.headers.get('payment-response') ?? res.headers.get('x-payment-response');
  let tx = null;
  if (receipt) {
    try {
      tx = JSON.parse(Buffer.from(receipt, 'base64').toString()).transaction ?? null;
    } catch {
      // The receipt format is the server's business; the body is what the agent needs.
    }
  }
  return {
    status: res.status,
    paidUsdc: paid,
    transaction: tx,
    explorer: tx ? `https://stellar.expert/explorer/testnet/tx/${tx}` : null,
    body: text.length > 4000 ? `${text.slice(0, 4000)}…` : text,
  };
}

const mcp = new Server({ name: 'qustody', version: '0.1.0' }, { capabilities: { tools: {} } });
mcp.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));
mcp.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
  try {
    const result =
      params.name === 'account_status' ? await accountStatus() : params.name === 'pay_api' ? await payApi(params.arguments ?? {}) : null;
    if (result === null) throw new Error(`unknown tool ${params.name}`);
    return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
  } catch (e) {
    return { isError: true, content: [{ type: 'text', text: e instanceof Error ? e.message : String(e) }] };
  }
});
await mcp.connect(new StdioServerTransport());
