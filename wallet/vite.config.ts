import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The browser posts {func, auth} to /relay; this dev/preview proxy forwards it to
// OpenZeppelin Channels and adds the API key, which never reaches the client bundle.
const CHANNELS_URL = process.env.QUSTODY_CHANNELS_URL ?? 'https://channels.openzeppelin.com/testnet';

function channelsKey(): string {
  const file = process.env.QUSTODY_CHANNELS_KEY_FILE ?? join(homedir(), '.config', 'qustody', 'channels-testnet.key');
  try {
    return readFileSync(file, 'utf8').trim();
  } catch {
    throw new Error(`Channels API key not found at ${file} (get one at ${CHANNELS_URL}/gen)`);
  }
}

// The proxy appends the rewritten path to the target, so the target is the bare origin.
const channels = new URL(CHANNELS_URL);
const relay = () => ({
  '/relay': {
    target: channels.origin,
    changeOrigin: true,
    rewrite: () => channels.pathname,
    headers: { Authorization: `Bearer ${channelsKey()}` },
  },
});

// Only serving (dev and preview) needs the key; a production build never reads it, and
// neither does vitest, which loads this config as 'serve' in mode 'test'.
export default defineConfig(({ command, mode }) => ({
  plugins: [react()],
  ...(command === 'serve' && mode !== 'test' ? { server: { port: 5180, proxy: relay() }, preview: { port: 5181, proxy: relay() } } : {}),
}));
