#!/usr/bin/env python3
"""Synthesize every clip in the voice spec with Edge TTS (build-time only).

Usage (from the repo root):

    PYTHONPATH=/tmp/edge-tts python3 scripts/voice/synthesize.py
    # or, after `pip install edge-tts`:
    python3 scripts/voice/synthesize.py

    # useful flags:
    #   --concurrency 4     parallel Edge TTS requests (clamped to 1..4; default 4)
    #   --retries 5         retries after the first failed attempt (default 5)
    #   --timeout 150       per-attempt timeout in seconds (default 150)
    #   --force             re-synthesize clips even if a valid MP3 already exists
    #   --spec <path>       default artifacts/voice/spec.json
    #   --out <dir>         default public/voice
    #   --report <path>     default artifacts/voice/synth-report.json

Design notes
------------
* Input is `artifacts/voice/spec.json` produced by `export-spec.mjs`; each clip
  already carries the frozen cast (`voice`, `rate`, `pitch`) and the normalized
  `ttsText`. Nothing is read from the network at runtime — Edge TTS is only
  called here, at build time, and the resulting MP3s are committed under
  `public/voice/`.
* Resumable: clips whose output already exists (>2 KB and an MP3 header) are
  skipped unless `--force` is given, so rerunning after an interruption or a
  throttled request only touches what is missing. Files are written to
  `<file>.part` and atomically renamed, so a killed run never leaves a
  half-written MP3 under its final name.
* Retries: each clip gets up to `1 + retries` attempts with exponential backoff
  (1.5s, 3s, 6s, 12s, 20s cap) plus jitter. Edge TTS also retries internally
  twice; concurrency is capped at 4 to stay clear of throttling. Every attempt
  and error is recorded in the report; the exit code is non-zero if any clip
  still fails after all retries.
* Cumulative retry history: the previous report (if any) is merged in, so a
  clip that was retried or failed in an earlier run and is skipped now still
  shows its full attempt/error history in `artifacts/voice/synth-report.json`.
"""
import argparse
import asyncio
import json
import os
import random
import sys
import time
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))

MIN_BYTES = 2048
DEFAULT_SPEC = os.path.join('artifacts', 'voice', 'spec.json')
DEFAULT_OUT = os.path.join('public', 'voice')
DEFAULT_REPORT = os.path.join('artifacts', 'voice', 'synth-report.json')
DEFAULT_CONCURRENCY = 4
MAX_CONCURRENCY = 4
DEFAULT_RETRIES = 5
DEFAULT_TIMEOUT = 150.0
BACKOFF_BASE = 1.5
BACKOFF_CAP = 20.0


def now_iso():
    return datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def resolve_path(path):
    return path if os.path.isabs(path) else os.path.join(ROOT, path)


def import_edge_tts():
    """Import edge_tts; fall back to EDGE_TTS_PATH / /tmp/edge-tts for this repo's setup."""
    try:
        import edge_tts  # type: ignore
        return edge_tts
    except ImportError:
        for candidate in (os.environ.get('EDGE_TTS_PATH'), '/tmp/edge-tts'):
            if candidate and os.path.isdir(candidate):
                sys.path.insert(0, candidate)
                try:
                    import edge_tts  # type: ignore
                    return edge_tts
                except ImportError:
                    sys.path.pop(0)
        sys.exit(
            'edge-tts is not importable. Install it (`python3 -m pip install edge-tts`) or run with\n'
            '  PYTHONPATH=/tmp/edge-tts python3 scripts/voice/synthesize.py\n'
            '(or set EDGE_TTS_PATH to a directory that contains the edge_tts package).'
        )


def mp3_looks_valid(path):
    """Size + MP3 magic check: ID3 tag or an MPEG audio frame sync."""
    try:
        size = os.path.getsize(path)
    except OSError:
        return False
    if size <= MIN_BYTES:
        return False
    try:
        with open(path, 'rb') as fh:
            head = fh.read(3)
    except OSError:
        return False
    if head[:3] == b'ID3':
        return True
    return len(head) >= 2 and head[0] == 0xFF and (head[1] & 0xE0) == 0xE0


def output_path(out_dir, clip):
    rel = clip['file']
    if rel.startswith('voice/'):
        rel = rel[len('voice/'):]
    if os.path.isabs(rel) or '..' in rel.split('/'):
        raise ValueError('Refusing unsafe clip path: %r' % clip['file'])
    return os.path.join(out_dir, rel)


def load_previous(path):
    """Load cumulative retry history from a previous report.

    Keyed by output FILE (stable even if the speech-key encoding changes): the
    synthesis identity is the MP3 on disk, not its derived manifest key. A
    fallback lookup by clip key is kept for older reports.
    """
    if not os.path.isfile(path):
        return {}, None
    try:
        with open(path, 'r', encoding='utf-8') as fh:
            report = json.load(fh)
    except (OSError, ValueError):
        return {}, None
    history = {}
    for rec in report.get('clips', []):
        file_rel = rec.get('file')
        key = rec.get('key')
        if not file_rel and not key:
            continue
        entry = {
            'totalAttempts': int(rec.get('totalAttempts', rec.get('attempts', 0)) or 0),
            'allErrors': list(rec.get('allErrors', rec.get('errors', [])) or []),
            'allWaitsSec': list(rec.get('allWaitsSec', rec.get('waitsSec', [])) or []),
            'runs': int(rec.get('runs', 1 if rec.get('attempts') else 0) or 0),
        }
        if file_rel:
            history['file:' + file_rel] = entry
        if key:
            history['key:' + key] = entry
    return history, report


def prior_for(prior, clip):
    """History for a clip: prefer the output file, then the manifest key."""
    for lookup in ('file:' + clip.get('file', ''), 'key:' + clip.get('key', '')):
        rec = prior.get(lookup)
        if rec:
            return dict(rec)
    return {'totalAttempts': 0, 'allErrors': [], 'allWaitsSec': [], 'runs': 0}


async def synthesize_clip(edge_tts, clip, abs_out, args, sem, prior):
    """Synthesize one clip with retries; returns a report record."""
    key = clip['key']
    tts_text = clip['ttsText']
    voice = clip['voice']
    rate = clip['rate']
    pitch = clip['pitch']
    base = {
        'key': key,
        'file': clip['file'],
        'group': clip['group'],
        'speaker': clip['speaker'],
        'voice': voice,
        'rate': rate,
        'pitch': pitch,
        'ttsChars': len(tts_text),
    }

    if not args.force and mp3_looks_valid(abs_out):
        hist = prior_for(prior, clip)
        return {
            **base,
            'status': 'skipped',
            'bytes': os.path.getsize(abs_out),
            'attempts': 0,
            'errors': [],
            'waitsSec': [],
            'seconds': 0.0,
            **hist,
        }

    os.makedirs(os.path.dirname(abs_out), exist_ok=True)
    tmp = abs_out + '.part'
    attempts = 0
    errors = []
    waits = []
    started = time.monotonic()
    success = False

    async with sem:
        while attempts <= args.retries:
            attempts += 1
            attempt_started = time.monotonic()
            if os.path.exists(tmp):
                try:
                    os.remove(tmp)
                except OSError:
                    pass
            try:
                communicate = edge_tts.Communicate(tts_text, voice, rate=rate, pitch=pitch)
                await asyncio.wait_for(communicate.save(tmp), timeout=args.timeout)
                if not mp3_looks_valid(tmp):
                    size = os.path.getsize(tmp) if os.path.exists(tmp) else 0
                    raise RuntimeError('invalid audio output (%d bytes)' % size)
                os.replace(tmp, abs_out)
                success = True
                size = os.path.getsize(abs_out)
                print(
                    '[%s] OK   %-46s %6d B  %5.1fs  attempt %d/%d'
                    % (now_iso()[11:19], key, size, time.monotonic() - attempt_started, attempts, args.retries + 1),
                    flush=True,
                )
                break
            except Exception as exc:  # noqa: BLE001 - report every Edge TTS/network/IO failure
                elapsed = time.monotonic() - attempt_started
                message = '%s: %s' % (type(exc).__name__, str(exc).strip().replace('\n', ' ')[:300])
                errors.append(message)
                if os.path.exists(tmp):
                    try:
                        os.remove(tmp)
                    except OSError:
                        pass
                if attempts <= args.retries:
                    wait = min(BACKOFF_CAP, BACKOFF_BASE * (2 ** (attempts - 1))) + random.uniform(0.0, 1.0)
                    waits.append(round(wait, 2))
                    print(
                        '[%s] RETRY %-45s attempt %d/%d failed (%s) in %.1fs; waiting %.1fs'
                        % (now_iso()[11:19], key, attempts, args.retries + 1, message, elapsed, wait),
                        flush=True,
                    )
                    await asyncio.sleep(wait)
                else:
                    print(
                        '[%s] FAIL %-46s attempt %d/%d failed (%s) after %.1fs'
                        % (now_iso()[11:19], key, attempts, args.retries + 1, message, elapsed),
                        flush=True,
                    )

    seconds = round(time.monotonic() - started, 2)
    hist = prior_for(prior, clip)
    hist['totalAttempts'] += attempts
    hist['allErrors'] = hist['allErrors'] + errors
    hist['allWaitsSec'] = hist['allWaitsSec'] + waits
    hist['runs'] += 1
    rec = {
        **base,
        'status': 'synthesized' if success else 'failed',
        'bytes': os.path.getsize(abs_out) if success else 0,
        'attempts': attempts,
        'errors': errors,
        'waitsSec': waits,
        'seconds': seconds,
        **hist,
    }
    return rec


async def run(args):
    edge_tts = import_edge_tts()
    spec_path = resolve_path(args.spec)
    out_dir = resolve_path(args.out)
    report_path = resolve_path(args.report)

    with open(spec_path, 'r', encoding='utf-8') as fh:
        spec = json.load(fh)
    clips = spec['clips']
    if not clips:
        sys.exit('spec has no clips: %s' % spec_path)

    concurrency = max(1, min(MAX_CONCURRENCY, int(args.concurrency)))
    prior, previous_report = ({}, None) if args.force else load_previous(report_path)

    print(
        'Edge TTS: %d clips, %d chars, concurrency %d, max %d attempts/clip, timeout %.0fs%s'
        % (
            len(clips),
            sum(len(c['ttsText']) for c in clips),
            concurrency,
            args.retries + 1,
            args.timeout,
            ' (force)' if args.force else '',
        ),
        flush=True,
    )
    if previous_report:
        print('previous report found: merging retry history from %s' % args.report, flush=True)

    started_at = now_iso()
    t0 = time.monotonic()
    sem = asyncio.Semaphore(concurrency)
    tasks = [
        synthesize_clip(edge_tts, clip, output_path(out_dir, clip), args, sem, prior)
        for clip in clips
    ]
    records = await asyncio.gather(*tasks)
    elapsed = round(time.monotonic() - t0, 2)
    finished_at = now_iso()

    synthesized = [r for r in records if r['status'] == 'synthesized']
    skipped = [r for r in records if r['status'] == 'skipped']
    failed = [r for r in records if r['status'] == 'failed']
    retried = [r for r in records if r['totalAttempts'] > 1 or r['allErrors']]
    retries = [
        {
            'key': r['key'],
            'file': r['file'],
            'speaker': r['speaker'],
            'totalAttempts': r['totalAttempts'],
            'errors': r['allErrors'],
            'waitsSec': r['allWaitsSec'],
            'status': r['status'],
            'runs': r['runs'],
        }
        for r in retried
    ]
    summary = {
        'total': len(records),
        'synthesized': len(synthesized),
        'skipped': len(skipped),
        'failed': len(failed),
        'thisRunAttempts': sum(r['attempts'] for r in records),
        'thisRunRetries': sum(max(0, r['attempts'] - 1) for r in records),
        'cumulativeAttempts': sum(r['totalAttempts'] for r in records),
        'cumulativeRetries': sum(max(0, r['totalAttempts'] - 1) for r in records),
        'clipsRetried': len(retries),
        'clipsFailedThisRun': len(failed),
        'clipsWithErrorsEver': sum(1 for r in records if r['allErrors']),
        'totalBytes': sum(r['bytes'] for r in records),
    }
    report = {
        'generatedAt': finished_at,
        'startedAt': started_at,
        'elapsedSec': elapsed,
        'engine': 'edge-tts',
        'edgeTtsVersion': getattr(edge_tts, '__version__', None),
        'spec': args.spec,
        'specGeneratedAt': spec.get('meta', {}).get('generatedAt'),
        'outDir': args.out,
        'concurrency': concurrency,
        'maxAttempts': args.retries + 1,
        'retriesPerClip': args.retries,
        'timeoutSec': args.timeout,
        'force': bool(args.force),
        'previousReport': previous_report.get('generatedAt') if previous_report else None,
        'summary': summary,
        'retries': retries,
        'failures': [{'key': r['key'], 'file': r['file'], 'errors': r['errors']} for r in failed],
        'clips': records,
    }
    os.makedirs(os.path.dirname(report_path), exist_ok=True)
    with open(report_path, 'w', encoding='utf-8') as fh:
        json.dump(report, fh, ensure_ascii=False, indent=2)
        fh.write('\n')

    print('', flush=True)
    print(
        'DONE  total=%d synthesized=%d skipped=%d failed=%d  attempts=%d retries=%d  %.1fs  %.2f MB'
        % (
            summary['total'],
            summary['synthesized'],
            summary['skipped'],
            summary['failed'],
            summary['thisRunAttempts'],
            summary['thisRunRetries'],
            elapsed,
            summary['totalBytes'] / (1024 * 1024),
        ),
        flush=True,
    )
    if retries:
        print('retry history (%d clip%s):' % (len(retries), '' if len(retries) == 1 else 's'), flush=True)
        for item in retries:
            print(
                '  - %s: %d attempts, errors=%s'
                % (item['key'], item['totalAttempts'], ' | '.join(item['errors'])),
                flush=True,
            )
    print('report -> %s' % report_path, flush=True)

    if failed:
        print('FAILED clips: %s' % ', '.join(r['key'] for r in failed), flush=True)
        return 1
    return 0


def main():
    parser = argparse.ArgumentParser(description='Synthesize the voice-over spec with Edge TTS.')
    parser.add_argument('--spec', default=DEFAULT_SPEC, help='speech spec JSON (default: %(default)s)')
    parser.add_argument('--out', default=DEFAULT_OUT, help='output directory for MP3s (default: %(default)s)')
    parser.add_argument('--report', default=DEFAULT_REPORT, help='retry/report JSON (default: %(default)s)')
    parser.add_argument('--concurrency', type=int, default=DEFAULT_CONCURRENCY, help='parallel requests, clamped to 1..4 (default: %(default)s)')
    parser.add_argument('--retries', type=int, default=DEFAULT_RETRIES, help='retries after the first attempt (default: %(default)s)')
    parser.add_argument('--timeout', type=float, default=DEFAULT_TIMEOUT, help='per-attempt timeout in seconds (default: %(default)s)')
    parser.add_argument('--force', action='store_true', help='re-synthesize existing clips')
    args = parser.parse_args()
    if args.concurrency > MAX_CONCURRENCY:
        print('note: concurrency clamped to %d' % MAX_CONCURRENCY, flush=True)
    sys.exit(asyncio.run(run(args)))


if __name__ == '__main__':
    main()
