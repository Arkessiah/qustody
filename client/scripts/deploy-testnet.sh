#!/usr/bin/env bash
# Deploy a Qustody account on testnet whose only authority is the local ML-DSA key.
#
#   scripts/deploy-testnet.sh <source-identity> [65|87]
#
# The source identity only pays the deployment fee. It has no rights over the account
# afterwards: the contract has no admin and the constructor stores nothing but the key.
set -euo pipefail
cd "$(dirname "$0")/../.."

source_id="${1:?usage: deploy-testnet.sh <source-identity> [65|87]}"
level="${2:-65}"

stellar contract build --package qustody-account >/dev/null
key_json="$(node client/scripts/keygen.mjs --level "$level")"

stellar contract deploy \
  --wasm target/wasm32v1-none/release/qustody_account.wasm \
  --source-account "$source_id" \
  --network testnet \
  -- --key "$key_json"
