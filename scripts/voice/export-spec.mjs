#!/usr/bin/env node
/**
 * export-spec.mjs — build the 105-clip voice-over spec from the narrative content.
 *
 * Usage (from the repo root):
 *   ./scripts/pnpm exec node --experimental-strip-types scripts/voice/export-spec.mjs
 *   # optional: --out <path>  (default: artifacts/voice/spec.json)
 *
 * Reads : src/content/{title,characters,chapters,archives,nodes,endings,radio}.ts
 * Writes: artifacts/voice/spec.json
 *
 * The spec is the single input of synthesize.py and build-manifest.mjs. For
 * every clip it records:
 *   - the manifest key (speech:<fnv1a(speaker.length + ":" + speaker + displayText)>
 *     for radio and node lines — length-prefixed so the encoding is unambiguous;
 *     explicit `prologue`, `chapter:1..3`, `ending:<char>:<tier>`,
 *     `archive:<id>` for narration),
 *   - the output file (relative to public/, `voice/...mp3`),
 *   - the cast role + Edge TTS voice/rate/pitch,
 *   - the original display text (used for the hash; subtitles stay unchanged),
 *   - the normalized TTS text actually sent to Edge TTS.
 *
 * Casting, naming, concatenation and normalization rules are the frozen ones
 * from task-7 (all candidates A) and were confirmed with the lead:
 *   - prologue   : `${title}。${body.join('')}`
 *   - chapter    : `第一章。${title}。${tagline}`  (第一章/第二章/第三章, matching UI)
 *   - ending     : `${title}。${quote ?? ''}${body.join('')}` (quote sentence-end ensured)
 *   - archive    : `${title}。${source}。${body}`
 *   - narration  : speaker = 旁白; endings/nodes = CHARACTER_COPY[char].name;
 *                  radio = the original line speaker (short names, e.g. 哈蒙德).
 *   - TTS-only normalization: N·奈德里→奈德里, J.H.→J H, R.→R.
 *   - speech hash uses the ORIGINAL display speaker + display text, never the
 *     normalized text. Encoding (changed 2026-12-19 at the lead's request to
 *     remove a separator ambiguity): `speechVoiceKey(speaker, text) =
 *     'speech:' + fnv1aHash(`${speaker.length}:${speaker}${text}`)`. fnv1aHash
 *     itself is unchanged (UTF-16 code units, FNV-1a 32-bit, 8-char hex).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');

const titleCopy = await import('../../src/content/title.ts');
const characters = await import('../../src/content/characters.ts');
const chapters = await import('../../src/content/chapters.ts');
const archivesMod = await import('../../src/content/archives.ts');
const nodesMod = await import('../../src/content/nodes.ts');
const endingsMod = await import('../../src/content/endings.ts');
const radioMod = await import('../../src/content/radio.ts');

const { PROLOGUE_COPY } = titleCopy;
const { CHARACTER_COPY } = characters;
const { CHAPTER_COPY } = chapters;
const { ARCHIVES } = archivesMod;
const { PERSONAL_NODES } = nodesMod;
const { ENDINGS } = endingsMod;
const { RADIO } = radioMod;

/* ------------------------------ CLI ------------------------------ */
function parseArgs(argv) {
  const out = { out: 'artifacts/voice/spec.json' };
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
const CHARACTER_IDS = ['grant', 'sattler', 'malcolm', 'muldoon'];
const CHAPTER_IDS = [1, 2, 3];
const CHAPTER_CN = { 1: '第一章', 2: '第二章', 3: '第三章' };

/**
 * Frozen cast (task-7, all candidates A). The keys are the role ids used by
 * VOICE_CAST; `speaker` is the display name used in VOICE_CLIPS.speaker for
 * narrative/node/ending clips, `radioSpeaker` is the short name used by RADIO.
 */
const CAST = {
  narrator: {
    voice: 'zh-CN-XiaoxiaoNeural',
    rate: '-7%',
    pitch: '-2Hz',
    speaker: '旁白',
    note: '旁白 · 温暖叙事女声：序章、章节卡、档案',
  },
  hammond: {
    voice: 'zh-CN-YunyangNeural',
    rate: '-8%',
    pitch: '-6Hz',
    speaker: '哈蒙德',
    radioSpeaker: '哈蒙德',
    note: '哈蒙德 · 沉稳男声：码头安全屋无线电',
  },
  grant: {
    voice: 'zh-CN-YunxiNeural',
    rate: '-4%',
    pitch: '-3Hz',
    speaker: '艾伦·格兰特',
    radioSpeaker: '格兰特',
    note: '格兰特 · 克制男声：无线电对白、节点反馈、结局',
  },
  sattler: {
    voice: 'zh-CN-XiaoyiNeural',
    rate: '-5%',
    pitch: '-1Hz',
    speaker: '艾莉·萨特勒',
    radioSpeaker: '萨特勒',
    note: '萨特勒 · 坚定女声：无线电对白、节点反馈、结局',
  },
  malcolm: {
    voice: 'zh-CN-YunjianNeural',
    rate: '+2%',
    pitch: '+0Hz',
    speaker: '伊恩·马尔科姆',
    radioSpeaker: '马尔科姆',
    note: '马尔科姆 · 张扬男声：无线电对白、节点反馈、结局',
  },
  muldoon: {
    voice: 'zh-TW-YunJheNeural',
    rate: '-10%',
    pitch: '-8Hz',
    speaker: '罗伯特·穆尔多',
    radioSpeaker: '穆尔多',
    note: '穆尔多 · 低沉男声（台湾普通话）：无线电对白、节点反馈、结局',
  },
  radio: {
    voice: 'zh-TW-HsiaoChenNeural',
    rate: '+3%',
    pitch: '+0Hz',
    speaker: '电台',
    radioSpeaker: '电台',
    note: '电台 · 播音女声（台湾普通话）：气象与码头播报',
  },
  system: {
    voice: 'zh-CN-YunxiaNeural',
    rate: '-2%',
    pitch: '-4Hz',
    speaker: '系统广播',
    radioSpeaker: '系统广播',
    note: '系统广播 · 年轻男声：安保与门禁广播',
  },
};

/** RADIO speaker display name -> cast role id. */
const RADIO_SPEAKER_TO_ROLE = Object.fromEntries(
  Object.entries(CAST)
    .filter(([, def]) => def.radioSpeaker)
    .map(([role, def]) => [def.radioSpeaker, role]),
);

const EXPECTED = {
  radioGroups: 34,
  radio: 72,
  node: 12,
  prologue: 1,
  card: 3,
  ending: 8,
  archive: 9,
  total: 105,
};

/* --------------------------- hash + rules --------------------------- */
/** Stable FNV-1a 32-bit hash (UTF-16 code units, hex, 8 chars) — identical to src/audio/voice-manifest.ts. */
function fnv1aHash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
/**
 * Unambiguous speech key: the speaker length is prefixed so that
 * ('a\nb', 'c') and ('a', 'b\nc') can never hash the same payload.
 * `text` is the ORIGINAL display text (never the normalized TTS text).
 */
function speechVoiceKey(speaker, text) {
  return `speech:${fnv1aHash(`${speaker.length}:${speaker}${text}`)}`;
}

/** TTS-only normalization (subtitles keep the original display text). */
const NORMALIZATION_RULES = [
  { from: 'N·奈德里', to: '奈德里' },
  { from: 'J.H.', to: 'J H' },
  { from: 'R.', to: 'R' },
];
/** Tokens that must not survive normalization. */
const FORBIDDEN_AFTER_NORMALIZATION = [
  { label: 'N·奈德里', re: /N·/ },
  { label: 'J.H.', re: /J\.H\./ },
  { label: 'R.', re: /R\./ },
];

/**
 * Normalize the reading text for Edge TTS and report every replacement.
 * Applied in rule order: N·奈德里 -> 奈德里, J.H. -> J H, R. -> R.
 */
function normalizeForTts(text) {
  let out = text;
  const hits = [];
  for (const rule of NORMALIZATION_RULES) {
    const count = out.split(rule.from).length - 1;
    if (count > 0) {
      out = out.split(rule.from).join(rule.to);
      hits.push({ rule: `${rule.from}→${rule.to}`, count });
    }
  }
  for (const { label, re } of FORBIDDEN_AFTER_NORMALIZATION) {
    if (re.test(out)) {
      throw new Error(`Normalization left "${label}" in TTS text: ${JSON.stringify(text)}`);
    }
  }
  return { text: out, hits };
}

/** Make sure a quote ends with sentence punctuation before body text is appended. */
function ensureSentenceEnd(text) {
  if (!text) return '';
  if (/[。！？…][”’"']?$/.test(text)) return text;
  if (/[”’"']$/.test(text)) return `${text.slice(0, -1)}。${text.slice(-1)}`;
  return `${text}。`;
}

/* --------------------------- clip builder --------------------------- */
const clips = [];
const clipByKey = new Map();
const sharedSpeechKeys = [];
const normalizationHits = [];

function addClip(clip) {
  if (clipByKey.has(clip.key)) {
    const first = clipByKey.get(clip.key);
    sharedSpeechKeys.push({ key: clip.key, firstFile: first.file, duplicateFile: clip.file });
    return first;
  }
  if (!clip.file.startsWith('voice/') || clip.file.includes('..') || /^[a-z]+:\/\//i.test(clip.file)) {
    throw new Error(`Invalid clip file path: ${clip.file}`);
  }
  clipByKey.set(clip.key, clip);
  clips.push(clip);
  return clip;
}

function makeClip({ key, file, group, radio, speaker, source, role, displayText, concat = 'verbatim' }) {
  const { text: ttsText, hits } = normalizeForTts(displayText);
  if (hits.length > 0) normalizationHits.push({ key, speaker, hits });
  const cast = CAST[role];
  if (!cast) throw new Error(`Unknown cast role "${role}" for ${key}`);
  return addClip({
    key,
    file,
    group,
    radio,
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
  });
}

/* ------------------------------ 1) RADIO ------------------------------ */
const radioGroups = Object.entries(RADIO);
const radioLineKeys = {}; // radio group -> [speech key per line]
for (const [radioKey, lines] of radioGroups) {
  if (!Array.isArray(lines) || lines.length === 0) throw new Error(`RADIO.${radioKey} is empty`);
  radioLineKeys[radioKey] = [];
  lines.forEach((line, idx) => {
    const role = RADIO_SPEAKER_TO_ROLE[line.speaker];
    if (!role) throw new Error(`RADIO.${radioKey}[${idx}] has unknown speaker "${line.speaker}"`);
    const key = speechVoiceKey(line.speaker, line.text);
    radioLineKeys[radioKey].push(key);
    makeClip({
      key,
      file: `voice/radio/${radioKey}-${idx}.mp3`,
      group: 'radio',
      radio: true,
      speaker: line.speaker,
      source: `radio:${radioKey}:${idx}`,
      role,
      displayText: line.text,
    });
  });
}

/** Assign every RADIO group to a preload bucket; fail loudly on unknown keys. */
const radioKeysByChapter = { 1: [], 2: [], 3: [] };
let prologueRadioKeys = [];
for (const [radioKey, keys] of Object.entries(radioLineKeys)) {
  const chapterMatch = radioKey.match(/^ch([123])_/);
  if (radioKey === 'prologue') prologueRadioKeys = keys;
  else if (chapterMatch) radioKeysByChapter[Number(chapterMatch[1])].push(...keys);
  else if (/^char_intro_/.test(radioKey)) radioKeysByChapter[1].push(...keys); // ch1 含 char_intro_*
  else throw new Error(`RADIO group "${radioKey}" cannot be mapped to a chapter preload bucket`);
}

/* ------------------------------ 2) NODES ------------------------------ */
const nodeKeysByChapter = { 1: [], 2: [], 3: [] };
const nodeKeyByRef = {};
for (const char of Object.keys(PERSONAL_NODES)) {
  if (!CHARACTER_IDS.includes(char)) throw new Error(`Unexpected PERSONAL_NODES character: ${char}`);
  const speaker = CHARACTER_COPY[char]?.name;
  if (!speaker) throw new Error(`CHARACTER_COPY.${char}.name missing`);
  const list = PERSONAL_NODES[char];
  for (const node of list) {
    if (![1, 2, 3].includes(node.chapter)) throw new Error(`Node ${char} has bad chapter ${node.chapter}`);
    if (!node.completeText) throw new Error(`Node ${char}:${node.chapter} has no completeText`);
    const key = speechVoiceKey(speaker, node.completeText);
    nodeKeyByRef[`${char}:${node.chapter}`] = key;
    nodeKeysByChapter[node.chapter].push(key);
    makeClip({
      key,
      file: `voice/nodes/${char}-${node.chapter}.mp3`,
      group: 'node',
      radio: true,
      speaker,
      source: `node:${char}:${node.chapter}`,
      role: char,
      displayText: node.completeText,
    });
  }
}

/* --------------------------- 3) PROLOGUE --------------------------- */
const prologueDisplayText = `${PROLOGUE_COPY.title}。${PROLOGUE_COPY.body.join('')}`;
const prologueClip = makeClip({
  key: 'prologue',
  file: 'voice/narrative/prologue.mp3',
  group: 'prologue',
  radio: false,
  speaker: CAST.narrator.speaker,
  source: 'prologue',
  role: 'narrator',
  displayText: prologueDisplayText,
  concat: 'title。body.join("")',
});

/* -------------------------- 4) CHAPTER CARDS -------------------------- */
const chapterCardKeys = {};
for (const id of CHAPTER_IDS) {
  const meta = CHAPTER_COPY[id];
  if (!meta) throw new Error(`CHAPTER_COPY.${id} missing`);
  const displayText = `${CHAPTER_CN[id]}。${meta.title}。${meta.tagline}`;
  const key = `chapter:${id}`;
  chapterCardKeys[id] = key;
  makeClip({
    key,
    file: `voice/narrative/chapter-${id}.mp3`,
    group: 'card',
    radio: false,
    speaker: CAST.narrator.speaker,
    source: key,
    role: 'narrator',
    displayText,
    concat: '第一章/第二章/第三章。title。tagline',
  });
}

/* ----------------------------- 5) ENDINGS ----------------------------- */
const endingKeys = {};
for (const ending of ENDINGS) {
  const { character, tier } = ending;
  if (!CHARACTER_IDS.includes(character)) throw new Error(`ENDINGS has unknown character: ${character}`);
  if (!['dawn', 'survivor'].includes(tier)) throw new Error(`ENDINGS has unknown tier: ${tier}`);
  const speaker = CHARACTER_COPY[character].name;
  const quote = ensureSentenceEnd(ending.quote ?? '');
  const displayText = `${ending.title}。${quote}${ending.body.join('')}`;
  const key = `ending:${character}:${tier}`;
  endingKeys[`${character}:${tier}`] = key;
  makeClip({
    key,
    file: `voice/narrative/ending-${character}-${tier}.mp3`,
    group: 'ending',
    radio: false,
    speaker,
    source: key,
    role: character,
    displayText,
    concat: 'title。quote(句末补句号) + body.join("")',
  });
}

/* ---------------------------- 6) ARCHIVES ---------------------------- */
const archiveKeys = {};
const archiveKeysByChapter = { 1: [], 2: [], 3: [] };
for (const archive of ARCHIVES) {
  if (![1, 2, 3].includes(archive.chapter)) throw new Error(`ARCHIVES ${archive.id} has bad chapter`);
  const displayText = `${archive.title}。${archive.source}。${archive.body}`;
  const key = `archive:${archive.id}`;
  archiveKeys[archive.id] = key;
  archiveKeysByChapter[archive.chapter].push(key);
  makeClip({
    key,
    file: `voice/narrative/archive-${archive.id}.mp3`,
    group: 'archive',
    radio: false,
    speaker: CAST.narrator.speaker,
    source: key,
    role: 'narrator',
    displayText,
    concat: 'title。source。body',
  });
}

/* ----------------------------- preload ----------------------------- */
const uniq = (arr) => [...new Set(arr)];
const preload = {
  prologue: uniq([prologueClip.key, ...prologueRadioKeys]),
  chapters: {
    '1': uniq([
      chapterCardKeys[1],
      ...radioKeysByChapter[1],
      ...nodeKeysByChapter[1],
      ...archiveKeysByChapter[1],
    ]),
    '2': uniq([
      chapterCardKeys[2],
      ...radioKeysByChapter[2],
      ...nodeKeysByChapter[2],
      ...archiveKeysByChapter[2],
    ]),
    '3': uniq([
      chapterCardKeys[3],
      ...radioKeysByChapter[3],
      ...nodeKeysByChapter[3],
      ...archiveKeysByChapter[3],
    ]),
  },
  endings: Object.fromEntries(
    ENDINGS.map((e) => [`${e.character}:${e.tier}`, [endingKeys[`${e.character}:${e.tier}`]]]),
  ),
  archives: Object.fromEntries(ARCHIVES.map((a) => [a.id, [archiveKeys[a.id]]])),
  all: clips.map((c) => c.key),
};

/* --------------------------- self-checks --------------------------- */
const countByGroup = {};
for (const clip of clips) countByGroup[clip.group] = (countByGroup[clip.group] ?? 0) + 1;

function assert(cond, message) {
  if (!cond) throw new Error(`spec self-check failed: ${message}`);
}

assert(radioGroups.length === EXPECTED.radioGroups, `expected ${EXPECTED.radioGroups} radio groups, got ${radioGroups.length}`);
assert(countByGroup.radio === EXPECTED.radio, `expected ${EXPECTED.radio} radio clips, got ${countByGroup.radio}`);
assert(countByGroup.node === EXPECTED.node, `expected ${EXPECTED.node} node clips, got ${countByGroup.node}`);
assert(countByGroup.prologue === EXPECTED.prologue, `expected ${EXPECTED.prologue} prologue clip`);
assert(countByGroup.card === EXPECTED.card, `expected ${EXPECTED.card} chapter cards, got ${countByGroup.card}`);
assert(countByGroup.ending === EXPECTED.ending, `expected ${EXPECTED.ending} endings, got ${countByGroup.ending}`);
assert(countByGroup.archive === EXPECTED.archive, `expected ${EXPECTED.archive} archives, got ${countByGroup.archive}`);
assert(clips.length === EXPECTED.total, `expected ${EXPECTED.total} clips, got ${clips.length}`);
assert(sharedSpeechKeys.length === 0, `unexpected duplicate speech keys: ${JSON.stringify(sharedSpeechKeys)}`);
assert(PROLOGUE_COPY.body.length === 4, `expected 4 prologue paragraphs, got ${PROLOGUE_COPY.body.length}`);
assert(ARCHIVES.length === EXPECTED.archive, `expected ${EXPECTED.archive} archives, got ${ARCHIVES.length}`);
assert(ENDINGS.length === EXPECTED.ending, `expected ${EXPECTED.ending} endings, got ${ENDINGS.length}`);
assert(Object.keys(endingKeys).length === 8, 'expected 8 ending keys');
assert(new Set(clips.map((c) => c.file)).size === clips.length, 'clip files are not unique');
assert(new Set(clips.map((c) => c.key)).size === clips.length, 'clip keys are not unique');
assert(clips.every((c) => c.ttsText.length > 0), 'empty TTS text');
assert(
  clips.every(
    (c) =>
      c.key === `speech:${fnv1aHash(`${c.speaker.length}:${c.speaker}${c.displayText}`)}` ||
      !c.key.startsWith('speech:'),
  ),
  'speech key hash mismatch',
);
// Length-prefixed encoding must keep the classic ambiguity pair distinct.
assert(speechVoiceKey('a\nb', 'c') !== speechVoiceKey('a', 'b\nc'), 'speech key encoding is still ambiguous');
assert(preload.all.length === EXPECTED.total, `preload.all has ${preload.all.length} keys`);
assert(preload.prologue.length === 4, `preload.prologue expected 4 keys, got ${preload.prologue.length}`);
assert(preload.chapters['1'].length === 37, `preload.chapters['1'] expected 37 keys, got ${preload.chapters['1'].length}`);
assert(preload.chapters['2'].length === 30, `preload.chapters['2'] expected 30 keys, got ${preload.chapters['2'].length}`);
assert(preload.chapters['3'].length === 26, `preload.chapters['3'] expected 26 keys, got ${preload.chapters['3'].length}`);
assert(Object.keys(preload.endings).length === 8, 'preload.endings must have 8 entries');
assert(Object.keys(preload.archives).length === 9, 'preload.archives must have 9 entries');
{
  // prologue + chapters + endings must partition all 105 keys exactly.
  const partition = [
    ...preload.prologue,
    ...preload.chapters['1'],
    ...preload.chapters['2'],
    ...preload.chapters['3'],
    ...Object.values(preload.endings).flat(),
  ];
  assert(partition.length === EXPECTED.total, `prologue+chapters+endings has ${partition.length} keys, expected ${EXPECTED.total}`);
  assert(new Set(partition).size === EXPECTED.total, 'prologue+chapters+endings contains duplicates');
  assert(partition.every((k) => clipByKey.has(k)), 'preload references unknown key');
}

/* ------------------------------- output ------------------------------- */
const meta = {
  version: 1,
  project: '侏罗纪公园：失控之夜',
  generatedAt: new Date().toISOString(),
  by: 'scripts/voice/export-spec.mjs',
  engine: 'edge-tts',
  counts: {
    total: clips.length,
    radioGroups: radioGroups.length,
    radio: countByGroup.radio,
    node: countByGroup.node,
    prologue: countByGroup.prologue,
    card: countByGroup.card,
    ending: countByGroup.ending,
    archive: countByGroup.archive,
    uniqueSpeechKeys: clips.filter((c) => c.key.startsWith('speech:')).length,
    sharedSpeechKeys: sharedSpeechKeys.length,
  },
  concat: {
    prologue: '`${PROLOGUE_COPY.title}。${PROLOGUE_COPY.body.join("")}`',
    card: '`${第一章|第二章|第三章}。${CHAPTER_COPY[id].title}。${CHAPTER_COPY[id].tagline}`',
    ending: '`${title}。${quote ?? ""}${body.join("")}` (quote 句末保证有句号/问号/叹号)',
    archive: '`${title}。${source}。${body}`',
    radio: 'line.text（原样）',
    node: 'node.completeText（原样）',
  },
  hash: {
    algorithm: 'FNV-1a 32-bit over UTF-16 code units, 8-char lowercase hex (fnv1aHash unchanged)',
    speechKey: 'speech:fnv1aHash(`${speaker.length}:${speaker}${text}`)',
    whyLengthPrefix: '无歧义编码：避免 ("a\\nb","c") 与 ("a","b\\nc") 等拼接歧义；旧编码（speaker+"\\n"+text）已废弃',
    textInput: '原展示文本（radio: line.text；node: node.completeText）；不归一化',
    fnvVectors: { '': '811c9dc5', a: 'e40c292c', foobar: 'bf9cf968', hello: '4f9f2cab', 'hello world': 'd58b3fa7' },
    examples: {
      'a\\nb + c': speechVoiceKey('a\nb', 'c'),
      'a + b\\nc': speechVoiceKey('a', 'b\nc'),
      '哈蒙德 + 测试': speechVoiceKey('哈蒙德', '测试'),
    },
  },
  normalization: {
    appliesTo: 'TTS 朗读文本；字幕/展示文本不变；speech hash 使用原展示文本',
    rules: NORMALIZATION_RULES,
    hits: normalizationHits,
    hitCount: normalizationHits.reduce((n, h) => n + h.hits.reduce((m, x) => m + x.count, 0), 0),
  },
  preloadNotes: {
    prologue: '序章旁白 key + RADIO.prologue 3 行（未使用备用）',
    chapters: 'chapter:N + 该章 radio（ch1 含 char_intro_*）+ 该章 4 节点 + 该章 3 档案',
    partition: 'prologue + chapters["1".."3"] + endings 无重叠覆盖全部 105 key；archives 为 chapters 子集',
  },
  cast: Object.fromEntries(
    Object.entries(CAST).map(([role, def]) => [role, { voice: def.voice, rate: def.rate, pitch: def.pitch, note: def.note, speaker: def.speaker, ...(def.radioSpeaker ? { radioSpeaker: def.radioSpeaker } : {}) }]),
  ),
  speakerToRole: {
    ...RADIO_SPEAKER_TO_ROLE,
    ...Object.fromEntries(CHARACTER_IDS.map((id) => [CHARACTER_COPY[id].name, id])),
    [CAST.narrator.speaker]: 'narrator',
  },
};

const spec = { meta, cast: meta.cast, preload, clips };
await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, `${JSON.stringify(spec, null, 2)}\n`, 'utf8');

console.log(`spec -> ${outPath}`);
console.log(`clips: ${clips.length} (radio ${countByGroup.radio}, node ${countByGroup.node}, prologue ${countByGroup.prologue}, card ${countByGroup.card}, ending ${countByGroup.ending}, archive ${countByGroup.archive})`);
console.log(`preload: prologue ${preload.prologue.length}, ch1 ${preload.chapters['1'].length}, ch2 ${preload.chapters['2'].length}, ch3 ${preload.chapters['3'].length}, endings ${Object.keys(preload.endings).length}, archives ${Object.keys(preload.archives).length}, all ${preload.all.length}`);
console.log(`normalization hits: ${meta.normalization.hitCount} (${normalizationHits.map((h) => h.hits.map((x) => `${x.rule}×${x.count}`).join('+')).join('; ')})`);
console.log(`TTS chars: ${clips.reduce((n, c) => n + c.textLength, 0)}`);
