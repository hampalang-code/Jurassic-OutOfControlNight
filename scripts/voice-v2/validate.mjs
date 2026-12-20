#!/usr/bin/env node
/**
 * validate.mjs — independent acceptance checks for the v2.0 voice-over assets.
 *
 * Usage (from the repo root):
 *   ./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/validate.mjs
 *
 * It re-imports the v2 narrative content (`src/v2/content/**`) and the generated
 * `src/audio/voice-manifest.ts`, probes the actual MP3s under `public/voice-v2/`
 * with `afinfo` (or `ffprobe`), decodes every clip with `afconvert`/`ffmpeg`,
 * and writes `artifacts/voice-v2/validation.json`. Exit code is non-zero if any
 * check fails.
 *
 * Checks (see artifacts/voice-v2/REPORT.md / docs/v2/VOICE.md for the rendered results):
 *   files      240–280 MP3s exist under public/voice-v2, >2 KB, MP3 header,
 *              readable duration matches manifest, sane speech-rate/bitrate,
 *              no orphans / temp files, totals + largest/smallest recorded
 *   audio-decode  every MP3 decodes to 24 kHz mono PCM, non-silent speech,
 *              decoded length matches afinfo duration (≤100 ms)
 *   content    every SCRIPT key is a clip with the right speaker/group/radio/
 *              file/source; all RADIO sequences reference SCRIPT keys and the
 *              17 required sequences exist; every SCRIPT line is referenced by
 *              RADIO/NPC/quest/event content; longform keys (prologue, 3 cards,
 *              12 nodes, 8 endings, 9 archives) all present with canonical
 *              voiceKeys; 12 speakers / 12 cast roles / 4 NPC voices used;
 *              LOGS and ending epilogues are NOT voiced
 *   normalize  TTS text = display text after the TTS-only rules; display text
 *              unchanged; digits / quotes / other `·` preserved; entry.tts
 *              overrides respected; forbidden tokens absent
 *   concat     prologue / cards / endings / archives / nodes / script follow
 *              the frozen reading-text rules; longform text ends with sentence
 *              punctuation; endings omit subtitle + epilogue
 *   preload    prologue / chapters[1..3] / endings / archives / shared / groups
 *              / all match the expected model; partition covers every key once
 *   cast       VOICE_CAST (12 roles) + VOICE_CAST_BY_SPEAKER match cast.ts;
 *              every clip synthesized with its cast voice/rate/pitch; synth
 *              report has every clip, 0 failures, consistent retry history,
 *              concurrency ≤ 4
 *   stats      VOICE_STATS totals match disk; manifest.json mirrors TS exports;
 *              getVoiceClip resolves every clip; fnv1aHash / speechVoiceKey
 *              compatibility vectors; key-resolution smoke (prologue,
 *              chapter:1, ending:grant:dawn, radio, node, archive, npc, quest,
 *              event, cutscene) + every clip file exists
 *   links      every clip file is local `voice-v2/...mp3` matching the naming
 *              rules; no external URLs; no v1 `voice/` paths; no `speech:` keys
 *   targets    clip count 240–280 hard; 35–45 min / 15–20 MB design targets
 *              recorded (soft warnings, reported)
 */
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, open, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describeMissing, loadContent } from './lib/load-content.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const abs = (p) => resolve(ROOT, p);
const MIN_BYTES = 2048;
const TARGET_COUNT = { min: 240, max: 280 };
const TARGET_SCRIPT = { min: 207, max: 247 };
const TARGET_DURATION_MS = { min: 35 * 60 * 1000, max: 45 * 60 * 1000 };
const TARGET_BYTES = { min: 15_000_000, max: 20_000_000 }; // design target: 15–20 MB (decimal)

/* ------------------------------ CLI ------------------------------ */
function parseArgs(argv) {
  const out = {
    spec: 'artifacts/voice-v2/spec.json',
    synth: 'artifacts/voice-v2/synth-report.json',
    publicDir: 'public',
    ts: 'src/audio/voice-manifest.ts',
    json: 'public/voice-v2/manifest.json',
    out: 'artifacts/voice-v2/validation.json',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--spec') out.spec = argv[++i];
    else if (arg === '--synth') out.synth = argv[++i];
    else if (arg === '--public') out.publicDir = argv[++i];
    else if (arg === '--ts') out.ts = argv[++i];
    else if (arg === '--json') out.json = argv[++i];
    else if (arg === '--out') out.out = argv[++i];
    else if (arg === '--help' || arg === '-h') {
      console.log('Usage: validate.mjs [--spec <path>] [--synth <path>] [--public <dir>] [--ts <path>] [--json <path>] [--out <path>]');
      process.exit(0);
    } else throw new Error(`Unknown argument: ${arg}`);
  }
  return out;
}
const args = parseArgs(process.argv.slice(2));

/* ------------------------------ imports ------------------------------ */
const content = await loadContent();
if (content.missing.length || content.errors.length) {
  console.error('validate: v2 content is not ready yet.');
  console.error(describeMissing(content));
  process.exit(2);
}
const manifestMod = await import(pathToFileURL(abs(args.ts)).href);
const { VOICE_CLIPS, VOICE_CAST, VOICE_CAST_BY_SPEAKER, VOICE_PRELOAD, VOICE_STATS, fnv1aHash, speechVoiceKey, getVoiceClip } = manifestMod;

/* ------------------------------ constants ------------------------------ */
const SPEAKER_CANON = ['旁白', '哈蒙德', '格兰特', '萨特勒', '穆尔多', '马尔科姆', '电台', '系统广播', '老周', '小满', '林岚', '阿海'];
const CHARACTER_IDS = ['grant', 'sattler', 'malcolm', 'muldoon'];
const CHAPTER_CN = { 1: '第一章', 2: '第二章', 3: '第三章' };
const TIERS = ['dawn', 'survivor'];
const SCRIPT_GROUPS = ['radio', 'system', 'npc', 'quest', 'event', 'tutorial', 'cutscene'];
const LONG_GROUPS = ['prologue', 'card', 'node', 'ending', 'archive'];
const GROUP_ORDER = [...SCRIPT_GROUPS, ...LONG_GROUPS];
const DIR_BY_GROUP = { radio: 'radio', system: 'radio', npc: 'npc', quest: 'quest', event: 'event', tutorial: 'tutorial', cutscene: 'cutscene' };
const ARCHIVE_ORDER = ['ch1-1', 'ch1-2', 'ch1-3', 'ch2-1', 'ch2-2', 'ch2-3', 'ch3-1', 'ch3-2', 'ch3-3'];
const NODE_ORDER_BY_CHAPTER = ['grant', 'sattler', 'malcolm', 'muldoon'];
const CHAR_ORDER = ['grant', 'sattler', 'malcolm', 'muldoon'];
const EXPECTED_LONGFORM = { prologue: 1, card: 3, node: 12, ending: 8, archive: 9 };
const REQUIRED_EXTRA_SEQUENCES = ['char_intro_grant', 'char_intro_sattler', 'char_intro_malcolm', 'char_intro_muldoon', 'ch2_kids_other'];
const NORMALIZATION_RULES = [
  { from: 'N·奈德里', to: '奈德里' },
  { from: 'J.H.', to: 'J H' },
  { from: 'R.', to: 'R' },
];
const SANITY = { secPerCharMin: 0.05, secPerCharMax: 1.1, bitrateMin: 24000, bitrateMax: 96000 };
const SCRIPT_FILE_RE = /^voice-v2\/(radio|npc|quest|event|tutorial|cutscene)\/[A-Za-z0-9._-]+\.mp3$/;
const LONG_FILE_RE = /^voice-v2\/narrative\/(?:prologue|chapter-[1-3]|node-(?:grant|sattler|malcolm|muldoon)-[1-3]|ending-(?:grant|sattler|malcolm|muldoon)-(?:dawn|survivor)|archive-ch[1-3]-[1-3])\.mp3$/;

/* ------------------------------ helpers ------------------------------ */
const checks = [];
const warnings = [];
function addCheck(section, id, ok, detail = '') {
  checks.push({ section, id, ok: !!ok, detail: String(detail) });
  return !!ok;
}
function checkAll(section, id, problems, okDetail) {
  const detail = problems.length === 0 ? okDetail : `${problems.length} problem(s): ${problems.slice(0, 8).join(' | ')}${problems.length > 8 ? ' | …' : ''}`;
  return addCheck(section, id, problems.length === 0, detail);
}
function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    if (a.length !== b.length) return false;
    return a.every((item, i) => deepEqual(item, b[i]));
  }
  const ak = Object.keys(a);
  const bk = Object.keys(b);
  if (ak.length !== bk.length) return false;
  if (ak.some((k, i) => k !== bk[i])) return false;
  return ak.every((k) => deepEqual(a[k], b[k]));
}
const truncate = (value, max = 220) => {
  const s = typeof value === 'string' ? value : JSON.stringify(value);
  return s.length > max ? `${s.slice(0, max)}…` : s;
};
const fmtBytes = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(2)} MB` : `${(bytes / 1024).toFixed(1)} KB`);
const fmtDuration = (ms) => {
  const totalSec = Math.round(ms / 1000);
  return `${Math.floor(totalSec / 60)}m ${String(totalSec % 60).padStart(2, '0')}s`;
};
const median = (nums) => {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
function fnv1aLocal(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
function speechVoiceKeyLocal(speaker, text) {
  return `speech:${fnv1aLocal(`${speaker.length}:${speaker}${text}`)}`;
}
function normalizeForTts(text) {
  let out = text;
  const hits = {};
  for (const rule of NORMALIZATION_RULES) {
    const count = out.split(rule.from).length - 1;
    if (count > 0) {
      hits[`${rule.from}→${rule.to}`] = (hits[`${rule.from}→${rule.to}`] ?? 0) + count;
      out = out.split(rule.from).join(rule.to);
    }
  }
  return { text: out, hits };
}
function ensureSentenceEnd(text) {
  if (!text) return '';
  if (/[。！？…][”’"']?$/.test(text)) return text;
  if (/[”’"']$/.test(text)) return `${text.slice(0, -1)}。${text.slice(-1)}`;
  return `${text}。`;
}
function ensureFinalSentenceEnd(text) {
  if (!text) return '';
  if (/[。！？…][”’"']?$/.test(text)) return text;
  return ensureSentenceEnd(text);
}
function fileBaseForKey(key) {
  const base = String(key)
    .normalize('NFKC')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
  return base || `clip-${fnv1aLocal(key)}`;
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
    const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', file], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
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
  if (result) probeCache.set(file, result);
  return result;
}

/* ============================ expected model ============================ */
/* Re-derived from src/v2/content/** by an independent implementation of the
 * export rules (do not trust spec.json / build-manifest output). */
const { script: SCRIPT, scriptOrder: SCRIPT_ORDER, radio: RADIO, cast: CAST_RAW, ids } = content;

const SPEAKER_TO_ROLE = {};
const ROLE_TO_SPEAKER = {};
const EXPECTED_CAST = {};
for (const [speaker, profile] of Object.entries(CAST_RAW)) {
  SPEAKER_TO_ROLE[speaker] = profile.role;
  ROLE_TO_SPEAKER[profile.role] = speaker;
  EXPECTED_CAST[profile.role] = { voice: profile.voice, rate: profile.rate, pitch: profile.pitch, note: profile.note, speaker, role: profile.role };
}
const ROLE_TO_PROFILE = EXPECTED_CAST;
const NARRATOR = ROLE_TO_SPEAKER.narrator;

const expectedClips = [];
const expectedByKey = new Map();
function pushExpected(entry) {
  if (expectedByKey.has(entry.key)) throw new Error(`validate: duplicate expected key ${entry.key}`);
  const { text: ttsText, hits } = normalizeForTts(entry.ttsSource);
  const full = { ...entry, ttsText, hits };
  expectedByKey.set(entry.key, full);
  expectedClips.push(full);
  return full;
}

/* Chapter attribution for SCRIPT keys (independent implementation). */
const scriptRefs = (() => {
  const refs = new Map(); // key -> Set of where-referenced
  const add = (key, where) => {
    if (typeof key !== 'string' || !key) return;
    if (!refs.has(key)) refs.set(key, new Set());
    refs.get(key).add(where);
  };
  for (const [seq, keys] of Object.entries(RADIO)) {
    for (const key of keys) add(key, `RADIO.${seq}`);
  }
  const npcList = Array.isArray(content.npcs) ? content.npcs : content.npcs && typeof content.npcs === 'object' ? Object.values(content.npcs) : [];
  for (const npc of npcList) {
    if (!npc || typeof npc !== 'object') continue;
    for (const key of [...(npc.greeting ?? []), ...(npc.idle ?? [])]) add(key, `NPC.${npc.id}.greeting/idle`);
    for (const offer of npc.questOffers ?? []) for (const key of offer.lines ?? []) add(key, `NPC.${npc.id}.offer`);
    for (const [qid, keys] of Object.entries(npc.questActive ?? {})) for (const key of keys ?? []) add(key, `NPC.${npc.id}.active.${qid}`);
    for (const [qid, keys] of Object.entries(npc.questDone ?? {})) for (const key of keys ?? []) add(key, `NPC.${npc.id}.done.${qid}`);
  }
  for (const q of content.sideQuests ?? []) {
    if (!q || typeof q !== 'object') continue;
    for (const key of [...(q.radioOffer ?? []), ...(q.radioDone ?? [])]) add(key, `quest.${q.id}`);
  }
  for (const ev of content.events ?? []) {
    if (!ev || typeof ev !== 'object') continue;
    if (typeof ev.textKey === 'string') add(ev.textKey, `event.${ev.id ?? ev.type}`);
    for (const key of Array.isArray(ev.textKeys) ? ev.textKeys : []) add(key, `event.${ev.id ?? ev.type}`);
  }
  return refs;
})();

const radioSeqOfKey = new Map();
for (const [seq, keys] of Object.entries(RADIO)) {
  for (const key of keys) {
    if (!radioSeqOfKey.has(key)) radioSeqOfKey.set(key, []);
    radioSeqOfKey.get(key).push(seq);
  }
}
function seqChapter(seq) {
  if (/^prologue/i.test(seq)) return 'prologue';
  if (/^char_intro_/i.test(seq)) return 1;
  const m = /ch([123])/i.exec(seq);
  if (m) return Number(m[1]);
  return null;
}
function npcChapterFor(key) {
  const map = ids?.NPC_CHAPTER ?? {};
  for (const [npcId, chapter] of Object.entries(map)) {
    if (new RegExp(`(?:^|[:._-])${npcId}(?:[:._-]|$)`, 'i').test(key)) return Number(chapter);
  }
  const npcList = Array.isArray(content.npcs) ? content.npcs : content.npcs && typeof content.npcs === 'object' ? Object.values(content.npcs) : [];
  for (const npc of npcList) {
    if (npc && typeof npc === 'object' && [1, 2, 3].includes(Number(npc.chapter))) {
      if (new RegExp(`(?:^|[:._-])${npc.id}(?:[:._-]|$)`, 'i').test(key)) return Number(npc.chapter);
    }
  }
  return null;
}
function eventChapterFor(key) {
  for (const ev of content.events ?? []) {
    if (!ev || typeof ev !== 'object') continue;
    const candidates = [ev.textKey, ...(Array.isArray(ev.textKeys) ? ev.textKeys : []), ev.id, ev.id ? `event:${ev.id}` : null, ev.id ? `evt:${ev.id}` : null].filter((x) => typeof x === 'string' && x);
    if (candidates.some((c) => key === c || key.startsWith(`${c}:`) || key.startsWith(`${c}_`)) && [1, 2, 3].includes(Number(ev.chapter))) {
      return Number(ev.chapter);
    }
  }
  return null;
}
function questChapterFor(key) {
  for (const q of content.sideQuests ?? []) {
    if (!q || typeof q !== 'object') continue;
    const candidates = [...(q.radioOffer ?? []), ...(q.radioDone ?? [])];
    if (candidates.includes(key) && [1, 2, 3].includes(Number(q.chapter))) return Number(q.chapter);
  }
  return null;
}
function chapterForScriptKey(key, entry) {
  if (/^prologue(?:[:_-]|$)/i.test(key)) return 'prologue';
  const keyMatch = /(?:^|[:_-])ch([123])(?:[:_-]|$)/i.exec(key);
  if (keyMatch) return Number(keyMatch[1]);
  for (const seq of radioSeqOfKey.get(key) ?? []) {
    const ch = seqChapter(seq);
    if (ch !== null) return ch;
  }
  for (const fn of [eventChapterFor, questChapterFor, npcChapterFor]) {
    const ch = fn(key);
    if (ch !== null) return ch;
  }
  if (entry.group === 'tutorial' || /^tutorial(?:[:_-]|$)/i.test(key)) return 'shared';
  const anyCh = /ch([123])/i.exec(key);
  if (anyCh) return Number(anyCh[1]);
  return 'shared';
}

function manifestGroupFor(entry) {
  const g = entry.group ?? (entry.radio ? 'radio' : 'cutscene');
  return g;
}
function radioFlagFor(entry, group) {
  return typeof entry.radio === 'boolean' ? entry.radio : group === 'radio' || group === 'system';
}

/* 1) SCRIPT clips */
const expectedScriptKeys = [];
const expectedScriptByBucket = { prologue: [], 1: [], 2: [], 3: [], shared: [] };
const scriptGroupCounts = {};
for (const key of SCRIPT_ORDER) {
  const entry = SCRIPT[key];
  const group = manifestGroupFor(entry);
  const radioFlag = radioFlagFor(entry, group);
  const role = SPEAKER_TO_ROLE[entry.speaker];
  const dir = DIR_BY_GROUP[group] ?? 'cutscene';
  const ttsOverride = typeof entry.tts === 'string' && entry.tts.trim().length > 0;
  const ttsSource = ttsOverride ? entry.tts : entry.text;
  pushExpected({
    key,
    kind: 'script',
    file: `voice-v2/${dir}/${fileBaseForKey(key)}.mp3`,
    group,
    radio: radioFlag,
    speaker: entry.speaker,
    source: `script:${key}`,
    role,
    displayText: entry.text,
    ttsSource,
    ttsOverride,
    concat: ttsOverride ? 'entry.tts (override)' : 'entry.text',
  });
  expectedScriptKeys.push(key);
  scriptGroupCounts[group] = (scriptGroupCounts[group] ?? 0) + 1;
  expectedScriptByBucket[chapterForScriptKey(key, entry)].push(key);
}

/* 2) PROLOGUE */
const { prologue, chapters } = content;
const prologueDisplay = ensureFinalSentenceEnd(`${prologue.title}。${prologue.body.join('')}`);
pushExpected({
  key: 'prologue',
  kind: 'prologue',
  file: 'voice-v2/narrative/prologue.mp3',
  group: 'prologue',
  radio: false,
  speaker: NARRATOR,
  source: 'prologue',
  role: 'narrator',
  displayText: prologueDisplay,
  ttsSource: prologueDisplay,
  concat: 'title。body.join("")',
});

/* 3) CHAPTER CARDS */
const expectedCardKeys = [];
for (const id of [1, 2, 3]) {
  const meta = chapters[id];
  const key = `chapter:${id}`;
  expectedCardKeys.push(key);
  const displayText = ensureFinalSentenceEnd(`${CHAPTER_CN[id]}。${meta.title}。${meta.tagline}`);
  pushExpected({
    key,
    kind: 'card',
    file: `voice-v2/narrative/chapter-${id}.mp3`,
    group: 'card',
    radio: false,
    speaker: NARRATOR,
    source: key,
    role: 'narrator',
    displayText,
    ttsSource: displayText,
    concat: '第一章/第二章/第三章。title。tagline',
  });
}

/* 4) NODES */
const expectedNodeKeysByChapter = { 1: [], 2: [], 3: [] };
const expectedNodeKeyByRef = {};
{
  const nodes = [...content.nodes].sort((a, b) => a.chapter - b.chapter || NODE_ORDER_BY_CHAPTER.indexOf(a.character) - NODE_ORDER_BY_CHAPTER.indexOf(b.character));
  for (const node of nodes) {
    const key = `node:${node.character}:${node.chapter}`;
    expectedNodeKeyByRef[`${node.character}:${node.chapter}`] = key;
    expectedNodeKeysByChapter[node.chapter].push(key);
    pushExpected({
      key,
      kind: 'node',
      file: `voice-v2/narrative/node-${node.character}-${node.chapter}.mp3`,
      group: 'node',
      radio: false,
      speaker: ROLE_TO_SPEAKER[node.character],
      source: key,
      role: node.character,
      displayText: node.completeText,
      ttsSource: node.completeText,
      concat: 'completeText',
    });
  }
}

/* 5) ENDINGS */
const expectedEndingKeys = {};
{
  const endings = [...content.endings].sort((a, b) => CHAR_ORDER.indexOf(a.character) - CHAR_ORDER.indexOf(b.character) || TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier));
  for (const ending of endings) {
    const key = `ending:${ending.character}:${ending.tier}`;
    expectedEndingKeys[`${ending.character}:${ending.tier}`] = key;
    const quote = ensureSentenceEnd(ending.quote ?? '');
    const displayText = ensureFinalSentenceEnd(`${ending.title}。${quote}${ending.body.join('')}`);
    pushExpected({
      key,
      kind: 'ending',
      file: `voice-v2/narrative/ending-${ending.character}-${ending.tier}.mp3`,
      group: 'ending',
      radio: false,
      speaker: ROLE_TO_SPEAKER[ending.character],
      source: key,
      role: ending.character,
      displayText,
      ttsSource: displayText,
      concat: 'title。quote(句末补句号) + body.join("")；不读 subtitle/epilogue',
      rawQuote: ending.quote ?? '',
      rawBody: ending.body,
      rawTitle: ending.title,
      rawSubtitle: ending.subtitle ?? '',
      rawEpilogue: ending.epilogue ?? {},
    });
  }
}

/* 6) ARCHIVES */
const expectedArchiveKeysByChapter = { 1: [], 2: [], 3: [] };
{
  const rank = (id) => {
    const i = ARCHIVE_ORDER.indexOf(id);
    return i === -1 ? 999 : i;
  };
  const archives = [...content.archives].sort((a, b) => rank(a.id) - rank(b.id));
  for (const archive of archives) {
    const key = `archive:${archive.id}`;
    expectedArchiveKeysByChapter[archive.chapter].push(key);
    const displayText = ensureFinalSentenceEnd(`${archive.title}。${archive.source}。${archive.body.join('')}`);
    pushExpected({
      key,
      kind: 'archive',
      file: `voice-v2/narrative/archive-${archive.id}.mp3`,
      group: 'archive',
      radio: false,
      speaker: NARRATOR,
      source: key,
      role: 'narrator',
      displayText,
      ttsSource: displayText,
      concat: 'title。source。body.join("")',
    });
  }
}

/* Canonical clip order: group order, content order within script groups. */
{
  const rank = (g) => {
    const i = GROUP_ORDER.indexOf(g);
    return i === -1 ? 99 : i;
  };
  const scriptRank = new Map(SCRIPT_ORDER.map((k, i) => [k, i]));
  expectedClips.sort((a, b) => {
    const gr = rank(a.group) - rank(b.group);
    if (gr !== 0) return gr;
    if (a.kind === 'script' && b.kind === 'script') return scriptRank.get(a.key) - scriptRank.get(b.key);
    return 0;
  });
}

/* Expected preload (independent). */
const expectedGroups = {};
for (const c of expectedClips) (expectedGroups[c.group] ??= []).push(c.key);
const expectedPreload = {
  prologue: ['prologue', ...expectedScriptByBucket.prologue],
  chapters: {
    '1': ['chapter:1', ...expectedScriptByBucket[1], ...expectedNodeKeysByChapter[1], ...expectedArchiveKeysByChapter[1]],
    '2': ['chapter:2', ...expectedScriptByBucket[2], ...expectedNodeKeysByChapter[2], ...expectedArchiveKeysByChapter[2]],
    '3': ['chapter:3', ...expectedScriptByBucket[3], ...expectedNodeKeysByChapter[3], ...expectedArchiveKeysByChapter[3]],
  },
  endings: Object.fromEntries(Object.entries(expectedEndingKeys).map(([ref, key]) => [ref, [key]])),
  archives: Object.fromEntries(content.archives.map((a) => [a.id, [`archive:${a.id}`]])),
  shared: expectedScriptByBucket.shared,
  groups: expectedGroups,
  all: expectedClips.map((c) => c.key),
};

/* ============================ load artifacts ============================ */
const spec = JSON.parse(await readFile(abs(args.spec), 'utf8'));
const synth = JSON.parse(await readFile(abs(args.synth), 'utf8'));
const manifestJsonText = await readFile(abs(args.json), 'utf8');
const manifestJson = JSON.parse(manifestJsonText);
const tsText = await readFile(abs(args.ts), 'utf8');

const specClips = spec.clips ?? [];
const specByKey = new Map(specClips.map((c) => [c.key, c]));
const synthByKey = new Map((synth.clips ?? []).map((c) => [c.key, c]));
const expectedFiles = new Set(expectedClips.map((c) => c.file));
const expectedKeySet = new Set(expectedClips.map((c) => c.key));
const total = expectedClips.length;

/* ============================ 1) files ============================ */
const publicVoiceDir = abs(join(args.publicDir, 'voice-v2'));
let diskEntries = [];
let diskReadError = null;
try {
  diskEntries = await readdir(publicVoiceDir, { recursive: true });
} catch (error) {
  diskReadError = error;
  addCheck('files', 'public/voice-v2 exists', false, error.message);
}
const mp3Entries = diskEntries.filter((entry) => entry.endsWith('.mp3')).map((entry) => `voice-v2/${entry.replace(/\\/g, '/')}`);
const diskMp3 = new Set(mp3Entries);
const nonMp3Candidates = diskEntries.filter((entry) => !entry.endsWith('.mp3') && entry !== 'manifest.json' && entry !== '.DS_Store');
const nonMp3Entries = [];
for (const entry of nonMp3Candidates) {
  try {
    const st = await stat(join(publicVoiceDir, entry));
    if (st.isFile()) nonMp3Entries.push(entry);
  } catch {
    /* ignore unreadable entries */
  }
}

const fileProblems = [];
const orphanProblems = [];
const audioFacts = [];
let totalBytes = 0;
let totalDurationMs = 0;
const missingDisk = expectedClips.filter((c) => !diskMp3.has(c.file)).map((c) => c.file);
const extraDisk = mp3Entries.filter((f) => !expectedFiles.has(f));
if (missingDisk.length) fileProblems.push(`missing on disk: ${missingDisk.slice(0, 10).join(', ')}${missingDisk.length > 10 ? ` (+${missingDisk.length - 10})` : ''}`);
if (extraDisk.length) orphanProblems.push(`orphan mp3 on disk: ${extraDisk.slice(0, 10).join(', ')}${extraDisk.length > 10 ? ` (+${extraDisk.length - 10})` : ''}`);
const staleParts = diskEntries.filter((entry) => entry.endsWith('.part') || entry.endsWith('.tmp'));
if (staleParts.length) orphanProblems.push(`leftover temp files: ${staleParts.join(', ')}`);
if (nonMp3Entries.length) orphanProblems.push(`unexpected non-mp3 files: ${nonMp3Entries.slice(0, 8).join(', ')}`);

for (const expected of expectedClips) {
  const clip = VOICE_CLIPS[expected.key];
  const filePath = abs(join(args.publicDir, expected.file));
  let fileStat;
  try {
    fileStat = await stat(filePath);
  } catch {
    fileProblems.push(`${expected.file}: unreadable/missing`);
    continue;
  }
  if (!fileStat.isFile()) {
    fileProblems.push(`${expected.file}: not a regular file`);
    continue;
  }
  if (fileStat.size <= MIN_BYTES) fileProblems.push(`${expected.file}: ${fileStat.size} B <= ${MIN_BYTES} B`);
  let head = null;
  try {
    const fh = await open(filePath, 'r');
    try {
      const buf = Buffer.alloc(3);
      await fh.read(buf, 0, 3, 0);
      head = buf;
    } finally {
      await fh.close();
    }
  } catch {
    fileProblems.push(`${expected.file}: cannot read header`);
  }
  if (head) {
    const isMp3 = head.subarray(0, 3).toString('latin1') === 'ID3' || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0);
    if (!isMp3) fileProblems.push(`${expected.file}: not an MP3 (header ${head.toString('hex')})`);
  }
  if (!clip) {
    fileProblems.push(`${expected.key}: no manifest clip for ${expected.file}`);
    continue;
  }
  if (clip.file !== expected.file) fileProblems.push(`${expected.key}: manifest file ${clip.file} != ${expected.file}`);
  const probe = probeDuration(filePath);
  if (!probe) {
    fileProblems.push(`${expected.file}: duration unreadable (need afinfo or ffprobe)`);
    continue;
  }
  totalBytes += fileStat.size;
  totalDurationMs += probe.ms;
  const bitrate = Math.round((fileStat.size * 8) / probe.sec);
  const secPerChar = probe.sec / expected.ttsText.length;
  if (probe.ms !== clip.durationMs) fileProblems.push(`${expected.key}: durationMs ${clip.durationMs} != probed ${probe.ms}`);
  if (secPerChar < SANITY.secPerCharMin || secPerChar > SANITY.secPerCharMax) {
    fileProblems.push(`${expected.key}: suspicious speech rate ${secPerChar.toFixed(3)} s/char (${probe.sec.toFixed(2)}s / ${expected.ttsText.length} chars)`);
  }
  if (bitrate < SANITY.bitrateMin || bitrate > SANITY.bitrateMax) fileProblems.push(`${expected.key}: suspicious bitrate ${bitrate} bps`);
  audioFacts.push({
    key: expected.key,
    file: expected.file,
    group: expected.group,
    bytes: fileStat.size,
    durationMs: probe.ms,
    durationSec: probe.sec,
    bitrate,
    secPerChar: Number(secPerChar.toFixed(4)),
    durationTool: probe.tool,
    ttsChars: expected.ttsText.length,
  });
}

checkAll('files', `all ${total} MP3s present, >2 KB, MP3 header, readable duration`, fileProblems, `${total} files, ${fmtBytes(totalBytes)}`);
checkAll('files', 'no orphan / unexpected MP3s or temp files under public/voice-v2', orphanProblems, `exactly ${total} mp3 + manifest.json`);
checkAll(
  'files',
  `all ${total} manifest clips have a probed duration > 0`,
  audioFacts.length === total && audioFacts.every((f) => f.durationMs > 0) ? [] : [`${audioFacts.length}/${total} clips probed`],
  `${audioFacts.length}/${total} probed`,
);
addCheck('files', 'no zero-byte or tiny clips', audioFacts.every((f) => f.bytes > MIN_BYTES), `min ${Math.min(...audioFacts.map((f) => f.bytes))} B`);
addCheck(
  'files',
  'duration tool available (afinfo/ffprobe)',
  audioFacts.length > 0 && audioFacts.every((f) => ['afinfo', 'ffprobe'].includes(f.durationTool)),
  [...new Set(audioFacts.map((f) => f.durationTool))].join('+'),
);

/* ============================ 1b) decode audit ============================ */
const commandExists = (cmd) => {
  try {
    execFileSync('which', [cmd], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};
let decodeTool = null;
if (commandExists('afconvert')) decodeTool = 'afconvert';
else if (commandExists('ffmpeg')) decodeTool = 'ffmpeg';
const decodeProblems = [];
let audioDecode = null;
let decodeOk = 0;
if (decodeTool) {
  const tmpDir = await mkdtemp(join(tmpdir(), 'voice-v2-decode-'));
  const decoded = [];
  try {
    for (const expected of expectedClips) {
      const src = abs(join(args.publicDir, expected.file));
      const wav = join(tmpDir, `${expected.key.replace(/[^a-z0-9]+/gi, '_')}.wav`);
      try {
        if (decodeTool === 'afconvert') {
          execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16@24000', '-c', '1', src, wav], { stdio: ['ignore', 'ignore', 'pipe'] });
        } else {
          execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', src, '-ac', '1', '-ar', '24000', '-f', 'wav', wav], { stdio: ['ignore', 'ignore', 'pipe'] });
        }
        decodeOk += 1;
        const wavBuf = await readFile(wav);
        let dataStart = -1;
        let dataLen = 0;
        for (let off = 12; off + 8 <= wavBuf.length; ) {
          const id = wavBuf.toString('ascii', off, off + 4);
          const size = wavBuf.readUInt32LE(off + 4);
          if (id === 'data') {
            dataStart = off + 8;
            dataLen = Math.min(size, wavBuf.length - dataStart);
            break;
          }
          off += 8 + size + (size % 2);
        }
        if (dataStart < 0 || dataLen <= 0) throw new Error('no PCM data chunk');
        const samples = Math.floor(dataLen / 2);
        let sumSq = 0;
        let peak = 0;
        for (let i = 0; i < samples; i += 1) {
          const s = wavBuf.readInt16LE(dataStart + i * 2) / 32768;
          sumSq += s * s;
          const a = Math.abs(s);
          if (a > peak) peak = a;
        }
        const rms = Math.sqrt(sumSq / samples);
        const decodedMs = Math.round((samples / 24000) * 1000);
        const fact = audioFacts.find((f) => f.key === expected.key);
        const deltaMs = fact ? Math.abs(decodedMs - fact.durationMs) : null;
        if (deltaMs !== null && deltaMs > 100) decodeProblems.push(`${expected.key}: decoded ${decodedMs} ms vs afinfo ${fact.durationMs} ms`);
        if (rms < 0.01) decodeProblems.push(`${expected.key}: near-silent (RMS ${rms.toFixed(4)})`);
        if (peak < 0.05) decodeProblems.push(`${expected.key}: low peak (${peak.toFixed(3)})`);
        decoded.push({ key: expected.key, rms, peak, decodedMs, deltaMs });
      } catch (error) {
        decodeProblems.push(`${expected.key}: decode failed (${String(error.message).split('\n')[0]})`);
      }
    }
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
  const rmsList = decoded.map((d) => d.rms);
  const peakList = decoded.map((d) => d.peak);
  const deltaList = decoded.map((d) => d.deltaMs ?? 0);
  audioDecode = {
    tool: decodeTool,
    clipsDecoded: decodeOk,
    nonSilent: decoded.filter((d) => d.rms >= 0.01 && d.peak >= 0.05).length,
    rms: { min: Number(Math.min(...rmsList).toFixed(4)), max: Number(Math.max(...rmsList).toFixed(4)), median: Number(median(rmsList).toFixed(4)) },
    peak: { min: Number(Math.min(...peakList).toFixed(4)), max: Number(Math.max(...peakList).toFixed(4)), median: Number(median(peakList).toFixed(4)) },
    durationDeltaMsMax: Math.max(...deltaList),
  };
  checkAll(
    'audio-decode',
    `decode all ${total} MP3s to 24 kHz mono PCM (${decodeTool})`,
    decodeProblems.filter((p) => p.includes('decode failed') || p.includes('PCM data')),
    `${decodeOk}/${total} decoded`,
  );
  checkAll(
    'audio-decode',
    'decoded audio is non-silent speech and decoded length matches the afinfo duration (≤100 ms)',
    decodeProblems.filter((p) => !p.includes('decode failed') && !p.includes('PCM data')),
    `${total}/${total} non-silent (RMS ${audioDecode.rms.min}–${audioDecode.rms.max}, median ${audioDecode.rms.median}; peak ≥ ${audioDecode.peak.min}); duration Δ ≤ ${audioDecode.durationDeltaMsMax} ms`,
  );
} else {
  warnings.push('decode audit skipped: neither afconvert nor ffmpeg is available');
}

/* ============================ 2) content & coverage ============================ */
const manifestKeys = Object.keys(VOICE_CLIPS);
checkAll(
  'content',
  `VOICE_CLIPS has exactly ${total} keys in canonical content order (no missing / no extra)`,
  deepEqual(manifestKeys, expectedPreload.all) ? [] : [`manifest has ${manifestKeys.length} keys; expected ${expectedPreload.all.length} in canonical order`],
  `${total} keys = SCRIPT ${expectedScriptKeys.length} + prologue 1 + cards 3 + nodes 12 + endings 8 + archives 9`,
);
checkAll(
  'content',
  'clip count 240–280 and SCRIPT count 207–247 (longform 33)',
  total >= TARGET_COUNT.min && total <= TARGET_COUNT.max && expectedScriptKeys.length >= TARGET_SCRIPT.min && expectedScriptKeys.length <= TARGET_SCRIPT.max
    ? []
    : [`total ${total} (target ${TARGET_COUNT.min}–${TARGET_COUNT.max}), SCRIPT ${expectedScriptKeys.length} (target ${TARGET_SCRIPT.min}–${TARGET_SCRIPT.max})`],
  `total ${total} = SCRIPT ${expectedScriptKeys.length} + 33 longform`,
);

/* 2a) SCRIPT clips: every entry covered, correct fields + file. */
{
  const problems = [];
  let hits = 0;
  const groupCounts = {};
  for (const expected of expectedClips.filter((c) => c.kind === 'script')) {
    const clip = VOICE_CLIPS[expected.key];
    groupCounts[expected.group] = (groupCounts[expected.group] ?? 0) + 1;
    if (!clip) {
      problems.push(`SCRIPT.${expected.key}: missing from VOICE_CLIPS`);
      continue;
    }
    hits += 1;
    const want = { file: expected.file, group: expected.group, radio: expected.radio, speaker: expected.speaker, source: expected.source };
    const got = { file: clip.file, group: clip.group, radio: clip.radio, speaker: clip.speaker, source: clip.source };
    if (!deepEqual(got, want)) problems.push(`SCRIPT.${expected.key}: fields mismatch (got ${truncate(got)}, want ${truncate(want)})`);
    if (!diskMp3.has(clip.file)) problems.push(`SCRIPT.${expected.key}: file missing ${clip.file}`);
    if (typeof clip.durationMs !== 'number' || clip.durationMs <= 0) problems.push(`SCRIPT.${expected.key}: bad durationMs`);
  }
  checkAll('content', `every SCRIPT entry (${expectedScriptKeys.length}) is a VOICE_CLIPS clip with correct speaker/group/radio/file/source`, problems, `${hits}/${expectedScriptKeys.length} SCRIPT hits; groups ${Object.entries(groupCounts).map(([g, n]) => `${g} ${n}`).join(', ')}`);
}
{
  const problems = [];
  const contentScriptKeys = Object.keys(SCRIPT);
  const missing = contentScriptKeys.filter((k) => !(k in VOICE_CLIPS));
  if (missing.length) problems.push(`SCRIPT keys not voiced: ${missing.join(', ')}`);
  const extraKeys = manifestKeys.filter((k) => expectedByKey.get(k)?.kind === 'script' && !(k in SCRIPT));
  if (extraKeys.length) problems.push(`manifest script-like keys not in SCRIPT: ${extraKeys.join(', ')}`);
  checkAll('content', 'every SCRIPT key is covered by a clip and no extra script-like key exists', problems, `${contentScriptKeys.length}/${contentScriptKeys.length} SCRIPT keys voiced`);
}

/* 2b) RADIO sequences */
{
  const problems = [];
  const required = Array.isArray(ids?.RADIO_SEQUENCE_IDS) ? ids.RADIO_SEQUENCE_IDS : [];
  for (const seq of required) {
    if (!(seq in RADIO)) problems.push(`required RADIO sequence missing: ${seq}`);
    else if (!Array.isArray(RADIO[seq]) || RADIO[seq].length === 0) problems.push(`RADIO.${seq} empty`);
  }
  for (const seq of REQUIRED_EXTRA_SEQUENCES) {
    if (!(seq in RADIO)) problems.push(`expected extra RADIO sequence missing: ${seq}`);
    else if (!Array.isArray(RADIO[seq]) || RADIO[seq].length === 0) problems.push(`RADIO.${seq} empty`);
  }
  for (const [seq, keys] of Object.entries(RADIO)) {
    if (!Array.isArray(keys) || keys.length === 0) {
      problems.push(`RADIO.${seq} empty`);
      continue;
    }
    if (new Set(keys).size !== keys.length) problems.push(`RADIO.${seq} has duplicate keys`);
    for (const key of keys) {
      if (!(key in SCRIPT)) problems.push(`RADIO.${seq} references unknown SCRIPT key: ${key}`);
      if (!(key in VOICE_CLIPS)) problems.push(`RADIO.${seq} key has no clip: ${key}`);
    }
  }
  checkAll('content', 'RADIO: 17 required sequences + char_intro_* + ch2_kids_other exist; every sequence key is a voiced SCRIPT key', problems, `${Object.keys(RADIO).length} sequences / ${Object.values(RADIO).reduce((n, k) => n + k.length, 0)} lines; all keys resolve to SCRIPT + VOICE_CLIPS`);
}
{
  // Every radio-flagged SCRIPT line must be reachable through a RADIO sequence,
  // and every SCRIPT line must be referenced by some content structure.
  const problems = [];
  const seqKeys = new Set(Object.values(RADIO).flat());
  const unreferenced = [];
  const radioNotInSeq = [];
  for (const key of expectedScriptKeys) {
    const entry = SCRIPT[key];
    const group = manifestGroupFor(entry);
    const radioFlag = radioFlagFor(entry, group);
    if (radioFlag && group === 'radio' && !seqKeys.has(key)) radioNotInSeq.push(key);
    if (!scriptRefs.has(key)) unreferenced.push(key);
  }
  if (radioNotInSeq.length) problems.push(`radio-flagged SCRIPT lines not in any RADIO sequence: ${radioNotInSeq.slice(0, 10).join(', ')}${radioNotInSeq.length > 10 ? ` (+${radioNotInSeq.length - 10})` : ''}`);
  if (unreferenced.length) problems.push(`SCRIPT lines not referenced by RADIO/NPC/quest/event content: ${unreferenced.slice(0, 10).join(', ')}${unreferenced.length > 10 ? ` (+${unreferenced.length - 10})` : ''}`);
  checkAll('content', 'every radio-flagged SCRIPT line is in a RADIO sequence; every SCRIPT line is referenced by RADIO / NPC / sideQuest / event content', problems, `${expectedScriptKeys.length}/${expectedScriptKeys.length} referenced; ${seqKeys.size} sequence keys`);
}

/* 2c) Longform coverage */
{
  const problems = [];
  const want = [
    ['prologue', 'prologue'],
    ['chapter:1', 'card'],
    ['chapter:2', 'card'],
    ['chapter:3', 'card'],
  ];
  for (const key of Object.values(expectedEndingKeys)) want.push([key, 'ending']);
  for (const key of Object.keys(expectedNodeKeyByRef)) want.push([expectedNodeKeyByRef[key], 'node']);
  for (const a of content.archives) want.push([`archive:${a.id}`, 'archive']);
  for (const [key, group] of want) {
    const clip = VOICE_CLIPS[key];
    const expected = expectedByKey.get(key);
    if (!clip || !expected) {
      problems.push(`${key}: missing`);
      continue;
    }
    if (clip.group !== group) problems.push(`${key}: group ${clip.group} != ${group}`);
    if (clip.radio !== false) problems.push(`${key}: longform radio must be false, got ${clip.radio}`);
    if (clip.speaker !== expected.speaker) problems.push(`${key}: speaker ${clip.speaker} != ${expected.speaker}`);
    if (clip.source !== key) problems.push(`${key}: source ${clip.source} != ${key}`);
    if (clip.file !== expected.file) problems.push(`${key}: file ${clip.file} != ${expected.file}`);
    if (!diskMp3.has(clip.file)) problems.push(`${key}: file missing ${clip.file}`);
  }
  // Required ID sets.
  const endingKeys = new Set(Object.values(expectedEndingKeys));
  if (Array.isArray(ids?.ENDING_KEYS)) {
    for (const k of ids.ENDING_KEYS) if (!endingKeys.has(k)) problems.push(`required ending missing: ${k}`);
  }
  const nodeKeys = new Set(Object.keys(expectedNodeKeyByRef).map((r) => `node:${r}`));
  if (Array.isArray(ids?.NODE_IDS)) {
    for (const k of ids.NODE_IDS) if (!nodeKeys.has(k)) problems.push(`required node missing: ${k}`);
  }
  const archiveIds = new Set(content.archives.map((a) => `archive:${a.id}`));
  if (Array.isArray(ids?.ARCHIVE_IDS)) {
    for (const id of ids.ARCHIVE_IDS) if (!archiveIds.has(`archive:${id}`)) problems.push(`required archive missing: archive:${id}`);
  }
  if (Object.keys(expectedEndingKeys).length !== 8) problems.push(`expected 8 endings, got ${Object.keys(expectedEndingKeys).length}`);
  if (Object.keys(expectedNodeKeyByRef).length !== 12) problems.push(`expected 12 nodes, got ${Object.keys(expectedNodeKeyByRef).length}`);
  if (content.archives.length !== 9) problems.push(`expected 9 archives, got ${content.archives.length}`);
  checkAll('content', 'all 33 longform clips present with canonical keys, clean radio, character/narrator voices and required ID sets', problems, 'prologue 1 + cards 3 + nodes 12 + endings 8 + archives 9');
}

/* 2d) VOICED vs NOT-VOICED: LOGS and ending epilogues must not be voiced. */
{
  const problems = [];
  const logDefs = content.logs ?? [];
  const logIds = Array.isArray(ids?.LOG_IDS) ? ids.LOG_IDS : [];
  for (const log of Array.isArray(logDefs) ? logDefs : Object.values(logDefs ?? {})) {
    if (!log || typeof log !== 'object') continue;
    if (log.id && (log.id in VOICE_CLIPS)) problems.push(`log ${log.id} must not be voiced`);
    if (log.id) for (const key of Object.keys(VOICE_CLIPS)) if (key.startsWith(`log:${log.id}`) || key.includes(log.id)) problems.push(`log ${log.id} leaked into clip ${key}`);
  }
  for (const logId of logIds) {
    if (logId in VOICE_CLIPS) problems.push(`LOG_IDS ${logId} must not be voiced`);
  }
  // Any clip whose key looks like a log must not exist.
  for (const key of Object.keys(VOICE_CLIPS)) if (/^log[:.]/i.test(key)) problems.push(`log-like clip key present: ${key}`);
  // Ending epilogue paragraphs are dynamic stats prose — must not be in the TTS text.
  for (const ending of content.endings) {
    const expected = expectedByKey.get(`ending:${ending.character}:${ending.tier}`);
    if (!expected) continue;
    const ep = ending.epilogue ?? {};
    const epParts = [ep.hunt, ep.mercy, ep.rescue, ep.loss].filter((x) => typeof x === 'string' && x.trim());
    if (epParts.length !== 4) problems.push(`ending ${ending.character}:${ending.tier}: epilogue should have 4 non-empty parts, got ${epParts.length}`);
    for (const part of epParts) {
      if (expected.ttsText.includes(part)) problems.push(`ending ${ending.character}:${ending.tier}: epilogue text was read aloud`);
    }
    if (ending.subtitle && ending.subtitle.trim().length >= 4 && expected.ttsText.includes(ending.subtitle)) {
      // Only flag if the subtitle is not naturally part of title/quote/body.
      const base = ensureFinalSentenceEnd(`${ending.title}。${ensureSentenceEnd(ending.quote ?? '')}${ending.body.join('')}`);
      if (!base.includes(ending.subtitle)) problems.push(`ending ${ending.character}:${ending.tier}: subtitle was read aloud`);
    }
  }
  checkAll('content', 'LOGS (6 text-only logs) and ending epilogues/subtitles are NOT voiced; every other required text is', problems, `logs kept text-only (${logIds.length || 'n/a'} ids); 8/8 epilogues excluded; 4/4 epilogue paragraphs per ending`);
}

/* 2e) cast usage */
{
  const problems = [];
  const speakerCounts = {};
  const roleCounts = {};
  for (const expected of expectedClips) {
    speakerCounts[expected.speaker] = (speakerCounts[expected.speaker] ?? 0) + 1;
    roleCounts[expected.role] = (roleCounts[expected.role] ?? 0) + 1;
  }
  for (const speaker of SPEAKER_CANON) {
    if (!speakerCounts[speaker]) problems.push(`speaker ${speaker} has no clips`);
  }
  for (const role of Object.keys(EXPECTED_CAST)) {
    if (!roleCounts[role]) problems.push(`cast role ${role} is unused`);
  }
  for (const npc of ['zhou', 'xiaoman', 'linlan', 'ahai']) {
    const speaker = ROLE_TO_SPEAKER[npc];
    if (!speakerCounts[speaker]) problems.push(`NPC voice ${speaker} (${npc}) has no clips`);
    if (!roleCounts[npc]) problems.push(`NPC role ${npc} has no clips`);
  }
  // NPC lines should be spoken by NPC voices (group npc/quest lines with NPC speakers).
  const npcSpeakers = new Set(['老周', '小满', '林岚', '阿海']);
  const npcLines = expectedClips.filter((c) => c.kind === 'script' && (c.group === 'npc' || c.group === 'quest'));
  for (const c of npcLines) {
    if (!npcSpeakers.has(c.speaker)) problems.push(`${c.key}: ${c.group} line spoken by non-NPC ${c.speaker}`);
  }
  checkAll('content', 'all 12 cast speakers + 12 roles used; every NPC (老周/小满/林岚/阿海) speaks; NPC/quest lines use NPC voices', problems, `12/12 speakers, 12/12 roles; NPC lines ${npcLines.length}; speakers: ${Object.entries(speakerCounts).map(([s, n]) => `${s}×${n}`).join(' ')}`);
}

/* ============================ 3) normalization & concat ============================ */
const normProblems = [];
const concatProblems = [];
const hitTotals = {};
const hitClips = [];
const preservedProblems = [];
for (const expected of expectedClips) {
  const specClip = specByKey.get(expected.key);
  const clip = VOICE_CLIPS[expected.key];
  if (!specClip) {
    normProblems.push(`${expected.key}: missing from spec`);
    continue;
  }
  if (!clip) {
    normProblems.push(`${expected.key}: missing from VOICE_CLIPS`);
    continue;
  }
  if (specClip.displayText !== expected.displayText) {
    concatProblems.push(`${expected.key}: display text mismatch\n    expected ${truncate(expected.displayText, 160)}\n    got      ${truncate(specClip.displayText, 160)}`);
  }
  if (specClip.ttsText !== expected.ttsText) {
    normProblems.push(`${expected.key}: ttsText mismatch\n    expected ${truncate(expected.ttsText, 160)}\n    got      ${truncate(specClip.ttsText, 160)}`);
  }
  if (
    specClip.file !== clip.file ||
    specClip.group !== clip.group ||
    specClip.radio !== clip.radio ||
    specClip.speaker !== clip.speaker ||
    specClip.source !== clip.source
  ) {
    normProblems.push(`${expected.key}: spec/manifest fields disagree`);
  }
  const hitKeys = Object.keys(expected.hits);
  if (hitKeys.length) {
    hitClips.push({ key: expected.key, hits: expected.hits, speaker: expected.speaker });
    for (const [rule, count] of Object.entries(expected.hits)) hitTotals[rule] = (hitTotals[rule] ?? 0) + count;
  }
  if (/N·|J\.H\.|R\./.test(expected.ttsText)) normProblems.push(`${expected.key}: forbidden token left in ttsText`);
  if (specClip.displayText !== expected.displayText) normProblems.push(`${expected.key}: display text was modified`);
  // Digits, quotes and non-name `·` are preserved.
  const digits = (s) => (s.match(/\d+/g) ?? []).join(',');
  const quotes = (s) => (s.match(/[“”‘’"]/g) ?? []).length;
  const expectedDots = expected.displayText.split('·').length - 1 - (expected.displayText.split('N·奈德里').length - 1);
  const actualDots = expected.ttsText.split('·').length - 1;
  if (digits(expected.displayText) !== digits(expected.ttsText)) preservedProblems.push(`${expected.key}: digits changed`);
  if (quotes(expected.displayText) !== quotes(expected.ttsText)) preservedProblems.push(`${expected.key}: quote marks changed`);
  if (expectedDots !== actualDots) preservedProblems.push(`${expected.key}: '·' separators changed (${actualDots} != ${expectedDots})`);
  if (specClip.ttsText.length === 0) normProblems.push(`${expected.key}: empty ttsText`);
  if (expected.ttsOverride) {
    if (specClip.displayText !== SCRIPT[expected.key].text) normProblems.push(`${expected.key}: display text changed by tts override`);
  }
}

// Fix a typo-safe quotes comparison (kept explicit below).
checkAll('normalize', `TTS text = display text + TTS-only rules for all ${total} clips; display/subtitle text unchanged`, normProblems.filter((p) => !p.includes('display text mismatch')), `${total}/${total} normalized exactly; no forbidden tokens remain`);
checkAll('normalize', 'digits, quotes and non-name "·" separators preserved in TTS text', preservedProblems, `${total}/${total} clips keep digits, quotes and title/source "·" separators`);
{
  const problems = [];
  // Recompute hit totals independently.
  const hitMap = {};
  for (const expected of expectedClips) for (const [rule, count] of Object.entries(expected.hits)) hitMap[rule] = (hitMap[rule] ?? 0) + count;
  const specHits = spec.meta?.normalization?.hits ?? [];
  for (const [rule, count] of Object.entries(hitMap)) {
    const specCount = specHits.reduce((n, h) => n + (h.hits ?? []).filter((x) => x.rule === rule).reduce((m, x) => m + x.count, 0), 0);
    if (specCount !== count) problems.push(`spec normalization count for ${rule} = ${specCount}, expected ${count}`);
  }
  if (spec.meta?.normalization?.hitCount !== Object.values(hitMap).reduce((n, c) => n + c, 0)) problems.push('spec normalization.hitCount mismatch');
  if (hitClips.length !== specHits.length) problems.push(`spec lists ${specHits.length} clips with normalization hits, expected ${hitClips.length}`);
  checkAll('normalize', 'spec normalization hits match the independent re-scan', problems, `${Object.values(hitMap).reduce((n, c) => n + c, 0)} replacement(s) across ${hitClips.length} clip(s): ${Object.entries(hitMap).map(([r, n]) => `${r}×${n}`).join(', ') || 'none'}`);
}

/* Concat-rule checks. */
{
  const problems = [];
  // prologue
  {
    const expected = ensureFinalSentenceEnd(`${prologue.title}。${prologue.body.join('')}`);
    const specClip = specByKey.get('prologue');
    if (!specClip || specClip.displayText !== expected) problems.push('prologue concat');
    if (!Array.isArray(prologue.body) || prologue.body.length === 0) problems.push('prologue body empty');
    if (!/[。！？…][”’"']?$/.test(expected)) problems.push('prologue text does not end with sentence punctuation');
  }
  // cards
  for (const id of [1, 2, 3]) {
    const meta = chapters[id];
    const expected = ensureFinalSentenceEnd(`${CHAPTER_CN[id]}。${meta.title}。${meta.tagline}`);
    const specClip = specByKey.get(`chapter:${id}`);
    if (!specClip || specClip.displayText !== expected) problems.push(`card ${id} concat`);
    if (!/[。！？…][”’"']?$/.test(expected)) problems.push(`card ${id} does not end with sentence punctuation`);
  }
  // endings
  for (const ending of content.endings) {
    const key = `ending:${ending.character}:${ending.tier}`;
    const specClip = specByKey.get(key);
    const quote = ensureSentenceEnd(ending.quote ?? '');
    if (!/[。！？…][”’"']?$/.test(quote)) problems.push(`${key}: quote does not end with sentence punctuation`);
    const expected = ensureFinalSentenceEnd(`${ending.title}。${quote}${ending.body.join('')}`);
    if (!specClip || specClip.displayText !== expected) problems.push(`${key} concat`);
    if (!/[。！？…][”’"']?$/.test(expected)) problems.push(`${key}: final text does not end with sentence punctuation`);
    if (specClip && expected.includes(ending.subtitle ?? '') && !`${ending.title}。${quote}${ending.body.join('')}`.includes(ending.subtitle ?? '')) problems.push(`${key}: subtitle read`);
  }
  // archives
  for (const archive of content.archives) {
    const key = `archive:${archive.id}`;
    const specClip = specByKey.get(key);
    const expected = ensureFinalSentenceEnd(`${archive.title}。${archive.source}。${archive.body.join('')}`);
    if (!specClip || specClip.displayText !== expected) problems.push(`${key} concat`);
    if (!/[。！？…][”’"']?$/.test(expected)) problems.push(`${key}: final text does not end with sentence punctuation`);
  }
  // nodes
  for (const node of content.nodes) {
    const key = `node:${node.character}:${node.chapter}`;
    const specClip = specByKey.get(key);
    if (!specClip || specClip.displayText !== node.completeText) problems.push(`${key} concat`);
    if (!/[。！？…][”’"']?$/.test(node.completeText)) problems.push(`${key}: completeText does not end with sentence punctuation`);
  }
  // script
  for (const key of expectedScriptKeys) {
    const entry = SCRIPT[key];
    const specClip = specByKey.get(key);
    if (!specClip || specClip.displayText !== entry.text) problems.push(`${key}: script display text mismatch`);
  }
  checkAll('concat', 'prologue / cards / endings / archives / nodes / script follow the frozen reading-text rules; longform ends with sentence punctuation', problems, '序章=标题+正文段；章节卡=第N章。标题。tagline；结局=标题。引语+正文（不读副题/epilogue）；档案=标题。来源。正文；节点=completeText；SCRIPT=text');
}
{
  const problems = [];
  for (const expected of expectedClips) {
    if (!expected.ttsOverride && expected.ttsText.includes('。。')) problems.push(`${expected.key}: doubled "。。" in TTS text`);
  }
  for (const ending of content.endings) {
    const key = `ending:${ending.character}:${ending.tier}`;
    const expected = expectedByKey.get(key);
    if (expected && expected.rawSubtitle && expected.rawSubtitle.length >= 4) {
      const base = `${ending.title}。${ensureSentenceEnd(ending.quote ?? '')}${ending.body.join('')}`;
      if (!base.includes(expected.rawSubtitle) && expected.ttsText.includes(expected.rawSubtitle)) problems.push(`${key}: subtitle read aloud`);
    }
  }
  checkAll('concat', 'no doubled "。。" in TTS text; ending subtitles are not read aloud', problems, `${total}/${total} texts clean; 8/8 subtitles excluded`);
}

/* ============================ 4) preload ============================ */
{
  const problems = [];
  const preload = VOICE_PRELOAD;
  if (!deepEqual(preload.prologue, expectedPreload.prologue)) problems.push(`prologue expected ${expectedPreload.prologue.length} keys, got ${preload.prologue?.length}; first diff at ${firstArrayDiff(expectedPreload.prologue, preload.prologue ?? [])}`);
  for (const id of ['1', '2', '3']) {
    if (!deepEqual(preload.chapters?.[id], expectedPreload.chapters[id])) {
      problems.push(`chapters['${id}'] expected ${expectedPreload.chapters[id].length} keys, got ${preload.chapters?.[id]?.length}; first diff at ${firstArrayDiff(expectedPreload.chapters[id], preload.chapters?.[id] ?? [])}`);
    }
  }
  if (!deepEqual(preload.endings, expectedPreload.endings)) problems.push('endings map mismatch');
  if (!deepEqual(preload.archives, expectedPreload.archives)) problems.push('archives map mismatch');
  if (!deepEqual(preload.shared, expectedPreload.shared)) problems.push(`shared expected ${expectedPreload.shared.length} keys, got ${preload.shared?.length}`);
  if (!deepEqual(preload.groups, expectedPreload.groups)) problems.push(`groups map mismatch (${Object.keys(preload.groups ?? {}).length} groups vs ${Object.keys(expectedPreload.groups).length})`);
  if (!deepEqual(preload.all, expectedPreload.all)) problems.push(`all expected ${expectedPreload.all.length} keys, got ${preload.all?.length}`);
  checkAll(
    'preload',
    'VOICE_PRELOAD matches the expected per-chapter / per-group structure (contents + order)',
    problems,
    `prologue=${preload.prologue?.length} (prologue + prologue script); ch1=${preload.chapters?.['1']?.length}; ch2=${preload.chapters?.['2']?.length}; ch3=${preload.chapters?.['3']?.length}; shared=${preload.shared?.length}; endings=${Object.keys(preload.endings ?? {}).length}; archives=${Object.keys(preload.archives ?? {}).length}; groups=${Object.keys(preload.groups ?? {}).length}; all=${preload.all?.length}`,
  );
}
{
  const problems = [];
  const lists = [
    ['prologue', VOICE_PRELOAD.prologue],
    ['chapters.1', VOICE_PRELOAD.chapters?.['1']],
    ['chapters.2', VOICE_PRELOAD.chapters?.['2']],
    ['chapters.3', VOICE_PRELOAD.chapters?.['3']],
    ['shared', VOICE_PRELOAD.shared],
    ['all', VOICE_PRELOAD.all],
    ...Object.entries(VOICE_PRELOAD.endings ?? {}).map(([k, v]) => [`endings.${k}`, v]),
    ...Object.entries(VOICE_PRELOAD.archives ?? {}).map(([k, v]) => [`archives.${k}`, v]),
    ...Object.entries(VOICE_PRELOAD.groups ?? {}).map(([k, v]) => [`groups.${k}`, v]),
  ];
  for (const [label, keys] of lists) {
    if (!Array.isArray(keys)) {
      problems.push(`${label}: not an array`);
      continue;
    }
    if (new Set(keys).size !== keys.length) problems.push(`${label}: duplicate keys`);
    for (const key of keys) {
      if (!(key in VOICE_CLIPS)) problems.push(`${label}: unknown key ${key}`);
      else if (!diskMp3.has(VOICE_CLIPS[key].file)) problems.push(`${label}: file missing for ${key}`);
    }
  }
  checkAll('preload', 'every preload list has unique keys that exist in VOICE_CLIPS; every referenced file exists', problems, `${lists.length} lists checked, no duplicates / no dangling keys`);
}
{
  const problems = [];
  const partition = [
    ...VOICE_PRELOAD.prologue,
    ...VOICE_PRELOAD.chapters['1'],
    ...VOICE_PRELOAD.chapters['2'],
    ...VOICE_PRELOAD.chapters['3'],
    ...Object.values(VOICE_PRELOAD.endings).flat(),
    ...VOICE_PRELOAD.shared,
  ];
  if (partition.length !== total) problems.push(`partition has ${partition.length} keys, expected ${total}`);
  if (new Set(partition).size !== total) problems.push('partition contains duplicates');
  for (const key of expectedKeySet) if (!partition.includes(key)) problems.push(`key not covered by prologue/chapters/endings/shared: ${key}`);
  for (const key of partition) if (!expectedKeySet.has(key)) problems.push(`unknown key in partition: ${key}`);
  const archiveKeys = Object.values(VOICE_PRELOAD.archives).flat();
  for (const key of archiveKeys) {
    const clip = VOICE_CLIPS[key];
    if (!clip) continue;
    const chapter = clip.source.match(/^archive:ch([123])-/)?.[1];
    if (!chapter || !VOICE_PRELOAD.chapters[chapter].includes(key)) problems.push(`archive ${key} not preloaded in its chapter ${chapter}`);
  }
  // groups: partition of all keys by manifest group, in VOICE_CLIPS order.
  const groupPartition = Object.values(VOICE_PRELOAD.groups ?? {}).flat();
  if (groupPartition.length !== total) problems.push(`groups partition has ${groupPartition.length} keys, expected ${total}`);
  const allKeys = Object.keys(VOICE_CLIPS);
  for (const [group, keys] of Object.entries(VOICE_PRELOAD.groups ?? {})) {
    for (const key of keys) if (VOICE_CLIPS[key]?.group !== group) problems.push(`groups.${group}: ${key} is actually group ${VOICE_CLIPS[key]?.group}`);
    const actual = allKeys.filter((k) => VOICE_CLIPS[k].group === group);
    if (!deepEqual(keys, actual)) problems.push(`groups.${group}: order/contents differ from VOICE_CLIPS`);
  }
  checkAll('preload', 'prologue + chapters[1..3] + endings + shared partition all keys with no overlap/omission; archives are chapter subsets; groups partition matches VOICE_CLIPS', problems, `${total}/${total} covered exactly once; shared=${VOICE_PRELOAD.shared?.length}; ${Object.keys(VOICE_PRELOAD.groups ?? {}).length} groups checked`);
}

function firstArrayDiff(expected, actual) {
  const max = Math.max(expected.length, actual.length);
  for (let i = 0; i < max; i += 1) {
    if (expected[i] !== actual[i]) return `index ${i}: expected ${expected[i]}, got ${actual[i]}`;
  }
  return 'none';
}

/* ============================ 5) cast & synthesis ============================ */
{
  const problems = [];
  const castKeys = Object.keys(VOICE_CAST ?? {});
  const expectedRoles = Object.keys(EXPECTED_CAST);
  if (!deepEqual(castKeys.sort(), [...expectedRoles].sort())) problems.push(`cast roles ${castKeys.join(',')} != ${expectedRoles.join(',')}`);
  for (const role of expectedRoles) {
    const entry = VOICE_CAST?.[role];
    if (!entry) {
      problems.push(`${role}: missing`);
      continue;
    }
    for (const field of ['voice', 'rate', 'pitch', 'speaker', 'role', 'note']) {
      if (entry[field] !== EXPECTED_CAST[role][field]) problems.push(`${role}.${field} = ${entry[field]} != ${EXPECTED_CAST[role][field]}`);
    }
  }
  if (Object.keys(VOICE_CAST ?? {}).length !== 12) problems.push(`VOICE_CAST has ${Object.keys(VOICE_CAST ?? {}).length} roles, expected 12`);
  if (!deepEqual(VOICE_CAST_BY_SPEAKER, Object.fromEntries(Object.entries(EXPECTED_CAST).map(([role, e]) => [e.speaker, role])))) problems.push('VOICE_CAST_BY_SPEAKER mismatch');
  // Distinct Edge voice ids: 12 speakers share 10 models (Yunyang = 哈蒙德+老周 variant; Yunjian = 马尔科姆+阿海 variant).
  const voices = [...new Set(Object.values(EXPECTED_CAST).map((e) => e.voice))];
  const expectedDistinct = 10;
  if (voices.length !== expectedDistinct) problems.push(`distinct Edge voices ${voices.length}, expected ${expectedDistinct}`);
  checkAll('cast', 'VOICE_CAST + VOICE_CAST_BY_SPEAKER: 12 frozen profiles match src/v2/content/cast.ts; 10 distinct Edge voices (2 documented low-register variants)', problems, `12 roles / 12 speakers / ${voices.length} voices: ${voices.join(', ')}`);
}
{
  const problems = [];
  let clipsChecked = 0;
  for (const expected of expectedClips) {
    const specClip = specByKey.get(expected.key);
    if (!specClip) {
      problems.push(`${expected.key}: missing from spec`);
      continue;
    }
    clipsChecked += 1;
    const castRole = SPEAKER_TO_ROLE[expected.speaker];
    if (castRole !== expected.role) problems.push(`${expected.key}: speaker ${expected.speaker} mapped to ${castRole}, expected role ${expected.role}`);
    const profile = ROLE_TO_PROFILE[expected.role];
    for (const field of ['voice', 'rate', 'pitch']) {
      if (specClip[field] !== profile[field]) problems.push(`${expected.key}: ${field} ${specClip[field]} != ${profile[field]} (${expected.role})`);
    }
    const clip = VOICE_CLIPS[expected.key];
    if (clip && clip.speaker !== expected.speaker) problems.push(`${expected.key}: manifest speaker ${clip.speaker} != ${expected.speaker}`);
    if (expected.kind === 'ending' || expected.kind === 'node') {
      if (clip?.speaker !== ROLE_TO_SPEAKER[expected.role]) problems.push(`${expected.key}: ${expected.kind} speaker ${clip?.speaker} != character voice ${ROLE_TO_SPEAKER[expected.role]}`);
    }
    if (expected.kind === 'script') {
      if (clip?.speaker !== SCRIPT[expected.key].speaker) problems.push(`${expected.key}: manifest speaker ${clip?.speaker} != content speaker ${SCRIPT[expected.key].speaker}`);
    }
  }
  checkAll('cast', `every clip uses its cast profile's voice/rate/pitch and speaker (${clipsChecked}/${total}); nodes & endings use the selected character's voice`, problems, `${clipsChecked}/${total} clips match cast.ts; 12/12 speakers mapped`);
}
{
  const problems = [];
  const requiredKeys = expectedClips.map((c) => c.key);
  if (synthByKey.size !== total) problems.push(`synth report has ${synthByKey.size} clips, expected ${total}`);
  if (synth.concurrency > 4) problems.push(`concurrency ${synth.concurrency} > 4`);
  for (const expected of expectedClips) {
    const rec = synthByKey.get(expected.key);
    if (!rec) {
      problems.push(`${expected.key}: missing from synth report`);
      continue;
    }
    if (rec.file !== expected.file) problems.push(`${expected.key}: synth file ${rec.file} != ${expected.file}`);
    if (!['synthesized', 'skipped'].includes(rec.status)) problems.push(`${expected.key}: synth status ${rec.status}`);
    const profile = ROLE_TO_PROFILE[expected.role];
    for (const field of ['voice', 'rate', 'pitch']) {
      if (rec[field] !== profile[field]) problems.push(`${expected.key}: synth ${field} ${rec[field]} != ${profile[field]}`);
    }
    if (rec.ttsChars !== expected.ttsText.length) problems.push(`${expected.key}: synth ttsChars ${rec.ttsChars} != ${expected.ttsText.length}`);
    const fact = audioFacts.find((f) => f.key === expected.key);
    if (fact && rec.bytes !== fact.bytes) problems.push(`${expected.key}: synth bytes ${rec.bytes} != disk ${fact.bytes}`);
    if (!(rec.totalAttempts >= 1)) problems.push(`${expected.key}: totalAttempts ${rec.totalAttempts}`);
  }
  if (synth.summary?.failed !== 0 || (synth.failures ?? []).length !== 0) problems.push(`synth failures: ${synth.summary?.failed} / ${(synth.failures ?? []).length}`);
  if (synth.summary?.total !== total) problems.push(`synth summary total ${synth.summary?.total} != ${total}`);
  if ((synth.summary?.synthesized ?? 0) + (synth.summary?.skipped ?? 0) !== total) problems.push('synth synthesized+skipped != total');
  if (synth.summary?.clipsFailedThisRun !== 0) problems.push(`clipsFailedThisRun ${synth.summary?.clipsFailedThisRun}`);
  const expectedRetried = (synth.clips ?? []).filter((c) => c.totalAttempts > 1 || (c.allErrors ?? []).length > 0).map((c) => c.key).sort();
  const reportedRetried = (synth.retries ?? []).map((r) => r.key).sort();
  if (!deepEqual(expectedRetried, reportedRetried)) problems.push(`retries list ${reportedRetried.length} != expected ${expectedRetried.length}`);
  for (const rec of synth.clips ?? []) {
    if (rec.attempts > 0 && rec.totalAttempts < rec.attempts) problems.push(`${rec.key}: totalAttempts < attempts`);
    if ((rec.allErrors ?? []).length > 0 && rec.totalAttempts < 2) problems.push(`${rec.key}: errors recorded with only ${rec.totalAttempts} attempt(s)`);
    for (const err of rec.allErrors ?? []) if (typeof err !== 'string' || !err) problems.push(`${rec.key}: empty error entry`);
    if (rec.status !== 'skipped' && rec.attempts === 0) problems.push(`${rec.key}: synthesized/failed record with 0 attempts`);
    if (rec.status === 'skipped' && rec.attempts !== 0) problems.push(`${rec.key}: skipped record with attempts ${rec.attempts}`);
  }
  if (synth.summary) {
    const cumulativeAttempts = synth.clips.reduce((n, c) => n + c.totalAttempts, 0);
    if (synth.summary.cumulativeAttempts !== cumulativeAttempts) problems.push(`summary.cumulativeAttempts ${synth.summary.cumulativeAttempts} != ${cumulativeAttempts}`);
    const cumulativeRetries = synth.clips.reduce((n, c) => n + Math.max(0, c.totalAttempts - 1), 0);
    if (synth.summary.cumulativeRetries !== cumulativeRetries) problems.push(`summary.cumulativeRetries ${synth.summary.cumulativeRetries} != ${cumulativeRetries}`);
    const totalBytesSynth = synth.clips.reduce((n, c) => n + c.bytes, 0);
    if (synth.summary.totalBytes !== totalBytesSynth) problems.push(`summary.totalBytes ${synth.summary.totalBytes} != ${totalBytesSynth}`);
  }
  // Every distinct Edge voice must appear in the synth report (all 12 profiles exercised).
  const synthVoices = new Set((synth.clips ?? []).map((c) => c.voice));
  for (const profile of Object.values(EXPECTED_CAST)) {
    if (!synthVoices.has(profile.voice)) problems.push(`synth report never used voice ${profile.voice} (${profile.role})`);
  }
  checkAll('cast', `${total}/${total} clips synthesized with the right voice, 0 failures, retry history consistent, concurrency ≤ 4, all 10 Edge voice models exercised`, problems, `${synth.summary?.synthesized ?? '?'} synthesized + ${synth.summary?.skipped ?? '?'} skipped; cumulative attempts ${synth.summary?.cumulativeAttempts}, retries ${synth.summary?.cumulativeRetries} across ${synth.summary?.clipsRetried ?? 0} clip(s); failures ${synth.summary?.failed ?? '?'}`);
}

/* ============================ 6) stats, JSON sync & smoke ============================ */
const sumDuration = audioFacts.reduce((n, f) => n + f.durationMs, 0);
const sumBytes = audioFacts.reduce((n, f) => n + f.bytes, 0);
{
  const problems = [];
  if (VOICE_STATS.clips !== total) problems.push(`stats.clips ${VOICE_STATS.clips}`);
  if (VOICE_STATS.totalDurationMs !== sumDuration) problems.push(`stats.totalDurationMs ${VOICE_STATS.totalDurationMs} != ${sumDuration}`);
  if (VOICE_STATS.totalBytes !== sumBytes) problems.push(`stats.totalBytes ${VOICE_STATS.totalBytes} != ${sumBytes}`);
  if (Number.isNaN(Date.parse(VOICE_STATS.generatedAt)) || typeof VOICE_STATS.generatedAt !== 'string' || !VOICE_STATS.generatedAt) problems.push(`stats.generatedAt invalid: ${VOICE_STATS.generatedAt}`);
  checkAll('stats', `VOICE_STATS totals match the probed files (clips=${total}, totalDurationMs, totalBytes, ISO generatedAt)`, problems, `${VOICE_STATS.clips} clips · ${VOICE_STATS.totalBytes} B · ${VOICE_STATS.totalDurationMs} ms · ${VOICE_STATS.generatedAt}`);
}
{
  const problems = [];
  const expected = { clips: VOICE_CLIPS, cast: VOICE_CAST, castBySpeaker: VOICE_CAST_BY_SPEAKER, preload: VOICE_PRELOAD, stats: VOICE_STATS };
  for (const [key, value] of Object.entries(expected)) {
    if (!deepEqual(manifestJson[key], value)) problems.push(`manifest.json.${key} differs from TS export`);
  }
  if (manifestJson.generatedAt !== VOICE_STATS.generatedAt) problems.push(`manifest.json.generatedAt ${manifestJson.generatedAt} != stats.generatedAt ${VOICE_STATS.generatedAt}`);
  if (manifestJson.version !== 2) problems.push(`manifest.json.version ${manifestJson.version} != 2`);
  if (Object.keys(manifestJson.clips ?? {}).length !== total) problems.push('manifest.json clips count');
  if (manifestJson.edition !== undefined && typeof manifestJson.edition !== 'string') problems.push('manifest.json.edition invalid');
  checkAll('stats', 'public/voice-v2/manifest.json mirrors VOICE_CLIPS / VOICE_CAST / VOICE_CAST_BY_SPEAKER / VOICE_PRELOAD / VOICE_STATS exactly', problems, `clips=${Object.keys(manifestJson.clips ?? {}).length}, cast=${Object.keys(manifestJson.cast ?? {}).length}, preload.all=${manifestJson.preload?.all?.length}, generatedAt=${manifestJson.generatedAt}`);
}
{
  const problems = [];
  let okCount = 0;
  for (const key of expectedPreload.all) {
    const clip = getVoiceClip(key);
    if (clip && clip === VOICE_CLIPS[key]) okCount += 1;
    else problems.push(`getVoiceClip(${key}) failed`);
  }
  if (getVoiceClip('does:not:exist') !== undefined) problems.push('getVoiceClip(unknown) should be undefined');
  checkAll('stats', `getVoiceClip(key) returns every one of the ${total} clips and undefined for unknown keys`, problems, `${okCount}/${total} keys resolved`);
}
{
  // Compatibility helpers: fnv1aHash is unchanged; speechVoiceKey stays length-prefixed.
  const problems = [];
  for (const [input, expected] of [
    ['', '811c9dc5'],
    ['a', 'e40c292c'],
    ['foobar', 'bf9cf968'],
    ['hello', '4f9f2cab'],
    ['hello world', 'd58b3fa7'],
  ]) {
    if (fnv1aHash(input) !== expected) problems.push(`fnv1aHash(${JSON.stringify(input)}) = ${fnv1aHash(input)}, expected ${expected}`);
  }
  if (fnv1aHash('脚印') !== fnv1aLocal('脚印')) problems.push('fnv1aHash non-ASCII differs from local FNV-1a');
  for (const [speaker, text, expected] of [
    ['a\nb', 'c', 'speech:cdd3a5e0'],
    ['a', 'b\nc', 'speech:9e7c68a6'],
  ]) {
    if (speechVoiceKey(speaker, text) !== expected) problems.push(`speechVoiceKey(${JSON.stringify(speaker)}, ${JSON.stringify(text)}) = ${speechVoiceKey(speaker, text)}, expected ${expected}`);
    if (speechVoiceKey(speaker, text) !== speechVoiceKeyLocal(speaker, text)) problems.push('speechVoiceKey != independent length-prefixed hash');
  }
  if (speechVoiceKey('a\nb', 'c') === speechVoiceKey('a', 'b\nc')) problems.push('speechVoiceKey ambiguity regression');
  // v2 keys are explicit: no hashed speech: keys in the manifest.
  for (const key of Object.keys(VOICE_CLIPS)) if (key.startsWith('speech:')) problems.push(`v2 manifest must not contain hashed speech key: ${key}`);
  checkAll('stats', 'fnv1aHash (standard vectors) + speechVoiceKey (length-prefixed, unambiguous) remain exported and correct; v2 clips are explicit-keyed (no speech: keys)', problems, '""=811c9dc5 …; ("a\\nb","c")=speech:cdd3a5e0 ≠ ("a","b\\nc")=speech:9e7c68a6; 0 speech: keys in VOICE_CLIPS');
}

/* Key-resolution smoke (the integration contract the game consumes). */
const smoke = { checks: [], passed: 0, failed: 0 };
{
  const firstScript = (pred) => expectedScriptKeys.find((k) => pred(SCRIPT[k], manifestGroupFor(SCRIPT[k])));
  const radioKey = firstScript((e, g) => radioFlagFor(e, g) && g === 'radio');
  const npcKey = firstScript((e, g) => g === 'npc');
  const questKey = firstScript((e, g) => g === 'quest');
  const eventKey = firstScript((e, g) => g === 'event');
  const cutsceneKey = firstScript((e, g) => g === 'cutscene');
  const tutorialKey = firstScript((e, g) => g === 'tutorial');
  const nodeKey = expectedNodeKeyByRef['grant:1'] ?? Object.values(expectedNodeKeyByRef)[0];
  const archiveKey = 'archive:ch1-1' in VOICE_CLIPS ? 'archive:ch1-1' : Object.keys(expectedArchiveKeysByChapter).flatMap((k) => expectedArchiveKeysByChapter[k])[0];
  const targets = [
    ['prologue', 'prologue', true],
    ['chapter:1', 'chapter:1', true],
    ['chapter:2', 'chapter:2', true],
    ['chapter:3', 'chapter:3', true],
    ['ending:grant:dawn', 'ending:grant:dawn', true],
    ['ending:muldoon:survivor', 'ending:muldoon:survivor', true],
    ['node (grant:1)', nodeKey, true],
    ['archive (ch1-1)', archiveKey, true],
    ['SCRIPT radio key', radioKey, true],
    ['SCRIPT npc key', npcKey, true],
    ['SCRIPT event key', eventKey, true],
    ['SCRIPT quest key', questKey, false],
    ['SCRIPT cutscene key', cutsceneKey, false],
    ['SCRIPT tutorial key', tutorialKey, false],
  ];
  const skippedTargets = [];
  for (const [label, key, required] of targets) {
    if (!key) {
      if (required) {
        smoke.checks.push({ label, key: null, ok: false, detail: 'no such clip in content' });
        smoke.failed += 1;
      } else {
        skippedTargets.push(label);
      }
      continue;
    }
    const clip = getVoiceClip(key);
    const exists = clip ? await stat(abs(join(args.publicDir, clip.file))).then((s) => s.isFile() && s.size > MIN_BYTES).catch(() => false) : false;
    const ok = !!clip && exists;
    smoke.checks.push({
      label,
      key,
      ok,
      file: clip?.file ?? null,
      durationMs: clip?.durationMs ?? null,
      group: clip?.group ?? null,
      radio: clip?.radio ?? null,
      speaker: clip?.speaker ?? null,
      fileExists: exists,
      detail: ok ? 'resolved; file exists under public/voice-v2' : !clip ? 'getVoiceClip returned undefined' : 'file missing/too small',
    });
    if (ok) smoke.passed += 1;
    else smoke.failed += 1;
  }
  // Every SCRIPT key + every longform key + every preload key resolves to an existing file.
  const allResolveProblems = [];
  let resolvedCount = 0;
  for (const key of expectedPreload.all) {
    const clip = getVoiceClip(key);
    if (!clip) {
      allResolveProblems.push(`${key}: undefined`);
      continue;
    }
    if (!diskMp3.has(clip.file)) {
      allResolveProblems.push(`${key}: file ${clip.file} missing on disk`);
      continue;
    }
    resolvedCount += 1;
  }
  const smokeProblems = [...allResolveProblems, ...smoke.checks.filter((c) => !c.ok).map((c) => `${c.label} (${c.key}): ${c.detail}`)];
  checkAll('smoke', 'key resolution smoke: prologue, chapter:1..3, endings, node, archive, SCRIPT radio/npc/event (+ quest/cutscene/tutorial if present) all resolve via getVoiceClip and files exist under public/voice-v2', smokeProblems, `${smoke.passed}/${smoke.checks.length} spot checks; ${resolvedCount}/${total} keys resolve with existing files${skippedTargets.length ? `; groups not present in content (n/a): ${skippedTargets.join('/')}` : ''}`);
  smoke.allKeysResolved = resolvedCount;
  smoke.totalKeys = total;
  smoke.skippedOptionalGroups = skippedTargets;
}

/* ============================ 7) links / external ============================ */
{
  const problems = [];
  for (const [key, clip] of Object.entries(VOICE_CLIPS)) {
    if (typeof clip.file !== 'string' || !clip.file.startsWith('voice-v2/')) problems.push(`${key}: file ${clip.file} is not under voice-v2/`);
    if (!SCRIPT_FILE_RE.test(clip.file) && !LONG_FILE_RE.test(clip.file)) problems.push(`${key}: unexpected file naming ${clip.file}`);
    if (/^[a-z]+:\/\//i.test(clip.file) || clip.file.includes('..') || clip.file.includes('\\') || clip.file.startsWith('/')) problems.push(`${key}: unsafe/external path ${clip.file}`);
    if (clip.file.startsWith('voice/')) problems.push(`${key}: v1 voice/ path leaked: ${clip.file}`);
    if (clip.source !== `script:${key}` && LONG_GROUPS.includes(clip.group) && clip.source !== key) problems.push(`${key}: unexpected source ${clip.source}`);
    if (clip.source !== `script:${key}` && !LONG_GROUPS.includes(clip.group)) problems.push(`${key}: script source ${clip.source} != script:${key}`);
    if (clip.radio !== false && clip.radio !== true) problems.push(`${key}: radio flag not boolean`);
    if (typeof clip.durationMs !== 'number' || clip.durationMs <= 0) problems.push(`${key}: bad durationMs`);
    if (typeof clip.speaker !== 'string' || !clip.speaker.trim()) problems.push(`${key}: empty speaker`);
  }
  if (/https?:\/\//i.test(manifestJsonText)) problems.push('manifest.json contains an http(s) URL');
  if (manifestJsonText.includes('//')) problems.push('manifest.json contains "//"');
  if (/https?:\/\//i.test(tsText)) problems.push('voice-manifest.ts contains an http(s) URL');
  if (/https?:\/\//i.test(JSON.stringify(spec.clips))) problems.push('spec contains an http(s) URL');
  // Generated manifest file paths must be `voice-v2/...` (voice.ts resolves against document.baseURI).
  const tsFiles = [...tsText.matchAll(/file: '([^']+)'/g)].map((m) => m[1]);
  if (tsFiles.length !== total) problems.push(`voice-manifest.ts lists ${tsFiles.length} files, expected ${total}`);
  for (const f of tsFiles) {
    if (!f.startsWith('voice-v2/')) problems.push(`voice-manifest.ts path not voice-v2/: ${f}`);
    if (f.startsWith('voice/')) problems.push(`voice-manifest.ts v1 path leaked: ${f}`);
  }
  checkAll('links', `all ${total} clip files are local voice-v2/...mp3 (naming rules, no v1 voice/ paths, voice.ts-compatible); no external URLs in manifest TS/JSON/spec`, problems, `${total}/${total} local voice-v2/ paths; 0 external links; sources follow script:<key> / longform key`);
}

/* ============================ 8) design targets (soft) ============================ */
{
  const problems = [];
  if (sumDuration < TARGET_DURATION_MS.min || sumDuration > TARGET_DURATION_MS.max) {
    warnings.push(`total duration ${sumDuration} ms (${fmtDuration(sumDuration)}) is outside the design target 35–45 min`);
  }
  if (sumBytes < TARGET_BYTES.min || sumBytes > TARGET_BYTES.max) {
    warnings.push(`total size ${sumBytes} B (${fmtBytes(sumBytes)}) is outside the design target 15–20 MB`);
  }
  checkAll('targets', 'clip count 240–280 (hard) + design soft targets 35–45 min / 15–20 MB recorded', problems, `count ${total} (target 240–280); duration ${fmtDuration(sumDuration)} (${(sumDuration / 60000).toFixed(1)} min; target 35–45); size ${fmtBytes(sumBytes)} (target 15–20 MB)`);
}

/* ============================ summary stats ============================ */
const byGroup = {};
for (const fact of audioFacts) {
  const g = (byGroup[fact.group] ??= { clips: 0, bytes: 0, durationMs: 0 });
  g.clips += 1;
  g.bytes += fact.bytes;
  g.durationMs += fact.durationMs;
}
const pickExtreme = (list, field, mode) => list.reduce((best, item) => (mode === 'max' ? (item[field] > best[field] ? item : best) : item[field] < best[field] ? item : best), list[0]);
const secPerChars = audioFacts.map((f) => f.secPerChar);
const bitrates = audioFacts.map((f) => f.bitrate);
const durationList = audioFacts.map((f) => f.durationMs);
const byteList = audioFacts.map((f) => f.bytes);

const summary = {
  generatedAt: new Date().toISOString(),
  tool: [...new Set(audioFacts.map((f) => f.durationTool))].join('+'),
  counts: {
    total: expectedClips.length,
    filesOnDisk: mp3Entries.length,
    script: expectedScriptKeys.length,
    scriptGroups: scriptGroupCounts,
    prologue: expectedClips.filter((c) => c.group === 'prologue').length,
    card: expectedClips.filter((c) => c.group === 'card').length,
    node: expectedClips.filter((c) => c.group === 'node').length,
    ending: expectedClips.filter((c) => c.group === 'ending').length,
    archive: expectedClips.filter((c) => c.group === 'archive').length,
    longform: expectedClips.filter((c) => LONG_GROUPS.includes(c.group)).length,
    radioGroups: Object.keys(RADIO).length,
    radioLines: Object.values(RADIO).reduce((n, k) => n + k.length, 0),
    ttsChars: expectedClips.reduce((n, c) => n + c.ttsText.length, 0),
    speakersUsed: new Set(expectedClips.map((c) => c.speaker)).size,
    rolesUsed: new Set(expectedClips.map((c) => c.role)).size,
    voicesUsed: new Set(expectedClips.map((c) => ROLE_TO_PROFILE[c.role].voice)).size,
  },
  totals: {
    bytes: sumBytes,
    durationMs: sumDuration,
    avgBytes: Math.round(sumBytes / Math.max(1, audioFacts.length)),
    avgDurationMs: Math.round(sumDuration / Math.max(1, audioFacts.length)),
  },
  largest: {
    bytes: pickExtreme(audioFacts, 'bytes', 'max'),
    durationMs: pickExtreme(audioFacts, 'durationMs', 'max'),
    fileBytes: Math.max(...byteList),
    fileDurationMs: Math.max(...durationList),
  },
  smallest: {
    bytes: pickExtreme(audioFacts, 'bytes', 'min'),
    durationMs: pickExtreme(audioFacts, 'durationMs', 'min'),
    fileBytes: Math.min(...byteList),
    fileDurationMs: Math.min(...durationList),
  },
  byGroup,
  audio: {
    secPerChar: { min: Number(Math.min(...secPerChars).toFixed(4)), max: Number(Math.max(...secPerChars).toFixed(4)), median: Number(median(secPerChars).toFixed(4)) },
    bitrate: { min: Math.min(...bitrates), max: Math.max(...bitrates), median: Math.round(median(bitrates)) },
    durationMs: { min: Math.min(...durationList), max: Math.max(...durationList), median: Math.round(median(durationList)) },
    bytes: { min: Math.min(...byteList), max: Math.max(...byteList), median: Math.round(median(byteList)) },
  },
  audioDecode,
  normalization: {
    hitCount: Object.values(hitTotals).reduce((n, c) => n + c, 0),
    hits: hitTotals,
    clips: hitClips,
  },
  preload: {
    prologue: VOICE_PRELOAD.prologue.length,
    ch1: VOICE_PRELOAD.chapters['1'].length,
    ch2: VOICE_PRELOAD.chapters['2'].length,
    ch3: VOICE_PRELOAD.chapters['3'].length,
    shared: VOICE_PRELOAD.shared.length,
    endings: Object.keys(VOICE_PRELOAD.endings).length,
    archives: Object.keys(VOICE_PRELOAD.archives).length,
    groups: Object.fromEntries(Object.entries(VOICE_PRELOAD.groups).map(([g, keys]) => [g, keys.length])),
    all: VOICE_PRELOAD.all.length,
  },
  cast: {
    roles: Object.keys(VOICE_CAST).length,
    speakers: Object.keys(VOICE_CAST_BY_SPEAKER).length,
    distinctVoices: new Set(Object.values(VOICE_CAST).map((e) => e.voice)).size,
    voices: Object.fromEntries(Object.entries(VOICE_CAST).map(([role, entry]) => [role, `${entry.voice} ${entry.rate} ${entry.pitch}`])),
  },
  synth: {
    edgeTtsVersion: synth.edgeTtsVersion ?? null,
    elapsedSec: synth.elapsedSec ?? null,
    concurrency: synth.concurrency ?? null,
    startedAt: synth.startedAt ?? null,
    finishedAt: synth.generatedAt ?? null,
    summary: synth.summary ?? null,
    retries: synth.retries ?? [],
    failures: synth.failures ?? [],
    clipsRetried: (synth.retries ?? []).map((r) => ({ key: r.key, totalAttempts: r.totalAttempts, errors: r.errors, waitsSec: r.waitsSec })),
    clipsWithErrorsEver: (synth.clips ?? []).filter((c) => (c.allErrors ?? []).length > 0).map((c) => ({ key: c.key, totalAttempts: c.totalAttempts, allErrors: c.allErrors, waitsSec: c.allWaitsSec, status: c.status })),
  },
  smoke,
  targets: {
    count: { min: TARGET_COUNT.min, max: TARGET_COUNT.max, actual: total, ok: total >= TARGET_COUNT.min && total <= TARGET_COUNT.max },
    script: { min: TARGET_SCRIPT.min, max: TARGET_SCRIPT.max, actual: expectedScriptKeys.length, ok: expectedScriptKeys.length >= TARGET_SCRIPT.min && expectedScriptKeys.length <= TARGET_SCRIPT.max },
    durationMs: { min: TARGET_DURATION_MS.min, max: TARGET_DURATION_MS.max, actual: sumDuration, ok: sumDuration >= TARGET_DURATION_MS.min && sumDuration <= TARGET_DURATION_MS.max },
    bytes: { min: TARGET_BYTES.min, max: TARGET_BYTES.max, actual: sumBytes, ok: sumBytes >= TARGET_BYTES.min && sumBytes <= TARGET_BYTES.max },
  },
  audioFacts: audioFacts.map((f) => ({ key: f.key, file: f.file, group: f.group, bytes: f.bytes, durationMs: f.durationMs, bitrate: f.bitrate, secPerChar: f.secPerChar })),
  warnings,
};

/* ============================ output ============================ */
const sectionMap = {};
for (const check of checks) {
  const sec = (sectionMap[check.section] ??= { total: 0, passed: 0, failed: 0 });
  sec.total += 1;
  if (check.ok) sec.passed += 1;
  else sec.failed += 1;
}
const passed = checks.filter((c) => c.ok).length;
const failed = checks.filter((c) => !c.ok);
const report = {
  generatedAt: summary.generatedAt,
  passed: failed.length === 0,
  totalChecks: checks.length,
  passedChecks: passed,
  failedChecks: failed.length,
  sections: sectionMap,
  checks,
  summary,
};

const outPath = abs(args.out);
await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

console.log(`voice-v2 validation: ${passed}/${checks.length} checks passed${failed.length ? ` — ${failed.length} FAILED` : ''}`);
for (const [section, stats] of Object.entries(sectionMap)) {
  console.log(`  ${section.padEnd(12)} ${stats.passed}/${stats.total}${stats.failed ? `  (${stats.failed} failed)` : ''}`);
}
if (failed.length) {
  console.log('FAILURES:');
  for (const check of failed) console.log(`  [${check.section}] ${check.id}: ${check.detail}`);
}
console.log(`clips: ${audioFacts.length}, bytes: ${sumBytes} (${fmtBytes(sumBytes)}), duration: ${sumDuration} ms (${fmtDuration(sumDuration)})`);
console.log(`largest: ${summary.largest.bytes.key} ${summary.largest.bytes.bytes} B / ${summary.largest.durationMs.key} ${summary.largest.durationMs.durationMs} ms`);
console.log(`smallest: ${summary.smallest.bytes.key} ${summary.smallest.bytes.bytes} B / ${summary.smallest.durationMs.key} ${summary.smallest.durationMs.durationMs} ms`);
console.log(`retries: ${summary.synth.summary?.cumulativeRetries ?? '?'} across ${summary.synth.summary?.clipsRetried ?? '?'} clip(s); failures ${summary.synth.summary?.failed ?? '?'}`);
console.log(`smoke: ${smoke.passed}/${smoke.checks.length} spot checks passed; ${smoke.allKeysResolved}/${smoke.totalKeys} keys resolve`);
for (const c of smoke.checks) console.log(`  ${c.ok ? 'OK ' : 'FAIL'} ${c.label.padEnd(22)} ${c.key ?? '—'}${c.file ? ` -> ${c.file}` : ''}`);
if (warnings.length) {
  console.log('WARNINGS:');
  for (const w of warnings) console.log(`  - ${w}`);
}
console.log(`report -> ${outPath}`);
process.exit(failed.length === 0 ? 0 : 1);
