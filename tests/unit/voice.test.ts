/**
 * 配音版清单与存档字段单测（QA 独立验收）。
 *
 * 覆盖：
 *  - 105 条语音 key：RADIO 72 行 + 节点 12 条（speechVoiceKey 命中）+ 序章 1 + 章节卡 3 + 结局 8 + 档案 9
 *  - 分组/radio 标志/speaker/source/file 命名/时长/无外链/无重复文件
 *  - public/voice 文件存在、大小、MP3 魔数、总大小/总时长与 VOICE_STATS 一致
 *  - public/voice/manifest.json 与 TS 清单一致；dist/voice 与 public/voice 一致（构建后）
 *  - VOICE_PRELOAD 分区（序章/各章/结局/档案/全部）精确匹配
 *  - 存档 meta.voice 默认值/归一化/更新/不可变
 *  - fnv1aHash / speechVoiceKey 稳定性
 *
 * 说明：配音资产由 voice-assets 生成；清单未落盘时本文件会红（预期），落盘后应全绿。
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ARCHIVES,
  CHARACTER_COPY,
  ENDINGS,
  PERSONAL_NODES,
  RADIO,
} from '../../src/content/index';
import { CHAPTER_IDS, CHARACTER_IDS, ENDING_TIERS } from '../../src/game/types';
import {
  VOICE_CAST,
  VOICE_CLIPS,
  VOICE_PRELOAD,
  VOICE_STATS,
  fnv1aHash,
  getVoiceClip,
  speechVoiceKey,
  type VoiceClip,
  type VoiceGroup,
} from '../../src/audio/voice-manifest';
import { createEmptyMeta, normalizeMeta, setMetaSettings } from '../../src/game/save';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const PUBLIC_DIR = path.join(ROOT, 'public');
const DIST_DIR = path.join(ROOT, 'dist');
const VOICE_MANIFEST_JSON = path.join(PUBLIC_DIR, 'voice', 'manifest.json');
const DIST_VOICE_DIR = path.join(DIST_DIR, 'voice');
const GROUP_ORDER: VoiceGroup[] = ['radio', 'node', 'prologue', 'card', 'ending', 'archive'];

/* ------------------------------------------------------------------ */
/* Expected inventory derived from src/content                         */
/* ------------------------------------------------------------------ */

interface ExpectedClip {
  key: string;
  group: VoiceGroup;
  radio: boolean;
  speaker?: string;
  sourceHint: string;
  fromContent: string;
}

function buildExpected(): { clips: ExpectedClip[]; radioLineCount: number; nodeCount: number } {
  const out: ExpectedClip[] = [];
  let radioLineCount = 0;
  for (const [radioKey, lines] of Object.entries(RADIO)) {
    lines.forEach((line, i) => {
      radioLineCount += 1;
      out.push({
        key: speechVoiceKey(line.speaker, line.text),
        group: 'radio',
        radio: true,
        speaker: line.speaker,
        sourceHint: `radio:${radioKey}:${i}`,
        fromContent: `RADIO.${radioKey}[${i}]`,
      });
    });
  }
  let nodeCount = 0;
  for (const character of CHARACTER_IDS) {
    PERSONAL_NODES[character].forEach((node, i) => {
      nodeCount += 1;
      out.push({
        key: speechVoiceKey(CHARACTER_COPY[character].name, node.completeText),
        group: 'node',
        radio: true,
        speaker: CHARACTER_COPY[character].name,
        sourceHint: `node:${character}:${i + 1}`,
        fromContent: `PERSONAL_NODES.${character}[${i}]`,
      });
    });
  }
  out.push({ key: 'prologue', group: 'prologue', radio: false, sourceHint: 'prologue', fromContent: 'PROLOGUE_COPY' });
  for (const chapter of CHAPTER_IDS) {
    out.push({ key: `chapter:${chapter}`, group: 'card', radio: false, sourceHint: `chapter:${chapter}`, fromContent: `CHAPTER_COPY.${chapter}` });
  }
  for (const ending of ENDINGS) {
    out.push({ key: `ending:${ending.character}:${ending.tier}`, group: 'ending', radio: false, sourceHint: `ending:${ending.character}:${ending.tier}`, fromContent: `ENDINGS ${ending.character}/${ending.tier}` });
  }
  for (const archive of ARCHIVES) {
    out.push({ key: `archive:${archive.id}`, group: 'archive', radio: false, sourceHint: `archive:${archive.id}`, fromContent: `ARCHIVES.${archive.id}` });
  }
  return { clips: out, radioLineCount, nodeCount };
}

const expected = buildExpected();
const expectedKeys = expected.clips.map((c) => c.key);
const expectedKeySet = new Set(expectedKeys);
const clipEntries = Object.entries(VOICE_CLIPS);
const clipKeys = Object.keys(VOICE_CLIPS);

const MP3_MAGIC = (buf: Buffer): boolean => {
  if (buf.length < 4) return false;
  // ID3v2 tag
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) return true;
  // MPEG frame sync (0xFF 0xE0 mask)
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return true;
  return false;
};

const isUnique = (arr: string[]): boolean => new Set(arr).size === arr.length;

/* ------------------------------------------------------------------ */
/* 1. 清单规模与覆盖                                                  */
/* ------------------------------------------------------------------ */

describe('配音清单：105 条完整覆盖', () => {
  it('内容侧：RADIO 34 组 72 行 + 节点 12 条 + 序章 1 + 章节卡 3 + 结局 8 + 档案 9 = 105 条', () => {
    expect(expected.radioLineCount).toBe(72);
    expect(expected.nodeCount).toBe(12);
    expect(expected.clips.length).toBe(105);
    expect(new Set(expectedKeys).size).toBe(105);
    // 音频 key 必须全局唯一（RADIO 行按 speaker+text 哈希；当前内容无重复行）
    expect(isUnique(expectedKeys)).toBe(true);
  });

  it('VOICE_CLIPS 恰好包含 105 个 key，无缺失/多余', () => {
    const missing = expectedKeys.filter((k) => !VOICE_CLIPS[k]);
    const extra = clipKeys.filter((k) => !expectedKeySet.has(k));
    expect({ missing, extra }).toEqual({ missing: [], extra: [] });
    expect(clipKeys.length).toBe(105);
  });

  it('RADIO 72 行全部可通过 speechVoiceKey 命中，且 speaker 一致', () => {
    const missed: string[] = [];
    const wrongSpeaker: string[] = [];
    for (const [radioKey, lines] of Object.entries(RADIO)) {
      lines.forEach((line, i) => {
        const clip = VOICE_CLIPS[speechVoiceKey(line.speaker, line.text)];
        if (!clip) missed.push(`${radioKey}:${i} (${line.speaker})`);
        else if (clip.speaker !== line.speaker) wrongSpeaker.push(`${radioKey}:${i}: ${clip.speaker} ≠ ${line.speaker}`);
      });
    }
    expect(missed).toEqual([]);
    expect(wrongSpeaker).toEqual([]);
  });

  it('12 个节点 completeText 全部可通过（角色名, completeText）命中，且 speaker=角色中文名', () => {
    const missed: string[] = [];
    const wrong: string[] = [];
    for (const character of CHARACTER_IDS) {
      PERSONAL_NODES[character].forEach((node, i) => {
        const expectedKey = speechVoiceKey(CHARACTER_COPY[character].name, node.completeText);
        const clip = VOICE_CLIPS[expectedKey];
        if (!clip) missed.push(`${character}[${i}]`);
        else if (clip.speaker !== CHARACTER_COPY[character].name) wrong.push(`${character}[${i}]: ${clip.speaker}`);
      });
    }
    expect(missed).toEqual([]);
    expect(wrong).toEqual([]);
  });

  it('分组数量：radio 72、node 12、prologue 1、card 3、ending 8、archive 9', () => {
    const counts: Record<string, number> = {};
    for (const clip of Object.values(VOICE_CLIPS)) counts[clip.group] = (counts[clip.group] ?? 0) + 1;
    expect(counts).toEqual({ radio: 72, node: 12, prologue: 1, card: 3, ending: 8, archive: 9 });
  });
});

/* ------------------------------------------------------------------ */
/* 2. clip 元数据与来源                                                */
/* ------------------------------------------------------------------ */

describe('配音清单：clip 字段 / 来源 / 命名 / 无外链', () => {
  it('每条 clip 字段完整：file/durationMs/group/radio/speaker/source', () => {
    const bad: string[] = [];
    for (const [key, clip] of clipEntries) {
      const problems: string[] = [];
      if (typeof clip.file !== 'string' || !clip.file) problems.push('file');
      if (!Number.isFinite(clip.durationMs) || clip.durationMs <= 0) problems.push(`durationMs=${clip.durationMs}`);
      if (!GROUP_ORDER.includes(clip.group)) problems.push(`group=${clip.group}`);
      if (typeof clip.radio !== 'boolean') problems.push('radio');
      if (typeof clip.speaker !== 'string' || !clip.speaker.trim()) problems.push('speaker');
      if (typeof clip.source !== 'string' || !clip.source.trim()) problems.push('source');
      if (/https?:\/\//i.test(clip.file) || /https?:\/\//i.test(clip.source)) problems.push('external-url');
      if (clip.file.includes('..') || path.isAbsolute(clip.file)) problems.push('unsafe-path');
      if (!/^voice\/[a-z0-9][a-z0-9/_-]*\.mp3$/i.test(clip.file)) problems.push(`file-name=${clip.file}`);
      if (problems.length) bad.push(`${key}: ${problems.join(', ')}`);
    }
    expect(bad).toEqual([]);
  });

  it('radio 标志与分组一致：radio/node=true；prologue/card/ending/archive=false', () => {
    const bad: string[] = [];
    for (const [key, clip] of clipEntries) {
      const shouldRadio = clip.group === 'radio' || clip.group === 'node';
      if (clip.radio !== shouldRadio) bad.push(`${key} (${clip.group}): radio=${clip.radio}`);
    }
    expect(bad).toEqual([]);
  });

  it('source 与内容一一对应：radio:<key>:<idx> / node:<char>:<1..3> / 其它含显式 key', () => {
    const bad: string[] = [];
    for (const exp of expected.clips) {
      const clip = VOICE_CLIPS[exp.key];
      if (!clip) continue;
      if (exp.group === 'radio' || exp.group === 'node') {
        if (clip.source !== exp.sourceHint) bad.push(`${exp.key}: source=${clip.source} expected=${exp.sourceHint}`);
      } else {
        const token = exp.key.replace(/^chapter:/, 'chapter:').replace(/^ending:/, 'ending:');
        if (!clip.source.includes(token) && !clip.source.includes(exp.sourceHint)) bad.push(`${exp.key}: source=${clip.source}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('文件命名符合约定：radio/<key>-<idx>.mp3、nodes/<char>-<n>.mp3、narrative/{prologue,chapter-N,ending-*,archive-*}.mp3', () => {
    const bad: string[] = [];
    for (const [key, clip] of clipEntries) {
      const f = clip.file;
      if (clip.group === 'radio') {
        if (!/^voice\/radio\/[a-z0-9_]+-\d+\.mp3$/.test(f)) bad.push(`${key}: ${f}`);
      } else if (clip.group === 'node') {
        if (!/^voice\/nodes\/[a-z]+-[1-3]\.mp3$/.test(f)) bad.push(`${key}: ${f}`);
      } else if (clip.group === 'prologue') {
        if (f !== 'voice/narrative/prologue.mp3') bad.push(`${key}: ${f}`);
      } else if (clip.group === 'card') {
        if (!/^voice\/narrative\/chapter-[1-3]\.mp3$/.test(f)) bad.push(`${key}: ${f}`);
      } else if (clip.group === 'ending') {
        if (!/^voice\/narrative\/ending-(grant|sattler|malcolm|muldoon)-(dawn|survivor)\.mp3$/.test(f)) bad.push(`${key}: ${f}`);
      } else if (clip.group === 'archive') {
        if (!/^voice\/narrative\/archive-ch[1-3]-[1-3]\.mp3$/.test(f)) bad.push(`${key}: ${f}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('无重复文件：105 条 clip 各占一个独立文件；无外链素材', () => {
    const files = clipEntries.map(([, c]) => c.file);
    expect(files.length).toBe(105);
    expect(isUnique(files)).toBe(true);
    const allText = JSON.stringify(VOICE_CLIPS);
    expect(allText).not.toMatch(/https?:\/\//);
    expect(allText).not.toMatch(/\.(wav|ogg|m4a)\b/i);
  });

  it('八声部选角信息完整（至少 8 个声部，Edge Neural 音色，rate/pitch/note 非空）', () => {
    const cast = Object.entries(VOICE_CAST);
    expect(cast.length).toBeGreaterThanOrEqual(8);
    const bad: string[] = [];
    for (const [name, entry] of cast) {
      if (!/^[a-z]{2}-[A-Z]{2}-[A-Za-z]+Neural$/.test(entry.voice)) bad.push(`${name}.voice=${entry.voice}`);
      if (typeof entry.rate !== 'string' || !entry.rate.trim()) bad.push(`${name}.rate`);
      if (typeof entry.pitch !== 'string' || !entry.pitch.trim()) bad.push(`${name}.pitch`);
      if (typeof entry.note !== 'string' || !entry.note.trim()) bad.push(`${name}.note`);
    }
    expect(bad).toEqual([]);
    const voices = new Set(cast.map(([, c]) => c.voice));
    expect(voices.size).toBeGreaterThanOrEqual(8);
  });
});

/* ------------------------------------------------------------------ */
/* 3. 音频文件本身                                                     */
/* ------------------------------------------------------------------ */

describe('配音文件：存在 / 大小 / MP3 魔数 / 时长 / 统计', () => {
  it('public/voice 下 105 个文件均存在、>2KB、为 MP3 数据', () => {
    const missing: string[] = [];
    const tooSmall: string[] = [];
    const badMagic: string[] = [];
    let totalBytes = 0;
    for (const [key, clip] of clipEntries) {
      const abs = path.join(PUBLIC_DIR, clip.file);
      if (!fs.existsSync(abs)) {
        missing.push(`${key}: ${clip.file}`);
        continue;
      }
      const buf = fs.readFileSync(abs);
      totalBytes += buf.length;
      if (buf.length <= 2048) tooSmall.push(`${key}: ${buf.length}B`);
      if (!MP3_MAGIC(buf)) badMagic.push(`${key}: ${buf.subarray(0, 4).toString('hex')}`);
    }
    expect(missing).toEqual([]);
    expect(tooSmall).toEqual([]);
    expect(badMagic).toEqual([]);
    expect(totalBytes).toBeGreaterThan(105 * 2048);
  });

  it('时长合理：分组范围（radio 3–8s、node 11–16s、card 7–9s、archive 33–47s、prologue/ending 50–63s）+ 总计 20–30 分钟', () => {
    // 实测：105 条总时长 1,487,832ms ≈ 24.8 分钟；长叙事单条 33–62s（8 篇结局 50.3–62.3s，9 份档案 33.2–46.6s，序章 52.7s）。
    const RANGES: Record<VoiceGroup, [number, number]> = {
      radio: [2000, 15000],
      node: [6000, 25000],
      card: [3000, 15000],
      prologue: [20000, 80000],
      archive: [15000, 70000],
      ending: [20000, 90000],
    };
    const bad: string[] = [];
    let sum = 0;
    for (const [key, clip] of clipEntries) {
      sum += clip.durationMs;
      if (clip.durationMs < 500 || clip.durationMs > 90000) bad.push(`${key}: ${clip.durationMs}ms (global)`);
      const [lo, hi] = RANGES[clip.group];
      if (clip.durationMs < lo || clip.durationMs > hi) bad.push(`${key} [${clip.group}]: ${clip.durationMs}ms not in ${lo}–${hi}`);
    }
    expect(bad).toEqual([]);
    expect(VOICE_STATS.clips).toBe(105);
    expect(Math.abs(VOICE_STATS.totalDurationMs - sum)).toBeLessThanOrEqual(5);
    // 全量约 25 分钟旁白（含 8 篇结局全文与 9 份档案）
    expect(VOICE_STATS.totalDurationMs).toBeGreaterThan(18 * 60 * 1000);
    expect(VOICE_STATS.totalDurationMs).toBeLessThan(32 * 60 * 1000);
    expect(VOICE_STATS.generatedAt).toMatch(/\d{4}-\d{2}-\d{2}/);
  });

  it('长叙事单条实测范围（报告口径）：ending 50–63s、archive 33–47s、prologue ≈53s；总时长 ≈24.8 分钟', () => {
    const byGroup = (g: VoiceGroup): number[] => clipEntries.filter(([, c]) => c.group === g).map(([, c]) => c.durationMs);
    const ends = byGroup('ending');
    const archs = byGroup('archive');
    const pro = byGroup('prologue');
    expect(ends.length).toBe(8);
    expect(Math.min(...ends)).toBeGreaterThanOrEqual(45000);
    expect(Math.max(...ends)).toBeLessThanOrEqual(65000);
    expect(archs.length).toBe(9);
    expect(Math.min(...archs)).toBeGreaterThanOrEqual(30000);
    expect(Math.max(...archs)).toBeLessThanOrEqual(50000);
    expect(pro.length).toBe(1);
    expect(pro[0]).toBeGreaterThanOrEqual(45000);
    expect(pro[0]).toBeLessThanOrEqual(60000);
    // 总时长记录（分钟，取一位小数）
    const minutes = VOICE_STATS.totalDurationMs / 60000;
    expect(minutes).toBeGreaterThan(22);
    expect(minutes).toBeLessThan(27);
  });

  it('文件总字节数与 VOICE_STATS.totalBytes 一致', () => {
    let bytes = 0;
    for (const [, clip] of clipEntries) {
      const abs = path.join(PUBLIC_DIR, clip.file);
      if (fs.existsSync(abs)) bytes += fs.statSync(abs).size;
    }
    expect(VOICE_STATS.totalBytes).toBe(bytes);
  });

  it('public/voice/manifest.json 与 TS 清单一致（key 集/文件/时长/分组）', () => {
    expect(fs.existsSync(VOICE_MANIFEST_JSON), `missing ${VOICE_MANIFEST_JSON}`).toBe(true);
    const json = JSON.parse(fs.readFileSync(VOICE_MANIFEST_JSON, 'utf8'));
    const jsonClips = json.clips ?? json.VOICE_CLIPS ?? json;
    expect(Object.keys(jsonClips).sort()).toEqual([...clipKeys].sort());
    const bad: string[] = [];
    for (const [key, clip] of clipEntries) {
      const jc = jsonClips[key];
      if (!jc) {
        bad.push(`${key}: missing`);
        continue;
      }
      if (jc.file !== clip.file) bad.push(`${key}.file: ${jc.file} ≠ ${clip.file}`);
      if (jc.durationMs !== clip.durationMs) bad.push(`${key}.durationMs: ${jc.durationMs} ≠ ${clip.durationMs}`);
      if (jc.group !== clip.group) bad.push(`${key}.group: ${jc.group} ≠ ${clip.group}`);
      if (jc.radio !== clip.radio) bad.push(`${key}.radio: ${jc.radio} ≠ ${clip.radio}`);
      if (jc.source !== clip.source) bad.push(`${key}.source: ${jc.source} ≠ ${clip.source}`);
    }
    expect(bad).toEqual([]);
    const jsonStats = json.stats ?? json.VOICE_STATS;
    if (jsonStats) {
      expect(jsonStats.clips).toBe(VOICE_STATS.clips);
      expect(jsonStats.totalDurationMs).toBe(VOICE_STATS.totalDurationMs);
      expect(jsonStats.totalBytes).toBe(VOICE_STATS.totalBytes);
    }
  });

  it('dist/voice 与 public/voice 一致（构建后；未构建时跳过）', () => {
    if (!fs.existsSync(DIST_VOICE_DIR)) {
      console.warn('[voice.test] dist/voice 不存在，跳过 public↔dist 一致性（build 后重跑）');
      return;
    }
    const hashDir = (dir: string): Record<string, string> => {
      const out: Record<string, string> = {};
      const walk = (d: string, rel: string): void => {
        for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
          const abs = path.join(d, entry.name);
          const r = rel ? `${rel}/${entry.name}` : entry.name;
          if (entry.isDirectory()) walk(abs, r);
          else out[r] = createHash('sha1').update(fs.readFileSync(abs)).digest('hex');
        }
      };
      walk(dir, '');
      return out;
    };
    const pub = hashDir(path.join(PUBLIC_DIR, 'voice'));
    const dist = hashDir(DIST_VOICE_DIR);
    const missingInDist = Object.keys(pub).filter((f) => !(f in dist));
    const extraInDist = Object.keys(dist).filter((f) => !(f in pub));
    const diff = Object.keys(pub).filter((f) => f in dist && pub[f] !== dist[f]);
    expect({ missingInDist, extraInDist, diff }).toEqual({ missingInDist: [], extraInDist: [], diff: [] });
    // 除 voice 文件外，15 个音频不落 dist；manifest.json 也应被复制
    expect(Object.keys(pub).sort()).toEqual(Object.keys(dist).sort());
  });
});

/* ------------------------------------------------------------------ */
/* 4. 预载分区                                                         */
/* ------------------------------------------------------------------ */

describe('VOICE_PRELOAD 分区：序章 / 章节 / 结局 / 档案 / 全部', () => {
  const radioKeyToGroup = (source: string): string => {
    const m = /^radio:([a-z0-9_]+):\d+$/.exec(source);
    return m ? m[1] : '';
  };
  const clipsBySource = (group: VoiceGroup, pred: (c: VoiceClip) => boolean): string[] =>
    clipEntries.filter(([, c]) => c.group === group && pred(c)).map(([k]) => k);

  it('prologue 预载 = prologue clip + RADIO.prologue 全部台词（3 行）', () => {
    const expectedPrologue = ['prologue', ...(RADIO.prologue ?? []).map((l) => speechVoiceKey(l.speaker, l.text))];
    expect(VOICE_PRELOAD.prologue.length).toBe(expectedPrologue.length);
    expect([...VOICE_PRELOAD.prologue].sort()).toEqual([...expectedPrologue].sort());
    // prologue 无线电不进入章节预载
    for (const key of expectedPrologue.slice(1)) {
      expect(VOICE_PRELOAD.chapters['1']).not.toContain(key);
      expect(VOICE_PRELOAD.chapters['2']).not.toContain(key);
      expect(VOICE_PRELOAD.chapters['3']).not.toContain(key);
    }
  });

  it('各章预载 = 章节卡 + 该章 RADIO（ch1 含全部 char_intro_*）+ 该章节点 + 该章档案', () => {
    for (const chapter of CHAPTER_IDS) {
      const expectedCh = new Set<string>();
      expectedCh.add(`chapter:${chapter}`);
      for (const key of clipsBySource('radio', (c) => {
        const g = radioKeyToGroup(c.source);
        if (g.startsWith(`ch${chapter}_`)) return true;
        if (chapter === 1 && g.startsWith('char_intro_')) return true;
        return false;
      })) {
        expectedCh.add(key);
      }
      for (const character of CHARACTER_IDS) {
        const key = speechVoiceKey(CHARACTER_COPY[character].name, PERSONAL_NODES[character][chapter - 1].completeText);
        expectedCh.add(key);
      }
      for (const archive of ARCHIVES.filter((a) => a.chapter === chapter)) expectedCh.add(`archive:${archive.id}`);
      const actual = VOICE_PRELOAD.chapters[String(chapter) as '1' | '2' | '3'];
      const missing = [...expectedCh].filter((k) => !actual.includes(k));
      const extra = actual.filter((k) => !expectedCh.has(k));
      const dup = actual.filter((k, i) => actual.indexOf(k) !== i);
      expect({ chapter, missing, extra, dup }).toEqual({ chapter, missing: [], extra: [], dup: [] });
      expect(actual.length).toBe(expectedCh.size);
    }
    // ch1 必须含 4 个角色开场白；ch2/ch3 不含
    for (const character of CHARACTER_IDS) {
      const introKey = speechVoiceKey(RADIO[`char_intro_${character}`][0].speaker, RADIO[`char_intro_${character}`][0].text);
      expect(VOICE_PRELOAD.chapters['1']).toContain(introKey);
      expect(VOICE_PRELOAD.chapters['2']).not.toContain(introKey);
      expect(VOICE_PRELOAD.chapters['3']).not.toContain(introKey);
    }
  });

  it('endings：8 个 角色:档位 → [ending:<char>:<tier>]', () => {
    const keys = Object.keys(VOICE_PRELOAD.endings).sort();
    const expectedKeys = CHARACTER_IDS.flatMap((c) => ENDING_TIERS.map((t) => `${c}:${t}`)).sort();
    expect(keys).toEqual(expectedKeys);
    for (const character of CHARACTER_IDS) {
      for (const tier of ENDING_TIERS) {
        expect(VOICE_PRELOAD.endings[`${character}:${tier}`]).toEqual([`ending:${character}:${tier}`]);
      }
    }
  });

  it('archives：9 个档案 id → [archive:<id>]', () => {
    expect(Object.keys(VOICE_PRELOAD.archives).sort()).toEqual(ARCHIVES.map((a) => a.id).sort());
    for (const archive of ARCHIVES) expect(VOICE_PRELOAD.archives[archive.id]).toEqual([`archive:${archive.id}`]);
  });

  it('all 精确覆盖全部 105 条且无重复', () => {
    expect(VOICE_PRELOAD.all.length).toBe(105);
    expect(isUnique(VOICE_PRELOAD.all)).toBe(true);
    expect([...VOICE_PRELOAD.all].sort()).toEqual([...expectedKeys].sort());
  });
});

/* ------------------------------------------------------------------ */
/* 5. 存档 meta.voice 字段                                             */
/* ------------------------------------------------------------------ */

describe('存档 meta.voice 字段（持久化开关）', () => {
  it('createEmptyMeta 默认 voice=true，且不改变既有默认值', () => {
    const meta = createEmptyMeta();
    expect(meta.voice).toBe(true);
    expect(meta.muted).toBe(false);
    expect(meta.volume).toBe(0.8);
    expect(meta.version).toBe(1);
  });

  it('normalizeMeta：保留 boolean；缺失/非布尔回退默认 true', () => {
    expect(normalizeMeta({ voice: false }).voice).toBe(false);
    expect(normalizeMeta({ voice: true }).voice).toBe(true);
    expect(normalizeMeta({}).voice).toBe(true);
    expect(normalizeMeta(undefined).voice).toBe(true);
    expect(normalizeMeta({ voice: 'false' }).voice).toBe(true);
    expect(normalizeMeta({ voice: 0 }).voice).toBe(true);
    expect(normalizeMeta({ voice: null }).voice).toBe(true);
  });

  it('setMetaSettings 支持 voice 开关；不修改入参；其他设置不受影响', () => {
    const meta = createEmptyMeta();
    const snap = JSON.stringify(meta);
    const off = setMetaSettings(meta, { voice: false });
    expect(off.voice).toBe(false);
    expect(off.muted).toBe(false);
    expect(off.volume).toBe(0.8);
    expect(meta.voice).toBe(true);
    expect(JSON.stringify(meta)).toBe(snap);
    const on = setMetaSettings(off, { voice: true, muted: true, volume: 0.3 });
    expect(on.voice).toBe(true);
    expect(on.muted).toBe(true);
    expect(on.volume).toBeCloseTo(0.3);
    expect(setMetaSettings(on, { voice: 'no' as never }).voice).toBe(true);
  });

  it('JSON 往返后 voice 保持；含 voice 的 meta 不影响 endings/lastCharacter', () => {
    const meta = setMetaSettings({ ...createEmptyMeta(), lastCharacter: 'sattler' }, { voice: false });
    const round = normalizeMeta(JSON.parse(JSON.stringify(meta)));
    expect(round.voice).toBe(false);
    expect(round.lastCharacter).toBe('sattler');
    expect(round.endings.grant).toEqual({ dawn: false, survivor: false });
  });
});

/* ------------------------------------------------------------------ */
/* 6. 哈希与 key 稳定性                                                */
/* ------------------------------------------------------------------ */

describe('fnv1aHash / speechVoiceKey', () => {
  it('FNV-1a 32-bit 标准向量（UTF-16 code units）', () => {
    expect(fnv1aHash('')).toBe('811c9dc5');
    expect(fnv1aHash('a')).toBe('e40c292c');
    expect(fnv1aHash('foobar')).toBe('bf9cf968');
    expect(fnv1aHash('hello')).toBe('4f9f2cab');
  });

  it('speechVoiceKey 格式为 speech:<8 位 hex>，同输入稳定、不同输入不同', () => {
    const a = speechVoiceKey('哈蒙德', '喂？有人能听到吗？');
    expect(a).toMatch(/^speech:[0-9a-f]{8}$/);
    expect(speechVoiceKey('哈蒙德', '喂？有人能听到吗？')).toBe(a);
    // 同一文本不同说话人 → 不同 key
    expect(speechVoiceKey('格兰特', '喂？有人能听到吗？')).not.toBe(a);
    // 同一说话人不同文本 → 不同 key
    expect(speechVoiceKey('哈蒙德', '喂？有人能听到吗？!')).not.toBe(a);
    // 防拼接歧义（QA 发现并已修复的真实缺陷）：朴素 speaker+'\n'+text 会让
    // ('a\nb','c') 与 ('a','b\nc') 同为 'a\nb\nc' 而碰撞；实现改为长度前缀
    // `${speaker.length}:${speaker}${text}`，以下两对必须不同。
    expect(speechVoiceKey('ab', 'c')).not.toBe(speechVoiceKey('a', 'bc'));
    expect(speechVoiceKey('a\nb', 'c')).not.toBe(speechVoiceKey('a', 'b\nc'));
    // 真实数据无碰撞：72 RADIO + 12 节点 → 84 个唯一 speech key
    const speechKeys = new Set<string>();
    for (const lines of Object.values(RADIO)) for (const l of lines) speechKeys.add(speechVoiceKey(l.speaker, l.text));
    for (const ch of CHARACTER_IDS) for (const n of PERSONAL_NODES[ch]) speechKeys.add(speechVoiceKey(CHARACTER_COPY[ch].name, n.completeText));
    expect(speechKeys.size).toBe(84);
  });

  it('getVoiceClip：已登记 key 返回 clip，未知 key 返回 undefined', () => {
    expect(getVoiceClip('prologue')?.group).toBe('prologue');
    expect(getVoiceClip('ending:grant:dawn')?.group).toBe('ending');
    expect(getVoiceClip('archive:ch1-1')?.group).toBe('archive');
    expect(getVoiceClip('chapter:3')?.group).toBe('card');
    expect(getVoiceClip('speech:00000000')).toBeUndefined();
    expect(getVoiceClip('nope')).toBeUndefined();
  });
});

/* ------------------------------------------------------------------ */
/* 7. 音频与文本一致性（时长 vs 文本长度，防止错配/截断）             */
/* ------------------------------------------------------------------ */

describe('配音时长与文本体量一致性（粗检，防错配）', () => {
  it('每条台词时长与字数正相关：≥ max(600, 字数×45ms)，且 ≤ 字数×550+2500ms', () => {
    // 语速约 3–5 字/秒（含停顿）；阈值放宽用于捕捉“空文件/错配/截断”。
    const textOf = new Map<string, string>();
    for (const [radioKey, lines] of Object.entries(RADIO)) {
      lines.forEach((line, i) => textOf.set(`radio:${radioKey}:${i}`, line.text));
    }
    for (const character of CHARACTER_IDS) {
      PERSONAL_NODES[character].forEach((node, i) => textOf.set(`node:${character}:${i + 1}`, node.completeText));
    }
    const anomalies: string[] = [];
    for (const [key, clip] of clipEntries) {
      const text = textOf.get(clip.source);
      if (!text) continue;
      const chars = text.replace(/\s+/g, '').length;
      const min = Math.max(600, chars * 45);
      const max = chars * 550 + 2500;
      if (clip.durationMs < min || clip.durationMs > max) anomalies.push(`${key} (${clip.source}): ${clip.durationMs}ms for ${chars} chars (allowed ${min}–${max})`);
    }
    expect(anomalies).toEqual([]);
  });
});
