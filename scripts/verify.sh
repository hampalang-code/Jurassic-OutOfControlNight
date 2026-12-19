#!/bin/sh
# Reproducible local verification: typecheck + unit tests + production build.
set -eu
cd "$(dirname "$0")/.."
echo "== typecheck =="
./scripts/pnpm typecheck
echo "== unit tests =="
./scripts/pnpm test
echo "== build =="
./scripts/pnpm build
echo "ALL_OK"
