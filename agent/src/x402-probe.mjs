// Can a Qustody account pay an x402 resource? Builds the payment with the stock x402 Stellar
// client and our ML-DSA signer, then asks a facilitator to verify and settle it.
//
//   node src/x402-probe.mjs --pay-to G... [--facilitator x402org|oz] [--amount 1000000]
//        [--account C...] [--session-id 0]   (sign with the session key instead of the main key)
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { HTTPFacilitatorClient } from '@x402/core/server';
import { ExactStellarScheme } from '@x402/stellar/exact/client';
import { loadSeed, qustodySigner, seedPath } from './signer.mjs';

const { values: args } = parseArgs({
  options: {
    account: { type: 'string', default: 'CBCAU4QLNIEQWLUK2MBDZANTQW7JNQDCNN6P2L6Z7TBGKHXRHO2G35PI' },
    'pay-to': { type: 'string' },
    amount: { type: 'string', default: '1000000' },
    facilitator: { type: 'string', default: 'x402org' },
    'session-id': { type: 'string' },
  },
});
if (!args['pay-to']) throw new Error('missing --pay-to');

const facilitator =
  args.facilitator === 'oz'
    ? new HTTPFacilitatorClient({
        url: 'https://channels.openzeppelin.com/x402/testnet',
        createAuthHeaders: async () => {
          const key = readFileSync(join(homedir(), '.config', 'qustody', 'channels-testnet.key'), 'utf8').trim();
          const h = { Authorization: `Bearer ${key}` };
          return { verify: h, settle: h, supported: h };
        },
      })
    : new HTTPFacilitatorClient({ url: 'https://x402.org/facilitator' });

const requirements = {
  scheme: 'exact',
  network: 'stellar:testnet',
  asset: 'CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA',
  amount: args.amount,
  payTo: args['pay-to'],
  maxTimeoutSeconds: 60,
  extra: { areFeesSponsored: true },
};

const session = args['session-id'] === undefined ? {} : { sessionId: Number(args['session-id']), seed: loadSeed(seedPath('agent-session.seed')) };
const scheme = new ExactStellarScheme(qustodySigner({ account: args.account, seed: loadSeed(), ...session }));
const created = await scheme.createPaymentPayload(2, requirements);
const paymentPayload = { x402Version: 2, accepted: requirements, payload: created.payload };
console.log('payload built, tx XDR bytes:', Buffer.from(created.payload.transaction, 'base64').length);

const verified = await facilitator.verify(paymentPayload, requirements);
console.log('verify:', JSON.stringify(verified));
if (!verified.isValid) process.exit(1);
const settled = await facilitator.settle(paymentPayload, requirements);
console.log('settle:', JSON.stringify(settled));
