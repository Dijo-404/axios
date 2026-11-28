#!/usr/bin/env bash
# pnpm localnet: local validator with the axios program, bootstrapped by devnet-setup.ts.
set -euo pipefail
cd "$(dirname "$0")/.."

anchor build
PROGRAM_ID=$(node -p "require('./web/lib/idl/axios.json').address")

# Never bootstrap a validator this script did not start.
if solana cluster-version -u localhost >/dev/null 2>&1; then
  echo "a validator is already running on localhost:8899; stop it first" >&2
  exit 1
fi

solana-test-validator --reset --quiet --bpf-program "$PROGRAM_ID" target/deploy/axios.so &
VALIDATOR=$!
trap 'kill "$VALIDATOR" 2>/dev/null || true' EXIT
until solana cluster-version -u localhost >/dev/null 2>&1; do
  kill -0 "$VALIDATOR" # validator died: exit instead of waiting forever
  sleep 1
done

pnpm exec tsx scripts/devnet-setup.ts --cluster localnet
echo "localnet ready (Ctrl-C to stop)"
wait "$VALIDATOR"
