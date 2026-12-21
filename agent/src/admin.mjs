// Manage session keys of a Qustody account from the terminal. The main key signs; OpenZeppelin
// Channels pays the fee.
//
//   node src/admin.mjs add --account C... --token C... [--recipient G...]... \
//        --max 1 --budget 5 --window-ledgers 17280 --expires-in-ledgers 17280 [--new-session-seed]
//   node src/admin.mjs revoke --account C... --id 0
//   node src/admin.mjs show --account C... --id 0
//
// Amounts are in whole token units (7 decimals). The session seed lives in
// ~/.config/qustody/agent-session.seed (mode 0600) unless --session-seed says otherwise.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { Account, Address, BASE_FEE, Keypair, Networks, Operation, TransactionBuilder, nativeToScVal, rpc, scValToNative, xdr } from '@stellar/stellar-sdk';
import { authorizer, loadSeed, pqKeyScVal, publicKeyOf, seedPath } from './signer.mjs';

const RPC_URL = process.env.QUSTODY_RPC_URL ?? 'https://soroban-testnet.stellar.org';
const CHANNELS_URL = process.env.QUSTODY_CHANNELS_URL ?? 'https://channels.openzeppelin.com/testnet';
const NETWORK = Networks.TESTNET;
const server = new rpc.Server(RPC_URL);

const [command, ...rest] = process.argv.slice(2);
const { values: args } = parseArgs({
  args: rest,
  options: {
    account: { type: 'string' },
    id: { type: 'string' },
    token: { type: 'string' },
    recipient: { type: 'string', multiple: true, default: [] },
    max: { type: 'string' },
    budget: { type: 'string' },
    'window-ledgers': { type: 'string', default: '17280' },
    'expires-in-ledgers': { type: 'string', default: '17280' },
    'session-seed': { type: 'string', default: seedPath('agent-session.seed') },
    'new-session-seed': { type: 'boolean', default: false },
  },
});
if (!args.account) throw new Error('missing --account');

const units = (s) => BigInt(Math.round(Number(s) * 1e7));
const i128 = (n) => nativeToScVal(n, { type: 'i128' });

/** SessionScope as a struct: a map with its field names in sorted order. */
function scopeScVal({ token, recipients, max, budget, window, expires }) {
  const entry = (k, v) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(k), val: v });
  return xdr.ScVal.scvMap([
    entry('budget', i128(budget)),
    entry('expires', xdr.ScVal.scvU32(expires)),
    entry('max_per_payment', i128(max)),
    entry('recipients', xdr.ScVal.scvVec(recipients.map((r) => new Address(r).toScVal()))),
    entry('token', new Address(token).toScVal()),
    entry('window', xdr.ScVal.scvU32(window)),
  ]);
}

async function simulate(op) {
  const tx = new TransactionBuilder(new Account(Keypair.random().publicKey(), '0'), { fee: BASE_FEE, networkPassphrase: NETWORK })
    .addOperation(op)
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  return sim;
}

/** Call a function on the account, authorized by its main key, relayed by Channels. */
async function invokeAsAccount(fn, callArgs) {
  const op = (auth = []) => Operation.invokeContractFunction({ contract: args.account, function: fn, args: callArgs, auth });
  const recording = await simulate(op());
  const { sequence } = await server.getLatestLedger();
  const authorize = authorizer({ account: args.account, seed: loadSeed() });
  const auth = await Promise.all(recording.result.auth.map((e) => authorize(e, null, sequence + 60, NETWORK)));
  await simulate(op(auth)); // enforcing: runs __check_auth with the real signature
  const func = op().body.invokeHostFunctionOp.hostFunction.toXdr('base64');
  const key = readFileSync(seedPath('channels-testnet.key'), 'utf8').trim();
  const res = await fetch(CHANNELS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ params: { func, auth: auth.map((a) => a.toXdr('base64')) } }),
  });
  const body = await res.json();
  if (!body?.success) throw new Error(`Channels: ${JSON.stringify(body)}`);
  const final = await server.pollTransaction(body.data.hash, { attempts: 30 });
  if (final.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new Error(`transaction ended as ${final.status}`);
  return { hash: body.data.hash, value: final.returnValue ? scValToNative(final.returnValue) : null };
}

if (command === 'add') {
  const path = args['session-seed'];
  if (args['new-session-seed']) {
    if (existsSync(path)) throw new Error(`${path} exists; refusing to overwrite a key`);
    writeFileSync(path, randomBytes(32).toString('hex') + '\n', { mode: 0o600, flag: 'wx' });
  }
  const { sequence } = await server.getLatestLedger();
  const scope = {
    token: args.token,
    recipients: args.recipient,
    max: units(args.max),
    budget: units(args.budget),
    window: Number(args['window-ledgers']),
    expires: sequence + Number(args['expires-in-ledgers']),
  };
  const { hash, value } = await invokeAsAccount('add_session', [pqKeyScVal(publicKeyOf(loadSeed(path))), scopeScVal(scope)]);
  console.log(JSON.stringify({ id: value, hash, expires: scope.expires }, null, 2));
} else if (command === 'revoke') {
  const { hash } = await invokeAsAccount('revoke_session', [xdr.ScVal.scvU32(Number(args.id))]);
  console.log(JSON.stringify({ revoked: Number(args.id), hash }, null, 2));
} else if (command === 'show') {
  const sim = await simulate(Operation.invokeContractFunction({ contract: args.account, function: 'session', args: [xdr.ScVal.scvU32(Number(args.id))] }));
  const value = scValToNative(sim.result.retval);
  if (!value) console.log('no such session');
  else {
    const [session, spending] = value;
    const { key, ...scope } = session;
    console.log(JSON.stringify({ scope: { ...scope.scope }, spending }, (_, v) => (typeof v === 'bigint' ? v.toString() : v), 2));
  }
} else {
  throw new Error('command must be add, revoke or show');
}
