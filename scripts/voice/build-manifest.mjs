#!/usr/bin/env node
/**
 * build-manifest.mjs — probe the generated MP3s and write the voice manifests.
 *
 * Usage (from the repo root):
 *   ./scripts/pnpm exec node --experimental-strip-types scripts/voice/build-manifest.mjs
 *   # optional: --generated-at 2026-12-19T15:00:00.000Z   (or env VOICE_GENERATED_AT)
 *
 * Reads : artifacts/voice/spec.json + public/voice/**\/*.mp3
 * Writes: src/audio/voice-manifest.ts       (runtime manifest; exports kept from skeleton)
 *         public/voice/manifest.json        (same data as JSON, synced)
 *         artifacts/voice/audio-facts.json  (per-clip bytes/duration facts for the report/validation)
 *
 * Duration probing: `afinfo` on macOS, falling back to `ffprobe` (ffmpeg). Both
 * report the real MP3 duration; `durationMs` is the rounded duration in ms.
 * Every clip is checked: file exists, > 2 KB, readable duration > 0; the build
 * fails loudly if any clip is missing or unreadable.
 *
 * The skeleton's exported names, types, VOICE_PRELOAD/VOICE_STATS shapes and the
 * `fnv1aHash` / `speechVoiceKey` / `getVoiceClip` implementations are kept
 * verbatim — only data is filled in. Do not edit the generated files by hand;
 * change content/voices and rerun the pipeline (scripts/voice/README.md).
 */
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const MIN_BYTES = 2048;
const EXPECTED = {
  total: 105,
  radio: 72,
  node: 12,
  prologue: 1,
  card: 3,
  ending: 8,
  archive: 9,
  radioGroups: 34,
  castRoles: 8,
};

/* ------------------------------ CLI ------------------------------ */
function parseArgs(argv) {
  const out = {
    spec: 'artifacts/voice/spec.json',
    publicDir: 'public',
    ts: 'src/audio/voice-manifest.ts',
    json: 'public/voice/manifest.json',
    facts: 'artifacts/voice/audio-facts.json',
    generatedAt: process.env.VOICE_GENERATED_AT || '',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--spec') out.spec = argv[++i];
    else if (arg === '--public') out.publicDir = argv[++i];
    else if (arg === '--ts') out.ts = argv[++i];
    else if (arg === '--json') out.json = argv[++i];
    else if (arg === '--facts') out.facts = argv[++i];
    else if (arg === '--generated-at') out.generatedAt = argv[++i];
    else if (arg === '--help' || arg === '-h') {
      console.log('Usage: build-manifest.mjs [--spec <path>] [--public <dir>] [--ts <path>] [--json <path>] [--facts <path>] [--generated-at <iso>]');
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return out;
}
const args = parseArgs(process.argv.slice(2));
const abs = (p) => resolve(ROOT, p);

/* ---------------------------- utilities ---------------------------- */
const q = (value) => `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const assert = (cond, message) => {
  if (!cond) throw new Error(`build-manifest: ${message}`);
};

/** Human-readable byte/duration summary helper. */
function formatDuration(ms) {
  const totalSec = Math.round(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

/* --------------------------- duration probe --------------------------- */
function probeWithAfInfo(file) {
  try {
    const out = execFileSync('afinfo', [file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const match = out.match(/estimated duration:\s*([0-9]+(?:\.[0-9]+)?)\s*sec/i);
    if (!match) return null;
    const sec = Number(match[1]);
    if (!Number.isFinite(sec) || sec <= 0) return null;
    return { tool: 'afinfo', sec, ms: Math.round(sec * 1000) };
  } catch {
    return null;
  }
}

function probeWithFfprobe(file) {
  try {
    const out = execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', file],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    ).trim();
    const sec = Number(out);
    if (!Number.isFinite(sec) || sec <= 0) return null;
    return { tool: 'ffprobe', sec, ms: Math.round(sec * 1000) };
  } catch {
    return null;
  }
}

const probeCache = new Map();
function probeDuration(file) {
  if (probeCache.has(file)) return probeCache.get(file);
  const result = probeWithAfInfo(file) ?? probeWithFfprobe(file);
  if (!result) {
    throw new Error(
      `Cannot read MP3 duration for ${file}. Install macOS afinfo (built in) or ffprobe (ffmpeg) and rerun.`,
    );
  }
  probeCache.set(file, result);
  return result;
}

/* ------------------------------ load spec ------------------------------ */
const specPath = abs(args.spec);
const spec = JSON.parse(await readFile(specPath, 'utf8'));
assert(spec && Array.isArray(spec.clips), `invalid spec: ${args.spec}`);
assert(spec.preload && spec.cast && spec.meta, 'spec is missing meta/cast/preload');

const specClips = spec.clips;
const countByGroup = {};
for (const clip of specClips) countByGroup[clip.group] = (countByGroup[clip.group] ?? 0) + 1;
assert(specClips.length === EXPECTED.total, `expected ${EXPECTED.total} clips in spec, got ${specClips.length}`);
assert(countByGroup.radio === EXPECTED.radio, `expected ${EXPECTED.radio} radio clips, got ${countByGroup.radio}`);
assert(countByGroup.node === EXPECTED.node, `expected ${EXPECTED.node} node clips, got ${countByGroup.node}`);
assert(countByGroup.prologue === EXPECTED.prologue, `expected ${EXPECTED.prologue} prologue clip, got ${countByGroup.prologue}`);
assert(countByGroup.card === EXPECTED.card, `expected ${EXPECTED.card} chapter cards, got ${countByGroup.card}`);
assert(countByGroup.ending === EXPECTED.ending, `expected ${EXPECTED.ending} endings, got ${countByGroup.ending}`);
assert(countByGroup.archive === EXPECTED.archive, `expected ${EXPECTED.archive} archives, got ${countByGroup.archive}`);
assert(specClips.every((c) => typeof c.key === 'string' && c.key), 'clip missing key');
assert(specClips.every((c) => typeof c.ttsText === 'string' && c.ttsText.length > 0), 'clip missing ttsText');
assert(new Set(specClips.map((c) => c.key)).size === specClips.length, 'duplicate clip keys in spec');
assert(new Set(specClips.map((c) => c.file)).size === specClips.length, 'duplicate clip files in spec');
for (const clip of specClips) {
  assert(clip.file.startsWith('voice/') && !clip.file.includes('..') && !/^[a-z]+:\/\//i.test(clip.file), `bad clip file: ${clip.file}`);
}
const SPEECH_KEY_RE = /^speech:[0-9a-f]{8}$/;
assert(specClips.filter((c) => c.key.startsWith('speech:')).every((c) => SPEECH_KEY_RE.test(c.key)), 'malformed speech key');
assert(
  specClips.every((c) => ['radio', 'node', 'prologue', 'card', 'ending', 'archive'].includes(c.group)),
  'unexpected clip group in spec',
);
assert(
  specClips.every((c) => c.key.startsWith('speech:') || ['prologue', 'card', 'ending', 'archive'].includes(c.group)),
  'narrative clip keys must not use the speech: prefix',
);

/** Local copy of the manifest hash, used to verify speech keys against display text. */
function fnv1aHash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
for (const clip of specClips) {
  if (!clip.key.startsWith('speech:')) continue;
  assert(typeof clip.speaker === 'string' && clip.speaker, `speech clip ${clip.key} missing speaker`);
  assert(typeof clip.displayText === 'string' && clip.displayText, `speech clip ${clip.key} missing displayText`);
  // Length-prefixed encoding: unambiguous even when speaker/text contain '\n'.
  const expectedKey = `speech:${fnv1aHash(`${clip.speaker.length}:${clip.speaker}${clip.displayText}`)}`;
  assert(clip.key === expectedKey, `speech key ${clip.key} does not match length-prefixed hash of speaker + displayText (expected ${expectedKey})`);
}

/* ------------------------------ probe files ------------------------------ */
const publicDir = abs(args.publicDir);
const facts = [];
const failures = [];
let totalBytes = 0;
let totalDurationMs = 0;
let smallestBytes = null;
let largestBytes = null;
let smallestDuration = null;
let largestDuration = null;
const usedTools = new Set();

for (const clip of specClips) {
  const filePath = join(publicDir, clip.file);
  let fileStat;
  try {
    fileStat = await stat(filePath);
  } catch {
    failures.push(`${clip.key}: missing file ${clip.file}`);
    continue;
  }
  if (!fileStat.isFile()) {
    failures.push(`${clip.key}: not a file ${clip.file}`);
    continue;
  }
  if (fileStat.size <= MIN_BYTES) {
    failures.push(`${clip.key}: file too small (${fileStat.size} B <= ${MIN_BYTES} B) ${clip.file}`);
    continue;
  }
  let probe;
  try {
    probe = probeDuration(filePath);
  } catch (error) {
    failures.push(`${clip.key}: ${error.message}`);
    continue;
  }
  usedTools.add(probe.tool);
  if (!(probe.ms > 0)) {
    failures.push(`${clip.key}: invalid duration ${probe.ms} ms for ${clip.file}`);
    continue;
  }
  totalBytes += fileStat.size;
  totalDurationMs += probe.ms;
  if (!smallestBytes || fileStat.size < smallestBytes.bytes) smallestBytes = { key: clip.key, file: clip.file, bytes: fileStat.size };
  if (!largestBytes || fileStat.size > largestBytes.bytes) largestBytes = { key: clip.key, file: clip.file, bytes: fileStat.size };
  if (!smallestDuration || probe.ms < smallestDuration.durationMs) smallestDuration = { key: clip.key, file: clip.file, durationMs: probe.ms };
  if (!largestDuration || probe.ms > largestDuration.durationMs) largestDuration = { key: clip.key, file: clip.file, durationMs: probe.ms };
  facts.push({
    key: clip.key,
    file: clip.file,
    group: clip.group,
    radio: clip.radio,
    speaker: clip.speaker,
    source: clip.source,
    role: clip.role,
    voice: clip.voice,
    rate: clip.rate,
    pitch: clip.pitch,
    bytes: fileStat.size,
    durationMs: probe.ms,
    durationSec: probe.sec,
    ttsChars: clip.textLength,
    secPerChar: Number((probe.sec / Math.max(1, clip.textLength)).toFixed(4)),
    durationTool: probe.tool,
  });
}

if (failures.length > 0) {
  console.error(`build-manifest: ${failures.length} clip(s) failed validation:`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

/* ------------------------------ assemble ------------------------------ */
const generatedAt = args.generatedAt || new Date().toISOString();
assert(!Number.isNaN(Date.parse(generatedAt)), `invalid --generated-at: ${generatedAt}`);

const factsByKey = new Map(facts.map((f) => [f.key, f]));
const VOICE_CLIPS = {};
for (const clip of specClips) {
  const fact = factsByKey.get(clip.key);
  assert(fact, `missing probed facts for ${clip.key}`);
  VOICE_CLIPS[clip.key] = {
    file: clip.file,
    durationMs: fact.durationMs,
    group: clip.group,
    radio: clip.radio,
    speaker: clip.speaker,
    source: clip.source,
  };
}

const VOICE_CAST = {};
for (const [role, entry] of Object.entries(spec.cast)) {
  assert(typeof entry.voice === 'string' && entry.voice, `cast ${role} missing voice`);
  assert(typeof entry.rate === 'string' && entry.rate, `cast ${role} missing rate`);
  assert(typeof entry.pitch === 'string' && entry.pitch, `cast ${role} missing pitch`);
  assert(typeof entry.note === 'string' && entry.note, `cast ${role} missing note`);
  VOICE_CAST[role] = { voice: entry.voice, rate: entry.rate, pitch: entry.pitch, note: entry.note };
}
assert(Object.keys(VOICE_CAST).length === EXPECTED.castRoles, `expected ${EXPECTED.castRoles} cast roles, got ${Object.keys(VOICE_CAST).length}`);

const preload = spec.preload;
assert(preload && preload.chapters, 'spec.preload missing');
assert(Array.isArray(preload.prologue) && Array.isArray(preload.all), 'spec.preload arrays missing');
for (const [label, keys] of [
  ['prologue', preload.prologue],
  ['chapters.1', preload.chapters['1']],
  ['chapters.2', preload.chapters['2']],
  ['chapters.3', preload.chapters['3']],
  ['endings', Object.values(preload.endings).flat()],
  ['archives', Object.values(preload.archives).flat()],
  ['all', preload.all],
]) {
  assert(Array.isArray(keys), `preload.${label} is not an array`);
  assert(new Set(keys).size === keys.length, `preload.${label} contains duplicate keys`);
  for (const key of keys) assert(key in VOICE_CLIPS, `preload.${label} references unknown key ${key}`);
}
assert(Object.keys(preload.endings).length === EXPECTED.ending, `preload.endings expected ${EXPECTED.ending} entries`);
assert(Object.keys(preload.archives).length === EXPECTED.archive, `preload.archives expected ${EXPECTED.archive} entries`);
assert(preload.all.length === EXPECTED.total, `preload.all expected ${EXPECTED.total} keys, got ${preload.all.length}`);
assert(preload.all.every((key) => key in VOICE_CLIPS), 'preload.all references unknown key');
assert(preload.all.length === Object.keys(VOICE_CLIPS).length, 'preload.all does not cover every clip');
{
  const partition = [
    ...preload.prologue,
    ...preload.chapters['1'],
    ...preload.chapters['2'],
    ...preload.chapters['3'],
    ...Object.values(preload.endings).flat(),
  ];
  assert(partition.length === EXPECTED.total, `prologue+chapters+endings expected ${EXPECTED.total} keys, got ${partition.length}`);
  assert(new Set(partition).size === EXPECTED.total, 'prologue+chapters+endings contains duplicates');
  assert(partition.every((key) => key in VOICE_CLIPS), 'prologue+chapters+endings references unknown key');
  const archivePartition = [...Object.values(preload.archives).flat()];
  assert(archivePartition.every((key) => key in VOICE_CLIPS), 'preload.archives references unknown key');
}

const stats = {
  clips: specClips.length,
  totalDurationMs,
  totalBytes,
  generatedAt,
};

/* ---------------------------- render TS ---------------------------- */
const groupLabels = {
  radio: `radio (${countByGroup.radio}) — RADIO 全量 ${EXPECTED.radioGroups} 组 / ${countByGroup.radio} 行`,
  node: `node (${countByGroup.node}) — PERSONAL_NODES 4 角色 × 3 章 completeText`,
  prologue: `prologue (${countByGroup.prologue}) — 序章：标题 + 4 段正文（旁白）`,
  card: `card (${countByGroup.card}) — 章节卡：第一章/第二章/第三章`,
  ending: `ending (${countByGroup.ending}) — 4 角色 × dawn/survivor（角色声线）`,
  archive: `archive (${countByGroup.archive}) — 园区档案（旁白）`,
};
const groupOrder = ['radio', 'node', 'prologue', 'card', 'ending', 'archive'];
const clipLines = [];
for (const group of groupOrder) {
  const groupClips = specClips.filter((c) => c.group === group);
  if (groupClips.length === 0) continue;
  clipLines.push(`  // ---- ${groupLabels[group]} ----`);
  for (const clip of groupClips) {
    const entry = VOICE_CLIPS[clip.key];
    clipLines.push(
      `  ${q(clip.key)}: { file: ${q(entry.file)}, durationMs: ${entry.durationMs}, group: ${q(entry.group)}, radio: ${entry.radio}, speaker: ${q(entry.speaker)}, source: ${q(entry.source)} },`,
    );
  }
  clipLines.push('');
}
if (clipLines[clipLines.length - 1] === '') clipLines.pop();

const castLines = [];
const castRoles = Object.keys(VOICE_CAST);
for (const role of castRoles) {
  const entry = VOICE_CAST[role];
  castLines.push(`  ${role}: {`);
  castLines.push(`    voice: ${q(entry.voice)},`);
  castLines.push(`    rate: ${q(entry.rate)},`);
  castLines.push(`    pitch: ${q(entry.pitch)},`);
  castLines.push(`    note: ${q(entry.note)},`);
  castLines.push('  },');
}

const formatKeyList = (keys, indent) => {
  const pad = ' '.repeat(indent);
  return `[\n${keys.map((key) => `${pad}  ${q(key)},`).join('\n')}\n${pad}]`;
};
const chaptersLines = [];
for (const id of ['1', '2', '3']) {
  chaptersLines.push(`    '${id}': ${formatKeyList(preload.chapters[id], 4)},`);
}
const endingsLines = Object.entries(preload.endings).map(
  ([key, keys]) => `    ${q(key)}: [${keys.map(q).join(', ')}],`,
);
const archivesLines = Object.entries(preload.archives).map(
  ([key, keys]) => `    ${q(key)}: [${keys.map(q).join(', ')}],`,
);

const speakerToRole = spec.meta.speakerToRole ?? {};
const speakerMapText = Object.entries(speakerToRole)
  .map(([speaker, role]) => `${speaker}=${role}`)
  .join('、');

const ts = `/**
 * GENERATED voice-over manifest for 《侏罗纪公园：失控之夜》 — do not edit by hand.
 *
 * Built by \`scripts/voice/build-manifest.mjs\` from the generated clips under
 * \`public/voice/\` (spec: \`artifacts/voice/spec.json\`). Rerun the pipeline in
 * \`scripts/voice/README.md\` after changing copy, casting or audio.
 *
 * Every narration clip is a local, build-time-generated MP3 under
 * \`public/voice/\`. Nothing is fetched from third parties at runtime.
 *
 * Lookup model:
 *  - RADIO lines and personal-node \`completeText\` are spoken by a cast member
 *    and addressed by \`speechVoiceKey(speaker, text)\` (stable FNV-1a hash of
 *    the length-prefixed \`speaker.length + ':' + speaker + text\`; the display
 *    text is unchanged, and the length prefix keeps the encoding unambiguous).
 *  - Prologue, chapter cards, archives and endings have explicit keys:
 *    \`prologue\`, \`chapter:1..3\`, \`archive:<id>\`, \`ending:<character>:<tier>\`.
 *
 * Snapshot: ${stats.clips} clips · ${stats.totalDurationMs} ms (${formatDuration(stats.totalDurationMs)}) · ${stats.totalBytes} bytes · generatedAt ${stats.generatedAt}
 * Speaker -> cast role: ${speakerMapText}
 */
export type VoiceGroup = 'radio' | 'node' | 'prologue' | 'card' | 'ending' | 'archive';

export interface VoiceClip {
  /** Relative to the app base (\`voice/...\`). */
  file: string;
  durationMs: number;
  group: VoiceGroup;
  /** Apply the radio filter chain when playing. */
  radio: boolean;
  speaker: string;
  /** Stable human-readable source (\`radio:ch1_intro:0\`, \`node:grant:1\`, …). */
  source: string;
}

export interface VoiceCastEntry {
  voice: string;
  rate: string;
  pitch: string;
  note: string;
}

export const VOICE_CLIPS: Record<string, VoiceClip> = {
${clipLines.join('\n')}
};

export const VOICE_CAST: Record<string, VoiceCastEntry> = {
${castLines.join('\n')}
};

export const VOICE_PRELOAD: {
  prologue: string[];
  chapters: Record<'1' | '2' | '3', string[]>;
  endings: Record<string, string[]>;
  archives: Record<string, string[]>;
  all: string[];
} = {
  prologue: ${formatKeyList(preload.prologue, 2)},
  chapters: {
${chaptersLines.join('\n')}
  },
  endings: {
${endingsLines.join('\n')}
  },
  archives: {
${archivesLines.join('\n')}
  },
  all: ${formatKeyList(preload.all, 2)},
};

export const VOICE_STATS: { clips: number; totalDurationMs: number; totalBytes: number; generatedAt: string } = {
  clips: ${stats.clips},
  totalDurationMs: ${stats.totalDurationMs},
  totalBytes: ${stats.totalBytes},
  generatedAt: ${q(stats.generatedAt)},
};

/** Stable FNV-1a 32-bit hash (UTF-16 code units, hex, 8 chars). */
export function fnv1aHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/**
 * Manifest key for a radio / node line (speaker + display text).
 * Length-prefixed payload: \`\${speaker.length}:\${speaker}\${text}\` — unambiguous
 * even when the speaker or text contains newlines.
 */
export function speechVoiceKey(speaker: string, text: string): string {
  return \`speech:\${fnv1aHash(\`\${speaker.length}:\${speaker}\${text}\`)}\`;
}

export function getVoiceClip(key: string): VoiceClip | undefined {
  return VOICE_CLIPS[key];
}
`;

/* ---------------------------- render JSON ---------------------------- */
const manifest = {
  version: 1,
  project: '侏罗纪公园：失控之夜',
  generatedAt,
  stats,
  cast: VOICE_CAST,
  preload,
  clips: VOICE_CLIPS,
};
function renderManifestJson(data) {
  const lines = ['{'];
  const topKeys = Object.keys(data);
  topKeys.forEach((key, index) => {
    const comma = index < topKeys.length - 1 ? ',' : '';
    if (key === 'clips') {
      lines.push('  "clips": {');
      const entries = Object.entries(data.clips);
      entries.forEach(([clipKey, clip], clipIndex) => {
        const tail = clipIndex < entries.length - 1 ? ',' : '';
        lines.push(
          `    ${JSON.stringify(clipKey)}: { "file": ${JSON.stringify(clip.file)}, "durationMs": ${clip.durationMs}, "group": ${JSON.stringify(clip.group)}, "radio": ${clip.radio}, "speaker": ${JSON.stringify(clip.speaker)}, "source": ${JSON.stringify(clip.source)} }${tail}`,
        );
      });
      lines.push(`  }${comma}`);
    } else {
      const block = JSON.stringify(data[key], null, 2).replace(/\n/g, '\n  ');
      lines.push(`  ${JSON.stringify(key)}: ${block}${comma}`);
    }
  });
  lines.push('}');
  return `${lines.join('\n')}\n`;
}
const manifestJson = renderManifestJson(manifest);
assert(JSON.stringify(JSON.parse(manifestJson)) === JSON.stringify(manifest), 'manifest JSON round-trip mismatch');

/* ------------------------------ write ------------------------------ */
const tsPath = abs(args.ts);
const jsonPath = abs(args.json);
const factsPath = abs(args.facts);
await mkdir(dirname(tsPath), { recursive: true });
await mkdir(dirname(jsonPath), { recursive: true });
await mkdir(dirname(factsPath), { recursive: true });

const factsDoc = {
  generatedAt,
  durationTool: [...usedTools].join('+'),
  clipCount: facts.length,
  totalBytes,
  totalDurationMs,
  smallestBytes,
  largestBytes,
  smallestDuration,
  largestDuration,
  groups: groupOrder
    .filter((group) => countByGroup[group])
    .map((group) => {
      const groupFacts = facts.filter((f) => f.group === group);
      return {
        group,
        clips: groupFacts.length,
        bytes: groupFacts.reduce((n, f) => n + f.bytes, 0),
        durationMs: groupFacts.reduce((n, f) => n + f.durationMs, 0),
      };
    }),
  clips: facts,
};

await writeFile(tsPath, ts, 'utf8');
await writeFile(jsonPath, manifestJson, 'utf8');
await writeFile(factsPath, `${JSON.stringify(factsDoc, null, 2)}\n`, 'utf8');

console.log(`spec        : ${abs(args.spec)} (${specClips.length} clips)`);
console.log(`probed with : ${[...usedTools].join(', ')}`);
console.log(`VOICE_CLIPS : ${Object.keys(VOICE_CLIPS).length} clips`);
console.log(`VOICE_CAST  : ${Object.keys(VOICE_CAST).length} roles`);
console.log(`VOICE_PRELOAD: prologue ${preload.prologue.length}, ch1 ${preload.chapters['1'].length}, ch2 ${preload.chapters['2'].length}, ch3 ${preload.chapters['3'].length}, endings ${Object.keys(preload.endings).length}, archives ${Object.keys(preload.archives).length}, all ${preload.all.length}`);
console.log(`totals      : ${stats.totalBytes} bytes (${(stats.totalBytes / 1024 / 1024).toFixed(2)} MB), ${stats.totalDurationMs} ms (${formatDuration(stats.totalDurationMs)}), avg ${Math.round(stats.totalBytes / stats.clips)} B / ${Math.round(stats.totalDurationMs / stats.clips)} ms`);
console.log(`largest     : ${largestBytes.key} ${largestBytes.bytes} B · ${largestDuration.key} ${largestDuration.durationMs} ms`);
console.log(`smallest    : ${smallestBytes.key} ${smallestBytes.bytes} B · ${smallestDuration.key} ${smallestDuration.durationMs} ms`);
console.log(`generatedAt : ${generatedAt}`);
console.log(`wrote       : ${args.ts}`);
console.log(`wrote       : ${args.json}`);
console.log(`wrote       : ${args.facts}`);
