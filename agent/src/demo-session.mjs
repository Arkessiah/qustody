// The demo account's agent session whose key is published on purpose (demo/judge-agent.seed).
// The account lets this key move at most 0.10 USDC per payment and 2 USDC a day, only to the
// paid API's account, until the session expires. Anyone holding the key can do no more.
import { fileURLToPath } from 'node:url';
export const DEMO_ACCOUNT = 'CCQKIVIZ76U2GE55K5ESJ227VSRR5CFZIR4EGRXCBX22NDRWEXAF4YFR';
export const DEMO_SESSION_ID = 1;
export const DEMO_SEED_FILE = fileURLToPath(new URL('../demo/judge-agent.seed', import.meta.url));
export const MCP_SERVER = fileURLToPath(new URL('./mcp.mjs', import.meta.url));

/** Environment that points the MCP server at the demo session. */
export const demoEnv = () => ({
  QUSTODY_ACCOUNT: DEMO_ACCOUNT,
  QUSTODY_SESSION_ID: String(DEMO_SESSION_ID),
  QUSTODY_SESSION_SEED_FILE: DEMO_SEED_FILE,
});
