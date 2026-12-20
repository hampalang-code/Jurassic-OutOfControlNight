#!/usr/bin/env bash
# One-command rebuild of the v2.0 voice-over pipeline for 《侏罗纪公园：失控之夜》.
#
#   ./scripts/voice-v2/run-all.sh                 # export spec -> synthesize (skip existing) -> manifest -> validate -> smoke -> report
#   ./scripts/voice-v2/run-all.sh --force         # also re-record every clip with Edge TTS
#   ./scripts/voice-v2/run-all.sh --only ch1_intro,ending:grant   # re-record only matching clips (others skipped)
#
# Extra args are passed through to synthesize.py (--force, --only, --concurrency 3, --retries 8, ...).
# Edge TTS is only contacted at build time; runtime playback is fully local/offline.
set -euo pipefail
cd "$(dirname "$0")/../.."

NODE="./scripts/pnpm exec node --experimental-strip-types"
PYTHON="${PYTHON:-python3}"
LOG_DIR="artifacts/voice-v2"
mkdir -p "$LOG_DIR"

echo "== 1/6 export spec (src/v2/content -> artifacts/voice-v2/spec.json) =="
$NODE scripts/voice-v2/export-spec.mjs

echo "== 2/6 synthesize (Edge TTS; existing valid clips are skipped unless --force / --only) =="
# Tee so progress is visible and kept in artifacts/voice-v2/synth.log; pipefail
# makes a synthesis failure abort the run before the manifest is rebuilt.
PYTHONPATH="${PYTHONPATH:-/tmp/edge-tts}" "$PYTHON" scripts/voice-v2/synthesize.py "$@" 2>&1 | tee "$LOG_DIR/synth.log"

echo "== 3/6 build manifest (probe MP3s -> src/audio/voice-manifest.ts + public/voice-v2/manifest.json) =="
$NODE scripts/voice-v2/build-manifest.mjs

echo "== 4/6 validate (independent acceptance checks + decode audit) =="
$NODE scripts/voice-v2/validate.mjs

echo "== 5/6 smoke (key resolution: prologue / chapter:1 / ending:grant:dawn / radio / node / archive) =="
$NODE scripts/voice-v2/smoke.mjs

echo "== 6/6 build report (artifacts/voice-v2/REPORT.md + docs/v2/VOICE.md + checksums) =="
$NODE scripts/voice-v2/build-report.mjs

echo "ALL_OK"
