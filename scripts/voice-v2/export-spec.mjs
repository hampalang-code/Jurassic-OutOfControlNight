#!/usr/bin/env node
/**
 * export-spec.mjs — build the v2.0 voice-over spec from `src/v2/content/**`.
 *
 * Usage (from the repo root):
 *   ./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/export-spec.mjs
 *   # optional: --out <path>   (default: artifacts/voice-v2/spec.json)
 *   # dry-run against synthetic content: VOICE_V2_CONTENT_DIR=<dir> ... --out <tmp>
 *
 * Reads : src/v2/content/{cast,ids,title,chapters,characters,script,radio,
 *         archives,nodes,endings,npcs,sidequests,events,index}.ts
 * Writes: artifacts/voice-v2/spec.json
 *
 * v2 key model (explicit keys; differs from v1's hash-addressed radio):
 *   - every `SCRIPT` entry: its record key IS the manifest key (e.g.
 *     `ch1_intro:0`, `ch1_zhou_greet:0`, `ch1_ev_storm_front:0`) — the game references these keys directly;
 *   - longform `voiceKey`s: `prologue`, `chapter:1..3`, `archive:<id>`,
 *     `node:<char>:<chapter>`, `ending:<char>:<tier>`;
 *   - `fnv1aHash` / `speechVoiceKey` are kept exported from the manifest for
 *     compatibility, but v2 clips are not addressed by hash.
 *
 * Clip set (target 240–280):
 *   all SCRIPT entries + 1 prologue + 3 chapter cards + 9 archives
 *   + 12 nodes + 8 endings.
 *
 * Clips / files:
 *   SCRIPT group radio|system  -> voice-v2/radio/<key>.mp3        radio per content `radio`
 *   SCRIPT group npc           -> voice-v2/npc/<key>.mp3          clean
 *   SCRIPT group quest         -> voice-v2/quest/<key>.mp3        clean
 *   SCRIPT group event         -> voice-v2/event/<key>.mp3        radio per content `radio`
 *   SCRIPT group tutorial      -> voice-v2/tutorial/<key>.mp3     clean
 *   SCRIPT group cutscene      -> voice-v2/cutscene/<key>.mp3     clean
 *   prologue                   -> voice-v2/narrative/prologue.mp3
 *   chapters                   -> voice-v2/narrative/chapter-<n>.mp3
 *   nodes                      -> voice-v2/narrative/node-<char>-<chapter>.mp3
 *   endings                    -> voice-v2/narrative/ending-<char>-<tier>.mp3
 *   archives                   -> voice-v2/narrative/archive-<id>.mp3
 *
 * TTS concatenation (display text stays unchanged; only TTS input is built):
 *   prologue : `${title}。${body.join('')}`
 *   chapter  : `第一章/第二章/第三章。${title}。${tagline}`
 *   ending   : `${title}。${quote}${body.join('')}`  (quote + final text sentence-end ensured)
 *   archive  : `${title}。${source}。${body.join('')}`
 *   node     : `completeText`
 *   script   : `entry.tts ?? entry.text`
 *
 * TTS-only normalization: N·奈德里→奈德里, J.H.→J H, R.→R (plus any rule listed
 * in NORMALIZATION_RULES below; display text and subtitles are never changed).
 *
 * Radio filter flag: SCRIPT clips follow content `radio:true` (default true for
 * group radio/system); NPC / quest / cutscene / tutorial clips are clean;
 * longform prologue / cards / archives / endings / nodes are all clean
 * (v2 nodes are close-up character monologues, not HUD radio).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describeMissing, loadContent, ROOT } from './lib/load-content.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

/* ------------------------------ CLI ------------------------------ */
function parseArgs(argv) {
  const out = { out: 'artifacts/voice-v2/spec.json' };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out') out.out = argv[++i];
    else if (arg === '--help' || arg === '-h') {
      console.log('Usage: export-spec.mjs [--out <spec.json>]');
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return out;
}
const args = parseArgs(process.argv.slice(2));
const outPath = resolve(ROOT, args.out);

/* ---------------------------- constants ---------------------------- */
const SPEAKER_CANON = ['旁白', '哈蒙德', '格兰特', '萨特勒', '穆尔多', '马尔科姆', '电台', '系统广播', '老周', '小满', '林岚', '阿海'];
const CHARACTER_IDS = ['grant', 'sattler', 'malcolm', 'muldoon'];
const CHAPTER_IDS = [1, 2, 3];
const CHAPTER_CN = { 1: '第一章', 2: '第二章', 3: '第三章' };
const TIERS = ['dawn', 'survivor'];
const SCRIPT_GROUPS = ['radio', 'cutscene', 'npc', 'quest', 'event', 'tutorial', 'system'];
const DIR_BY_GROUP = {
  radio: 'radio',
  system: 'radio',
  npc: 'npc',
  quest: 'quest',
  event: 'event',
  tutorial: 'tutorial',
  cutscene: 'cutscene',
};
const LONG_GROUPS = ['prologue', 'card', 'node', 'ending', 'archive'];
const TARGET = { minTotal: 240, maxTotal: 280, minScript: 207, maxScript: 247 };
const EXPECTED_LONGFORM = { prologue: 1, card: 3, archive: 9, node: 12, ending: 8 };
const RESERVED_EXACT = new Set(['prologue', 'chapter:1', 'chapter:2', 'chapter:3']);

/* --------------------------- hash + rules --------------------------- */
/** FNV-1a 32-bit over UTF-16 code units (identical to src/audio/voice-manifest.ts; used only for fallback file names). */
function fnv1aHash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** Kept identical to the v1 manifest helper (compatibility export; v2 keys are explicit). */
function speechVoiceKey(speaker, text) {
  return `speech:${fnv1aHash(`${speaker.length}:${speaker}${text}`)}`;
}

/**
 * TTS-only normalization. Subtitles / display text are never modified.
 * Order matters: longer tokens before shorter ones.
 */
const NORMALIZATION_RULES = [
  { id: 'N·奈德里→奈德里', from: 'N·奈德里', to: '奈德里' },
  { id: 'J.H.→J H', from: 'J.H.', to: 'J H' },
  { id: 'R.→R', from: 'R.', to: 'R' },
];
const FORBIDDEN_AFTER_NORMALIZATION = [
  { label: 'N·', re: /N·/ },
  { label: 'J.H.', re: /J\.H\./ },
  { label: 'R.', re: /R\./ },
];

function normalizeForTts(text) {
  let out = text;
  const hits = [];
  for (const rule of NORMALIZATION_RULES) {
    const count = out.split(rule.from).length - 1;
    if (count > 0) {
      out = out.split(rule.from).join(rule.to);
      hits.push({ rule: rule.id, count });
    }
  }
  for (const { label, re } of FORBIDDEN_AFTER_NORMALIZATION) {
    if (re.test(out)) {
      throw new Error(
        `Normalization left "${label}" in TTS text: ${JSON.stringify(text.slice(0, 120))} — add a rule to NORMALIZATION_RULES (export-spec.mjs + validate.mjs) or use entry.tts`,
      );
    }
  }
  return { text: out, hits };
}

/** Make sure a fragment ends with sentence punctuation before the next fragment is appended. */
function ensureSentenceEnd(text) {
  if (!text) return '';
  if (/[。！？…][”’"']?$/.test(text)) return text;
  if (/[”’"']$/.test(text)) return `${text.slice(0, -1)}。${text.slice(-1)}`;
  return `${text}。`;
}
/** Ensure the final character of a long reading text is sentence-final. */
function ensureFinalSentenceEnd(text) {
  if (!text) return '';
  if (/[。！？…][”’"']?$/.test(text)) return text;
  return ensureSentenceEnd(text);
}

/** Sanitise a SCRIPT key into a safe, readable file stem. */
function fileBaseForKey(key) {
  const base = String(key)
    .normalize('NFKC')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
  return base || `clip-${fnv1aHash(key)}`;
}

/* ------------------------------ content ------------------------------ */
const content = await loadContent();
if (content.missing.length || content.errors.length) {
  console.error('export-spec: v2 content is not ready yet.');
  console.error(describeMissing(content));
  if (content.warnings.length) {
    console.error(`warnings:\n  - ${content.warnings.join('\n  - ')}`);
  }
  process.exit(2);
}
if (content.warnings.length) {
  console.warn(`export-spec: content loader warnings:\n  - ${content.warnings.join('\n  - ')}`);
}

const { cast: CAST_RAW, script, scriptOrder, radio, archives, nodes, endings, chapters, prologue } = content;
const ids = content.ids ?? {};

/* ------------------------------ cast ------------------------------ */
const CAST = {}; // role -> profile
const SPEAKER_TO_ROLE = {};
const ROLE_TO_SPEAKER = {};
for (const [speaker, profile] of Object.entries(CAST_RAW)) {
  if (!profile || typeof profile !== 'object') throw new Error(`cast.${speaker} is not an object`);
  const role = profile.role;
  if (!role) throw new Error(`cast.${speaker} has no role`);
  if (CAST[role]) throw new Error(`cast role duplicated: ${role}`);
  for (const field of ['voice', 'rate', 'pitch', 'note']) {
    if (typeof profile[field] !== 'string' || !profile[field].trim()) {
      throw new Error(`cast.${speaker}.${field} missing`);
    }
  }
  CAST[role] = { speaker, role, voice: profile.voice, rate: profile.rate, pitch: profile.pitch, note: profile.note };
  SPEAKER_TO_ROLE[speaker] = role;
  ROLE_TO_SPEAKER[role] = speaker;
}
{
  const missingSpeakers = SPEAKER_CANON.filter((s) => !SPEAKER_TO_ROLE[s]);
  const extraSpeakers = Object.keys(SPEAKER_TO_ROLE).filter((s) => !SPEAKER_CANON.includes(s));
  if (missingSpeakers.length || extraSpeakers.length) {
    throw new Error(`cast speakers mismatch: missing [${missingSpeakers.join(', ')}] extra [${extraSpeakers.join(', ')}]`);
  }
  if (Object.keys(CAST).length !== 12) throw new Error(`expected 12 cast roles, got ${Object.keys(CAST).length}`);
  for (const role of ['narrator', 'grant', 'sattler', 'malcolm', 'muldoon', 'zhou', 'xiaoman', 'linlan', 'ahai']) {
    if (!CAST[role]) throw new Error(`cast role ${role} missing`);
  }
}
const NARRATOR = ROLE_TO_SPEAKER.narrator;
if (NARRATOR !== '旁白') throw new Error(`narrator speaker must be 旁白, got ${NARRATOR}`);

/* ---------------------------- clip builder ---------------------------- */
const clips = [];
const clipByKey = new Map();
const fileByLower = new Map();
const normalizationHits = [];
const warnings = [];
const chapterNotes = [];

function addClip(clip) {
  if (!clip.key || typeof clip.key !== 'string') throw new Error('clip without key');
  if (clipByKey.has(clip.key)) {
    throw new Error(`duplicate clip key: ${clip.key} (script keys must not collide with longform keys: ${clip.source})`);
  }
  if (!clip.file.startsWith('voice-v2/') || clip.file.includes('..') || /^[a-z]+:\/\//i.test(clip.file)) {
    throw new Error(`Invalid clip file path: ${clip.file}`);
  }
  const lower = clip.file.toLowerCase();
  if (fileByLower.has(lower)) {
    throw new Error(`clip file collision: ${clip.file} (${clip.key}) vs ${fileByLower.get(lower)} (case-insensitive)`);
  }
  fileByLower.set(lower, clip.key);
  clipByKey.set(clip.key, clip);
  clips.push(clip);
  return clip;
}

function makeClip({
  key,
  file,
  group,
  radio: radioFlag,
  speaker,
  source,
  role,
  displayText,
  ttsSource,
  concat = 'verbatim',
  ttsOverride = false,
}) {
  if (typeof displayText !== 'string' || displayText.length === 0) throw new Error(`clip ${key}: empty display text`);
  const cast = CAST[role];
  if (!cast) throw new Error(`clip ${key}: unknown cast role "${role}"`);
  if (cast.speaker !== speaker) throw new Error(`clip ${key}: role ${role} speaker is ${cast.speaker}, got ${speaker}`);
  if (typeof ttsSource !== 'string' || ttsSource.length === 0) throw new Error(`clip ${key}: empty TTS source`);
  const { text: ttsText, hits } = normalizeForTts(ttsSource);
  if (hits.length > 0) normalizationHits.push({ key, speaker, hits });
  return addClip({
    key,
    file,
    group,
    radio: radioFlag,
    speaker,
    source,
    role,
    voice: cast.voice,
    rate: cast.rate,
    pitch: cast.pitch,
    displayText,
    ttsText,
    textLength: ttsText.length,
    concat,
    ...(ttsOverride ? { ttsOverride: true } : {}),
  });
}

/* ------------------------- 1) SCRIPT clips ------------------------- */
const scriptKeys = [];
const scriptGroupCounts = {};
const radioFlagCounts = { radio: 0, clean: 0 };
const usedSpeakers = new Map(); // speaker -> count
const usedRoles = new Map(); // role -> count

// Chapter attribution for SCRIPT keys: prologue | 1 | 2 | 3 | shared
const chapterOfKey = new Map();
const radioSequenceMembership = new Map(); // key -> [sequence ids]
for (const [seq, keys] of Object.entries(radio)) {
  for (const key of keys) {
    if (!radioSequenceMembership.has(key)) radioSequenceMembership.set(key, []);
    radioSequenceMembership.get(key).push(seq);
  }
}

function sequenceChapter(seq) {
  if (/^prologue/i.test(seq)) return 'prologue';
  if (/^char_intro_/i.test(seq)) return 1;
  const m = /ch([123])/i.exec(seq);
  if (m) return Number(m[1]);
  return null;
}

function npcChapterFor(key) {
  const npcChapter = ids.NPC_CHAPTER ?? {};
  for (const [npcId, chapter] of Object.entries(npcChapter)) {
    const re = new RegExp(`(?:^|[:._-])${npcId}(?:[:._-]|$)`, 'i');
    if (re.test(key)) return Number(chapter);
  }
  // Fall back to NPC definitions (chapter field) when ids.NPC_CHAPTER is absent.
  const npcDefs = content.npcs;
  if (npcDefs && typeof npcDefs === 'object') {
    for (const [npcId, def] of Object.entries(npcDefs)) {
      if (!def || typeof def !== 'object') continue;
      const re = new RegExp(`(?:^|[:._-])${npcId}(?:[:._-]|$)`, 'i');
      if (re.test(key) && [1, 2, 3].includes(Number(def.chapter))) return Number(def.chapter);
    }
  }
  return null;
}

function eventChapterFor(key) {
  if (!Array.isArray(content.events)) return null;
  for (const ev of content.events) {
    if (!ev || typeof ev !== 'object') continue;
    const candidates = [
      ev.textKey,
      ...(Array.isArray(ev.textKeys) ? ev.textKeys : []),
      ev.id,
      ev.id ? `event:${ev.id}` : null,
      ev.id ? `evt:${ev.id}` : null,
    ].filter((x) => typeof x === 'string' && x);
    const hit = candidates.some((c) => key === c || key.startsWith(`${c}:`) || key.startsWith(`${c}_`));
    if (hit && [1, 2, 3].includes(Number(ev.chapter))) return Number(ev.chapter);
  }
  return null;
}

function questChapterFor(key) {
  if (!Array.isArray(content.sideQuests)) return null;
  for (const q of content.sideQuests) {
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
  const seqs = radioSequenceMembership.get(key) ?? [];
  for (const seq of seqs) {
    const ch = sequenceChapter(seq);
    if (ch !== null) return ch;
  }
  const evCh = eventChapterFor(key);
  if (evCh !== null) return evCh;
  const qCh = questChapterFor(key);
  if (qCh !== null) return qCh;
  const npcCh = npcChapterFor(key);
  if (npcCh !== null) return npcCh;
  if (entry.group === 'tutorial' || /^tutorial(?:[:_-]|$)/i.test(key)) return 'shared';
  // A key that contains a chapter token anywhere (e.g. `event:storm-ch2:0`).
  const anyCh = /ch([123])/i.exec(key);
  if (anyCh) return Number(anyCh[1]);
  return 'shared';
}

for (const key of scriptOrder) {
  const entry = script[key];
  if (!entry || typeof entry !== 'object') throw new Error(`SCRIPT.${key} is not an object`);
  if (typeof entry.text !== 'string' || entry.text.trim().length === 0) throw new Error(`SCRIPT.${key}.text is empty`);
  if (typeof entry.speaker !== 'string' || !SPEAKER_TO_ROLE[entry.speaker]) {
    throw new Error(`SCRIPT.${key}: unknown speaker "${entry.speaker}" (expected one of ${SPEAKER_CANON.join('/')})`);
  }
  const role = SPEAKER_TO_ROLE[entry.speaker];
  const groupIn = entry.group;
  if (groupIn !== undefined && !SCRIPT_GROUPS.includes(groupIn)) {
    throw new Error(`SCRIPT.${key}: invalid group "${groupIn}" (expected ${SCRIPT_GROUPS.join('/')})`);
  }
  if (entry.radio !== undefined && typeof entry.radio !== 'boolean') {
    throw new Error(`SCRIPT.${key}: radio must be boolean`);
  }
  const group = groupIn ?? (entry.radio ? 'radio' : 'cutscene');
  // Radio filter: explicit content flag wins; otherwise radio/system groups default on.
  const radioFlag = typeof entry.radio === 'boolean' ? entry.radio : group === 'radio' || group === 'system';
  const dir = DIR_BY_GROUP[group] ?? 'cutscene';
  const ttsOverride = typeof entry.tts === 'string' && entry.tts.trim().length > 0;
  const ttsSource = ttsOverride ? entry.tts : entry.text;
  const clip = makeClip({
    key,
    file: `voice-v2/${dir}/${fileBaseForKey(key)}.mp3`,
    group,
    radio: radioFlag,
    speaker: entry.speaker,
    source: `script:${key}`,
    role,
    displayText: entry.text,
    ttsSource,
    concat: ttsOverride ? 'entry.tts (override)' : 'entry.text',
    ttsOverride,
  });
  scriptKeys.push(key);
  scriptGroupCounts[group] = (scriptGroupCounts[group] ?? 0) + 1;
  radioFlagCounts[radioFlag ? 'radio' : 'clean'] += 1;
  usedSpeakers.set(entry.speaker, (usedSpeakers.get(entry.speaker) ?? 0) + 1);
  usedRoles.set(role, (usedRoles.get(role) ?? 0) + 1);
  const bucket = chapterForScriptKey(key, entry);
  chapterOfKey.set(key, bucket);
  if (bucket === 'shared') chapterNotes.push(`SCRIPT.${key} (${group}) is chapter-neutral -> shared preload`);
}

/* ------------------------ longform key checks ------------------------ */
const expectedArchiveIds = Array.isArray(ids.ARCHIVE_IDS) ? [...ids.ARCHIVE_IDS] : null;
const expectedNodeIds = Array.isArray(ids.NODE_IDS) ? [...ids.NODE_IDS] : null;
const expectedEndingKeys = Array.isArray(ids.ENDING_KEYS) ? [...ids.ENDING_KEYS] : null;
const expectedRadioSequences = Array.isArray(ids.RADIO_SEQUENCE_IDS) ? [...ids.RADIO_SEQUENCE_IDS] : null;
const expectedLogIds = Array.isArray(ids.LOG_IDS) ? [...ids.LOG_IDS] : [];

function assertVoiceKey(label, actual, canonical) {
  if (actual !== undefined && actual !== null && actual !== canonical) {
    throw new Error(`${label}: voiceKey "${actual}" != canonical "${canonical}" — content voiceKey must equal the manifest key`);
  }
  return canonical;
}

/* --------------------------- 2) PROLOGUE --------------------------- */
if (!prologue || typeof prologue !== 'object') throw new Error('PROLOGUE_COPY missing');
if (typeof prologue.title !== 'string' || !prologue.title.trim()) throw new Error('PROLOGUE_COPY.title missing');
if (!Array.isArray(prologue.body) || prologue.body.length === 0 || prologue.body.some((p) => typeof p !== 'string' || !p.trim())) {
  throw new Error('PROLOGUE_COPY.body must be a non-empty string[]');
}
const prologueKey = assertVoiceKey('PROLOGUE_COPY', prologue.voiceKey, 'prologue');
const prologueDisplay = ensureFinalSentenceEnd(`${prologue.title}。${prologue.body.join('')}`);
const prologueClip = makeClip({
  key: prologueKey,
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

/* ------------------------ 3) CHAPTER CARDS ------------------------ */
const chapterKeys = [];
for (const id of CHAPTER_IDS) {
  const meta = chapters[id];
  if (!meta) throw new Error(`CHAPTER_COPY.${id} missing`);
  if (typeof meta.title !== 'string' || !meta.title.trim()) throw new Error(`CHAPTER_COPY.${id}.title missing`);
  if (typeof meta.tagline !== 'string' || !meta.tagline.trim()) throw new Error(`CHAPTER_COPY.${id}.tagline missing`);
  const canonical = `chapter:${id}`;
  const key = assertVoiceKey(`CHAPTER_COPY.${id}`, meta.voiceKey, canonical);
  const displayText = ensureFinalSentenceEnd(`${CHAPTER_CN[id]}。${meta.title}。${meta.tagline}`);
  chapterKeys.push(key);
  makeClip({
    key,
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

/* ---------------------------- 4) NODES ---------------------------- */
const nodeKeysByChapter = { 1: [], 2: [], 3: [] };
const nodeKeyByRef = {};
for (const node of nodes) {
  if (!CHARACTER_IDS.includes(node.character)) throw new Error(`node ${node.id}: unknown character ${node.character}`);
  if (![1, 2, 3].includes(node.chapter)) throw new Error(`node ${node.id}: bad chapter ${node.chapter}`);
  if (typeof node.completeText !== 'string' || !node.completeText.trim()) throw new Error(`node ${node.id}: empty completeText`);
  const canonical = `node:${node.character}:${node.chapter}`;
  const key = assertVoiceKey(`node ${node.id}`, node.voiceKey, canonical);
  if (nodeKeyByRef[`${node.character}:${node.chapter}`]) throw new Error(`duplicate node ${node.character}:${node.chapter}`);
  nodeKeyByRef[`${node.character}:${node.chapter}`] = key;
  nodeKeysByChapter[node.chapter].push(key);
  const speaker = ROLE_TO_SPEAKER[node.character];
  if (!speaker) throw new Error(`node ${node.id}: no cast speaker for character ${node.character}`);
  makeClip({
    key,
    file: `voice-v2/narrative/node-${node.character}-${node.chapter}.mp3`,
    group: 'node',
    radio: false, // v2: close-up character monologue — clean, no radio filter
    speaker,
    source: canonical,
    role: node.character,
    displayText: node.completeText,
    ttsSource: node.completeText,
    concat: 'completeText',
  });
}

/* --------------------------- 5) ENDINGS --------------------------- */
const endingKeyByRef = {};
for (const ending of endings) {
  if (!CHARACTER_IDS.includes(ending.character)) throw new Error(`ending ${ending.character}/${ending.tier}: unknown character`);
  if (!TIERS.includes(ending.tier)) throw new Error(`ending ${ending.character}/${ending.tier}: unknown tier`);
  if (typeof ending.title !== 'string' || !ending.title.trim()) throw new Error(`ending ${ending.character}/${ending.tier}: empty title`);
  if (!Array.isArray(ending.body) || ending.body.length === 0 || ending.body.some((p) => typeof p !== 'string' || !p.trim())) {
    throw new Error(`ending ${ending.character}/${ending.tier}: body must be a non-empty string[]`);
  }
  const canonical = `ending:${ending.character}:${ending.tier}`;
  const key = assertVoiceKey(`ending ${ending.character}/${ending.tier}`, ending.voiceKey, canonical);
  if (endingKeyByRef[`${ending.character}:${ending.tier}`]) throw new Error(`duplicate ending ${ending.character}:${ending.tier}`);
  endingKeyByRef[`${ending.character}:${ending.tier}`] = key;
  const quote = ensureSentenceEnd(ending.quote ?? '');
  const displayText = ensureFinalSentenceEnd(`${ending.title}。${quote}${ending.body.join('')}`);
  const speaker = ROLE_TO_SPEAKER[ending.character];
  makeClip({
    key,
    file: `voice-v2/narrative/ending-${ending.character}-${ending.tier}.mp3`,
    group: 'ending',
    radio: false,
    speaker,
    source: canonical,
    role: ending.character,
    displayText,
    ttsSource: displayText,
    concat: 'title。quote(句末补句号) + body.join("")；不读副题/附记',
  });
}

/* --------------------------- 6) ARCHIVES --------------------------- */
const archiveKeysByChapter = { 1: [], 2: [], 3: [] };
for (const archive of archives) {
  if (![1, 2, 3].includes(archive.chapter)) throw new Error(`archive ${archive.id}: bad chapter ${archive.chapter}`);
  if (typeof archive.title !== 'string' || !archive.title.trim()) throw new Error(`archive ${archive.id}: empty title`);
  if (typeof archive.source !== 'string' || !archive.source.trim()) throw new Error(`archive ${archive.id}: empty source`);
  if (!Array.isArray(archive.body) || archive.body.length === 0 || archive.body.some((p) => typeof p !== 'string' || !p.trim())) {
    throw new Error(`archive ${archive.id}: body must be a non-empty string[]`);
  }
  const canonical = `archive:${archive.id}`;
  const key = assertVoiceKey(`archive ${archive.id}`, archive.voiceKey, canonical);
  archiveKeysByChapter[archive.chapter].push(key);
  const displayText = ensureFinalSentenceEnd(`${archive.title}。${archive.source}。${archive.body.join('')}`);
  makeClip({
    key,
    file: `voice-v2/narrative/archive-${archive.id}.mp3`,
    group: 'archive',
    radio: false,
    speaker: NARRATOR,
    source: canonical,
    role: 'narrator',
    displayText,
    ttsSource: displayText,
    concat: 'title。source。body.join("")',
  });
}

/* Speaker/role usage is counted across ALL clips (SCRIPT + longform), so
 * narrator/character voices used only by longform are accounted for. */
usedSpeakers.clear();
usedRoles.clear();
for (const c of clips) {
  usedSpeakers.set(c.speaker, (usedSpeakers.get(c.speaker) ?? 0) + 1);
  usedRoles.set(c.role, (usedRoles.get(c.role) ?? 0) + 1);
}

/* ------------------- canonical clip order (by group) ------------------- */
/* VOICE_CLIPS / preload.all are emitted grouped by section so the generated
 * manifest and report read cleanly: radio -> system -> npc -> quest -> event
 * -> tutorial -> cutscene -> prologue -> card -> node -> ending -> archive.
 * The sort is stable, so clips keep their content order within a group. */
const GROUP_ORDER = ['radio', 'system', 'npc', 'quest', 'event', 'tutorial', 'cutscene', 'prologue', 'card', 'node', 'ending', 'archive'];
clips.sort((a, b) => {
  const ra = GROUP_ORDER.indexOf(a.group);
  const rb = GROUP_ORDER.indexOf(b.group);
  return (ra === -1 ? 99 : ra) - (rb === -1 ? 99 : rb);
});

/* ------------------------- preload buckets ------------------------- */
const scriptKeysByBucket = { prologue: [], 1: [], 2: [], 3: [], shared: [] };
for (const key of scriptKeys) scriptKeysByBucket[chapterOfKey.get(key)].push(key);

const groupsMap = {};
for (const clip of clips) {
  if (!groupsMap[clip.group]) groupsMap[clip.group] = [];
  groupsMap[clip.group].push(clip.key);
}

const uniq = (arr) => [...new Set(arr)];
const preload = {
  prologue: uniq([prologueClip.key, ...scriptKeysByBucket.prologue]),
  chapters: {
    '1': uniq([chapterKeys[0], ...scriptKeysByBucket[1], ...nodeKeysByChapter[1], ...archiveKeysByChapter[1]]),
    '2': uniq([chapterKeys[1], ...scriptKeysByBucket[2], ...nodeKeysByChapter[2], ...archiveKeysByChapter[2]]),
    '3': uniq([chapterKeys[2], ...scriptKeysByBucket[3], ...nodeKeysByChapter[3], ...archiveKeysByChapter[3]]),
  },
  endings: Object.fromEntries(
    endings.map((e) => [`${e.character}:${e.tier}`, [endingKeyByRef[`${e.character}:${e.tier}`]]]),
  ),
  archives: Object.fromEntries(archives.map((a) => [a.id, [`archive:${a.id}`]])),
  shared: uniq(scriptKeysByBucket.shared),
  groups: groupsMap,
  all: clips.map((c) => c.key),
};

/* --------------------------- scanning --------------------------- */
const scan = {
  middleDots: {},
  latinTokens: {},
  ttsOverrides: [],
  paragraphEndingIssues: [],
};
const bump = (map, token) => {
  map[token] = (map[token] ?? 0) + 1;
};
function scanText(text, where) {
  for (const m of text.matchAll(/[A-Za-z][A-Za-z.]{0,7}\./g)) bump(scan.latinTokens, m[0]);
  for (const m of text.matchAll(/[^\s，。！？；：“”‘’、（）()]{0,3}·[^\s，。！？；：“”‘’、（）()]{0,4}/g)) {
    const tok = m[0].replace(/^[，。！？；：]+|[，。！？；：]+$/g, '');
    if (tok && tok !== '·') bump(scan.middleDots, tok);
  }
  // paragraph-level sentence-end audit (only for texts built from multiple fragments)
  if (where && /(?:body|paragraph)/.test(where)) {
    // caller handles exact paragraph checks
  }
}
for (const clip of clips) {
  scanText(clip.displayText, clip.key);
  if (clip.ttsOverride) scan.ttsOverrides.push({ key: clip.key, displayText: clip.displayText, ttsText: clip.ttsText });
}
// Paragraph sentence-end audit for longform content.
for (const [i, p] of prologue.body.entries()) {
  if (!/[。！？…][”’"']?$/.test(p)) scan.paragraphEndingIssues.push(`PROLOGUE_COPY.body[${i}] does not end with sentence punctuation`);
}
for (const e of endings) {
  if (!/[。！？…][”’"']?$/.test(e.quote ?? '')) scan.paragraphEndingIssues.push(`ending ${e.character}:${e.tier} quote lacks sentence punctuation (auto-fixed)`);
  e.body.forEach((p, i) => {
    if (!/[。！？…][”’"']?$/.test(p)) scan.paragraphEndingIssues.push(`ending ${e.character}:${e.tier}.body[${i}] does not end with sentence punctuation`);
  });
}
for (const a of archives) {
  a.body.forEach((p, i) => {
    if (!/[。！？…][“”‘’"']?$/.test(p) && !/[。！？…][”’"']?$/.test(p)) {
      scan.paragraphEndingIssues.push(`archive ${a.id}.body[${i}] does not end with sentence punctuation`);
    }
  });
}
for (const c of Object.values(chapters)) {
  if (!/[。！？…][”’"']?$/.test(c.tagline)) scan.paragraphEndingIssues.push(`CHAPTER_COPY.${c.title || '?'}: tagline does not end with sentence punctuation (auto-fixed)`);
}
for (const n of nodes) {
  if (!/[。！？…][”’"']?$/.test(n.completeText)) scan.paragraphEndingIssues.push(`node ${n.id}: completeText does not end with sentence punctuation`);
}

/* --------------------------- self-checks --------------------------- */
const countByGroup = {};
for (const c of clips) countByGroup[c.group] = (countByGroup[c.group] ?? 0) + 1;
const countLongform = (g) => countByGroup[g] ?? 0;
const totalLongform = LONG_GROUPS.reduce((n, x) => n + (countByGroup[x] ?? 0), 0);
function assert(cond, message) {
  if (!cond) throw new Error(`spec self-check failed: ${message}`);
}
const total = clips.length;
const scriptCount = scriptKeys.length;
assert(total >= TARGET.minTotal && total <= TARGET.maxTotal, `total clips ${total} outside target ${TARGET.minTotal}–${TARGET.maxTotal} (SCRIPT=${scriptCount})`);
assert(scriptCount >= TARGET.minScript && scriptCount <= TARGET.maxScript, `SCRIPT count ${scriptCount} outside ${TARGET.minScript}–${TARGET.maxScript}`);
assert(countLongform('prologue') === EXPECTED_LONGFORM.prologue, `expected 1 prologue, got ${countLongform('prologue')}`);
assert(countLongform('card') === EXPECTED_LONGFORM.card, `expected 3 chapter cards, got ${countLongform('card')}`);
assert(countLongform('archive') === EXPECTED_LONGFORM.archive, `expected 9 archives, got ${countLongform('archive')}`);
assert(countLongform('node') === EXPECTED_LONGFORM.node, `expected 12 nodes, got ${countLongform('node')}`);
assert(countLongform('ending') === EXPECTED_LONGFORM.ending, `expected 8 endings, got ${countLongform('ending')}`);
assert(new Set(clips.map((c) => c.key)).size === total, 'clip keys not unique');
assert(new Set(clips.map((c) => c.file)).size === total, 'clip files not unique');
assert(clips.every((c) => c.ttsText.length > 0), 'empty TTS text');
assert(clips.every((c) => c.file.startsWith('voice-v2/')), 'clip file not under voice-v2/');
assert(prologueClip.key === 'prologue', 'prologue key must be "prologue"');
for (const id of CHAPTER_IDS) assert(clipByKey.has(`chapter:${id}`), `chapter:${id} missing`);
for (const key of expectedEndingKeys ?? []) assert(clipByKey.has(key), `ending key missing: ${key}`);
for (const key of expectedNodeIds ?? []) assert(clipByKey.has(key), `node key missing: ${key}`);
for (const key of expectedArchiveIds ?? []) assert(clipByKey.has(`archive:${key}`), `archive key missing: archive:${key}`);
assert(Object.keys(endingKeyByRef).length === 8, `expected 8 ending keys, got ${Object.keys(endingKeyByRef).length}`);
assert(Object.keys(nodeKeyByRef).length === 12, `expected 12 node keys, got ${Object.keys(nodeKeyByRef).length}`);
assert(Object.keys(archiveKeysByChapter).flatMap((k) => archiveKeysByChapter[k]).length === 9, 'expected 9 archive clips');
for (const k of Object.keys(clipByKey)) {
  if (RESERVED_EXACT.has(k)) continue;
  if (/^(?:chapter|archive|node|ending):/.test(k)) {
    assert(['prologue', 'card', 'archive', 'node', 'ending'].includes(clipByKey.get(k).group), `SCRIPT key collides with reserved longform namespace: ${k}`);
  }
}

// All 12 speakers / roles used, and each NPC has at least one line.
for (const speaker of SPEAKER_CANON) {
  assert(usedSpeakers.get(speaker) >= 1, `cast speaker ${speaker} is never used by any clip`);
}
for (const role of Object.keys(CAST)) assert(usedRoles.get(role) >= 1 || ['narrator', ...CHARACTER_IDS].includes(role), `cast role ${role} unused`);
for (const npc of ['zhou', 'xiaoman', 'linlan', 'ahai']) {
  const speaker = ROLE_TO_SPEAKER[npc];
  assert(usedSpeakers.get(speaker) >= 1, `NPC voice ${speaker} (${npc}) is never used`);
}

// RADIO sequences must only reference SCRIPT keys, and required sequences must exist.
const radioProblems = [];
if (expectedRadioSequences) {
  for (const seq of expectedRadioSequences) {
    if (!(seq in radio)) radioProblems.push(`required RADIO sequence missing: ${seq}`);
    else if (!Array.isArray(radio[seq]) || radio[seq].length === 0) radioProblems.push(`RADIO.${seq} is empty`);
  }
}
for (const [seq, keys] of Object.entries(radio)) {
  if (keys.length === 0) radioProblems.push(`RADIO.${seq} is empty`);
  for (const key of keys) {
    if (!(key in script)) radioProblems.push(`RADIO.${seq} references unknown SCRIPT key: ${key}`);
  }
  if (new Set(keys).size !== keys.length) radioProblems.push(`RADIO.${seq} contains duplicate keys`);
}
assert(radioProblems.length === 0, `RADIO sequences: ${radioProblems.join(' | ')}`);
const radioSequenceKeys = new Set(Object.values(radio).flat());
const radioNotInSequence = scriptKeys.filter((k) => {
  const entry = script[k];
  const group = entry.group ?? (entry.radio ? 'radio' : 'cutscene');
  const radioFlag = typeof entry.radio === 'boolean' ? entry.radio : group === 'radio' || group === 'system';
  return radioFlag && !radioSequenceKeys.has(k) && !/^event|^sq|^quest/.test(k);
});

// Preload partition: prologue + chapters[1..3] + endings + shared == all, exactly once.
{
  const partition = [
    ...preload.prologue,
    ...preload.chapters['1'],
    ...preload.chapters['2'],
    ...preload.chapters['3'],
    ...Object.values(preload.endings).flat(),
    ...preload.shared,
  ];
  assert(partition.length === total, `preload partition has ${partition.length} keys, expected ${total}`);
  assert(new Set(partition).size === total, 'preload partition contains duplicates');
  assert(partition.every((k) => clipByKey.has(k)), 'preload references unknown key');
  const archivePartition = Object.values(preload.archives).flat();
  assert(archivePartition.every((k) => clipByKey.has(k)), 'preload.archives references unknown key');
  for (const [id, keys] of Object.entries(preload.archives)) {
    const ch = clipByKey.get(keys[0]).source.match(/^archive:ch([123])-/)?.[1];
    assert(ch && preload.chapters[ch].includes(keys[0]), `archive ${id} not preloaded in chapter ${ch}`);
  }
  for (const [label, keys] of [
    ['prologue', preload.prologue],
    ['chapters.1', preload.chapters['1']],
    ['chapters.2', preload.chapters['2']],
    ['chapters.3', preload.chapters['3']],
    ['shared', preload.shared],
    ['all', preload.all],
  ]) {
    assert(Array.isArray(keys) && new Set(keys).size === keys.length, `preload.${label} has duplicates`);
  }
  assert(preload.all.length === total, `preload.all has ${preload.all.length} keys`);
}

// No external URLs anywhere in file/source; no v1 `voice/` prefix.
for (const c of clips) {
  assert(!/https?:\/\//i.test(c.file) && !/https?:\/\//i.test(c.source), `external URL in ${c.key}`);
  assert(!c.file.startsWith('voice/'), `v1 voice/ path leaked into ${c.key}: ${c.file}`);
}
assert(typeof speechVoiceKey('a\nb', 'c') === 'string' && speechVoiceKey('a\nb', 'c') !== speechVoiceKey('a', 'b\nc'), 'speechVoiceKey ambiguity regression');
assert(fnv1aHash('') === '811c9dc5' && fnv1aHash('foobar') === 'bf9cf968', 'fnv1aHash vector regression');

/* ------------------------- report/console info ------------------------- */
const speakerCounts = Object.fromEntries([...usedSpeakers.entries()].sort((a, b) => b[1] - a[1]));
const roleCounts = Object.fromEntries([...usedRoles.entries()].sort((a, b) => b[1] - a[1]));

const meta = {
  version: 2,
  project: '侏罗纪公园：失控之夜',
  edition: 'v2.0 realistic survival remake',
  generatedAt: new Date().toISOString(),
  by: 'scripts/voice-v2/export-spec.mjs',
  engine: 'edge-tts',
  contentDir: process.env.VOICE_V2_CONTENT_DIR || 'src/v2/content',
  counts: {
    total,
    script: scriptCount,
    scriptGroups: scriptGroupCounts,
    radioFlag: radioFlagCounts,
    prologue: countByGroup.prologue ?? 0,
    card: countByGroup.card ?? 0,
    node: countByGroup.node ?? 0,
    ending: countByGroup.ending ?? 0,
    archive: countByGroup.archive ?? 0,
    longform: totalLongform,
    radioSequences: Object.keys(radio).length,
    radioSequenceLines: Object.values(radio).reduce((n, keys) => n + keys.length, 0),
    speakersUsed: Object.keys(speakerCounts).length,
    rolesUsed: Object.keys(roleCounts).length,
    npcSpeakersUsed: ['老周', '小满', '林岚', '阿海'].filter((s) => (usedSpeakers.get(s) ?? 0) > 0).length,
    ttsChars: clips.reduce((n, c) => n + c.textLength, 0),
    ttsOverrides: scan.ttsOverrides.length,
  },
  target: TARGET,
  concat: {
    prologue: '`${PROLOGUE_COPY.title}。${PROLOGUE_COPY.body.join("")}` (标题 + 全部正文段)',
    card: '`${第一章|第二章|第三章}。${CHAPTER_COPY[id].title}。${CHAPTER_COPY[id].tagline}`',
    ending: '`${title}。${quote}${body.join("")}` (quote 句末保证句号；全文句末保证句末标点；不读 subtitle/epilogue)',
    archive: '`${title}。${source}。${body.join("")}`',
    node: '`node.completeText`（原样）',
    script: '`entry.tts ?? entry.text`（原样；tts 为可选的 TTS-only 覆盖）',
  },
  hash: {
    note: 'v2 clips are addressed by explicit content keys (SCRIPT record keys + longform voiceKey). fnv1aHash / speechVoiceKey are kept exported for v1-compatible callers and compatibility tests only; they are NOT used to address v2 clips.',
    algorithm: 'FNV-1a 32-bit over UTF-16 code units, 8-char lowercase hex',
    speechKey: 'speech:fnv1aHash(`${speaker.length}:${speaker}${text}`)',
    fnvVectors: { '': '811c9dc5', a: 'e40c292c', foobar: 'bf9cf968', hello: '4f9f2cab', 'hello world': 'd58b3fa7' },
    examples: {
      'a\\nb + c': speechVoiceKey('a\nb', 'c'),
      'a + b\\nc': speechVoiceKey('a', 'b\nc'),
    },
  },
  normalization: {
    appliesTo: 'TTS 朗读文本；字幕/展示文本不变',
    rules: NORMALIZATION_RULES,
    hits: normalizationHits,
    hitCount: normalizationHits.reduce((n, h) => n + h.hits.reduce((m, x) => m + x.count, 0), 0),
  },
  radio: {
    flagPolicy: 'SCRIPT: content radio flag, default true for group radio/system; NPC/quest/cutscene/tutorial clean. Longform: prologue/card/node/ending/archive all clean (radio:false).',
    sequences: Object.fromEntries(Object.entries(radio).map(([seq, keys]) => [seq, keys.length])),
    requiredSequences: expectedRadioSequences ?? [],
    radioFlaggedNotInSequence: radioNotInSequence,
  },
  chapterAttribution: {
    prologue: scriptKeysByBucket.prologue,
    ch1: scriptKeysByBucket[1].length,
    ch2: scriptKeysByBucket[2].length,
    ch3: scriptKeysByBucket[3].length,
    shared: scriptKeysByBucket.shared,
    notes: chapterNotes,
  },
  preloadNotes: {
    prologue: '序章旁白 prologue + 序章 SCRIPT 行',
    chapters: 'chapter:N + 该章全部 SCRIPT 行（radio/npc/quest/event/tutorial/cutscene）+ 该章 4 节点 + 该章 3 档案',
    shared: '无章节归属的 SCRIPT 行（如 tutorial；引擎 preload all 也会覆盖）',
    endings: 'grant:dawn 等 8 键 -> [ending:<char>:<tier>]',
    archives: 'ch1-1 等 9 键 -> [archive:<id>]（同时属于所属章节预载）',
    partition: 'prologue + chapters[1..3] + endings + shared 无重叠覆盖全部 key；archives 为 chapters 子集',
    groups: '按 manifest group 分组的全部 key（顺序同 VOICE_CLIPS）',
  },
  cast: CAST,
  speakerToRole: SPEAKER_TO_ROLE,
  roleToSpeaker: ROLE_TO_SPEAKER,
  speakerCounts,
  roleCounts,
  scriptGroups: scriptGroupCounts,
  radioSequences: Object.fromEntries(Object.entries(radio).map(([seq, keys]) => [seq, [...keys]])),
  scan,
  contentSources: content.sources,
  warnings: [...warnings, ...content.warnings, ...chapterNotes],
};

const spec = {
  meta,
  cast: CAST,
  speakerToRole: SPEAKER_TO_ROLE,
  roleToSpeaker: ROLE_TO_SPEAKER,
  preload,
  clips,
};
await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, `${JSON.stringify(spec, null, 2)}\n`, 'utf8');

/* ------------------------------- print ------------------------------- */
const fmtDuration = (s) => `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s`;
console.log(`spec -> ${outPath}`);
console.log(`clips: ${total} = SCRIPT ${scriptCount} + prologue 1 + cards 3 + nodes 12 + endings 8 + archives 9`);
console.log(`SCRIPT groups: ${Object.entries(scriptGroupCounts).map(([g, n]) => `${g} ${n}`).join(', ')} | radio flag: ${radioFlagCounts.radio} radio / ${radioFlagCounts.clean} clean`);
console.log(`preload: prologue ${preload.prologue.length}, ch1 ${preload.chapters['1'].length}, ch2 ${preload.chapters['2'].length}, ch3 ${preload.chapters['3'].length}, shared ${preload.shared.length}, endings ${Object.keys(preload.endings).length}, archives ${Object.keys(preload.archives).length}, all ${preload.all.length}`);
console.log(`radio sequences: ${Object.keys(radio).length} (${Object.values(radio).reduce((n, k) => n + k.length, 0)} lines); radio-flagged not in sequence: ${radioNotInSequence.length}${radioNotInSequence.length ? ` (${radioNotInSequence.slice(0, 6).join(', ')}${radioNotInSequence.length > 6 ? ', …' : ''})` : ''}`);
console.log(`speakers: ${Object.keys(speakerCounts).length}/12 used; NPC voices: ${['老周', '小满', '林岚', '阿海'].map((s) => `${s}×${usedSpeakers.get(s) ?? 0}`).join(' ')}`);
console.log(`normalization hits: ${meta.normalization.hitCount}${meta.normalization.hitCount ? ` (${normalizationHits.map((h) => h.hits.map((x) => `${x.rule}×${x.count}`).join('+')).join('; ')})` : ''}; tts overrides: ${scan.ttsOverrides.length}`);
console.log(`TTS chars: ${meta.counts.ttsChars}; paragraph ending notes: ${scan.paragraphEndingIssues.length}`);
if (scan.paragraphEndingIssues.length) {
  console.log(`  - ${scan.paragraphEndingIssues.slice(0, 12).join('\n  - ')}${scan.paragraphEndingIssues.length > 12 ? '\n  - …' : ''}`);
}
const mdTop = Object.entries(scan.middleDots).sort((a, b) => b[1] - a[1]).slice(0, 12);
const latTop = Object.entries(scan.latinTokens).sort((a, b) => b[1] - a[1]).slice(0, 12);
console.log(`scan · middle-dot tokens: ${mdTop.map(([t, n]) => `${t}×${n}`).join(' ')}`);
console.log(`scan · latin tokens: ${latTop.map(([t, n]) => `${t}×${n}`).join(' ')}`);
