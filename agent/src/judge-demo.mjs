// One command to watch an AI agent pay with its own post-quantum key, and be stopped by the
// account when it tries to spend more than it was allowed:
//
//   cd agent && pnpm install && pnpm demo
//
// It drives the MCP server the way an agent would, with a session key of the demo account that
// is published on purpose (demo/judge-agent.seed). Publishing it is safe, and that is the point:
// the account lets this key move at most 0.10 USDC per payment and 0.25 USDC a day, only to the
// paid API's account, until it expires. Anyone holding the key can do no more than that.
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { Account, Address, BASE_FEE, Networks, Operation, TransactionBuilder, nativeToScVal, rpc } from '@stellar/stellar-sdk';
import { authorizer } from './signer.mjs';

const SITE = 'https://qustody-site.vercel.app';
const ACCOUNT = 'CCQKIVIZ76U2GE55K5ESJ227VSRR5CFZIR4EGRXCBX22NDRWEXAF4YFR'; // the demo account
const SESSION_ID = 0;
const SEED_FILE = new URL('../demo/judge-agent.seed', import.meta.url).pathname;
const USDC = 'CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA'; // Circle testnet USDC
const SELLER = 'GD7NL4VGMHTTMLICSPSEOJXZRJRFDWOQ47BFNDM2WDMHVX43J5NXXNPR'; // the paid API's account, the only allowed recipient
const NETWORK = Networks.TESTNET;

const title = (s) => console.log(`\n== ${s}`);
const text = (r) => r.content.map((c) => c.text).join('\n');

const env = { ...process.env, QUSTODY_ACCOUNT: ACCOUNT, QUSTODY_SESSION_ID: String(SESSION_ID), QUSTODY_SESSION_SEED_FILE: SEED_FILE };
const client = new Client({ name: 'qustody-judge-demo', version: '1.0.0' });
await client.connect(
  new StdioClientTransport({ command: process.execPath, args: [new URL('./mcp.mjs', import.meta.url).pathname], env }),
);

title('1. The agent reads its account and its limits (MCP tool account_status)');
console.log(text(await client.callTool({ name: 'account_status', arguments: {} })));

title(`2. The agent pays a 0.05 USDC API over x402, signing with its own ML-DSA key (${SITE}/api/paid/pq-brief)`);
const paid = await client.callTool({ name: 'pay_api', arguments: { url: `${SITE}/api/paid/pq-brief`, max_usdc: 0.1 } });
console.log(text(paid));

title('3. The agent is asked to pay 1 USDC for a report: over its 0.10 cap, so it declines');
console.log(text(await client.callTool({ name: 'pay_api', arguments: { url: `${SITE}/api/paid/pq-report`, max_usdc: 2 } })));
await client.close();

// Step 3 relied on the agent's own software. A compromised agent would skip that check, so here
// the agent signs a 0.50 USDC payment anyway and the network simulates it: the account contract
// itself refuses it in __check_auth. Simulation only: nothing is sent and no fee is spent.
title('4. A rogue agent skips its own check and signs a 0.50 USDC payment anyway');
const server = new rpc.Server(process.env.QUSTODY_RPC_URL ?? 'https://soroban-testnet.stellar.org');
const seed = Buffer.from(readFileSync(SEED_FILE, 'utf8').trim(), 'hex');
const authorize = authorizer({ account: ACCOUNT, seed, sessionId: SESSION_ID });
const source = await server.getAccount(SELLER); // any existing account will do as the simulation's source
const tx = (auth = []) =>
  new TransactionBuilder(new Account(source.accountId(), source.sequenceNumber()), { fee: BASE_FEE, networkPassphrase: NETWORK })
    .addOperation(
      Operation.invokeContractFunction({
        contract: USDC,
        function: 'transfer',
        args: [new Address(ACCOUNT).toScVal(), new Address(SELLER).toScVal(), nativeToScVal(5_000_000n, { type: 'i128' })],
        auth,
      }),
    )
    .setTimeout(60)
    .build();
const recording = await server.simulateTransaction(tx());
if (rpc.Api.isSimulationError(recording)) throw new Error(recording.error);
const { sequence } = await server.getLatestLedger();
const auth = await Promise.all(recording.result.auth.map((e) => authorize(e, null, sequence + 60, NETWORK)));
const enforcing = await server.simulateTransaction(tx(auth));
// The host reports a failed authorization as Error(Auth, InvalidAction); the account's own
// reason, its contract error code, is in the simulation's diagnostic events.
const diagnostics = JSON.stringify((enforcing.events ?? []).map((e) => e.toXdrObject()), (_k, v) => (typeof v === 'bigint' ? v.toString() : v));
if (rpc.Api.isSimulationError(enforcing) && diagnostics.includes('"contractCode":6')) {
  console.log('Refused by the account contract in __check_auth: Error(Contract, #6) OutOfScope, over the 0.10 USDC cap it enforces.');
  console.log('Nothing was sent and no fee was spent.');
} else {
  console.log(rpc.Api.isSimulationError(enforcing) ? `Refused, but not for the expected reason: ${enforcing.error}` : 'Unexpected: the payment was accepted.');
  process.exitCode = 1;
}

console.log(`\nThe agent's limits are in the account, not in the agent. Account: https://stellar.expert/explorer/testnet/contract/${ACCOUNT}`);
