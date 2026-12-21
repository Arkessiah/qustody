// Move tokens out of a Qustody account, authorized only by its ML-DSA key.
//
//   node scripts/transfer.mjs --account C... --to G...|C... --amount <stroops> \
//     [--token C...] [--level 65|87] [--relay self|channels]
//
// --token defaults to the native XLM Stellar Asset Contract.
//
// Someone else submits the transaction and pays the network fee; they never hold any power
// over the custody account, whose funds move only because __check_auth accepted the ML-DSA
// signature. Two ways:
//   --relay self      a classic account you own: QUSTODY_FEE_PAYER_SECRET=S...
//   --relay channels  OpenZeppelin Channels (managed relayer): QUSTODY_CHANNELS_KEY_FILE,
//                     default ~/.config/qustody/channels-testnet.key. It receives the host
//                     function and the already-signed auth entries and uses them unchanged.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import {
  Account,
  Address,
  Asset,
  BASE_FEE,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  rpc,
} from '@stellar/stellar-sdk';
import { loadKey, signAccountAuth } from './lib/qustody.mjs';

const RPC_URL = process.env.QUSTODY_RPC_URL ?? 'https://soroban-testnet.stellar.org';
const NETWORK = Networks.TESTNET;
const CHANNELS_URL = process.env.QUSTODY_CHANNELS_URL ?? 'https://channels.openzeppelin.com/testnet';
// About five minutes of ledgers: long enough to submit, short enough to limit replay windows.
const AUTH_VALIDITY_LEDGERS = 60;

const { values: args } = parseArgs({
  options: {
    account: { type: 'string' },
    to: { type: 'string' },
    amount: { type: 'string' },
    token: { type: 'string' },
    level: { type: 'string', default: '65' },
    relay: { type: 'string', default: 'self' },
  },
});
for (const name of ['account', 'to', 'amount']) {
  if (!args[name]) throw new Error(`missing --${name}`);
}
if (!['self', 'channels'].includes(args.relay)) throw new Error('--relay must be self or channels');
const secret = process.env.QUSTODY_FEE_PAYER_SECRET;
if (args.relay === 'self' && !secret) throw new Error('set QUSTODY_FEE_PAYER_SECRET to the secret of the account paying fees');

// With Channels nobody here pays: simulations only need a well-formed source, which is
// never signed, so a throwaway keypair does.
const feePayer = secret ? Keypair.fromSecret(secret) : Keypair.random();
const token = args.token ?? Asset.native().contractId(NETWORK);
const key = loadKey(Number(args.level));
const server = new rpc.Server(RPC_URL);

const transferArgs = [
  new Address(args.account).toScVal(),
  new Address(args.to).toScVal(),
  nativeToScVal(BigInt(args.amount), { type: 'i128' }),
];
const callWith = (auth) =>
  Operation.invokeContractFunction({ contract: token, function: 'transfer', args: transferArgs, auth });

// 1. Recording simulation: the host reports which addresses must authorize what.
const unsigned = await buildTx([callWith([])]);
const recording = await server.simulateTransaction(unsigned);
if (rpc.Api.isSimulationError(recording)) throw new Error(`simulation failed: ${recording.error}`);

// 2. Sign the account's entry with ML-DSA.
const { sequence } = await server.getLatestLedger();
const auth = await signAccountAuth(recording.result.auth, {
  account: args.account,
  key,
  validUntilLedger: sequence + AUTH_VALIDITY_LEDGERS,
  networkPassphrase: NETWORK,
});

if (args.relay === 'channels') {
  const result = await submitViaChannels(callWith(auth), auth);
  const final = await server.pollTransaction(result.hash, { attempts: 30 });
  report(result.hash, final, null);
  process.exit(0);
}

// 3. Enforcing simulation with the signed entry. This one runs __check_auth, so the
//    resources it returns include the on-chain ML-DSA verification.
const withAuth = await buildTx([callWith(auth)]);
const enforcing = await server.simulateTransaction(withAuth);
if (rpc.Api.isSimulationError(enforcing)) throw new Error(`authorized simulation failed: ${enforcing.error}`);

const prepared = rpc.assembleTransaction(withAuth, enforcing).build();
prepared.sign(feePayer);

const sent = await server.sendTransaction(prepared);
if (sent.status !== 'PENDING') throw new Error(`send failed: ${sent.status} ${JSON.stringify(sent.errorResult ?? '')}`);
const final = await server.pollTransaction(sent.hash, { attempts: 30 });
if (final.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new Error(`transaction ${sent.hash} ended as ${final.status}`);

report(sent.hash, final, enforcing.transactionData.build().resources.instructions);

function report(hash, final, instructions) {
  if (final.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new Error(`transaction ${hash} ended as ${final.status}`);
  const out = {
    hash,
    ledger: final.ledger,
    level: `ML-DSA-${key.level}`,
    relay: args.relay,
    // What the network actually charged, not the maximum the transaction offered.
    feeCharged: String(final.resultXdr.feeCharged),
    explorer: `https://stellar.expert/explorer/testnet/tx/${hash}`,
  };
  if (instructions !== null) out.instructionsDeclared = instructions;
  console.log(JSON.stringify(out, null, 2));
}

async function submitViaChannels(op, signedAuth) {
  const apiKey = readFileSync(
    process.env.QUSTODY_CHANNELS_KEY_FILE ?? join(homedir(), '.config', 'qustody', 'channels-testnet.key'),
    'utf8',
  ).trim();
  const func = op.body.invokeHostFunctionOp.hostFunction.toXdr('base64');
  const res = await fetch(CHANNELS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ params: { func, auth: signedAuth.map((a) => a.toXdr('base64')) } }),
    signal: AbortSignal.timeout(60_000),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) {
    throw new Error(`Channels rejected the transaction (HTTP ${res.status}): ${JSON.stringify(body)}`);
  }
  return body.data;
}

async function buildTx(ops) {
  const source = secret ? await server.getAccount(feePayer.publicKey()) : new Account(feePayer.publicKey(), '0');
  const builder = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: NETWORK });
  for (const op of ops) builder.addOperation(op);
  return builder.setTimeout(120).build();
}
