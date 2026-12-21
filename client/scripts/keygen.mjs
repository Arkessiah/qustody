// Create the custody account's ML-DSA seed (once) and print the public key.
//
//   node scripts/keygen.mjs [--level 65|87] [--new]
//
// Without --new it only prints the public key of the existing seed. The seed file is
// QUSTODY_SEED_FILE or ~/.config/qustody/testnet-mldsa.seed, created with mode 0600.
import { parseArgs } from 'node:util';
import { createSeed, loadKey, seedPath } from './lib/qustody.mjs';

const { values } = parseArgs({
  options: { level: { type: 'string', default: '65' }, new: { type: 'boolean', default: false } },
});
if (values.new) console.error(`seed written to ${createSeed()}`);
const key = loadKey(Number(values.level), seedPath());
// The shape `stellar contract deploy -- --key` expects for the PqKey enum.
console.log(JSON.stringify({ [key.variant]: Buffer.from(key.publicKey).toString('hex') }));
