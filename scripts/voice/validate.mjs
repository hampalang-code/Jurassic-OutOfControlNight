#!/usr/bin/env node
/**
 * validate.mjs — independent acceptance checks for the voice-over assets.
 *
 * Usage (from the repo root):
 *   ./scripts/pnpm exec node --experimental-strip-types scripts/voice/validate.mjs
 *
 * It re-imports the narrative content (`src/content/*.ts`) and the generated
 * `src/audio/voice-manifest.ts`, probes the actual MP3s under `public/voice/`
 * with `afinfo` (or `ffprobe`), and writes `artifacts/voice/validation.json`.
 * Exit code is non-zero if any check fails.
 *
 * Checks (see REPORT.md for the rendered results):
 *   files        105 MP3s exist, >2 KB, MP3 header, readable duration matches
 *                `durationMs`, sane speech-rate/bitrate, no orphans/`.part` files
 *   audio-decode (bonus, when afconvert/ffmpeg is available) decodes every MP3
 *                to PCM: all decode, audio is non-silent speech, decoded length
 *                matches the afinfo duration
 *   content      72 RADIO lines + 12 node texts hit the length-prefixed
 *                `speechVoiceKey` (`speech:fnv1aHash(speaker.length + ':' + speaker + text)`),
 *                checked against an independent local FNV-1a implementation; prologue,
 *                chapter:1..3, 8 endings, 9 archives all present with the right
 *                file/group/radio/speaker/source; manifest has exactly 105 keys
 *   normalize    TTS text = display text after N·奈德里→奈德里, J.H.→J H, R.→R;
 *                subtitles unchanged; digits/quotes/other `·` preserved
 *   concat       prologue / chapter card / ending / archive / radio / node
 *                reading text equals the frozen task-7 rules
 *   preload      prologue(4) + ch1(37)/ch2(30)/ch3(26) + endings(8) + archives(9)
 *                + all(105); every key exists; no duplicates; full coverage;
 *                prologue+chapters+endings partition all 105 keys
 *   cast         VOICE_CAST has the 8 frozen voices/rates/pitches; every clip
 *                was synthesized with its cast voice; synth report shows 0
 *                failures and records every retry/error
 *   stats        VOICE_STATS totals match the files; public/voice/manifest.json
 *                mirrors the TS exports exactly
 *   links        every clip file is a local `voice/...mp3`; no external URLs
 */
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const abs = (p) => resolve(ROOT, p);
const EXPECTED_TOTAL = 105;
const MIN_BYTES = 2048;

/* ------------------------------ CLI ------------------------------ */
function parseArgs(argv) {
  const out = {
    spec: 'artifacts/voice/spec.json',
    synth: 'artifacts/voice/synth-report.json',
    publicDir: 'public',
    ts: 'src/audio/voice-manifest.ts',
    json: 'public/voice/manifest.json',
    out: 'artifacts/voice/validation.json',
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
      console.log('Usage: validate.mjs [--spec <path>] [--synth <path>] [--public <dir>] [--json <path>] [--out <path>]');
      process.exit(0);
    } else throw new Error(`Unknown argument: ${arg}`);
  }
  return out;
}
const args = parseArgs(process.argv.slice(2));

/* ------------------------------ imports ------------------------------ */
const manifestMod = await import('../../src/audio/voice-manifest.ts');
const titleMod = await import('../../src/content/title.ts');
const charactersMod = await import('../../src/content/characters.ts');
const chaptersMod = await import('../../src/content/chapters.ts');
const archivesMod = await import('../../src/content/archives.ts');
const nodesMod = await import('../../src/content/nodes.ts');
const endingsMod = await import('../../src/content/endings.ts');
const radioMod = await import('../../src/content/radio.ts');

const { VOICE_CLIPS, VOICE_CAST, VOICE_PRELOAD, VOICE_STATS, fnv1aHash, speechVoiceKey, getVoiceClip } = manifestMod;
const { PROLOGUE_COPY } = titleMod;
const { CHARACTER_COPY } = charactersMod;
const { CHAPTER_COPY } = chaptersMod;
const { ARCHIVES } = archivesMod;
const { PERSONAL_NODES } = nodesMod;
const { ENDINGS } = endingsMod;
const { RADIO } = radioMod;

/* ------------------------------ constants ------------------------------ */
const CHARACTER_IDS = ['grant', 'sattler', 'malcolm', 'muldoon'];
const CHAPTER_CN = { 1: '第一章', 2: '第二章', 3: '第三章' };
const RADIO_SPEAKERS = {
  哈蒙德: 'hammond',
  格兰特: 'grant',
  萨特勒: 'sattler',
  马尔科姆: 'malcolm',
  穆尔多: 'muldoon',
  电台: 'radio',
  系统广播: 'system',
};
const EXPECTED_CAST = {
  narrator: { voice: 'zh-CN-XiaoxiaoNeural', rate: '-7%', pitch: '-2Hz' },
  hammond: { voice: 'zh-CN-YunyangNeural', rate: '-8%', pitch: '-6Hz' },
  grant: { voice: 'zh-CN-YunxiNeural', rate: '-4%', pitch: '-3Hz' },
  sattler: { voice: 'zh-CN-XiaoyiNeural', rate: '-5%', pitch: '-1Hz' },
  malcolm: { voice: 'zh-CN-YunjianNeural', rate: '+2%', pitch: '+0Hz' },
  muldoon: { voice: 'zh-TW-YunJheNeural', rate: '-10%', pitch: '-8Hz' },
  radio: { voice: 'zh-TW-HsiaoChenNeural', rate: '+3%', pitch: '+0Hz' },
  system: { voice: 'zh-CN-YunxiaNeural', rate: '-2%', pitch: '-4Hz' },
};
const NORMALIZATION_RULES = [
  { from: 'N·奈德里', to: '奈德里' },
  { from: 'J.H.', to: 'J H' },
  { from: 'R.', to: 'R' },
];
const EXPECTED_HITS = [
  { rule: 'N·奈德里→奈德里', count: 2 },
  { rule: 'J.H.→J H', count: 2 },
  { rule: 'R.→R', count: 1 },
];
const SANITY = {
  secPerCharMin: 0.08,
  secPerCharMax: 1.0,
  bitrateMin: 24000,
  bitrateMax: 96000,
};
const FILE_RE = /^voice\/(radio\/[a-z0-9_]+-\d+|nodes\/(?:grant|sattler|malcolm|muldoon)-[1-3]|narrative\/(?:prologue|chapter-[1-3]|ending-(?:grant|sattler|malcolm|muldoon)-(?:dawn|survivor)|archive-ch[1-3]-[1-3]))\.mp3$/;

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
const fmtBytes = (bytes) => {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  return `${(bytes / 1024).toFixed(1)} KB`;
};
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

/** Independent copy of the manifest hash (UTF-16 code units FNV-1a 32-bit). */
function fnv1aLocal(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/**
 * Independent copy of the speech-key encoding (length-prefixed payload):
 *   speech:fnv1aHash(`${speaker.length}:${speaker}${text}`)
 * The old encoding (`speaker + '\n' + text`) was ambiguous for pairs such as
 * ('a\nb', 'c') vs ('a', 'b\nc') and is rejected below.
 */
function speechVoiceKeyLocal(speaker, text) {
  return `speech:${fnv1aLocal(`${speaker.length}:${speaker}${text}`)}`;
}
function speechVoiceKeyOld(speaker, text) {
  return `speech:${fnv1aLocal(`${speaker}\n${text}`)}`;
}

/** Task-7 normalization, re-implemented independently. */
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
function probeDuration(file) {
  return probeWithAfInfo(file) ?? probeWithFfprobe(file);
}

/* ============================ expected model ============================ */
/**
 * Build the expected 105-clip model straight from the narrative content,
 * independent of the generator scripts. Each entry mirrors the manifest
 * fields (key/file/group/radio/speaker/source), plus display text + TTS text.
 */
const expectedClips = [];
const expectedByKey = new Map();
function pushExpected(entry) {
  if (expectedByKey.has(entry.key)) throw new Error(`validate: duplicate expected key ${entry.key}`);
  const { text: ttsText, hits } = normalizeForTts(entry.displayText);
  const full = { ...entry, ttsText, hits };
  expectedByKey.set(entry.key, full);
  expectedClips.push(full);
  return full;
}

/* 1) RADIO: 34 groups / 72 lines */
const radioGroups = Object.entries(RADIO);
const radioKeysByBucket = { prologue: [], 1: [], 2: [], 3: [] };
for (const [radioKey, lines] of radioGroups) {
  lines.forEach((line, idx) => {
    const role = RADIO_SPEAKERS[line.speaker];
    const key = speechVoiceKeyLocal(line.speaker, line.text);
    pushExpected({
      key,
      file: `voice/radio/${radioKey}-${idx}.mp3`,
      group: 'radio',
      radio: true,
      speaker: line.speaker,
      source: `radio:${radioKey}:${idx}`,
      role,
      displayText: line.text,
      kind: 'radio',
    });
    const chapterMatch = radioKey.match(/^ch([123])_/);
    if (radioKey === 'prologue') radioKeysByBucket.prologue.push(key);
    else if (chapterMatch) radioKeysByBucket[Number(chapterMatch[1])].push(key);
    else if (/^char_intro_/.test(radioKey)) radioKeysByBucket[1].push(key);
    else throw new Error(`validate: RADIO group ${radioKey} has no preload bucket`);
  });
}

/* 2) PERSONAL_NODES: 4 characters × 3 chapters */
const nodeKeysByChapter = { 1: [], 2: [], 3: [] };
for (const char of CHARACTER_IDS) {
  const nodes = PERSONAL_NODES[char] ?? [];
  for (const node of nodes) {
    const speaker = CHARACTER_COPY[char].name;
    const key = speechVoiceKeyLocal(speaker, node.completeText);
    pushExpected({
      key,
      file: `voice/nodes/${char}-${node.chapter}.mp3`,
      group: 'node',
      radio: true,
      speaker,
      source: `node:${char}:${node.chapter}`,
      role: char,
      displayText: node.completeText,
      kind: 'node',
    });
    nodeKeysByChapter[node.chapter].push(key);
  }
}

/* 3) Prologue: title + 4 body paragraphs */
const prologueDisplayText = `${PROLOGUE_COPY.title}。${PROLOGUE_COPY.body.join('')}`;
pushExpected({
  key: 'prologue',
  file: 'voice/narrative/prologue.mp3',
  group: 'prologue',
  radio: false,
  speaker: '旁白',
  source: 'prologue',
  role: 'narrator',
  displayText: prologueDisplayText,
  kind: 'prologue',
});

/* 4) Chapter cards: 第一章/第二章/第三章。title。tagline */
const cardKeys = {};
for (const id of [1, 2, 3]) {
  const meta = CHAPTER_COPY[id];
  const key = `chapter:${id}`;
  cardKeys[id] = key;
  pushExpected({
    key,
    file: `voice/narrative/chapter-${id}.mp3`,
    group: 'card',
    radio: false,
    speaker: '旁白',
    source: key,
    role: 'narrator',
    displayText: `${CHAPTER_CN[id]}。${meta.title}。${meta.tagline}`,
    kind: 'card',
  });
}

/* 5) Endings: title。quote + body (character voice) */
const endingKeys = {};
for (const ending of ENDINGS) {
  const key = `ending:${ending.character}:${ending.tier}`;
  endingKeys[`${ending.character}:${ending.tier}`] = key;
  pushExpected({
    key,
    file: `voice/narrative/ending-${ending.character}-${ending.tier}.mp3`,
    group: 'ending',
    radio: false,
    speaker: CHARACTER_COPY[ending.character].name,
    source: key,
    role: ending.character,
    displayText: `${ending.title}。${ensureSentenceEnd(ending.quote ?? '')}${ending.body.join('')}`,
    kind: 'ending',
    rawQuote: ending.quote ?? '',
    rawBody: ending.body.join(''),
    rawTitle: ending.title,
  });
}

/* 6) Archives: title。source。body (narrator) */
const archiveKeysByChapter = { 1: [], 2: [], 3: [] };
for (const archive of ARCHIVES) {
  const key = `archive:${archive.id}`;
  archiveKeysByChapter[archive.chapter].push(key);
  pushExpected({
    key,
    file: `voice/narrative/archive-${archive.id}.mp3`,
    group: 'archive',
    radio: false,
    speaker: '旁白',
    source: key,
    role: 'narrator',
    displayText: `${archive.title}。${archive.source}。${archive.body}`,
    kind: 'archive',
    rawTitle: archive.title,
    rawSource: archive.source,
    rawBody: archive.body,
  });
}

/* 7) Expected preload (confirmed with lead: per-chapter preload; prologue includes RADIO.prologue) */
const expectedPreload = {
  prologue: ['prologue', ...radioKeysByBucket.prologue],
  chapters: {
    1: [cardKeys[1], ...radioKeysByBucket[1], ...nodeKeysByChapter[1], ...archiveKeysByChapter[1]],
    2: [cardKeys[2], ...radioKeysByBucket[2], ...nodeKeysByChapter[2], ...archiveKeysByChapter[2]],
    3: [cardKeys[3], ...radioKeysByBucket[3], ...nodeKeysByChapter[3], ...archiveKeysByChapter[3]],
  },
  endings: Object.fromEntries(ENDINGS.map((e) => [`${e.character}:${e.tier}`, [endingKeys[`${e.character}:${e.tier}`]]])),
  archives: Object.fromEntries(ARCHIVES.map((a) => [a.id, [`archive:${a.id}`]])),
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

/* ============================ 1) files ============================ */
const publicVoiceDir = abs(join(args.publicDir, 'voice'));
let diskEntries = [];
try {
  diskEntries = await readdir(publicVoiceDir, { recursive: true });
} catch (error) {
  addCheck('files', 'public/voice exists', false, error.message);
}
const mp3Entries = diskEntries.filter((entry) => entry.endsWith('.mp3')).map((entry) => `voice/${entry.replace(/\\/g, '/')}`);
const diskMp3 = new Set(mp3Entries);

const fileProblems = [];
const orphanProblems = [];
const audioFacts = [];
let totalBytes = 0;
let totalDurationMs = 0;
const expectedFiles = new Set(expectedClips.map((c) => c.file));
const missingDisk = expectedClips.filter((c) => !diskMp3.has(c.file)).map((c) => c.file);
const extraDisk = mp3Entries.filter((f) => !expectedFiles.has(f));
if (missingDisk.length) fileProblems.push(`missing on disk: ${missingDisk.join(', ')}`);
if (extraDisk.length) orphanProblems.push(`orphan mp3 on disk: ${extraDisk.join(', ')}`);
const staleParts = diskEntries.filter((entry) => entry.endsWith('.part') || entry.endsWith('.tmp'));
if (staleParts.length) orphanProblems.push(`leftover temp files: ${staleParts.join(', ')}`);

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
  if (fileStat.size <= MIN_BYTES) {
    fileProblems.push(`${expected.file}: ${fileStat.size} B <= ${MIN_BYTES} B`);
  }
  let head = null;
  try {
    const fh = await (await import('node:fs/promises')).open(filePath, 'r');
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
  if (bitrate < SANITY.bitrateMin || bitrate > SANITY.bitrateMax) {
    fileProblems.push(`${expected.key}: suspicious bitrate ${bitrate} bps`);
  }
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

checkAll('files', 'all 105 MP3s present, >2 KB, MP3 header, readable duration', fileProblems, `105 files, ${fmtBytes(totalBytes)}`);
checkAll('files', 'no orphan / unexpected MP3s or temp files under public/voice', orphanProblems, 'exactly 105 mp3 + manifest.json');
checkAll(
  'files',
  'all 105 manifest clips have a probed duration > 0',
  audioFacts.length === EXPECTED_TOTAL && audioFacts.every((f) => f.durationMs > 0) ? [] : [`${audioFacts.length}/105 clips probed`],
  `${audioFacts.length}/105 probed`,
);
addCheck('files', 'no zero-byte or tiny clips', audioFacts.every((f) => f.bytes > MIN_BYTES), `min ${Math.min(...audioFacts.map((f) => f.bytes))} B`);
addCheck('files', 'duration tool available (afinfo/ffprobe)', audioFacts.length > 0 && audioFacts.every((f) => ['afinfo', 'ffprobe'].includes(f.durationTool)), [...new Set(audioFacts.map((f) => f.durationTool))].join('+'));

/* ============================ 1b) decode audit (bonus) ============================ */
/* Decode every MP3 to 24 kHz mono PCM and verify it is real, non-silent speech
 * whose decoded length matches the container duration. Covers truncation and
 * silent/placeholder files that size/duration checks alone cannot catch. */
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
  const tmpDir = await mkdtemp(join(tmpdir(), 'voice-decode-'));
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
    `decode all 105 MP3s to 24 kHz mono PCM (${decodeTool})`,
    decodeProblems.filter((p) => p.includes('decode failed') || p.includes('PCM data')),
    `${decodeOk}/105 decoded`,
  );
  checkAll(
    'audio-decode',
    'decoded audio is non-silent speech and decoded length matches the afinfo duration (≤100 ms)',
    decodeProblems.filter((p) => !p.includes('decode failed') && !p.includes('PCM data')),
    `105/105 non-silent (RMS ${audioDecode.rms.min}–${audioDecode.rms.max}, median ${audioDecode.rms.median}; peak ≥ ${audioDecode.peak.min}); duration Δ ≤ ${audioDecode.durationDeltaMsMax} ms`,
  );
} else {
  warnings.push('decode audit skipped: neither afconvert nor ffmpeg is available');
}

/* ============================ 2) content & hashes ============================ */
/* 2a) fnv1aHash itself must stay the standard FNV-1a 32-bit hash (unchanged); the
 *     key-encoding change below only alters the payload that is hashed. */
const hashVectorProblems = [];
for (const [input, expected] of [
  ['', '811c9dc5'],
  ['a', 'e40c292c'],
  ['foobar', 'bf9cf968'],
  ['hello', '4f9f2cab'],
  ['hello world', 'd58b3fa7'],
]) {
  if (fnv1aHash(input) !== expected) hashVectorProblems.push(`fnv1aHash(${JSON.stringify(input)}) = ${fnv1aHash(input)}, expected ${expected}`);
}
if (fnv1aHash('脚印') !== fnv1aLocal('脚印')) hashVectorProblems.push('fnv1aHash non-ASCII differs from local FNV-1a');
if (fnv1aHash('哈蒙德\n测试') !== fnv1aLocal('哈蒙德\n测试')) hashVectorProblems.push('fnv1aHash with newline differs from local FNV-1a');
checkAll(
  'content',
  'fnv1aHash unchanged: standard FNV-1a 32-bit vectors (empty/a/foobar/hello/hello world) + UTF-16 code units',
  hashVectorProblems,
  '""=811c9dc5, a=e40c292c, foobar=bf9cf968, hello=4f9f2cab, hello world=d58b3fa7; non-ASCII matches local FNV-1a',
);

/* 2b) speechVoiceKey must use the length-prefixed payload
 *     `${speaker.length}:${speaker}${text}` (lead/QA fix for the old
 *     `speaker + '\n' + text` ambiguity). */
const speechKeyProblems = [];
for (const [speaker, text, expected] of [
  ['a\nb', 'c', 'speech:cdd3a5e0'],
  ['a', 'b\nc', 'speech:9e7c68a6'],
]) {
  if (speechVoiceKey(speaker, text) !== expected) {
    speechKeyProblems.push(`speechVoiceKey(${JSON.stringify(speaker)}, ${JSON.stringify(text)}) = ${speechVoiceKey(speaker, text)}, expected ${expected}`);
  }
  if (speechVoiceKey(speaker, text) !== speechVoiceKeyLocal(speaker, text)) {
    speechKeyProblems.push(`speechVoiceKey(${JSON.stringify(speaker)}, ${JSON.stringify(text)}) != independent local length-prefixed hash`);
  }
}
if (speechVoiceKey('a\nb', 'c') === speechVoiceKey('a', 'b\nc')) speechKeyProblems.push('speechVoiceKey("a\\nb","c") collides with ("a","b\\nc") — encoding is still ambiguous');
if (speechVoiceKey('a\nb', 'c') === speechVoiceKeyOld('a\nb', 'c')) speechKeyProblems.push('speechVoiceKey still equals the old speaker+"\\n"+text encoding');
for (const [speaker, text] of [
  ['哈蒙德', '测试'],
  ['系统广播', '安保室记录：管理员账号 N·奈德里，二十一时零五分刷卡进入，未签出。'],
  ['艾伦·格兰特', '围栏边有两串小脚印。'],
]) {
  if (speechVoiceKey(speaker, text) !== speechVoiceKeyLocal(speaker, text)) speechKeyProblems.push(`speechVoiceKey mismatch vs local FNV-1a for speaker ${speaker}`);
  if (speechVoiceKey(speaker, text) !== `speech:${fnv1aHash(`${speaker.length}:${speaker}${text}`)}`) speechKeyProblems.push(`speechVoiceKey does not match documented length-prefixed formula for ${speaker}`);
  if (speechVoiceKey(speaker, text) === speechVoiceKeyOld(speaker, text)) speechKeyProblems.push(`speechVoiceKey still equals the old encoding for ${speaker}`);
}
checkAll(
  'content',
  'speechVoiceKey = speech:fnv1aHash(`${speaker.length}:${speaker}${text}`) — length-prefixed, unambiguous; old "\\n" encoding rejected',
  speechKeyProblems,
  '("a\\nb","c")=speech:cdd3a5e0 ≠ ("a","b\\nc")=speech:9e7c68a6; matches independent local FNV-1a',
);

const manifestKeys = Object.keys(VOICE_CLIPS);
checkAll(
  'content',
  'VOICE_CLIPS has exactly 105 keys, in spec/content order',
  deepEqual(manifestKeys, expectedPreload.all) ? [] : [`manifest has ${manifestKeys.length} keys; expected ${expectedPreload.all.length} in content order`],
  '105 keys = 72 radio + 12 node + 1 prologue + 3 card + 8 ending + 9 archive',
);

/* 2c) All 84 speech keys were recomputed with the new encoding; no old-encoding
 *     key may remain resolvable, and the 21 narrative keys are unchanged. */
{
  const problems = [];
  let speechCount = 0;
  let narrativeCount = 0;
  for (const expected of expectedClips) {
    if (expected.key.startsWith('speech:')) {
      speechCount += 1;
      if (speechVoiceKey(expected.speaker, expected.displayText) !== expected.key) {
        problems.push(`${expected.key}: manifest speechVoiceKey disagrees with expected length-prefixed key`);
      }
      const oldKey = speechVoiceKeyOld(expected.speaker, expected.displayText);
      if (oldKey === expected.key) problems.push(`${expected.key}: new encoding equals old encoding`);
      if (oldKey in VOICE_CLIPS) problems.push(`old-encoding key still present in VOICE_CLIPS: ${oldKey}`);
    } else {
      narrativeCount += 1;
      if (!['prologue', 'chapter:1', 'chapter:2', 'chapter:3', 'ending:', 'archive:'].some((prefix) => expected.key === prefix || expected.key.startsWith(prefix))) {
        problems.push(`unexpected narrative key ${expected.key}`);
      }
    }
  }
  if (speechCount !== 84) problems.push(`expected 84 speech clips, got ${speechCount}`);
  if (narrativeCount !== 21) problems.push(`expected 21 narrative clips, got ${narrativeCount}`);
  if (Object.keys(VOICE_CLIPS).some((key) => key.startsWith('speech:') && !(key in Object.fromEntries(expectedClips.map((c) => [c.key, 1]))))) {
    problems.push('VOICE_CLIPS contains an unexpected speech: key');
  }
  checkAll(
    'content',
    '84 speech keys recomputed with the length-prefixed encoding (old keys gone); 21 narrative keys unchanged',
    problems,
    '84/84 speech keys match the new formula; 84 old-encoding keys absent; 21 narrative keys unchanged',
  );
}

const radioProblems = [];
let radioHits = 0;
for (const [radioKey, lines] of radioGroups) {
  lines.forEach((line, idx) => {
    const key = speechVoiceKeyLocal(line.speaker, line.text);
    if (speechVoiceKey(line.speaker, line.text) !== key) {
      radioProblems.push(`RADIO.${radioKey}[${idx}]: manifest speechVoiceKey disagrees with independent length-prefixed key ${key}`);
    }
    const clip = VOICE_CLIPS[key];
    if (!clip) {
      radioProblems.push(`RADIO.${radioKey}[${idx}] (${line.speaker}) did not hit speechVoiceKey ${key}`);
      return;
    }
    radioHits += 1;
    const expected = expectedByKey.get(key);
    if (!deepEqual(clip, { file: expected.file, durationMs: clip.durationMs, group: 'radio', radio: true, speaker: line.speaker, source: `radio:${radioKey}:${idx}` })) {
      radioProblems.push(`RADIO.${radioKey}[${idx}] fields mismatch: ${truncate(clip)}`);
    }
    if (!diskMp3.has(clip.file)) radioProblems.push(`RADIO.${radioKey}[${idx}] file missing: ${clip.file}`);
  });
}
checkAll('content', 'RADIO: all 72 lines across 34 groups hit the length-prefixed speechVoiceKey and exist on disk', radioProblems, `${radioHits}/72 hits, 34 groups, files present`);
addCheck(
  'content',
  'RADIO count = 34 groups / 72 lines / 72 radio clips',
  radioGroups.length === 34 && radioHits === 72 && Object.values(VOICE_CLIPS).filter((c) => c.group === 'radio').length === 72,
  `${radioGroups.length} groups, ${radioHits} hits, ${Object.values(VOICE_CLIPS).filter((c) => c.group === 'radio').length} radio clips`,
);

const nodeProblems = [];
let nodeHits = 0;
for (const char of CHARACTER_IDS) {
  const speaker = CHARACTER_COPY[char].name;
  for (const node of PERSONAL_NODES[char] ?? []) {
    const key = speechVoiceKeyLocal(speaker, node.completeText);
    if (speechVoiceKey(speaker, node.completeText) !== key) {
      nodeProblems.push(`node ${char}:${node.chapter}: manifest speechVoiceKey disagrees with independent length-prefixed key ${key}`);
    }
    const clip = VOICE_CLIPS[key];
    if (!clip) {
      nodeProblems.push(`node ${char}:${node.chapter} did not hit speechVoiceKey ${key}`);
      continue;
    }
    nodeHits += 1;
    const expected = expectedByKey.get(key);
    if (!deepEqual(clip, { file: expected.file, durationMs: clip.durationMs, group: 'node', radio: true, speaker, source: `node:${char}:${node.chapter}` })) {
      nodeProblems.push(`node ${char}:${node.chapter} fields mismatch: ${truncate(clip)}`);
    }
    if (!diskMp3.has(clip.file)) nodeProblems.push(`node ${char}:${node.chapter} file missing: ${clip.file}`);
  }
}
checkAll('content', 'PERSONAL_NODES: all 12 completeText lines hit the length-prefixed speechVoiceKey and exist on disk', nodeProblems, `${nodeHits}/12 hits (4 characters × 3 chapters)`);
addCheck(
  'content',
  'node clips = 12, speaker = CHARACTER_COPY[char].name, radio = true',
  nodeHits === 12 && Object.values(VOICE_CLIPS).filter((c) => c.group === 'node').length === 12 && Object.values(VOICE_CLIPS).filter((c) => c.group === 'node').every((c) => c.radio === true),
  '12 node clips, radio=true',
);

const narrativeProblems = [];
const narrativeSpecs = [
  { key: 'prologue', label: 'prologue', count: 1 },
  { key: 'chapter:1', label: 'chapter:1', count: 1 },
  { key: 'chapter:2', label: 'chapter:2', count: 1 },
  { key: 'chapter:3', label: 'chapter:3', count: 1 },
  ...ENDINGS.map((e) => ({ key: `ending:${e.character}:${e.tier}`, label: `ending:${e.character}:${e.tier}`, count: 1 })),
  ...ARCHIVES.map((a) => ({ key: `archive:${a.id}`, label: `archive:${a.id}`, count: 1 })),
];
let narrativeHits = 0;
for (const item of narrativeSpecs) {
  const clip = VOICE_CLIPS[item.key];
  if (!clip) {
    narrativeProblems.push(`${item.key} missing from VOICE_CLIPS`);
    continue;
  }
  narrativeHits += 1;
  const expected = expectedByKey.get(item.key);
  if (!expected) {
    narrativeProblems.push(`${item.key} not in expected model`);
    continue;
  }
  if (!deepEqual(clip, { file: expected.file, durationMs: clip.durationMs, group: expected.group, radio: false, speaker: expected.speaker, source: expected.source })) {
    narrativeProblems.push(`${item.key} fields mismatch: ${truncate(clip)}`);
  }
  if (!diskMp3.has(clip.file)) narrativeProblems.push(`${item.key} file missing: ${clip.file}`);
  if (expected.group === 'ending' && expected.role !== 'narrator' && clip.speaker !== CHARACTER_COPY[expected.role].name) {
    narrativeProblems.push(`${item.key} speaker ${clip.speaker} is not ${CHARACTER_COPY[expected.role].name}`);
  }
}
checkAll('content', 'prologue + chapter:1..3 + 8 endings + 9 archives all present with correct fields and files', narrativeProblems, `${narrativeHits}/21 narrative clips hit`);
addCheck(
  'content',
  'narrative keys = 1 prologue + 3 cards + 8 endings + 9 archives; all radio=false',
  narrativeHits === 21 &&
    Object.values(VOICE_CLIPS).filter((c) => ['prologue', 'card', 'ending', 'archive'].includes(c.group)).length === 21 &&
    Object.values(VOICE_CLIPS).filter((c) => ['prologue', 'card', 'ending', 'archive'].includes(c.group)).every((c) => c.radio === false),
  '21 narrative clips, radio=false',
);
addCheck(
  'content',
  'every clip file referenced by VOICE_CLIPS exists on disk and vice versa (no missing / no orphans)',
  missingDisk.length === 0 && extraDisk.length === 0 && Object.values(VOICE_CLIPS).every((c) => diskMp3.has(c.file)),
  '105/105 files matched',
);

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
  if (specClip.file !== clip.file || specClip.group !== clip.group || specClip.radio !== clip.radio || specClip.speaker !== clip.speaker || specClip.source !== clip.source) {
    normProblems.push(`${expected.key}: spec/manifest fields disagree`);
  }
  const hitKeys = Object.keys(expected.hits);
  if (hitKeys.length) {
    hitClips.push({ key: expected.key, hits: expected.hits, speaker: expected.speaker });
    for (const [rule, count] of Object.entries(expected.hits)) hitTotals[rule] = (hitTotals[rule] ?? 0) + count;
  }
  // No forbidden token may survive normalization.
  if (/N·|J\.H\.|R\./.test(expected.ttsText)) normProblems.push(`${expected.key}: forbidden token left in ttsText`);
  // Subtitles (display text) keep the original tokens.
  if (specClip.displayText !== expected.displayText) normProblems.push(`${expected.key}: display text was modified`);
  // Digits, quotes and other `·` separators are preserved.
  const digits = (s) => (s.match(/\d+/g) ?? []).join(',');
  const quotes = (s) => (s.match(/[“”‘’"]/g) ?? []).length;
  const expectedDots = expected.displayText.split('·').length - 1 - (expected.displayText.split('N·奈德里').length - 1);
  const actualDots = expected.ttsText.split('·').length - 1;
  if (digits(expected.displayText) !== digits(expected.ttsText)) preservedProblems.push(`${expected.key}: digits changed`);
  if (quotes(expected.displayText) !== quotes(expected.ttsText)) preservedProblems.push(`${expected.key}: quote marks changed`);
  if (expectedDots !== actualDots) preservedProblems.push(`${expected.key}: '·' separators changed (${actualDots} != ${expectedDots})`);
  if (specClip.ttsText.length === 0) normProblems.push(`${expected.key}: empty ttsText`);
}
checkAll('normalize', 'TTS text = display text + N·奈德里→奈德里 / J.H.→J H / R.→R for all 105 clips', normProblems, '105/105 normalized exactly; no forbidden tokens remain');
{
  const problems = [];
  const expectedHitMap = Object.fromEntries(EXPECTED_HITS.map((h) => [h.rule, h.count]));
  if (!deepEqual(hitTotals, expectedHitMap)) problems.push(`hit totals ${JSON.stringify(hitTotals)} != ${JSON.stringify(expectedHitMap)}`);
  if (hitClips.length !== 5) problems.push(`expected 5 clips with replacements, got ${hitClips.length}`);
  // Specific expected clip hits.
  const byKey = Object.fromEntries(hitClips.map((h) => [h.key, h.hits]));
  const radioSecKey = speechVoiceKeyLocal('系统广播', '安保室记录：管理员账号 N·奈德里，二十一时零五分刷卡进入，未签出。');
  if (!byKey[radioSecKey] || byKey[radioSecKey]['N·奈德里→奈德里'] !== 1) problems.push('ch2_security:0 radio line not normalized as expected');
  for (const [key, rule, count] of [
    ['archive:ch2-1', 'J.H.→J H', 1],
    ['archive:ch2-3', 'N·奈德里→奈德里', 1],
    ['archive:ch3-1', 'R.→R', 1],
    ['archive:ch3-2', 'J.H.→J H', 1],
  ]) {
    if (!byKey[key] || byKey[key][rule] !== count) problems.push(`${key} expected ${rule} ×${count}, got ${JSON.stringify(byKey[key] ?? null)}`);
  }
  checkAll('normalize', 'normalization occurrences: N·奈德里 ×2, J.H. ×2, R. ×1 (5 clips)', problems, 'ch2_security:0 → 奈德里; ch2-1/ch3-2 → J H; ch2-3 → 奈德里; ch3-1 → R 穆尔多');
}
{
  const problems = [];
  const sample = {
    ch2_security: '安保室记录：管理员账号 N·奈德里，二十一时零五分刷卡进入，未签出。',
    ch2_1: '落款 J.H.',
    ch3_1: '编写：R. 穆尔多',
  };
  const secSpec = specByKey.get(speechVoiceKeyLocal('系统广播', sample.ch2_security));
  if (!secSpec || !secSpec.displayText.includes('N·奈德里') || secSpec.ttsText.includes('N·') || !secSpec.ttsText.includes('奈德里')) problems.push('ch2_security:0 subtitle/TTS mismatch');
  const a21 = specByKey.get('archive:ch2-1');
  if (!a21 || !a21.displayText.includes('J.H.') || a21.ttsText.includes('J.H.') || !a21.ttsText.includes('J H')) problems.push('archive:ch2-1 subtitle/TTS mismatch');
  const a31 = specByKey.get('archive:ch3-1');
  if (!a31 || !a31.displayText.includes('R. 穆尔多') || a31.ttsText.includes('R.') || !a31.ttsText.includes('R 穆尔多')) problems.push('archive:ch3-1 subtitle/TTS mismatch');
  checkAll('normalize', 'display/subtitle text keeps original tokens; only TTS text is normalized', problems, 'subtitles keep N·奈德里 / J.H. / R.; TTS receives 奈德里 / J H / R');
}
checkAll('normalize', 'digits, quotes and non-name "·" separators preserved in TTS text', preservedProblems, 'all 105 clips keep digits, quotes and title/source "·" separators');

/* Concat-rule checks (independent of ensureSentenceEnd equivalence). */
{
  const problems = [];
  if (prologueDisplayText !== `${PROLOGUE_COPY.title}。${PROLOGUE_COPY.body.join('')}`) problems.push('prologue concat');
  if (PROLOGUE_COPY.body.length !== 4) problems.push(`prologue body paragraphs = ${PROLOGUE_COPY.body.length}, expected 4`);
  for (const id of [1, 2, 3]) {
    const meta = CHAPTER_COPY[id];
    const expected = `${CHAPTER_CN[id]}。${meta.title}。${meta.tagline}`;
    const specClip = specByKey.get(`chapter:${id}`);
    if (!specClip || specClip.displayText !== expected) problems.push(`card ${id} concat`);
  }
  for (const ending of ENDINGS) {
    const key = `ending:${ending.character}:${ending.tier}`;
    const specClip = specByKey.get(key);
    const quote = ensureSentenceEnd(ending.quote ?? '');
    if (!/[。！？…][”’"']?$/.test(quote)) problems.push(`${key}: quote does not end with sentence punctuation`);
    const expected = `${ending.title}。${quote}${ending.body.join('')}`;
    if (!specClip || specClip.displayText !== expected) problems.push(`${key} concat`);
  }
  for (const archive of ARCHIVES) {
    const key = `archive:${archive.id}`;
    const specClip = specByKey.get(key);
    const expected = `${archive.title}。${archive.source}。${archive.body}`;
    if (!specClip || specClip.displayText !== expected) problems.push(`${key} concat`);
  }
  checkAll('concat', 'prologue / cards / endings / archives follow the frozen concatenation rules', problems, '序章=标题+4段；章节卡=第一章。标题。tagline；结局=标题。引语+正文（不读副题/统计）；档案=标题。来源。正文');
}
addCheck(
  'concat',
  'endings omit subtitle and stats; all 8 quotes end with sentence punctuation (no run-on)',
  ENDINGS.every((e) => {
    const specClip = specByKey.get(`ending:${e.character}:${e.tier}`);
    return specClip && !specClip.ttsText.includes(e.subtitle) && /[。！？…][”’"']?$/.test(ensureSentenceEnd(e.quote ?? ''));
  }),
  '8/8 endings: subtitle not read; quote sentence-end intact',
);

/* ============================ 4) preload ============================ */
{
  const problems = [];
  const preload = VOICE_PRELOAD;
  const expected = {
    prologue: expectedPreload.prologue,
    chapters: { '1': expectedPreload.chapters[1], '2': expectedPreload.chapters[2], '3': expectedPreload.chapters[3] },
    endings: expectedPreload.endings,
    archives: expectedPreload.archives,
    all: expectedPreload.all,
  };
  if (!deepEqual(preload.prologue, expected.prologue)) problems.push(`prologue expected ${expected.prologue.length} keys (prologue + RADIO.prologue), got ${preload.prologue?.length}`);
  for (const id of ['1', '2', '3']) {
    if (!deepEqual(preload.chapters?.[id], expected.chapters[id])) {
      problems.push(`chapters['${id}'] expected ${expected.chapters[id].length} keys, got ${preload.chapters?.[id]?.length}; first diff at ${firstArrayDiff(expected.chapters[id], preload.chapters?.[id] ?? [])}`);
    }
  }
  if (!deepEqual(preload.endings, expected.endings)) problems.push('endings map mismatch');
  if (!deepEqual(preload.archives, expected.archives)) problems.push('archives map mismatch');
  if (!deepEqual(preload.all, expected.all)) problems.push(`all expected ${expected.all.length} keys, got ${preload.all?.length}`);
  checkAll('preload', 'VOICE_PRELOAD matches the expected per-chapter structure (contents + order)', problems, 'prologue=4；ch1=37；ch2=30；ch3=26；endings=8；archives=9；all=105');
}
{
  const problems = [];
  const lists = [
    ['prologue', VOICE_PRELOAD.prologue],
    ['chapters.1', VOICE_PRELOAD.chapters?.['1']],
    ['chapters.2', VOICE_PRELOAD.chapters?.['2']],
    ['chapters.3', VOICE_PRELOAD.chapters?.['3']],
    ['all', VOICE_PRELOAD.all],
    ...Object.entries(VOICE_PRELOAD.endings ?? {}).map(([k, v]) => [`endings.${k}`, v]),
    ...Object.entries(VOICE_PRELOAD.archives ?? {}).map(([k, v]) => [`archives.${k}`, v]),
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
  ];
  const expectedAll = new Set(expectedPreload.all);
  if (partition.length !== EXPECTED_TOTAL) problems.push(`partition has ${partition.length} keys, expected ${EXPECTED_TOTAL}`);
  if (new Set(partition).size !== EXPECTED_TOTAL) problems.push('partition contains duplicates');
  for (const key of expectedAll) if (!partition.includes(key)) problems.push(`key not covered by prologue/chapters/endings: ${key}`);
  for (const key of partition) if (!expectedAll.has(key)) problems.push(`unknown key in partition: ${key}`);
  const archiveKeys = Object.values(VOICE_PRELOAD.archives).flat();
  for (const key of archiveKeys) {
    const clip = VOICE_CLIPS[key];
    if (!clip) continue;
    const chapter = clip.source.match(/^archive:ch([123])-/)?.[1];
    if (!chapter || !VOICE_PRELOAD.chapters[chapter].includes(key)) problems.push(`archive ${key} not preloaded in its chapter ${chapter}`);
  }
  if (new Set(VOICE_PRELOAD.all).size !== EXPECTED_TOTAL) problems.push('all has duplicates');
  checkAll('preload', 'prologue + chapters[1..3] + endings partition all 105 keys with no overlap/omission; archives are chapter subsets', problems, '105/105 covered exactly once; 9 archives present in their chapters + archives map');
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
    for (const field of ['voice', 'rate', 'pitch']) {
      if (entry[field] !== EXPECTED_CAST[role][field]) problems.push(`${role}.${field} = ${entry[field]} != ${EXPECTED_CAST[role][field]}`);
    }
    if (typeof entry.note !== 'string' || entry.note.length === 0) problems.push(`${role}.note empty`);
  }
  const voices = expectedRoles.map((role) => VOICE_CAST?.[role]?.voice);
  if (new Set(voices).size !== expectedRoles.length) problems.push('cast voices are not all distinct');
  checkAll('cast', 'VOICE_CAST: 8 frozen voices / rates / pitches, distinct voices, notes present', problems, 'narrator/hammond/grant/sattler/malcolm/muldoon/radio/system match task-7');
}
{
  const problems = [];
  const speakerToRole = {};
  for (const [speaker, role] of Object.entries(RADIO_SPEAKERS)) speakerToRole[speaker] = role;
  for (const char of CHARACTER_IDS) speakerToRole[CHARACTER_COPY[char].name] = char;
  speakerToRole['旁白'] = 'narrator';
  const usedRoles = new Set();
  for (const expected of expectedClips) {
    const clip = VOICE_CLIPS[expected.key];
    const specClip = specByKey.get(expected.key);
    const role = speakerToRole[clip?.speaker];
    if (!role) {
      problems.push(`${expected.key}: speaker "${clip?.speaker}" has no cast mapping`);
      continue;
    }
    usedRoles.add(role);
    if (role !== expected.role) problems.push(`${expected.key}: speaker ${clip.speaker} mapped to ${role}, expected ${expected.role}`);
    if (specClip) {
      for (const field of ['voice', 'rate', 'pitch']) {
        if (specClip[field] !== EXPECTED_CAST[role][field]) problems.push(`${expected.key}: ${field} ${specClip[field]} != ${EXPECTED_CAST[role][field]} (${role})`);
      }
    }
    if (expected.kind === 'ending' && clip?.speaker !== CHARACTER_COPY[expected.role].name) problems.push(`${expected.key}: ending speaker ${clip?.speaker} != ${CHARACTER_COPY[expected.role].name}`);
  }
  for (const role of Object.keys(EXPECTED_CAST)) {
    if (!usedRoles.has(role)) problems.push(`cast role ${role} is never used`);
  }
  checkAll('cast', 'every clip is mapped to the right cast role/voice/rate/pitch (endings & nodes use the character voice)', problems, '8/8 roles used; 105/105 clips match their cast voice');
}
{
  const problems = [];
  if (!synth || !Array.isArray(synth.clips)) {
    problems.push('synth report missing or malformed');
  } else {
    if (synthByKey.size !== EXPECTED_TOTAL) problems.push(`synth report has ${synthByKey.size} clips, expected ${EXPECTED_TOTAL}`);
    if (synth.concurrency > 4) problems.push(`concurrency ${synth.concurrency} > 4`);
    for (const expected of expectedClips) {
      const rec = synthByKey.get(expected.key);
      if (!rec) {
        problems.push(`${expected.key}: missing from synth report`);
        continue;
      }
      if (rec.file !== expected.file) problems.push(`${expected.key}: synth file ${rec.file} != ${expected.file}`);
      if (!['synthesized', 'skipped'].includes(rec.status)) problems.push(`${expected.key}: synth status ${rec.status}`);
      for (const field of ['voice', 'rate', 'pitch']) {
        if (rec[field] !== EXPECTED_CAST[expected.role][field]) problems.push(`${expected.key}: synth ${field} ${rec[field]} != ${EXPECTED_CAST[expected.role][field]}`);
      }
      if (rec.ttsChars !== expected.ttsText.length) problems.push(`${expected.key}: synth ttsChars ${rec.ttsChars} != ${expected.ttsText.length}`);
      const fact = audioFacts.find((f) => f.key === expected.key);
      if (fact && rec.bytes !== fact.bytes) problems.push(`${expected.key}: synth bytes ${rec.bytes} != disk ${fact.bytes}`);
      if (!(rec.totalAttempts >= 1)) problems.push(`${expected.key}: totalAttempts ${rec.totalAttempts}`);
    }
    if (synth.summary?.failed !== 0 || (synth.failures ?? []).length !== 0) problems.push(`synth failures: ${synth.summary?.failed} / ${(synth.failures ?? []).length}`);
    if (synth.summary?.total !== EXPECTED_TOTAL) problems.push(`synth summary total ${synth.summary?.total}`);
    if (synth.summary?.synthesized + synth.summary?.skipped !== EXPECTED_TOTAL) problems.push('synth synthesized+skipped != 105');
    if (synth.summary?.clipsFailedThisRun !== 0) problems.push(`clipsFailedThisRun ${synth.summary?.clipsFailedThisRun}`);
    // Retry bookkeeping consistency.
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
    }
  }
  checkAll('cast', 'synth report: 105/105 clips synthesized with the right voice, 0 failures, retry history consistent, concurrency ≤ 4', problems, `${synth.summary?.synthesized ?? '?'} synthesized + ${synth.summary?.skipped ?? '?'} skipped; cumulative attempts ${synth.summary?.cumulativeAttempts}, retries ${synth.summary?.cumulativeRetries} across ${synth.summary?.clipsRetried ?? 0} clip(s)`);
}

/* ============================ 6) stats & JSON sync ============================ */
const sumDuration = audioFacts.reduce((n, f) => n + f.durationMs, 0);
const sumBytes = audioFacts.reduce((n, f) => n + f.bytes, 0);
{
  const problems = [];
  if (VOICE_STATS.clips !== EXPECTED_TOTAL) problems.push(`stats.clips ${VOICE_STATS.clips}`);
  if (VOICE_STATS.totalDurationMs !== sumDuration) problems.push(`stats.totalDurationMs ${VOICE_STATS.totalDurationMs} != ${sumDuration}`);
  if (VOICE_STATS.totalBytes !== sumBytes) problems.push(`stats.totalBytes ${VOICE_STATS.totalBytes} != ${sumBytes}`);
  if (Number.isNaN(Date.parse(VOICE_STATS.generatedAt)) || typeof VOICE_STATS.generatedAt !== 'string' || !VOICE_STATS.generatedAt) problems.push(`stats.generatedAt invalid: ${VOICE_STATS.generatedAt}`);
  checkAll('stats', 'VOICE_STATS totals match the probed files (clips=105, totalDurationMs, totalBytes, ISO generatedAt)', problems, `${VOICE_STATS.clips} clips · ${VOICE_STATS.totalBytes} B · ${VOICE_STATS.totalDurationMs} ms · ${VOICE_STATS.generatedAt}`);
}
{
  const problems = [];
  const expected = { clips: VOICE_CLIPS, cast: VOICE_CAST, preload: VOICE_PRELOAD, stats: VOICE_STATS };
  for (const [key, value] of Object.entries(expected)) {
    if (!deepEqual(manifestJson[key], value)) problems.push(`manifest.json.${key} differs from TS export`);
  }
  if (manifestJson.generatedAt !== VOICE_STATS.generatedAt) problems.push(`manifest.json.generatedAt ${manifestJson.generatedAt} != stats.generatedAt ${VOICE_STATS.generatedAt}`);
  if (manifestJson.version !== 1) problems.push(`manifest.json.version ${manifestJson.version}`);
  if (Object.keys(manifestJson.clips ?? {}).length !== EXPECTED_TOTAL) problems.push('manifest.json clips count');
  checkAll('stats', 'public/voice/manifest.json mirrors VOICE_CLIPS / VOICE_CAST / VOICE_PRELOAD / VOICE_STATS exactly', problems, `clips=${Object.keys(manifestJson.clips ?? {}).length}, cast=${Object.keys(manifestJson.cast ?? {}).length}, generatedAt=${manifestJson.generatedAt}`);
}
{
  const problems = [];
  let total = 0;
  let okCount = 0;
  for (const key of expectedPreload.all) {
    total += 1;
    const clip = getVoiceClip(key);
    if (clip && clip === VOICE_CLIPS[key]) okCount += 1;
    else problems.push(`getVoiceClip(${key}) failed`);
  }
  if (getVoiceClip('does:not:exist') !== undefined) problems.push('getVoiceClip(unknown) should be undefined');
  checkAll('stats', 'getVoiceClip(key) returns every one of the 105 clips and undefined for unknown keys', problems, `${okCount}/${total} keys resolved`);
}

/* ============================ 7) links / external ============================ */
{
  const problems = [];
  for (const [key, clip] of Object.entries(VOICE_CLIPS)) {
    if (typeof clip.file !== 'string' || !clip.file.startsWith('voice/')) problems.push(`${key}: file ${clip.file} is not under voice/`);
    if (!FILE_RE.test(clip.file)) problems.push(`${key}: unexpected file naming ${clip.file}`);
    if (/^[a-z]+:\/\//i.test(clip.file) || clip.file.includes('..') || clip.file.includes('\\') || clip.file.startsWith('/')) problems.push(`${key}: unsafe/external path ${clip.file}`);
  }
  if (/https?:\/\//i.test(manifestJsonText)) problems.push('manifest.json contains an http(s) URL');
  if (manifestJsonText.includes('//')) problems.push('manifest.json contains "//"');
  if (/https?:\/\//i.test(tsText)) problems.push('voice-manifest.ts contains an http(s) URL');
  checkAll('links', 'all 105 clip files are local `voice/...mp3` (naming rules); no external URLs in manifest TS/JSON', problems, '105/105 local voice/ paths; 0 external links');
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
    radioGroups: radioGroups.length,
    radio: expectedClips.filter((c) => c.group === 'radio').length,
    node: expectedClips.filter((c) => c.group === 'node').length,
    prologue: expectedClips.filter((c) => c.group === 'prologue').length,
    card: expectedClips.filter((c) => c.group === 'card').length,
    ending: expectedClips.filter((c) => c.group === 'ending').length,
    archive: expectedClips.filter((c) => c.group === 'archive').length,
    ttsChars: expectedClips.reduce((n, c) => n + c.ttsText.length, 0),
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
  audioDecode, // null when no decoder (afconvert/ffmpeg) is available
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
    endings: Object.keys(VOICE_PRELOAD.endings).length,
    archives: Object.keys(VOICE_PRELOAD.archives).length,
    all: VOICE_PRELOAD.all.length,
  },
  cast: {
    roles: Object.keys(VOICE_CAST).length,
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

console.log(`voice validation: ${passed}/${checks.length} checks passed${failed.length ? ` — ${failed.length} FAILED` : ''}`);
for (const [section, stats] of Object.entries(sectionMap)) {
  console.log(`  ${section.padEnd(10)} ${stats.passed}/${stats.total}${stats.failed ? `  (${stats.failed} failed)` : ''}`);
}
if (failed.length) {
  console.log('FAILURES:');
  for (const check of failed) console.log(`  [${check.section}] ${check.id}: ${check.detail}`);
}
console.log(`clips: ${audioFacts.length}, bytes: ${sumBytes} (${fmtBytes(sumBytes)}), duration: ${sumDuration} ms (${fmtDuration(sumDuration)})`);
console.log(`largest: ${summary.largest.bytes.key} ${summary.largest.bytes.bytes} B / ${summary.largest.durationMs.key} ${summary.largest.durationMs.durationMs} ms`);
console.log(`smallest: ${summary.smallest.bytes.key} ${summary.smallest.bytes.bytes} B / ${summary.smallest.durationMs.key} ${summary.smallest.durationMs.durationMs} ms`);
console.log(`retries: ${summary.synth.summary?.cumulativeRetries ?? '?'} across ${summary.synth.summary?.clipsRetried ?? '?'} clip(s); failures ${summary.synth.summary?.failed ?? '?'}`);
console.log(`report -> ${outPath}`);
process.exit(failed.length === 0 ? 0 : 1);
