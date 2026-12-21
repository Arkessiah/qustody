import { Asset, Networks } from '@stellar/stellar-sdk';

export const NETWORK_PASSPHRASE = Networks.TESTNET;
export const RPC_URL = import.meta.env.VITE_RPC_URL ?? 'https://soroban-testnet.stellar.org';
export const FRIENDBOT_URL = 'https://friendbot.stellar.org';
export const EXPLORER = 'https://stellar.expert/explorer/testnet';
/** Same-origin path; the dev/preview server forwards it to OpenZeppelin Channels. */
export const RELAY_PATH = '/relay';

/** qustody-factory on testnet, deploying account Wasm b7e9e550…a976. */
export const FACTORY_ID = 'CBRHYWZG5ZVTT6DF6HLFLBZKYZN6W2JKBA4WSDT7X3LVMASJ47MKK673';
export const XLM_SAC = Asset.native().contractId(NETWORK_PASSPHRASE);

/** Must match AUTH_CONTEXT in contracts/qustody-account/src/lib.rs. */
export const AUTH_CONTEXT = new TextEncoder().encode('qustody/auth/v1');

/** About five minutes of 5-second ledgers. */
export const AUTH_VALIDITY_LEDGERS = 60;
/** Per-transaction instruction limit on testnet (network settings, 2026-12-20). */
export const TX_INSTRUCTION_LIMIT = 400_000_000;

export const SIZES = {
  ed25519PublicKey: 32,
  ed25519Signature: 64,
  mlDsa65PublicKey: 1952,
  mlDsa65Signature: 3309,
} as const;
