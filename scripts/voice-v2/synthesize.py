#!/usr/bin/env python3
"""Synthesize every v2.0 clip in the voice spec with Edge TTS (build-time only).

Usage (from the repo root):

    PYTHONPATH=/tmp/edge-tts python3 scripts/voice-v2/synthesize.py
    # or, after `pip install edge-tts`:
    python3 scripts/voice-v2/synthesize.py

    # useful flags:
    #   --concurrency 4     parallel Edge TTS requests (clamped to 1..4; default 4)
    #   --retries 5         retries after the first failed attempt (default 5)
    #   --timeout 150       per-attempt timeout in seconds (default 150)
    #   --force             re-synthesize clips even if a valid MP3 already exists
    #   --spec <path>       default artifacts/voice-v2/spec.json
    #   --out <dir>         default public/voice-v2
    #   --report <path>     default artifacts/voice-v2/synth-report.json
    #   --only <substr,...> only process clips whose key/file contains one of the substrings
    #                       (used for targeted re-recording after narrative edits)

Design notes
------------
* Input is `artifacts/voice-v2/spec.json` produced by `export-spec.mjs`; each
  clip already carries the frozen cast from `src/v2/content/cast.ts`
  (`voice`, `rate`, `pitch`) and the normalized `ttsText` (display text and
  subtitles are never modified). Nothing is read from the network at runtime —
  Edge TTS is only called here, at build time, and the MP3s are written under
  `public/voice-v2/`.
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
* Cumulative retry history: the previous report (if any) is merged in, keyed by
  output file, so a clip retried in an earlier run keeps its full attempt/error
  history in `artifacts/voice-v2/synth-report.json`.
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
DEFAULT_SPEC = os.path.join('artifacts', 'voice-v2', 'spec.json')
DEFAULT_OUT = os.path.join('public', 'voice-v2')
DEFAULT_REPORT = os.path.join('artifacts', 'voice-v2', 'synth-report.json')
DEFAULT_CONCURRENCY = 4
MAX_CONCURRENCY = 4
DEFAULT_RETRIES = 5
DEFAULT_TIMEOUT = 150.0
BACKOFF_BASE = 1.5
BACKOFF_CAP = 20.0
OUT_PREFIX = 'voice-v2/'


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
            '  PYTHONPATH=/tmp/edge-tts python3 scripts/voice-v2/synthesize.py\n'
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
    if not rel.startswith(OUT_PREFIX):
        raise ValueError('clip file must start with %r: %r' % (OUT_PREFIX, rel))
    rel = rel[len(OUT_PREFIX):]
    if os.path.isabs(rel) or '..' in rel.split('/'):
        raise ValueError('Refusing unsafe clip path: %r' % clip['file'])
    return os.path.join(out_dir, rel)


def load_previous(path):
    """Load cumulative retry history from a previous report (keyed by output FILE)."""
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

    # --only explicitly re-records the selected clips, so it must not skip
    # existing files; --force re-records everything.
    if not args.force and not args.only and mp3_looks_valid(abs_out):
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
                    % (now_iso()[11:19], key[:46], size, time.monotonic() - attempt_started, attempts, args.retries + 1),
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
                        % (now_iso()[11:19], key[:45], attempts, args.retries + 1, message, elapsed, wait),
                        flush=True,
                    )
                    await asyncio.sleep(wait)
                else:
                    print(
                        '[%s] FAIL %-46s attempt %d/%d failed (%s) after %.1fs'
                        % (now_iso()[11:19], key[:46], attempts, args.retries + 1, message, elapsed),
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


def select_clips(clips, only):
    if not only:
        return clips
    needles = [x.strip() for x in only.split(',') if x.strip()]
    return [c for c in clips if any(n in c['key'] or n in c['file'] for n in needles)]


async def run(args):
    edge_tts = import_edge_tts()
    spec_path = resolve_path(args.spec)
    out_dir = resolve_path(args.out)
    report_path = resolve_path(args.report)

    with open(spec_path, 'r', encoding='utf-8') as fh:
        spec = json.load(fh)
    all_clips = spec['clips']
    if not all_clips:
        sys.exit('spec has no clips: %s' % spec_path)
    clips = select_clips(all_clips, args.only)
    if not clips:
        sys.exit('--only %r matched no clips' % args.only)

    concurrency = max(1, min(MAX_CONCURRENCY, int(args.concurrency)))
    prior, previous_report = ({}, None) if args.force else load_previous(report_path)
    if args.only and not previous_report:
        print('note: --only needs a previous full run to carry untouched clips; synthesizing all clips instead', flush=True)
        clips = all_clips

    print(
        'Edge TTS: %d clips%s, %d chars, concurrency %d, max %d attempts/clip, timeout %.0fs%s'
        % (
            len(clips),
            (' (of %d)' % len(all_clips)) if args.only else '',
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
    # --only is an intentional re-record (e.g. copy edits): the selected clips
    # start fresh history for their new audio; untouched clips keep their
    # cumulative history through the carry-over below.
    clip_prior = {} if args.only else prior
    tasks = [
        synthesize_clip(edge_tts, clip, output_path(out_dir, clip), args, sem, clip_prior)
        for clip in clips
    ]
    records = await asyncio.gather(*tasks)
    elapsed = round(time.monotonic() - t0, 2)
    finished_at = now_iso()

    # With --only, keep untouched clips from the previous report so the report
    # still covers the whole spec. Carried records are marked skipped for this
    # run (attempts=0) while keeping their cumulative retry history/bytes.
    if args.only and previous_report:
        prev_by_file = {r.get('file'): r for r in previous_report.get('clips', [])}
        touched_files = {r['file'] for r in records}
        all_files = [c['file'] for c in all_clips]
        carried = []
        for c in all_clips:
            if c['file'] in touched_files:
                continue
            prev = prev_by_file.get(c['file'])
            if not prev:
                continue
            carried.append({
                **prev,
                'status': 'skipped',
                'attempts': 0,
                'errors': [],
                'waitsSec': [],
                'seconds': 0.0,
            })
        records = records + carried
        order = {f: i for i, f in enumerate(all_files)}
        records.sort(key=lambda r: order.get(r['file'], 10 ** 9))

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
        'only': args.only or None,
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
    parser = argparse.ArgumentParser(description='Synthesize the v2.0 voice-over spec with Edge TTS.')
    parser.add_argument('--spec', default=DEFAULT_SPEC, help='speech spec JSON (default: %(default)s)')
    parser.add_argument('--out', default=DEFAULT_OUT, help='output directory for MP3s (default: %(default)s)')
    parser.add_argument('--report', default=DEFAULT_REPORT, help='retry/report JSON (default: %(default)s)')
    parser.add_argument('--concurrency', type=int, default=DEFAULT_CONCURRENCY, help='parallel requests, clamped to 1..4 (default: %(default)s)')
    parser.add_argument('--retries', type=int, default=DEFAULT_RETRIES, help='retries after the first attempt (default: %(default)s)')
    parser.add_argument('--timeout', type=float, default=DEFAULT_TIMEOUT, help='per-attempt timeout in seconds (default: %(default)s)')
    parser.add_argument('--force', action='store_true', help='re-synthesize existing clips')
    parser.add_argument('--only', default='', help='comma-separated substrings; only synthesize matching keys/files')
    args = parser.parse_args()
    if args.concurrency > MAX_CONCURRENCY:
        print('note: concurrency clamped to %d' % MAX_CONCURRENCY, flush=True)
    sys.exit(asyncio.run(run(args)))


if __name__ == '__main__':
    main()
