// Move tokens out of a Qustody account, authorized only by its ML-DSA key.
//
//   QUSTODY_FEE_PAYER_SECRET=S... node scripts/transfer.mjs \
//     --account C... --to G...|C... --amount <stroops> [--token C...] [--level 65|87]
//
// --token defaults to the native XLM Stellar Asset Contract. The fee payer is any classic
// account that pays the network fee; it signs the transaction envelope but has no power
// over the custody account, whose funds move only because __check_auth accepted the
// ML-DSA signature.
import { parseArgs } from 'node:util';
import {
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
// About five minutes of ledgers: long enough to submit, short enough to limit replay windows.
const AUTH_VALIDITY_LEDGERS = 60;

const { values: args } = parseArgs({
  options: {
    account: { type: 'string' },
    to: { type: 'string' },
    amount: { type: 'string' },
    token: { type: 'string' },
    level: { type: 'string', default: '65' },
  },
});
for (const name of ['account', 'to', 'amount']) {
  if (!args[name]) throw new Error(`missing --${name}`);
}
const secret = process.env.QUSTODY_FEE_PAYER_SECRET;
if (!secret) throw new Error('set QUSTODY_FEE_PAYER_SECRET to the secret of the account paying fees');

const feePayer = Keypair.fromSecret(secret);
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

const { resources } = enforcing.transactionData.build();
console.log(
  JSON.stringify(
    {
      hash: sent.hash,
      ledger: final.ledger,
      level: `ML-DSA-${key.level}`,
      instructions: resources.instructions,
      fee: prepared.fee,
      explorer: `https://stellar.expert/explorer/testnet/tx/${sent.hash}`,
    },
    null,
    2,
  ),
);

async function buildTx(ops) {
  const source = await server.getAccount(feePayer.publicKey());
  const builder = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: NETWORK });
  for (const op of ops) builder.addOperation(op);
  return builder.setTimeout(120).build();
}
