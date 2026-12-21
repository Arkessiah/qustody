// Everything that talks to the network. The transfer flow reports each stage with the real
// data it produced (payload fields, signature bytes, instruction count, hash) so the UI can
// show the process, not a reenactment of it.
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import {
  Account,
  Address,
  BASE_FEE,
  Keypair,
  Operation,
  TransactionBuilder,
  authorizeEntry,
  hash,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from '@stellar/stellar-sdk';
import {
  AUTH_CONTEXT,
  AUTH_VALIDITY_LEDGERS,
  FACTORY_ID,
  FRIENDBOT_URL,
  ROTATE_CONTEXT,
  NETWORK_PASSPHRASE,
  RELAY_PATH,
  RPC_URL,
  TOKENS,
  type TokenCode,
} from './config';
import type { MlDsaKey } from './vault';

const server = new rpc.Server(RPC_URL);

type Op = ReturnType<typeof Operation.invokeContractFunction>;

/** `PqKey` / `PqSignature` are tuple enums; Soroban encodes them as vec[symbol, bytes]. */
function mlDsa65ScVal(bytes: Uint8Array): xdr.ScVal {
  return xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('MlDsa65'), nativeToScVal(bytes)]);
}

function invoke(contract: string, fn: string, args: xdr.ScVal[], auth: xdr.SorobanAuthorizationEntry[] = []): Op {
  return Operation.invokeContractFunction({ contract, function: fn, args, auth });
}

/** The public RPC sheds load with this JSON-RPC error; it is worth waiting out. */
const RPC_BUSY = -32004;

async function withRetry<T>(call: () => Promise<T>, attempts = 4): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await call();
    } catch (e) {
      const busy = (e as { code?: number })?.code === RPC_BUSY;
      if (!busy || i >= attempts) throw e;
      await new Promise((r) => setTimeout(r, 400 * 2 ** i));
    }
  }
}

/** Simulations need a well-formed source account, which is never signed or charged. */
async function simulate(op: Op) {
  const source = new Account(Keypair.random().publicKey(), '0');
  const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(op)
    .setTimeout(30)
    .build();
  return withRetry(() => server.simulateTransaction(tx));
}

async function read<T>(op: Op): Promise<T> {
  const sim = await simulate(op);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  if (!sim.result) throw new Error('simulation returned no result');
  return scValToNative(sim.result.retval) as T;
}

export async function latestLedger(): Promise<number> {
  return (await withRetry(() => server.getLatestLedger())).sequence;
}

/** The account address is a function of the key, known before the account exists. */
export function accountAddress(publicKey: Uint8Array): Promise<string> {
  return read<string>(invoke(FACTORY_ID, 'address_of', [mlDsa65ScVal(publicKey)]));
}

export async function accountExists(account: string): Promise<boolean> {
  const sim = await simulate(invoke(account, 'key', []));
  return !rpc.Api.isSimulationError(sim);
}

export async function tokenBalance(token: TokenCode, account: string): Promise<bigint> {
  return BigInt(await read<bigint | number>(invoke(TOKENS[token], 'balance', [new Address(account).toScVal()])));
}

/** Testnet only: friendbot sends 10,000 test XLM, and it accepts contract addresses. */
export async function fundWithFriendbot(account: string): Promise<void> {
  const res = await fetch(`${FRIENDBOT_URL}/?addr=${encodeURIComponent(account)}`);
  if (!res.ok) throw new Error(`friendbot answered ${res.status}`);
}

export interface Settled {
  hash: string;
  ledger: number;
  feeCharged: string;
}

async function relay(op: Op, auth: xdr.SorobanAuthorizationEntry[]): Promise<Settled> {
  const opBody = op.body as unknown as { invokeHostFunctionOp: xdr.InvokeHostFunctionOp };
  const func = opBody.invokeHostFunctionOp.hostFunction.toXdr('base64');
  const res = await fetch(RELAY_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ params: { func, auth: auth.map((a) => a.toXdr('base64')) } }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) {
    throw new Error(body?.error ?? `relay answered ${res.status}`);
  }
  const txHash: string = body.data.hash;
  const final = await withRetry(() => server.pollTransaction(txHash, { attempts: 30 }));
  if (final.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new Error(`transaction ended as ${final.status}`);
  return { hash: txHash, ledger: final.ledger, feeCharged: String(final.resultXdr.feeCharged) };
}

/** Deploy through the factory. No signature is needed: the factory authorizes itself. */
export function deployAccount(publicKey: Uint8Array): Promise<Settled> {
  return relay(invoke(FACTORY_ID, 'deploy', [mlDsa65ScVal(publicKey)]), []);
}

// --- Transfer, stage by stage -------------------------------------------------------------

export interface Invocation {
  contract: string;
  fn: string;
  args: string[];
}

export interface PayloadStage {
  invocation: Invocation;
  networkId: Uint8Array;
  nonce: string;
  expiryLedger: number;
  currentLedger: number;
  payload: Uint8Array;
}

export interface SignatureStage {
  signature: Uint8Array;
  millis: number;
  attacker: boolean;
}

export interface VerifyStage {
  accepted: boolean;
  instructions?: number;
  error?: string;
}

export interface TransferStages {
  onPayload(p: PayloadStage): Promise<void>;
  onSignature(s: SignatureStage): Promise<void>;
  onVerify(v: VerifyStage): Promise<void>;
  onSettled(s: Settled): Promise<void>;
}

interface Call {
  contract: string;
  fn: string;
  args: xdr.ScVal[];
}

/**
 * Run a call that the custody account must authorize: record which authorization the network
 * asks for, sign that payload with ML-DSA, verify it with an enforcing simulation, then relay
 * it. With `attacker` set, the payload is signed by a fresh random ML-DSA key instead of the
 * account's: the network rejects it at verification and nothing is submitted. Each stage
 * callback may wait (step-by-step mode) before the flow goes on.
 */
async function authorizeAndSubmit(
  call: Call,
  opts: { key: MlDsaKey; account: string; attacker: boolean; stages: TransferStages },
): Promise<void> {
  const { key, account, attacker, stages } = opts;
  const op = (auth: xdr.SorobanAuthorizationEntry[] = []) => invoke(call.contract, call.fn, call.args, auth);

  const recording = await simulate(op());
  if (rpc.Api.isSimulationError(recording)) throw explain(recording.error);
  const entries = recording.result?.auth ?? [];
  const ours = entries.find((e) => credentialAddress(e) === account);
  if (!ours) throw new Error('the network did not ask this account to authorize the call');

  const currentLedger = await latestLedger();
  const expiryLedger = currentLedger + AUTH_VALIDITY_LEDGERS;
  const signer = attacker ? ml_dsa65.keygen(crypto.getRandomValues(new Uint8Array(32))).secretKey : key.secretKey;

  const signed = await authorizeEntry(
    ours,
    async (_preimage, payload) => {
      await stages.onPayload({
        invocation: describe(ours.rootInvocation),
        networkId: hash(NETWORK_PASSPHRASE),
        nonce: String(nonceOf(ours)),
        expiryLedger,
        currentLedger,
        payload,
      });
      const started = performance.now();
      // The account verifies the payload followed by its own address (see __check_auth).
      const message = concat(payload, addressXdr(account));
      const signature = ml_dsa65.sign(message, signer, { context: AUTH_CONTEXT });
      await stages.onSignature({ signature, millis: performance.now() - started, attacker });
      return { signatureScVal: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('MlDsa65'), nativeToScVal(signature)]) };
    },
    expiryLedger,
    NETWORK_PASSPHRASE,
  );
  const auth = entries.map((e) => (e === ours ? signed : e));

  // Enforcing simulation runs the account's __check_auth with the real signature: the same
  // host code validators run, so this is where a wrong key is turned away.
  const enforcing = await simulate(op(auth));
  if (rpc.Api.isSimulationError(enforcing)) {
    await stages.onVerify({ accepted: false, error: enforcing.error });
    return;
  }
  const instructions = Number(enforcing.transactionData.build().resources.instructions);
  await stages.onVerify({ accepted: true, instructions });

  await stages.onSettled(await relay(op(), auth));
}

/** Move XLM or USDC out of the custody account. */
export function transferToken(opts: {
  token: TokenCode;
  key: MlDsaKey;
  account: string;
  to: string;
  stroops: bigint;
  attacker: boolean;
  stages: TransferStages;
}): Promise<void> {
  const args = [new Address(opts.account).toScVal(), new Address(opts.to).toScVal(), nativeToScVal(opts.stroops, { type: 'i128' })];
  return authorizeAndSubmit({ contract: TOKENS[opts.token], fn: 'transfer', args }, opts);
}

/**
 * Replace the account's key. The current key signs; from the next ledger on only the new one
 * can authorize anything. The address does not change: it was derived from the first key.
 */
export function rotateKey(opts: { key: MlDsaKey; account: string; newKey: MlDsaKey; stages: TransferStages }): Promise<void> {
  // Proof that the new key is held: it signs the account address under its own context.
  const proof = ml_dsa65.sign(addressXdr(opts.account), opts.newKey.secretKey, { context: ROTATE_CONTEXT });
  return authorizeAndSubmit(
    { contract: opts.account, fn: 'rotate_key', args: [mlDsa65ScVal(opts.newKey.publicKey), mlDsa65ScVal(proof)] },
    { ...opts, attacker: false },
  );
}

/** The account address the way the contract serializes it: ScVal XDR. */
function addressXdr(account: string): Uint8Array {
  return new Address(account).toScVal().toXDR();
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
}

/** The public key the account currently holds. */
export async function accountKey(account: string): Promise<Uint8Array> {
  const key = await read<unknown[]>(invoke(account, 'key', []));
  return Uint8Array.from(key[1] as Uint8Array);
}

/** A transfer the token contract refused for a reason the sender can fix. */
export class TransferRefused extends Error {
  constructor(readonly reason: 'balance' | 'trustline') {
    super(reason);
  }
}

// Stellar Asset Contract errors: 10 = BalanceError, 13 = TrustlineMissingError.
function explain(error: string): Error {
  const code = error.match(/Error\(Contract, #(\d+)\)/)?.[1];
  if (code === '10') return new TransferRefused('balance');
  if (code === '13') return new TransferRefused('trustline');
  return new Error(error);
}

function credentialAddress(entry: xdr.SorobanAuthorizationEntry): string | null {
  const c = entry.credentials as unknown as Record<string, { address?: xdr.ScAddress; addressCredentials?: { address: xdr.ScAddress } }>;
  const creds = c.address ?? c.addressV2 ?? c.addressWithDelegates?.addressCredentials;
  const addr = creds && 'address' in creds ? creds.address : undefined;
  return addr ? Address.fromScAddress(addr).toString() : null;
}

function nonceOf(entry: xdr.SorobanAuthorizationEntry): bigint {
  const c = entry.credentials as unknown as Record<string, { nonce?: bigint; addressCredentials?: { nonce: bigint } }>;
  return BigInt(c.address?.nonce ?? c.addressV2?.nonce ?? c.addressWithDelegates?.addressCredentials?.nonce ?? 0);
}

function describe(inv: xdr.SorobanAuthorizedInvocation): Invocation {
  // functionName is an XdrString in SDK 17; String() gives the symbol text.
  const fn = inv.function as unknown as { contractFn?: { contractAddress: xdr.ScAddress; functionName: unknown; args: xdr.ScVal[] } };
  if (!fn.contractFn) return { contract: '—', fn: '(contract creation)', args: [] };
  const { contractAddress, functionName, args } = fn.contractFn;
  return {
    contract: Address.fromScAddress(contractAddress).toString(),
    fn: String(functionName),
    args: args.map((a) => String(scValToNative(a))),
  };
}
