#!/usr/bin/env bash
# One command from a fresh clone to the running wallet on Stellar testnet:
# build the contracts, run the tests, build the wallet and serve it.
#
#   ./demo.sh            then open http://localhost:5181
#
# Needs: Rust with the wasm32v1-none target, Stellar CLI 30.x, Node 22.12+, pnpm.
set -euo pipefail
cd "$(dirname "$0")"

say() { printf '\n== %s\n' "$*"; }
need() { command -v "$1" >/dev/null || { echo "missing: $1 ($2)" >&2; exit 1; }; }

need cargo "https://rustup.rs, then: rustup target add wasm32v1-none"
need stellar "https://developers.stellar.org/docs/tools/cli/install-cli"
need node "Node 22.12 or later"
need pnpm "https://pnpm.io/installation"

say "Building contracts"
stellar contract build

say "Running contract tests"
cargo test --quiet

# The wallet's relay proxy adds an OpenZeppelin Channels API key, which pays testnet fees.
# Testnet keys are free; if there is none yet, ask for one.
key_file="${QUSTODY_CHANNELS_KEY_FILE:-$HOME/.config/qustody/channels-testnet.key}"
if [ ! -s "$key_file" ]; then
  say "Requesting a free OpenZeppelin Channels testnet key"
  mkdir -p "$(dirname "$key_file")"
  key=$(curl -fsS https://channels.openzeppelin.com/testnet/gen | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(JSON.parse(s).apiKey))')
  (umask 077 && printf '%s\n' "$key" > "$key_file")
  echo "saved to $key_file"
fi

# After a testnet reset the factory is gone. The site redeploys it at the same address
# (qustody-site/lib/heal.ts); ask it to, so the wallet below finds it. Never fatal.
say "Checking Qustody's contracts on testnet"
heal=https://qustody-site.vercel.app/api/heal
for _ in 1 2 3 4 5 6 7 8 9 10; do
  state=$(curl -fsS "$heal" 2>/dev/null) || { echo "could not reach $heal; continuing"; break; }
  case "$state" in *'"ready":true'*) echo "factory is live"; break ;; esac
  echo "testnet looks reset: restoring one step"
  curl -fsS -X POST "$heal" >/dev/null 2>&1 || sleep 3
done

say "Building the wallet"
cd wallet
pnpm install --frozen-lockfile
pnpm build

say "Serving the wallet at http://localhost:5181 (Ctrl-C to stop)"
exec pnpm preview --strictPort
