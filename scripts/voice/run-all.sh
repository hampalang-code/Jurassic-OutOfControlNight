#!/bin/sh
# One-command rebuild of the voice-over pipeline for 《侏罗纪公园：失控之夜》.
#
#   ./scripts/voice/run-all.sh            # export spec -> synthesize (skip existing) -> manifest -> validate -> report
#   ./scripts/voice/run-all.sh --force    # also re-record every clip with Edge TTS
#
# Extra args are passed through to synthesize.py (--force, --concurrency 3, --retries 8, ...).
# Edge TTS is only contacted at build time; runtime playback is fully local/offline.
set -eu
cd "$(dirname "$0")/../.."

NODE="./scripts/pnpm exec node --experimental-strip-types"
PYTHON="${PYTHON:-python3}"

echo "== 1/5 export spec =="
$NODE scripts/voice/export-spec.mjs

echo "== 2/5 synthesize (Edge TTS; existing valid clips are skipped unless --force) =="
PYTHONPATH="${PYTHONPATH:-/tmp/edge-tts}" "$PYTHON" scripts/voice/synthesize.py "$@"

echo "== 3/5 build manifest =="
$NODE scripts/voice/build-manifest.mjs

echo "== 4/5 validate =="
$NODE scripts/voice/validate.mjs

echo "== 5/5 build report =="
$NODE scripts/voice/build-report.mjs

echo "ALL_OK"
