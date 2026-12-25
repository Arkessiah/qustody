// Put session-policy refusals on the ledger, with a hash anyone can check.
//
// A refusal caught in simulation never becomes a transaction. To get one on-chain, the
// payment must be valid when it is prepared and become invalid before it is submitted;
// then the failure the ledger records is the account's policy, not a bad footprint.
//
//   budget:  prepare two payments that each fit the session budget, submit both; the second
//            no longer fits and fails in __check_auth (OverBudget).
//   revoke:  prepare a valid payment, revoke the session with the main key, submit it; it
//            fails in __check_auth (NoSession).
//
//   QUSTODY_FEE_PAYER_SECRET=S... node src/onchain-refusals.mjs budget|revoke \
//     --account C... --session-id 3 --session-seed ~/.config/qustody/refusals-session.seed \
//     --to G... --amount 0.4
//
// The fee payer submits directly: a relayer would re-simulate and, rightly, refuse to send.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Account, Address, BASE_FEE, Keypair, Networks, Operation, TransactionBuilder, nativeToScVal, rpc, xdr } from '@stellar/stellar-sdk';
import { authorizer, loadSeed } from './signer.mjs';

const USDC = 'CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA';
const NETWORK = Networks.TESTNET;
const server = new rpc.Server(process.env.QUSTODY_RPC_URL ?? 'https://soroban-testnet.stellar.org');

const [mode, ...rest] = process.argv.slice(2);
const { values: args } = parseArgs({
  args: rest,
  options: {
    account: { type: 'string' },
    'session-id': { type: 'string' },
    'session-seed': { type: 'string' },
    to: { type: 'string' },
    amount: { type: 'string', default: '0.4' },
  },
});
const payer = Keypair.fromSecret(process.env.QUSTODY_FEE_PAYER_SECRET ?? '');
const sessionId = Number(args['session-id']);
const authorize = authorizer({ account: args.account, seed: loadSeed(args['session-seed']), sessionId });

/** A fully prepared, signed payment from the session: simulated in enforcing mode, not sent. */
async function prepare(source, amount) {
  const call = (auth = []) =>
    Operation.invokeContractFunction({
      contract: USDC,
      function: 'transfer',
      args: [new Address(args.account).toScVal(), new Address(args.to).toScVal(), nativeToScVal(BigInt(Math.round(amount * 1e7)), { type: 'i128' })],
      auth,
    });
  const build = (op) => new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: NETWORK }).addOperation(op).setTimeout(300).build();
  // Simulations must not consume the source's sequence number, so build on a copy.
  const probe = (op) =>
    new TransactionBuilder(new Account(source.accountId(), source.sequenceNumber()), { fee: BASE_FEE, networkPassphrase: NETWORK }).addOperation(op).setTimeout(300).build();
  const recording = await server.simulateTransaction(probe(call()));
  if (rpc.Api.isSimulationError(recording)) throw new Error(recording.error);
  const { sequence } = await server.getLatestLedger();
  const auth = await Promise.all(recording.result.auth.map((e) => authorize(e, null, sequence + 100, NETWORK)));
  const enforcing = await server.simulateTransaction(probe(call(auth)));
  if (rpc.Api.isSimulationError(enforcing)) throw new Error(`not valid even before invalidating it: ${enforcing.error}`);
  const tx = rpc.assembleTransaction(build(call(auth)), enforcing).build();
  tx.sign(payer);
  return tx;
}

/** Submit as-is and report how the ledger recorded it, with the contract error if any. */
async function submit(label, tx) {
  const sent = await server.sendTransaction(tx);
  if (sent.status === 'ERROR') {
    return { label, hash: sent.hash, ledgerResult: 'rejected before inclusion', detail: sent.errorResult?.toXDR?.('base64') ?? null };
  }
  const final = await server.pollTransaction(sent.hash, { attempts: 40 });
  return {
    label,
    hash: sent.hash,
    ledgerResult: final.status,
    ledger: final.ledger,
    explorer: `https://stellar.expert/explorer/testnet/tx/${sent.hash}`,
  };
}

const source = await server.getAccount(payer.publicKey());
const results = [];
if (mode === 'budget') {
  const amount = Number(args.amount);
  const first = await prepare(source, amount);
  const second = await prepare(source, amount);
  results.push(await submit(`payment 1 of ${amount} (fits the budget)`, first));
  results.push(await submit(`payment 2 of ${amount} (prepared while it fitted; now over budget)`, second));
} else if (mode === 'revoke') {
  const amount = Number(args.amount);
  const payment = await prepare(source, amount);
  console.error('prepared a valid payment; revoking the session with the main key…');
  execFileSync(process.execPath, [fileURLToPath(new URL('./admin.mjs', import.meta.url)), 'revoke', '--account', args.account, '--id', String(sessionId)], {
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  results.push(await submit(`payment of ${amount} (prepared before the session was revoked)`, payment));
} else {
  throw new Error('mode must be budget or revoke');
}
console.log(JSON.stringify(results, null, 2));
