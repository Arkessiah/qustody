// Create the custody account for the local ML-DSA key through the factory, with no
// classical signature anywhere: the factory authorizes its own deployment and
// OpenZeppelin Channels pays the fee.
//
//   node scripts/create-account.mjs --factory C... [--level 65|87]
//
// The address is derived from the key, so it is printed before deploying. If the account
// already exists it is reported as such, not as an error.
import { parseArgs } from 'node:util';
import { Account, Keypair, Networks, Operation, TransactionBuilder, BASE_FEE, rpc, scValToNative } from '@stellar/stellar-sdk';
import { loadKey, pqEnumScVal, submitViaChannels } from './lib/qustody.mjs';

const RPC_URL = process.env.QUSTODY_RPC_URL ?? 'https://soroban-testnet.stellar.org';
const CHANNELS_URL = process.env.QUSTODY_CHANNELS_URL ?? 'https://channels.openzeppelin.com/testnet';
const NETWORK = Networks.TESTNET;

const { values: args } = parseArgs({
  options: { factory: { type: 'string' }, level: { type: 'string', default: '65' } },
});
if (!args.factory) throw new Error('missing --factory');

const key = loadKey(Number(args.level));
const keyArg = pqEnumScVal(key.variant, key.publicKey);
const server = new rpc.Server(RPC_URL);
const call = (fn) => Operation.invokeContractFunction({ contract: args.factory, function: fn, args: [keyArg] });

// Read-only simulations need a well-formed source that is never signed.
async function simulate(op) {
  const tx = new TransactionBuilder(new Account(Keypair.random().publicKey(), '0'), { fee: BASE_FEE, networkPassphrase: NETWORK })
    .addOperation(op)
    .setTimeout(30)
    .build();
  return server.simulateTransaction(tx);
}

const predicted = await simulate(call('address_of'));
if (rpc.Api.isSimulationError(predicted)) throw new Error(`address_of failed: ${predicted.error}`);
const address = scValToNative(predicted.result.retval);
console.error(`account address for this key: ${address}`);

const dryRun = await simulate(call('deploy'));
if (rpc.Api.isSimulationError(dryRun)) {
  // The only expected failure: the account for this key already exists.
  console.log(JSON.stringify({ account: address, level: `ML-DSA-${key.level}`, status: 'already deployed' }, null, 2));
  process.exit(0);
}

const sent = await submitViaChannels(call('deploy'), [], CHANNELS_URL);
const final = await server.pollTransaction(sent.hash, { attempts: 30 });
if (final.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new Error(`transaction ${sent.hash} ended as ${final.status}`);
const deployed = scValToNative(final.returnValue);
if (deployed !== address) throw new Error(`factory returned ${deployed}, expected ${address}`);

console.log(
  JSON.stringify(
    {
      account: address,
      level: `ML-DSA-${key.level}`,
      hash: sent.hash,
      feeCharged: String(final.resultXdr.feeCharged),
      explorer: `https://stellar.expert/explorer/testnet/tx/${sent.hash}`,
    },
    null,
    2,
  ),
);
