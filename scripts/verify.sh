#!/bin/sh
# Reproducible local verification: typecheck + unit tests + voice manifest audit + production build.
set -eu
cd "$(dirname "$0")/.."
echo "== typecheck =="
./scripts/pnpm typecheck
echo "== unit tests =="
./scripts/pnpm test
echo "== voice manifest audit (no network) =="
./scripts/pnpm exec node --experimental-strip-types scripts/voice/validate.mjs
echo "== build =="
./scripts/pnpm build
echo "ALL_OK"
