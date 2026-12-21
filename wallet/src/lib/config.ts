import { Asset, Networks } from '@stellar/stellar-sdk';

export const NETWORK_PASSPHRASE = Networks.TESTNET;
export const RPC_URL = import.meta.env.VITE_RPC_URL ?? 'https://soroban-testnet.stellar.org';
export const FRIENDBOT_URL = 'https://friendbot.stellar.org';
export const EXPLORER = 'https://stellar.expert/explorer/testnet';
/**
 * Same-origin path that forwards {func, auth} to OpenZeppelin Channels with the API key:
 * the Vite proxy locally, a server function where the wallet is hosted.
 */
export const RELAY_PATH = import.meta.env.VITE_RELAY_PATH ?? '/relay';

/** qustody-factory on testnet, deploying account Wasm 835bd5bd…94fd (v3, session keys). */
export const FACTORY_ID = 'CDKDIO5YNHAPAFE5JOJLEDZ26GYZLC2QXPBLD6YH3ZBCZSNXDVUZR5R5';
export const XLM_SAC = Asset.native().contractId(NETWORK_PASSPHRASE);
/** Circle's testnet USDC (issuer GBBD47IF…LFLA5) through its Stellar Asset Contract. */
export const USDC_SAC = 'CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA';

export type TokenCode = 'XLM' | 'USDC';
/** Both assets use 7 decimals on Stellar. */
export const TOKENS: Record<TokenCode, string> = { XLM: XLM_SAC, USDC: USDC_SAC };

/** Must match AUTH_CONTEXT and ROTATE_CONTEXT in contracts/qustody-account/src/lib.rs. */
export const AUTH_CONTEXT = new TextEncoder().encode('qustody/auth/v2');
export const ROTATE_CONTEXT = new TextEncoder().encode('qustody/rotate/v1');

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
