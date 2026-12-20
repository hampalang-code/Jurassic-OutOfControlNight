#!/usr/bin/env node
/**
 * smoke.mjs — quick integration check of the generated v2 voice manifest.
 *
 * Usage (from the repo root):
 *   ./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/smoke.mjs
 *
 * Verifies the exact contract the game consumes:
 *   - `getVoiceClip()` resolves `prologue`, `chapter:1..3`, `ending:grant:dawn`
 *     (+ all 8 endings), a SCRIPT radio key, a SCRIPT npc/quest/event/cutscene
 *     key, a node key and an archive key;
 *   - every content `SCRIPT` key resolves;
 *   - every `VOICE_PRELOAD` key resolves;
 *   - each resolved clip's `file` exists under `public/voice-v2/` and is >2 KB;
 *   - manifest TS and public/voice-v2/manifest.json agree on the key count.
 *
 * Writes `artifacts/voice-v2/smoke.json`; exit code non-zero on any failure.
 */
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describeMissing, loadContent } from './lib/load-content.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const abs = (p) => resolve(ROOT, p);
const MIN_BYTES = 2048;

/* CLI: --public <dir> --manifest <ts> --json <out> (fixture / QA overrides). */
function parseArgs(argv) {
  const out = {
    publicDir: 'public',
    manifest: 'src/audio/voice-manifest.ts',
    json: 'artifacts/voice-v2/smoke.json',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--public') out.publicDir = argv[++i];
    else if (arg === '--manifest') out.manifest = argv[++i];
    else if (arg === '--json') out.json = argv[++i];
    else if (arg === '--help' || arg === '-h') {
      console.log('Usage: smoke.mjs [--public <dir>] [--manifest <voice-manifest.ts>] [--json <out>]');
      process.exit(0);
    } else throw new Error(`Unknown argument: ${arg}`);
  }
  return out;
}
const cli = parseArgs(process.argv.slice(2));
const publicDir = cli.publicDir;

const content = await loadContent();
if (content.missing.length || content.errors.length) {
  console.error('smoke: v2 content is not ready yet.');
  console.error(describeMissing(content));
  process.exit(2);
}

const manifestMod = await import(pathToFileURL(abs(cli.manifest)).href);
const { VOICE_CLIPS, VOICE_PRELOAD, VOICE_CAST, VOICE_CAST_BY_SPEAKER, VOICE_STATS, getVoiceClip } = manifestMod;

const manifestJson = JSON.parse(await readFile(abs(join(publicDir, 'voice-v2/manifest.json')), 'utf8'));
const { script: SCRIPT, scriptOrder, radio: RADIO } = content;
const longform = [
  ['prologue', 'prologue', 'prologue'],
  ['chapter:1', 'chapter:1', 'card'],
  ['chapter:2', 'chapter:2', 'card'],
  ['chapter:3', 'chapter:3', 'card'],
  ['ending:grant:dawn', 'ending:grant:dawn', 'ending'],
  ['ending:grant:survivor', 'ending:grant:survivor', 'ending'],
  ['ending:sattler:dawn', 'ending:sattler:dawn', 'ending'],
  ['ending:sattler:survivor', 'ending:sattler:survivor', 'ending'],
  ['ending:malcolm:dawn', 'ending:malcolm:dawn', 'ending'],
  ['ending:malcolm:survivor', 'ending:malcolm:survivor', 'ending'],
  ['ending:muldoon:dawn', 'ending:muldoon:dawn', 'ending'],
  ['ending:muldoon:survivor', 'ending:muldoon:survivor', 'ending'],
  ['node:grant:1', 'node:grant:1', 'node'],
  ['archive:ch1-1', 'archive:ch1-1', 'archive'],
];

const groupOf = (entry) => entry.group ?? (entry.radio ? 'radio' : 'cutscene');
const firstScriptByGroup = (group) => scriptOrder.find((k) => groupOf(SCRIPT[k]) === group);
const radioKeys = campaignKeys(Object.values(RADIO).flat());
function campaignKeys(keys) {
  return [...new Set(keys)];
}

const targets = [];
const addTarget = (label, key, expectedGroup) => {
  if (key) targets.push({ label, key, expectedGroup });
  else targets.push({ label, key: null, expectedGroup, missing: true });
};
addTarget('prologue', 'prologue', 'prologue');
addTarget('chapter:1', 'chapter:1', 'card');
addTarget('chapter:2', 'chapter:2', 'card');
addTarget('chapter:3', 'chapter:3', 'card');
for (const key of [
  'ending:grant:dawn', 'ending:grant:survivor', 'ending:sattler:dawn', 'ending:sattler:survivor',
  'ending:malcolm:dawn', 'ending:malcolm:survivor', 'ending:muldoon:dawn', 'ending:muldoon:survivor',
]) addTarget(key, key, 'ending');
for (const node of content.nodes) addTarget(`node ${node.character}:${node.chapter}`, `node:${node.character}:${node.chapter}`, 'node');
for (const archive of content.archives) addTarget(`archive ${archive.id}`, `archive:${archive.id}`, 'archive');
addTarget('SCRIPT radio', radioKeys[0], 'radio');
addTarget('SCRIPT npc', firstScriptByGroup('npc'), 'npc');
addTarget('SCRIPT quest', firstScriptByGroup('quest'), 'quest');
addTarget('SCRIPT event', firstScriptByGroup('event'), 'event');
addTarget('SCRIPT cutscene', firstScriptByGroup('cutscene'), 'cutscene');
addTarget('SCRIPT tutorial', firstScriptByGroup('tutorial'), 'tutorial');

const problems = [];
const rows = [];
for (const target of targets) {
  if (!target.key) {
    // tutorial/quest/cutscene may legitimately be absent; only required groups fail.
    const required = ['prologue', 'card', 'ending', 'node', 'archive', 'radio', 'npc', 'event'].includes(target.expectedGroup);
    if (required) problems.push(`${target.label}: no such clip in content`);
    rows.push({ label: target.label, key: null, ok: !required, detail: required ? 'missing from content' : 'group not present in content (n/a)' });
    continue;
  }
  const clip = getVoiceClip(target.key);
  if (!clip) {
    problems.push(`${target.label}: getVoiceClip('${target.key}') returned undefined`);
    rows.push({ label: target.label, key: target.key, ok: false, detail: 'getVoiceClip returned undefined' });
    continue;
  }
  let size = 0;
  let exists = false;
  try {
    const st = await stat(abs(join(publicDir, clip.file)));
    exists = st.isFile();
    size = st.size;
  } catch {
    exists = false;
  }
  const ok = exists && size > MIN_BYTES && clip.file.startsWith('voice-v2/');
  if (!ok) problems.push(`${target.label}: clip '${target.key}' -> ${clip.file} missing/too small under public/voice-v2/`);
  rows.push({
    label: target.label,
    key: target.key,
    ok,
    file: clip.file,
    group: clip.group,
    radio: clip.radio,
    speaker: clip.speaker,
    durationMs: clip.durationMs,
    bytes: size,
    detail: ok ? 'resolved; file exists under public/voice-v2' : 'missing/too small file',
  });
}

// Every SCRIPT key resolves.
const scriptMissing = scriptOrder.filter((key) => !getVoiceClip(key));
for (const key of scriptMissing) problems.push(`SCRIPT.${key}: getVoiceClip returned undefined`);
// Every preload key resolves + file exists.
const preloadMissing = [];
let preloadResolved = 0;
for (const key of VOICE_PRELOAD.all) {
  const clip = getVoiceClip(key);
  if (!clip) {
    preloadMissing.push(key);
    continue;
  }
  try {
    const st = await stat(abs(join(publicDir, clip.file)));
    if (st.isFile() && st.size > MIN_BYTES) preloadResolved += 1;
    else preloadMissing.push(key);
  } catch {
    preloadMissing.push(key);
  }
}
for (const key of preloadMissing.slice(0, 20)) problems.push(`preload key failed: ${key}`);
// Manifest TS vs JSON.
const tsCount = Object.keys(VOICE_CLIPS).length;
const jsonCount = Object.keys(manifestJson.clips ?? {}).length;
if (tsCount !== jsonCount) problems.push(`manifest TS ${tsCount} clips != JSON ${jsonCount}`);
if (VOICE_STATS.clips !== tsCount) problems.push(`VOICE_STATS.clips ${VOICE_STATS.clips} != ${tsCount}`);
if (getVoiceClip('does:not:exist') !== undefined) problems.push('getVoiceClip(unknown key) should be undefined');

// Counts by group (for the report).
const groupCounts = {};
for (const clip of Object.values(VOICE_CLIPS)) groupCounts[clip.group] = (groupCounts[clip.group] ?? 0) + 1;
const scriptCount = scriptOrder.length;
const longformCount = tsCount - scriptCount;

const result = {
  generatedAt: new Date().toISOString(),
  ok: problems.length === 0,
  counts: {
    total: tsCount,
    script: scriptCount,
    longform: longformCount,
    groups: groupCounts,
    castRoles: Object.keys(VOICE_CAST).length,
    speakers: Object.keys(VOICE_CAST_BY_SPEAKER).length,
    radioFlagged: Object.values(VOICE_CLIPS).filter((c) => c.radio).length,
    clean: Object.values(VOICE_CLIPS).filter((c) => !c.radio).length,
    preload: { prologue: VOICE_PRELOAD.prologue.length, ch1: VOICE_PRELOAD.chapters['1'].length, ch2: VOICE_PRELOAD.chapters['2'].length, ch3: VOICE_PRELOAD.chapters['3'].length, shared: VOICE_PRELOAD.shared.length, endings: Object.keys(VOICE_PRELOAD.endings).length, archives: Object.keys(VOICE_PRELOAD.archives).length, all: VOICE_PRELOAD.all.length },
  },
  stats: VOICE_STATS,
  resolution: rows,
  script: { total: scriptCount, resolved: scriptCount - scriptMissing.length, missing: scriptMissing },
  preload: { total: VOICE_PRELOAD.all.length, resolved: preloadResolved, missing: preloadMissing },
  problems,
};
await mkdir(dirname(abs(cli.json)), { recursive: true });
await writeFile(abs(cli.json), `${JSON.stringify(result, null, 2)}\n`, 'utf8');

console.log(`voice-v2 smoke: ${problems.length === 0 ? 'OK' : `FAILED (${problems.length} problem(s))`}`);
console.log(`manifest: ${tsCount} clips = SCRIPT ${scriptCount} + longform ${longformCount}; ${Object.entries(groupCounts).map(([g, n]) => `${g} ${n}`).join(' · ')}`);
console.log(`cast: ${Object.keys(VOICE_CAST).length} roles / ${Object.keys(VOICE_CAST_BY_SPEAKER).length} speakers; radio ${result.counts.radioFlagged} / clean ${result.counts.clean}`);
console.log(`stats: ${VOICE_STATS.totalBytes} B · ${VOICE_STATS.totalDurationMs} ms (${(VOICE_STATS.totalDurationMs / 60000).toFixed(1)} min) · generatedAt ${VOICE_STATS.generatedAt}`);
console.log(`preload: ${VOICE_PRELOAD.all.length} keys; ${preloadResolved}/${VOICE_PRELOAD.all.length} resolve to existing files`);
console.log('key resolution:');
for (const r of rows) {
  if (r.key) {
    console.log(`  ${r.ok ? 'OK  ' : 'FAIL'} ${r.label.padEnd(20)} ${r.key}${r.file ? ` -> ${r.file}${r.bytes ? ` (${r.bytes} B, ${(r.durationMs / 1000).toFixed(1)}s)` : ''}` : ''}`);
  } else {
    console.log(`  ${r.ok ? 'n/a ' : 'FAIL'} ${r.label.padEnd(20)} ${r.detail}`);
  }
}
console.log(`SCRIPT: ${scriptCount - scriptMissing.length}/${scriptCount} keys resolve; missing ${scriptMissing.length}`);
if (problems.length) {
  console.log('PROBLEMS:');
  for (const p of problems) console.log(`  - ${p}`);
}
console.log(`smoke report -> ${abs(cli.json)}`);
process.exit(problems.length === 0 ? 0 : 1);
