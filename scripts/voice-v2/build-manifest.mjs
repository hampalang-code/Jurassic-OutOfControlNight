#!/usr/bin/env node
/**
 * build-manifest.mjs — probe the generated v2.0 MP3s and write the voice manifests.
 *
 * Usage (from the repo root):
 *   ./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/build-manifest.mjs
 *   # optional: --generated-at 2026-12-20T15:00:00.000Z   (or env VOICE_GENERATED_AT)
 *
 * Reads : artifacts/voice-v2/spec.json + public/voice-v2/**\/*.mp3
 * Writes: src/audio/voice-manifest.ts        (runtime manifest; v1-compatible exports + v2 data)
 *         public/voice-v2/manifest.json      (same data as JSON, synced)
 *         artifacts/voice-v2/audio-facts.json (per-clip bytes/duration facts for report/validation)
 *
 * Duration probing: `afinfo` on macOS, falling back to `ffprobe` (ffmpeg). Both
 * report the real MP3 duration; `durationMs` is the rounded duration in ms.
 * Every clip is checked: file exists, > 2 KB, readable duration > 0; the build
 * fails loudly if any clip is missing or unreadable.
 *
 * Exported API kept from the v1 manifest so `src/audio/voice.ts` / `engine.ts`
 * and existing callers keep working:
 *   VoiceGroup, VoiceClip, VoiceCastEntry, VOICE_CLIPS, VOICE_CAST,
 *   VOICE_PRELOAD, VOICE_STATS, fnv1aHash, speechVoiceKey, getVoiceClip.
 * Additive v2 exports: VOICE_CAST_BY_SPEAKER; VOICE_PRELOAD.shared / .groups;
 * VoiceClip.group covers the new script groups (npc/quest/event/tutorial/
 * cutscene/system); VoiceCastEntry carries speaker/role.
 *
 * Do not edit the generated files by hand; change content/cast and rerun the
 * pipeline (scripts/voice-v2/README.md).
 */
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const MIN_BYTES = 2048;
const TARGET = { minTotal: 240, maxTotal: 280 };
const EXPECTED_LONGFORM = { prologue: 1, card: 3, node: 12, ending: 8, archive: 9 };
const SCRIPT_GROUPS = ['radio', 'system', 'npc', 'quest', 'event', 'tutorial', 'cutscene'];
const LONG_GROUPS = ['prologue', 'card', 'node', 'ending', 'archive'];
const GROUP_ORDER = [...SCRIPT_GROUPS, ...LONG_GROUPS];
const EXPECTED_CAST_ROLES = 12;
const EXPECTED_SPEAKERS = 12;

/* ------------------------------ CLI ------------------------------ */
function parseArgs(argv) {
  const out = {
    spec: 'artifacts/voice-v2/spec.json',
    publicDir: 'public',
    ts: 'src/audio/voice-manifest.ts',
    json: 'public/voice-v2/manifest.json',
    facts: 'artifacts/voice-v2/audio-facts.json',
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
function formatDuration(ms) {
  const totalSec = Math.round(ms / 1000);
  return `${Math.floor(totalSec / 60)}m ${String(totalSec % 60).padStart(2, '0')}s`;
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
    throw new Error(`Cannot read MP3 duration for ${file}. Install macOS afinfo (built in) or ffprobe (ffmpeg) and rerun.`);
  }
  probeCache.set(file, result);
  return result;
}

/* ------------------------------ load spec ------------------------------ */
const spec = JSON.parse(await readFile(abs(args.spec), 'utf8'));
assert(spec && Array.isArray(spec.clips), `invalid spec: ${args.spec}`);
assert(spec.preload && spec.cast && spec.meta, 'spec is missing meta/cast/preload');

const specClips = spec.clips;
const countByGroup = {};
for (const clip of specClips) countByGroup[clip.group] = (countByGroup[clip.group] ?? 0) + 1;
const total = specClips.length;
const longformCount = LONG_GROUPS.reduce((n, g) => n + (countByGroup[g] ?? 0), 0);
const scriptCount = total - longformCount;

assert(total >= TARGET.minTotal && total <= TARGET.maxTotal, `expected ${TARGET.minTotal}–${TARGET.maxTotal} clips, got ${total}`);
for (const [group, expected] of Object.entries(EXPECTED_LONGFORM)) {
  assert((countByGroup[group] ?? 0) === expected, `expected ${expected} ${group} clips, got ${countByGroup[group] ?? 0}`);
}
assert(scriptCount === total - 33, `longform count mismatch: script=${scriptCount}, longform=${longformCount}`);
assert(specClips.every((c) => typeof c.key === 'string' && c.key), 'clip missing key');
assert(specClips.every((c) => typeof c.ttsText === 'string' && c.ttsText.length > 0), 'clip missing ttsText');
assert(new Set(specClips.map((c) => c.key)).size === total, 'duplicate clip keys in spec');
assert(new Set(specClips.map((c) => c.file)).size === total, 'duplicate clip files in spec');
for (const clip of specClips) {
  assert(clip.file.startsWith('voice-v2/') && !clip.file.includes('..') && !/^[a-z]+:\/\//i.test(clip.file), `bad clip file: ${clip.file}`);
  assert(GROUP_ORDER.includes(clip.group), `unexpected clip group ${clip.group} (${clip.key})`);
}
assert(
  specClips.every((c) => LONG_GROUPS.includes(c.group) || SCRIPT_GROUPS.includes(c.group)),
  'clip group outside the known v2 set',
);
// Longform keys are explicit; script keys must never collide with reserved longform namespaces.
for (const clip of specClips) {
  if (LONG_GROUPS.includes(clip.group)) {
    assert(!clip.key.startsWith('speech:'), `longform key must not be hashed: ${clip.key}`);
  } else {
    assert(!/^(?:chapter|archive|node|ending):/.test(clip.key) || clip.group === 'archive' || clip.group === 'node', `script key uses reserved namespace: ${clip.key}`);
  }
}

/** Local copy of the manifest hash helpers, used only to verify the compatibility exports. */
function fnv1aHash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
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
const roleOrder = Object.keys(spec.cast);
assert(roleOrder.length === EXPECTED_CAST_ROLES, `expected ${EXPECTED_CAST_ROLES} cast roles, got ${roleOrder.length}`);
for (const role of roleOrder) {
  const entry = spec.cast[role];
  assert(typeof entry.voice === 'string' && entry.voice, `cast ${role} missing voice`);
  assert(typeof entry.rate === 'string' && entry.rate, `cast ${role} missing rate`);
  assert(typeof entry.pitch === 'string' && entry.pitch, `cast ${role} missing pitch`);
  assert(typeof entry.note === 'string' && entry.note, `cast ${role} missing note`);
  assert(typeof entry.speaker === 'string' && entry.speaker, `cast ${role} missing speaker`);
  VOICE_CAST[role] = {
    voice: entry.voice,
    rate: entry.rate,
    pitch: entry.pitch,
    note: entry.note,
    speaker: entry.speaker,
    role,
  };
}
const VOICE_CAST_BY_SPEAKER = {};
for (const [role, entry] of Object.entries(VOICE_CAST)) {
  assert(!VOICE_CAST_BY_SPEAKER[entry.speaker], `duplicate cast speaker ${entry.speaker}`);
  VOICE_CAST_BY_SPEAKER[entry.speaker] = role;
}
assert(Object.keys(VOICE_CAST_BY_SPEAKER).length === EXPECTED_SPEAKERS, `expected ${EXPECTED_SPEAKERS} speakers, got ${Object.keys(VOICE_CAST_BY_SPEAKER).length}`);
for (const [role, entry] of Object.entries(VOICE_CAST)) {
  for (const field of ['voice', 'rate', 'pitch']) {
    assert(entry[field] === spec.cast[role][field], `cast ${role}.${field} changed between spec/meta`);
  }
}

const preload = spec.preload;
assert(preload && preload.chapters, 'spec.preload missing');
assert(Array.isArray(preload.prologue) && Array.isArray(preload.all), 'spec.preload arrays missing');
assert(Array.isArray(preload.shared), 'spec.preload.shared missing');
assert(preload.groups && typeof preload.groups === 'object', 'spec.preload.groups missing');
for (const [label, keys] of [
  ['prologue', preload.prologue],
  ['chapters.1', preload.chapters['1']],
  ['chapters.2', preload.chapters['2']],
  ['chapters.3', preload.chapters['3']],
  ['endings', Object.values(preload.endings).flat()],
  ['archives', Object.values(preload.archives).flat()],
  ['shared', preload.shared],
  ['all', preload.all],
]) {
  assert(Array.isArray(keys), `preload.${label} is not an array`);
  assert(new Set(keys).size === keys.length, `preload.${label} contains duplicate keys`);
  for (const key of keys) assert(key in VOICE_CLIPS, `preload.${label} references unknown key ${key}`);
}
for (const [group, keys] of Object.entries(preload.groups)) {
  assert(GROUP_ORDER.includes(group), `preload.groups has unknown group ${group}`);
  assert(new Set(keys).size === keys.length, `preload.groups.${group} contains duplicate keys`);
  for (const key of keys) assert(key in VOICE_CLIPS, `preload.groups.${group} references unknown key ${key}`);
}
assert(Object.keys(preload.endings).length === EXPECTED_LONGFORM.ending, `preload.endings expected ${EXPECTED_LONGFORM.ending} entries`);
assert(Object.keys(preload.archives).length === EXPECTED_LONGFORM.archive, `preload.archives expected ${EXPECTED_LONGFORM.archive} entries`);
assert(preload.all.length === total, `preload.all expected ${total} keys, got ${preload.all.length}`);
assert(preload.all.every((key) => key in VOICE_CLIPS), 'preload.all references unknown key');
assert(preload.all.length === Object.keys(VOICE_CLIPS).length, 'preload.all does not cover every clip');
{
  const partition = [
    ...preload.prologue,
    ...preload.chapters['1'],
    ...preload.chapters['2'],
    ...preload.chapters['3'],
    ...Object.values(preload.endings).flat(),
    ...preload.shared,
  ];
  assert(partition.length === total, `prologue+chapters+endings+shared expected ${total} keys, got ${partition.length}`);
  assert(new Set(partition).size === total, 'prologue+chapters+endings+shared contains duplicates');
  assert(partition.every((key) => key in VOICE_CLIPS), 'prologue+chapters+endings+shared references unknown key');
  const archivePartition = Object.values(preload.archives).flat();
  assert(archivePartition.every((key) => key in VOICE_CLIPS), 'preload.archives references unknown key');
}

const stats = {
  clips: total,
  totalDurationMs,
  totalBytes,
  generatedAt,
};

/* ---------------------------- render TS ---------------------------- */
const groupLabels = {
  radio: `radio（无线电/广播；radio=true 走轻滤波）`,
  system: `system（系统广播；按 content radio 标志）`,
  npc: `npc（NPC 对话；clean）`,
  quest: `quest（支线/任务；clean）`,
  event: `event（动态事件；按 content radio 标志）`,
  tutorial: `tutorial（教程提示；clean）`,
  cutscene: `cutscene（过场/对白；clean）`,
  prologue: `prologue（序章旁白；clean）`,
  card: `card（章节卡；clean）`,
  node: `node（专属节点反馈；角色声线；clean）`,
  ending: `ending（结局独白；角色声线；clean）`,
  archive: `archive（园区档案；旁白；clean）`,
};
const clipLines = [];
for (const group of GROUP_ORDER) {
  const groupClips = specClips.filter((c) => c.group === group);
  if (groupClips.length === 0) continue;
  clipLines.push(`  // ---- ${groupLabels[group]} — ${groupClips.length} 条 ----`);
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
for (const role of Object.keys(VOICE_CAST)) {
  const entry = VOICE_CAST[role];
  castLines.push(`  ${role}: {`);
  castLines.push(`    voice: ${q(entry.voice)},`);
  castLines.push(`    rate: ${q(entry.rate)},`);
  castLines.push(`    pitch: ${q(entry.pitch)},`);
  castLines.push(`    note: ${q(entry.note)},`);
  castLines.push(`    speaker: ${q(entry.speaker)},`);
  castLines.push(`    role: ${q(entry.role)},`);
  castLines.push('  },');
}
const castBySpeakerLines = Object.entries(VOICE_CAST_BY_SPEAKER).map(([speaker, role]) => `  ${q(speaker)}: ${q(role)},`);

const formatKeyList = (keys, indent) => {
  const pad = ' '.repeat(indent);
  if (keys.length === 0) return '[]';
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
const groupsLines = Object.entries(preload.groups).map(
  ([group, keys]) => `    ${q(group)}: ${formatKeyList(keys, 4)},`,
);

const speakerMapText = Object.entries(VOICE_CAST_BY_SPEAKER)
  .map(([speaker, role]) => `${speaker}=${role}`)
  .join('、');
const groupSummaryText = GROUP_ORDER.filter((g) => countByGroup[g]).map((g) => `${g} ${countByGroup[g]}`).join(' · ');

const ts = `/**
 * GENERATED voice-over manifest for 《侏罗纪公园：失控之夜》 v2.0 — do not edit by hand.
 *
 * Built by \`scripts/voice-v2/build-manifest.mjs\` from the generated clips under
 * \`public/voice-v2/\` (spec: \`artifacts/voice-v2/spec.json\`). Rerun the pipeline
 * in \`scripts/voice-v2/README.md\` after changing copy, casting or audio.
 *
 * Every clip is a local, build-time-generated MP3 under \`public/voice-v2/\`
 * (Edge TTS, AI-synthesized, disclosed in-game). Nothing is fetched from third
 * parties at runtime. The v1 assets under \`public/voice/\` are untouched.
 *
 * Lookup model (v2 — explicit keys):
 *  - Every \`SCRIPT\` entry is addressed by its content key directly
 *    (e.g. \`ch1_intro:0\`, \`ch1_zhou_greet:0\`, \`ch1_ev_storm_front:0\`).
 *  - Longform clips use their content \`voiceKey\`:
 *    \`prologue\`, \`chapter:1..3\`, \`archive:<id>\`, \`node:<char>:<chapter>\`,
 *    \`ending:<char>:<tier>\`.
 *  - \`fnv1aHash\` / \`speechVoiceKey\` are kept exported with their v1 semantics
 *    for compatibility, but v2 clips are NOT hash-addressed.
 *  - \`VOICE_PRELOAD\`: prologue (prologue clip + prologue script lines),
 *    chapters['1'|'2'|'3'] (chapter card + that chapter's script clips + its 4
 *    nodes + its 3 archives), endings (char:tier -> [ending key]), archives
 *    (id -> [archive key]), shared (chapter-neutral script clips, e.g. tutorial),
 *    groups (manifest group -> keys), all (every key in clip order).
 *
 * Snapshot: ${stats.clips} clips · ${stats.totalDurationMs} ms (${formatDuration(stats.totalDurationMs)}) · ${stats.totalBytes} bytes · generatedAt ${stats.generatedAt}
 * Groups: ${groupSummaryText}
 * Radio filter: SCRIPT clips follow content \`radio:true\` (radio/system default on); NPC/quest/cutscene/tutorial clean; prologue/card/node/ending/archive clean.
 * Speaker -> cast role: ${speakerMapText}
 */
export type VoiceGroup =
  | 'radio' | 'system' | 'npc' | 'quest' | 'event' | 'tutorial' | 'cutscene'
  | 'prologue' | 'card' | 'node' | 'ending' | 'archive';

export interface VoiceClip {
  /** Relative to the app base (\`voice-v2/...\`). */
  file: string;
  durationMs: number;
  group: VoiceGroup;
  /** Apply the light radio filter chain when playing. */
  radio: boolean;
  speaker: string;
  /** Stable human-readable source (\`script:<SCRIPT key>\`, \`node:grant:1\`, …). */
  source: string;
}

export interface VoiceCastEntry {
  voice: string;
  rate: string;
  pitch: string;
  note: string;
  /** Display name used as \`VoiceClip.speaker\` (旁白、格兰特、老周 …). */
  speaker?: string;
  /** Cast role id (same as this entry's key). */
  role?: string;
}

export const VOICE_CLIPS: Record<string, VoiceClip> = {
${clipLines.join('\n')}
};

export const VOICE_CAST: Record<string, VoiceCastEntry> = {
${castLines.join('\n')}
};

/** Speaker display name -> cast role id (12 speakers). */
export const VOICE_CAST_BY_SPEAKER: Record<string, string> = {
${castBySpeakerLines.join('\n')}
};

export const VOICE_PRELOAD: {
  prologue: string[];
  chapters: Record<'1' | '2' | '3', string[]>;
  endings: Record<string, string[]>;
  archives: Record<string, string[]>;
  /** Chapter-neutral SCRIPT clips (e.g. tutorial); also included in \`all\`. */
  shared: string[];
  /** Manifest group -> keys (same order as VOICE_CLIPS). */
  groups: Record<string, string[]>;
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
  shared: ${formatKeyList(preload.shared, 2)},
  groups: {
${groupsLines.join('\n')}
  },
  all: ${formatKeyList(preload.all, 2)},
};

export const VOICE_STATS: { clips: number; totalDurationMs: number; totalBytes: number; generatedAt: string } = {
  clips: ${stats.clips},
  totalDurationMs: ${stats.totalDurationMs},
  totalBytes: ${stats.totalBytes},
  generatedAt: ${q(stats.generatedAt)},
};

/** Stable FNV-1a 32-bit hash (UTF-16 code units, hex, 8 chars). Kept for v1 compatibility. */
export function fnv1aHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/**
 * v1-compatible speech key: \`speech:fnv1aHash(speaker.length + ':' + speaker + text)\`.
 * Length-prefixed payload (unambiguous); NOT used to address v2 clips, which
 * use explicit content keys. Kept exported so v1-style helpers/tests compile.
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
  version: 2,
  project: '侏罗纪公园：失控之夜',
  edition: 'v2.0 realistic survival remake',
  generatedAt,
  stats,
  cast: VOICE_CAST,
  castBySpeaker: VOICE_CAST_BY_SPEAKER,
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

const bySpeaker = {};
for (const f of facts) {
  const s = (bySpeaker[f.speaker] ??= { speaker: f.speaker, role: f.role, voice: f.voice, clips: 0, bytes: 0, durationMs: 0 });
  s.clips += 1;
  s.bytes += f.bytes;
  s.durationMs += f.durationMs;
}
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
  counts: {
    total,
    script: scriptCount,
    longform: longformCount,
    byGroup: Object.fromEntries(GROUP_ORDER.filter((g) => countByGroup[g]).map((g) => [g, countByGroup[g]])),
    radioFlagged: facts.filter((f) => f.radio).length,
    clean: facts.filter((f) => !f.radio).length,
    speakersUsed: Object.keys(bySpeaker).length,
    voicesUsed: new Set(facts.map((f) => f.voice)).size,
  },
  groups: GROUP_ORDER.filter((g) => countByGroup[g]).map((group) => {
    const groupFacts = facts.filter((f) => f.group === group);
    return {
      group,
      clips: groupFacts.length,
      bytes: groupFacts.reduce((n, f) => n + f.bytes, 0),
      durationMs: groupFacts.reduce((n, f) => n + f.durationMs, 0),
      radioFlagged: groupFacts.filter((f) => f.radio).length,
    };
  }),
  speakers: Object.values(bySpeaker).sort((a, b) => b.durationMs - a.durationMs),
  clips: facts,
};

await writeFile(tsPath, ts, 'utf8');
await writeFile(jsonPath, manifestJson, 'utf8');
await writeFile(factsPath, `${JSON.stringify(factsDoc, null, 2)}\n`, 'utf8');

console.log(`spec        : ${abs(args.spec)} (${specClips.length} clips = script ${scriptCount} + longform ${longformCount})`);
console.log(`probed with : ${[...usedTools].join(', ')}`);
console.log(`VOICE_CLIPS : ${Object.keys(VOICE_CLIPS).length} clips`);
console.log(`VOICE_CAST  : ${Object.keys(VOICE_CAST).length} roles / ${Object.keys(VOICE_CAST_BY_SPEAKER).length} speakers / ${new Set(facts.map((f) => f.voice)).size} distinct Edge voices`);
console.log(`VOICE_PRELOAD: prologue ${preload.prologue.length}, ch1 ${preload.chapters['1'].length}, ch2 ${preload.chapters['2'].length}, ch3 ${preload.chapters['3'].length}, shared ${preload.shared.length}, endings ${Object.keys(preload.endings).length}, archives ${Object.keys(preload.archives).length}, all ${preload.all.length}`);
console.log(`totals      : ${stats.totalBytes} bytes (${(stats.totalBytes / 1024 / 1024).toFixed(2)} MB), ${stats.totalDurationMs} ms (${formatDuration(stats.totalDurationMs)}), avg ${Math.round(stats.totalBytes / stats.clips)} B / ${Math.round(stats.totalDurationMs / stats.clips)} ms`);
console.log(`largest     : ${largestBytes.key} ${largestBytes.bytes} B · ${largestDuration.key} ${largestDuration.durationMs} ms`);
console.log(`smallest    : ${smallestBytes.key} ${smallestBytes.bytes} B · ${smallestDuration.key} ${smallestDuration.durationMs} ms`);
console.log(`generatedAt : ${generatedAt}`);
console.log(`wrote       : ${args.ts}`);
console.log(`wrote       : ${args.json}`);
console.log(`wrote       : ${args.facts}`);
