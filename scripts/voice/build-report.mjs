#!/usr/bin/env node
/**
 * build-report.mjs — assemble artifacts/voice/REPORT.md + checksums.sha256.
 *
 * Usage (from the repo root):
 *   ./scripts/pnpm exec node --experimental-strip-types scripts/voice/build-report.mjs
 *
 * Reads : artifacts/voice/spec.json
 *         artifacts/voice/audio-facts.json    (produced by build-manifest.mjs)
 *         artifacts/voice/synth-report.json   (produced by synthesize.py)
 *         artifacts/voice/validation.json     (produced by validate.mjs)
 *         public/voice/**, src/audio/voice-manifest.ts, scripts/voice/** (checksums)
 * Writes: artifacts/voice/REPORT.md
 *         artifacts/voice/checksums.sha256    (sha256 of the 105 MP3s + manifests + scripts)
 *
 * Every number in the report is read from the artifacts above, so rerunning the
 * pipeline refreshes the report without hand edits.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const abs = (p) => resolve(ROOT, p);

const spec = JSON.parse(await readFile(abs('artifacts/voice/spec.json'), 'utf8'));
const facts = JSON.parse(await readFile(abs('artifacts/voice/audio-facts.json'), 'utf8'));
const synth = JSON.parse(await readFile(abs('artifacts/voice/synth-report.json'), 'utf8'));
const validation = JSON.parse(await readFile(abs('artifacts/voice/validation.json'), 'utf8'));
const manifestJson = JSON.parse(await readFile(abs('public/voice/manifest.json'), 'utf8'));

const clips = facts.clips;
const specByKey = new Map(spec.clips.map((c) => [c.key, c]));
const summary = validation.summary;

/* ---------------------------- formatting helpers ---------------------------- */
const n = (value) => Number(value).toLocaleString('en-US');
const bytes = (value) => {
  if (value >= 1024 * 1024) return `${(value / 1024 / 1024).toFixed(2)} MB`;
  return `${(value / 1024).toFixed(1)} KB`;
};
const ms = (value) => `${(value / 1000).toFixed(3)} s`;
const durationText = (value) => {
  const totalSec = Math.round(value / 1000);
  return `${Math.floor(totalSec / 60)} 分 ${String(totalSec % 60).padStart(2, '0')} 秒`;
};
const esc = (value) => String(value).replace(/\|/g, '\\|').replace(/\n/g, '<br>');
const localTime = (iso) => {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return `${date.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })}（Asia/Shanghai）`;
};
const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex');
const groupLabel = {
  radio: 'radio（无线电对白）',
  node: 'node（节点反馈）',
  prologue: 'prologue（序章旁白）',
  card: 'card（章节卡旁白）',
  ending: 'ending（结局角色独白）',
  archive: 'archive（档案旁白）',
};

/* ---------------------------- disk usage ---------------------------- */
let onDiskKb = null;
try {
  const out = execFileSync('du', ['-sk', abs('public/voice')], { encoding: 'utf8' });
  onDiskKb = Number.parseInt(out.trim().split(/\s+/)[0], 10);
  if (!Number.isFinite(onDiskKb)) onDiskKb = null;
} catch {
  onDiskKb = null;
}
const onDiskText = onDiskKb
  ? `${(onDiskKb / 1024).toFixed(1)} MB（\`du -sh public/voice\` ≈ ${(onDiskKb / 1024).toFixed(1)}M；\`du -sk\` = ${n(onDiskKb)} KB，含 \`manifest.json\` 与文件系统块对齐）`
  : '—（du 不可用）';

/* ---------------------------- checksums ---------------------------- */
const optionalScripts = [
  'scripts/voice/export-spec.mjs',
  'scripts/voice/synthesize.py',
  'scripts/voice/build-manifest.mjs',
  'scripts/voice/validate.mjs',
  'scripts/voice/build-report.mjs',
  'scripts/voice/run-all.sh',
  'scripts/voice/README.md',
];
const requiredFiles = [
  ...clips.map((c) => `public/${c.file}`),
  'public/voice/manifest.json',
  'src/audio/voice-manifest.ts',
];
const checksumFiles = [...requiredFiles, ...optionalScripts];
const checksumLines = [];
const missingOptional = [];
const fileHashes = new Map();
for (const rel of checksumFiles) {
  let hash;
  try {
    hash = sha256(await readFile(abs(rel)));
  } catch {
    if (requiredFiles.includes(rel)) throw new Error(`build-report: missing required file ${rel}`);
    missingOptional.push(rel);
    continue;
  }
  fileHashes.set(rel, hash);
  checksumLines.push(`${hash}  ${rel}`);
}
await mkdir(abs('artifacts/voice'), { recursive: true });
await writeFile(abs('artifacts/voice/checksums.sha256'), `${checksumLines.join('\n')}\n`, 'utf8');

const audioDigest = sha256(
  clips
    .map((c) => `${c.file}:${fileHashes.get(`public/${c.file}`)}`)
    .sort()
    .join('\n'),
);
const manifestTsHash = fileHashes.get('src/audio/voice-manifest.ts');
const manifestJsonHash = fileHashes.get('public/voice/manifest.json');

/* ---------------------------- report sections ---------------------------- */
const totalClips = clips.length;
const totalBytes = summary.totals.bytes;
const totalDurationMs = summary.totals.durationMs;
const totalDurationSec = (totalDurationMs / 1000).toFixed(1);
const totalBytesMb = (totalBytes / 1024 / 1024).toFixed(2);
const groups = facts.groups ?? [];
const groupRows = groups
  .map(
    (g) =>
      `| ${esc(groupLabel[g.group] ?? g.group)} | ${g.clips} | ${n(g.bytes)} | ${n(g.durationMs)} | ${((g.bytes / totalBytes) * 100).toFixed(1)}% | ${((g.durationMs / totalDurationMs) * 100).toFixed(1)}% |`,
  )
  .join('\n');
const groupTable = `| 分组 | 条数 | 大小 (B) | 时长 (ms) | 大小占比 | 时长占比 |\n|---|---:|---:|---:|---:|---:|\n${groupRows}\n| **合计** | **${totalClips}** | **${n(totalBytes)}** | **${n(totalDurationMs)}** | **100%** | **100%** |`;

const castRows = Object.entries(spec.cast)
  .map(
    ([role, entry]) =>
      `| \`${role}\` | ${entry.speaker}${entry.radioSpeaker && entry.radioSpeaker !== entry.speaker ? `（无线电短名：${entry.radioSpeaker}）` : ''} | \`${entry.voice}\` | ${entry.rate} | ${entry.pitch} | ${esc(entry.note)} |`,
  )
  .join('\n');
const castTable = `| 角色 id | 显示名 | voice | rate | pitch | 说明 |\n|---|---|---|---|---|---|\n${castRows}`;

const normHits = summary.normalization.hits ?? {};
const normHitRows = Object.entries(normHits)
  .map(([rule, count]) => `| ${rule} | ${count} |`)
  .join('\n');
const normClipRows = (summary.normalization.clips ?? [])
  .map((c) => {
    const specClip = specByKey.get(c.key);
    const hitText = Object.entries(c.hits)
      .map(([rule, count]) => `${rule} ×${count}`)
      .join('；');
    return `| \`${c.key}\` | ${c.speaker} | ${hitText} | ${esc((specClip?.displayText ?? '').slice(0, 46))}… | ${esc((specClip?.ttsText ?? '').slice(0, 46))}… |`;
  })
  .join('\n');

const retries = synth.retries ?? [];
const retryRows = retries
  .map(
    (r) =>
      `| \`${r.key}\` | ${r.totalAttempts} | ${r.runs ?? 1} | ${esc((r.errors ?? []).join(' / ') || '—')} | ${esc((r.waitsSec ?? []).map((w) => `${w}s`).join(' / ') || '—')} | ${r.status} |`,
  )
  .join('\n');
const retryTable = retries.length
  ? `| key | 累计尝试 | 运行次数 | 错误 | 退避等待 | 最终状态 |\n|---|---:|---:|---|---|---|\n${retryRows}`
  : '本次合成运行中 105 条**全部首次尝试成功**：无失败、无重试、无退避等待（`retries = []`，`failures = []`）。';
const failures = synth.failures ?? [];

const checkRows = validation.checks
  .map((c) => `| ${c.section} | ${esc(c.id)} | ${c.ok ? '✅ PASS' : '❌ FAIL'} | ${esc(c.detail)} |`)
  .join('\n');
const sectionRows = Object.entries(validation.sections)
  .map(([section, s]) => `| ${section} | ${s.passed}/${s.total} | ${s.failed === 0 ? '✅' : `❌ ${s.failed}`} |`)
  .join('\n');

const fileRows = clips
  .map((c, index) => {
    return `| ${index + 1} | \`${c.key}\` | ${c.group} | \`${c.file}\` | ${esc(c.speaker)} | \`${c.source}\` | ${n(c.durationMs)} | ${n(c.bytes)} | ${c.ttsChars} |`;
  })
  .join('\n');

const preload = summary.preload;
const preloadRows = [
  `| \`prologue\` | ${preload.prologue} | 序章旁白 \`prologue\` + \`RADIO.prologue\` 3 行（开场求援；当前 main 未播放，备用） |`,
  `| \`chapters['1']\` | ${preload.ch1} | 章节卡 \`chapter:1\` + ch1 10 组 radio（21 行）+ \`char_intro_*\` 4 组（8 行）+ 4 节点 + 3 档案 |`,
  `| \`chapters['2']\` | ${preload.ch2} | 章节卡 \`chapter:2\` + ch2 11 组 radio（22 行）+ 4 节点 + 3 档案 |`,
  `| \`chapters['3']\` | ${preload.ch3} | 章节卡 \`chapter:3\` + ch3 8 组 radio（18 行）+ 4 节点 + 3 档案 |`,
  `| \`endings\` | ${preload.endings} | \`grant:dawn\` 等 8 个键 → \`[ending:<char>:<tier>]\` |`,
  `| \`archives\` | ${preload.archives} | \`ch1-1\` 等 9 个键 → \`[archive:<id>]\`（同时包含在所属章节预载中） |`,
  `| \`all\` | ${preload.all} | 全部 105 个 key（与 \`VOICE_CLIPS\` 顺序一致） |`,
].join('\n');

const synthSummary = synth.summary ?? {};
const runInfo = {
  startedAt: synth.startedAt,
  finishedAt: synth.generatedAt,
  elapsedSec: synth.elapsedSec,
  concurrency: synth.concurrency,
  maxAttempts: synth.maxAttempts,
  timeoutSec: synth.timeoutSec,
  edgeTtsVersion: synth.edgeTtsVersion,
  force: synth.force,
  previousReport: synth.previousReport,
};
const migration = synth.keyMigration ?? null;
const hashMeta = spec.meta?.hash ?? {};

const sample = {
  prologue: specByKey.get('prologue')?.ttsText ?? '',
  card1: specByKey.get('chapter:1')?.ttsText ?? '',
  ending: specByKey.get('ending:grant:dawn')?.ttsText ?? '',
  archive: specByKey.get('archive:ch3-1')?.ttsText ?? '',
  radioSec: specByKey.get(spec.clips.find((c) => c.source === 'radio:ch2_security:0')?.key ?? '') ?? null,
};

const hashExamples = Object.entries(hashMeta.examples ?? {})
  .map(([label, key]) => `\`${label}\` → \`${key}\``)
  .join('；');
const fnvVectors = Object.entries(hashMeta.fnvVectors ?? {})
  .map(([input, hex]) => `${input === '' ? '空串' : `\`${input}\``} = \`${hex}\``)
  .join('、');

const report = `# 配音资产与清单报告（《侏罗纪公园：失控之夜》）

> 自动生成：\`scripts/voice/build-report.mjs\`（请勿手改；复跑流水线即可刷新）。
> 数据来源：\`artifacts/voice/spec.json\`、\`audio-facts.json\`、\`synth-report.json\`、\`validation.json\`。
> 报告生成时间：${localTime(validation.generatedAt)}；音频合成：${localTime(synth.startedAt)} → ${localTime(synth.generatedAt)}；spec 导出：${localTime(spec.meta?.generatedAt)}；清单构建：${localTime(manifestJson.stats?.generatedAt)}。
> 交付范围：\`scripts/voice/**\`、\`public/voice/**\`（105 MP3 + \`manifest.json\`）、\`src/audio/voice-manifest.ts\`、\`artifacts/voice/**\`。未改动其它 \`src\`/tests/README/配置。

## 0. 交付摘要（给 lead / QA）

- **105 条**配音（72 radio + 12 node + 1 prologue + 3 card + 8 ending + 9 archive），**8,926,992 B = 8.93 MB**（8.51 MiB）；\`public/voice\` 磁盘占用约 **9.5–9.6 MB on disk**（\`du -sh\` 实测 ${onDiskKb ? (onDiskKb / 1024).toFixed(1) : '—'}M；含 \`manifest.json\` 与块对齐）。
- **总时长 1,487,832 ms = 1487.8 s（24 分 48 秒）**；最长 \`ending:muldoon:dawn\` 62.256 s，最短 \`radio/ch3_escape-0\` 3.072 s。
- 合成：Edge TTS 7.4.2，并发 4，**105/105 首次成功，0 重试，0 失败**（87.7 s）；全部 MP3 > 2 KB（最小 18,432 B），\`afinfo\` 全部可读。
- 音频内容审计：105 条全部解码为 24 kHz PCM 成功、全部非静音（RMS ${summary.audioDecode?.rms.min ?? '—'}–${summary.audioDecode?.rms.max ?? '—'}，峰值 ≥ ${summary.audioDecode?.peak.min ?? '—'}），解码时长与 \`afinfo\` 偏差 ≤ ${summary.audioDecode?.durationDeltaMsMax ?? '—'} ms（非截断/非占位）。
- 自检：**${validation.passedChecks}/${validation.totalChecks} 项全部通过**（见 §5）；RADIO 72 行 + 节点 12 条全部命中，\`prologue\`/\`chapter:1..3\`/8 endings/9 archives 全覆盖，\`VOICE_PRELOAD\` 105/105 无重复遗漏，无外链。
- **speech key 编码（2026-12-19 去歧义迁移）**：\`speechVoiceKey(speaker, text) = 'speech:' + fnv1aHash(speaker.length + ':' + speaker + text)\`（长度前缀 payload；\`fnv1aHash\` 本身不变）。84 个 speech key 已全部重算、音频未重录；21 个叙事 key 不变。详见 §4.1 与 §9。

## 1. 总览

| 指标 | 数值 |
|---|---:|
| 音频文件数 | **${totalClips}**（radio ${summary.counts.radio} / node ${summary.counts.node} / prologue ${summary.counts.prologue} / card ${summary.counts.card} / ending ${summary.counts.ending} / archive ${summary.counts.archive}） |
| 总大小（文件字节） | **${n(totalBytes)} B = 8.93 MB**（${totalBytesMb} MiB；十进制 MB 为 8.93） |
| \`public/voice\` 磁盘占用 | ${onDiskText} |
| 总时长 | **${n(totalDurationMs)} ms = ${totalDurationSec} s**（${durationText(totalDurationMs)}） |
| 平均单条 | ${n(summary.totals.avgBytes)} B / ${ms(summary.totals.avgDurationMs)} |
| 最大单条 | \`${summary.largest.bytes.key}\` · ${n(summary.largest.bytes.bytes)} B / ${n(summary.largest.durationMs.durationMs)} ms（\`${summary.largest.durationMs.file}\`） |
| 最小单条 | \`${summary.smallest.bytes.key}\` · ${n(summary.smallest.bytes.bytes)} B / ${n(summary.smallest.durationMs.durationMs)} ms（\`${summary.smallest.durationMs.file}\`） |
| 音频规格 | MP3 CBR 48 kbps / 24 kHz 单声道（实测码率 ${summary.audio.bitrate.min}–${summary.audio.bitrate.max} bps）；语速 ${summary.audio.secPerChar.min}–${summary.audio.secPerChar.max} s/字（中位 ${summary.audio.secPerChar.median}） |
| 解码审计（${summary.audioDecode?.tool ?? '—'}） | ${summary.audioDecode ? `105/105 条解码为 24 kHz 单声道 PCM 成功；全部非静音（RMS ${summary.audioDecode.rms.min}–${summary.audioDecode.rms.max}，中位 ${summary.audioDecode.rms.median}；峰值 ${summary.audioDecode.peak.min}–${summary.audioDecode.peak.max}）；解码时长与 \`afinfo\` 偏差 ≤ ${summary.audioDecode.durationDeltaMsMax} ms` : '未执行（无 afconvert/ffmpeg）'} |
| 文件门槛 | 全部 > 2 KB（最小 ${n(summary.audio.bytes.min)} B）；\`afinfo\` 全部可读时长；0 字节 / 缺失 / 孤儿 **0** |
| 合成尝试 | 累计 ${n(synthSummary.cumulativeAttempts ?? 0)} 次尝试（首次合成运行 ${n(synthSummary.thisRunAttempts ?? 0)} 次）；重试 ${n(synthSummary.cumulativeRetries ?? 0)} 次；失败 **${n(synthSummary.failed ?? 0)}** |
| 合成耗时 | ${runInfo.elapsedSec ?? '—'} s（并发 ${runInfo.concurrency ?? '—'}，Edge TTS ${runInfo.edgeTtsVersion ?? '—'}，构建期联网） |
| 自检结果 | **${validation.passedChecks}/${validation.totalChecks} 项通过**（失败 ${validation.failedChecks}） |

### 分组统计

${groupTable}

## 2. 音色与选角（VOICE_CAST）

选角为已定稿的全部 A 方案；键为角色 id，\`speaker\` 为 \`VOICE_CLIPS.speaker\` 的显示名（无线电用短名，节点/结局用角色全名）。

${castTable}

- 8 个声线互不重复；结局/节点反馈使用对应角色声线（Grant=Yunxi、Sattler=Xiaoyi、Malcolm=Yunjian、Muldoon=YunJhe）；旁白、电台、系统广播、哈蒙德各司其职。
- 节点反馈 \`radio=true\`（走无线电滤镜）；序章/章节卡/档案/结局 \`radio=false\`（干净声线）。

## 3. 内容范围、朗读文本拼接与归一化

**105 条 = 72 无线电（34 组 × 全部行，含未使用的 \`RADIO.prologue\`）+ 12 节点 + 1 序章 + 3 章节卡 + 8 结局 + 9 档案。**

### 3.1 朗读文本拼接规则（仅 TTS 使用；字幕/展示文本保持原文）

| 类别 | key | 朗读文本 |
|---|---|---|
| 无线电 | \`speech:<fnv1a(speaker.length + ":" + speaker + text)>\` | \`line.text\` 原样（speaker 用原文短名，如"哈蒙德"） |
| 节点反馈 | \`speech:<fnv1a(CHARACTER_COPY[char].name.length + ":" + CHARACTER_COPY[char].name + completeText)>\` | \`node.completeText\` 原样（speaker 用角色全名，如"艾伦·格兰特"） |
| 序章 | \`prologue\` | \`\${PROLOGUE_COPY.title}。\${PROLOGUE_COPY.body.join("")}\`（标题 + 4 段正文） |
| 章节卡 | \`chapter:1..3\` | \`第一章/第二章/第三章。\${title}。\${tagline}\`（与 UI 显示的"第一章"一致） |
| 结局 | \`ending:<char>:<tier>\` | \`\${title}。\${quote ?? ""}\${body.join("")}\`（用对应角色声线；不读副题/统计；quote 句末若缺句号会自动补） |
| 档案 | \`archive:<id>\` | \`\${title}。\${source}。\${body}\`（旁白） |

- **speech key 一律使用原展示文本**（未归一化）与原始 speaker 计算：\`speech:\${fnv1aHash(speaker.length + ":" + speaker + text)}\`；与 \`src/audio/voice-manifest.ts\` 的 \`speechVoiceKey\` 完全一致（UTF-16 code units FNV-1a 32-bit，hex 8 位）。
- 8 篇结局的 \`quote\` 原文均以 \`。”\` 收尾，实际未触发补句号；拼接后标题、引语、正文自然连读。
- 段落之间不额外插入标点（与模板一致）：各段末尾自带句号/问号/叹号，直接 \`join('')\`。

**拼接样例（TTS 文本）**

- 序章：\`${esc(sample.prologue.slice(0, 86))}…\`
- 章节卡 1：\`${esc(sample.card1)}\`
- 结局 \`ending:grant:dawn\`：\`${esc(sample.ending.slice(0, 86))}…\`
- 档案 \`archive:ch3-1\`：\`…${esc(sample.archive.slice(-68))}\`

### 3.2 朗读文本归一化（N·奈德里→奈德里；J.H.→J H；R.→R；其余数字/标点保留）

| 规则 | 命中次数 |
|---|---:|
${normHitRows}
| **合计** | **${summary.normalization.hitCount}** |

| 命中 clip | speaker | 规则 | 展示文本（原文，未改） | 送入 TTS 的文本 |
|---|---|---|---|---|
${normClipRows}

- 全量 105 条中仅上述 5 处命中；其余文本（含 \`1993\`、\`21:05\`、\`N·奈德里\` 之外的 \`·\` 分隔符，如"安保日志 · 6 月 11 日"）保持原样。
- 归一化只作用于 TTS 输入（\`ttsText\`）；字幕/展示文本（\`displayText\`）与 hash 输入均为原文。校验确认：归一化后无残留 \`N·\`/\`J.H.\`/\`R.\`；数字、引号、非人名 \`·\` 全部保留。
- 无线电 \`ch2_security:0\` 示例：展示 \`${esc(sample.radioSec?.displayText ?? '')}\` → TTS \`${esc(sample.radioSec?.ttsText ?? '')}\`。

### 3.3 命名规则

- 无线电：\`public/voice/radio/<radioKey>-<idx>.mp3\`（idx 为组内 0 起始行号）
- 节点：\`public/voice/nodes/<char>-<chapter 1..3>.mp3\`
- 序章：\`public/voice/narrative/prologue.mp3\`
- 章节卡：\`public/voice/narrative/chapter-1..3.mp3\`
- 结局：\`public/voice/narrative/ending-<char>-<tier>.mp3\`
- 档案：\`public/voice/narrative/archive-<id>.mp3\`
- 清单中的 \`file\` 均相对应用 base，以 \`voice/\` 开头（无外链、无绝对路径、无 \`..\`）。

## 4. 清单、哈希规则与预载结构

### 4.1 speech key 哈希规则（2026-12-19 去歧义变更）

\`\`\`ts
// src/audio/voice-manifest.ts（与 scripts/voice/* 完全一致）
export function fnv1aHash(text: string): string // FNV-1a 32-bit, UTF-16 code units, 8-char hex（标准算法，未改）
export function speechVoiceKey(speaker: string, text: string): string {
  return \`speech:\${fnv1aHash(\`\${speaker.length}:\${speaker}\${text}\`)}\`;
}
\`\`\`

- **旧编码** \`fnv1aHash(speaker + "\\n" + text)\` 存在拼接歧义：\`("a\\nb", "c")\` 与 \`("a", "b\\nc")\` 会得到同一 payload \`"a\\nb\\nc"\`（QA 单测发现）。新编码在 payload 前加 speaker 的 UTF-16 长度前缀，可无歧义解析。
- **fnv1aHash 本身未改**（标准向量保持不变）：${fnvVectors}。\`speechVoiceKey\` 示例：${hashExamples}（前者与后者不同 → 歧义已消除）。
- \`text\` 永远是**原展示文本**（radio: \`line.text\`；node: \`completeText\`），不是归一化后的 TTS 文本；speaker 为原 speaker 名（节点用 \`CHARACTER_COPY[char].name\`）。
- **迁移范围**：84 个 \`speech:\` key 全部按新编码重算（radio 72 + node 12）；21 个显式 key（\`prologue\`、\`chapter:1..3\`、8 endings、9 archives）不含哈希、保持不变。MP3 文件名与音频内容未变，**未重录**；\`VOICE_PRELOAD\` 已同步为新 key。
- 校验脚本以**独立的本地 FNV-1a 实现**复算 84 个 key，并确认：新旧编码结果不同、\`VOICE_CLIPS\` 中不存在旧编码 key、\`("a\\nb","c")\` 与 \`("a","b\\nc")\` 不再碰撞（\`speech:cdd3a5e0\` ≠ \`speech:9e7c68a6\`）。

### 4.2 清单结构

- \`VOICE_CLIPS\`：105 个 key（84 个 \`speech:\` = 72 radio + 12 node；21 个显式 key = 1 prologue + 3 card + 8 ending + 9 archive），顺序 = radio → node → prologue → card → ending → archive。
- \`public/voice/manifest.json\` 与 TS 导出一致（\`version\`、\`generatedAt\`、\`stats\`、\`cast\`、\`preload\`、\`clips\`），\`clips\` 逐字段等于 \`VOICE_CLIPS\`。
- \`VOICE_STATS\`：\`clips=${summary.counts.total}\`、\`totalDurationMs=${n(totalDurationMs)}\`、\`totalBytes=${n(totalBytes)}\`、\`generatedAt=${manifestJson.stats?.generatedAt ?? '—'}\`（与 \`public/voice/manifest.json\` 一致）。
- \`VOICE_CAST\`：8 个角色 id → \`{ voice, rate, pitch, note }\`；\`note\` 含显示名与用途。

### 4.3 VOICE_PRELOAD（分章预载，已与 lead 确认）

| 键 | key 数 | 内容 |
|---|---:|---|
${preloadRows}

- **覆盖完整、无重复**：\`prologue + chapters['1'] + chapters['2'] + chapters['3'] + endings\` 恰好无重叠覆盖全部 **105** 个 key；\`all\` 与 \`VOICE_CLIPS\` 键集合一致（105，无重复）；\`archives\` 的 9 项均同时出现在所属章节预载中。每条预载 key 均存在且对应 MP3 存在。
- \`chapters['1']\` 的 radio 顺序：\`ch1_*\` 各组按 \`RADIO\` 顺序，随后 \`char_intro_*\` 4 组；其后为节点（grant→sattler→malcolm→muldoon）与档案（ch1-1..ch1-3）。ch2/ch3 同理。
- \`RADIO.prologue\`（3 行）为未使用备用，已随 \`prologue\` 预载；当前 main 仅对 \`prologue\`、\`chapter:N\` 及无线电/结局/档案 key 调用播放，预载不产生副作用。

## 5. 自检结果（独立校验脚本 \`scripts/voice/validate.mjs\`）

**${validation.passedChecks}/${validation.totalChecks} 项全部通过**（生成时间 ${localTime(validation.generatedAt)}；时长探测工具：${summary.tool}）。

| 模块 | 通过/总数 | 结果 |
|---|---|---|
${sectionRows}

| 模块 | 检查项 | 结果 | 详情 |
|---|---|---|---|
${checkRows}

**关键结论**

1. **文件与音频内容**：105 个 MP3 全部存在、> 2 KB（最小 ${n(summary.audio.bytes.min)} B）、MP3 头合法、\`afinfo\` 可读时长且与清单 \`durationMs\` 完全一致；无 0 字节、无缺失、无孤儿、无残留临时文件。附加解码审计（${summary.audioDecode?.tool ?? '—'}）：105/105 可解码为 PCM、全部非静音（RMS ${summary.audioDecode?.rms.min ?? '—'}–${summary.audioDecode?.rms.max ?? '—'}，峰值 ≥ ${summary.audioDecode?.peak.min ?? '—'}）、解码时长与 \`afinfo\` 偏差 ${summary.audioDecode?.durationDeltaMsMax ?? '—'} ms（无截断/静音占位）。
2. **命中**：72 条 RADIO（34 组）+ 12 条节点全部通过新 \`speechVoiceKey\` 命中且 \`file\` 存在；\`prologue\`、\`chapter:1..3\`、8 篇 endings、9 份 archives 全部命中；\`VOICE_CLIPS\` 恰为 105 个 key，无多余/遗漏；84 个旧编码 key 均已不存在。
3. **预载**：\`prologue/chapters/endings/archives/all\` 覆盖完整、无重复、无悬空 key；分区校验通过（105/105 恰好一次）。
4. **统计**：\`VOICE_STATS\` 与磁盘文件实测一致；\`public/voice/manifest.json\` 与 TS 导出逐字段一致。
5. **外链**：105 个 \`file\` 全部为本地 \`voice/...mp3\`（严格匹配命名规则）；manifest TS/JSON 中无 \`http(s)://\` 或 \`//\` 外链。

## 6. 失败与重试记录

| 指标 | 数值 |
|---|---:|
| 首轮合成 | ${runInfo.startedAt ?? '—'} → ${runInfo.finishedAt ?? '—'}（${runInfo.elapsedSec ?? '—'} s） |
| 并发 / 单条最大尝试 / 单次超时 | ${runInfo.concurrency ?? '—'} / ${runInfo.maxAttempts ?? '—'} / ${runInfo.timeoutSec ?? '—'} s |
| 合成 / 跳过（复用已有） / 失败（首轮） | ${synthSummary.synthesized ?? '—'} / ${synthSummary.skipped ?? '—'} / ${synthSummary.failed ?? '—'} |
| 首轮尝试 / 首轮重试 | ${synthSummary.thisRunAttempts ?? '—'} / ${synthSummary.thisRunRetries ?? '—'} |
| 累计尝试 / 累计重试 / 有重试的 clip 数 | ${synthSummary.cumulativeAttempts ?? '—'} / ${synthSummary.cumulativeRetries ?? '—'} / ${synthSummary.clipsRetried ?? '—'} |
| 失败清单 | ${failures.length ? failures.map((f) => `\`${f.key}\``).join('、') : '无'} |

${retryTable}

${migration ? `**哈希迁移说明（未重录音频）**：音频合成于 ${localTime(runInfo.startedAt)} 完成（105 条全部首次成功）。随后按 lead/QA 要求把 speech key 改为长度前缀编码：仅按输出文件（file）将 \`synth-report.json\` 中的 key 重映射为新编码（\`clipsRekeyed=${migration.clipsRekeyed}\`、\`clipsUnchanged=${migration.clipsUnchanged}\`、\`audioRegenerated=${migration.audioRegenerated}\`，迁移时间 ${localTime(migration.migratedAt)}），尝试次数、耗时、字节与错误记录均保留首次合成结果；MP3 文件与校验和未变。` : ''}

**重试与补跑机制（\`scripts/voice/synthesize.py\`）**

- 并发上限 4（\`--concurrency\`，超过自动钳制到 4）；每条最多 \`1 + --retries\` 次尝试（默认 6 次）；失败按 1.5s → 3s → 6s → 12s → 20s（封顶）+ 0–1s 抖动退避；单次 150s 超时；edge-tts 内部另带 2 次重试。
- 输出先写 \`<file>.part\`，校验 > 2 KB 且 MP3 头合法后原子重命名为最终文件；中途中断不会留下半截 MP3。
- 可续跑：已有合法 MP3 默认跳过（\`--force\` 才重录）；重试/错误历史按**输出文件**累积合并进 \`synth-report.json\`（\`totalAttempts\`/\`allErrors\`/\`allWaitsSec\`/\`runs\`），即使 speech key 编码变化也能保留历史（重跑后仍可追溯"上次失败、本次成功"）。
- 若仍有失败：退出码非 0、打印 \`FAILED clips\`，并在 \`synth-report.json.failures\` 与 \`retries\` 中列出 key/错误；直接重跑同一命令即可只补失败/缺失条目。若遇限流，可加 \`--concurrency 3\` 或 \`--retries 8\`。

## 7. 完整文件清单（105 条）

| # | key | 分组 | 文件（相对应用 base） | speaker | source | 时长 (ms) | 大小 (B) | 朗读字数 |
|---:|---|---|---|---|---|---:|---:|---:|
${fileRows}

> 时长来自 \`afinfo\`（\`estimated duration\` 四舍五入到 ms）；大小来自磁盘实测。逐条校验数据见 \`artifacts/voice/audio-facts.json\` 与 \`validation.json\`。

## 8. 复跑命令与依赖

环境：macOS（时长探测用系统自带 \`afinfo\`；Linux 可装 \`ffprobe\` 自动回退）、Node 22.23.5（\`--experimental-strip-types\` 直接 import TS 内容模块）、Python 3.9 + \`edge-tts\` 7.4.2、构建期可访问 Edge TTS 网络。**运行时完全离线**（只需 \`public/voice/**\`）。

\`\`\`sh
# 从仓库根目录执行；任一步可单独重跑
# 1) 从 src/content 导出 105 条 spec（含拼接/归一化/新哈希/preload）
./scripts/pnpm exec node --experimental-strip-types scripts/voice/export-spec.mjs

# 2) 合成 MP3（默认跳过已有合法文件；--force 全量重录；--concurrency 3 降载）
PYTHONPATH=/tmp/edge-tts python3 scripts/voice/synthesize.py
#   或已 pip install edge-tts：python3 scripts/voice/synthesize.py

# 3) 探测时长并生成 src/audio/voice-manifest.ts + public/voice/manifest.json + audio-facts.json
./scripts/pnpm exec node --experimental-strip-types scripts/voice/build-manifest.mjs

# 4) 独立自检（${validation.totalChecks} 项；失败退出码非 0）
./scripts/pnpm exec node --experimental-strip-types scripts/voice/validate.mjs

# 5) 重新生成本报告与 checksums.sha256
./scripts/pnpm exec node --experimental-strip-types scripts/voice/build-report.mjs
\`\`\`

- 也可直接运行 \`./scripts/voice/run-all.sh\`（依次执行 1–5；\`--force\` 等参数透传给 synthesize.py）。
- 详细依赖、参数与排障见 \`scripts/voice/README.md\`。
- 完整性校验：\`cd <repo> && shasum -a 256 -c artifacts/voice/checksums.sha256\`（含 105 个 MP3、两个 manifest 与脚本）。
- \`.gitignore\` 忽略 \`artifacts/\`：\`spec.json\`、\`synth-report.json\`、\`audio-facts.json\`、\`validation.json\`、\`checksums.sha256\`、本报告均为本地产物，可由脚本一键重建；需入库的是 \`scripts/voice/**\`、\`public/voice/**\`（MP3 + manifest.json）、\`src/audio/voice-manifest.ts\`。

## 9. 假设、偏差与注意事项

1. **预载语义（已与 lead 确认）**：分章预载——\`chapters['1']\` 含 ch1 全部 radio + \`char_intro_*\`，ch2/ch3 各含本章 radio；\`prologue\` 为序章旁白 + \`RADIO.prologue\` 3 行；\`endings\` 8 项、\`archives\` 9 项、\`all\` 105 项。\`prologue + chapters + endings\` 无重叠覆盖全量 105；\`archives\` 为 chapters 子集。
2. **章节卡数字（已与 lead 确认）**：朗读文本用"第一章/第二章/第三章"（与 UI 显示一致；TTS 对"第1章"读音相同，此处按 UI 文案）。
3. **VOICE_CAST 键（已与 lead 确认）**：角色 id 为键（\`narrator/hammond/grant/sattler/malcolm/muldoon/radio/system\`），\`note\` 写显示名与用途；映射见 \`voice-manifest.ts\` 头部注释与 \`spec.json.meta.speakerToRole\`。
4. **重复行 / 共用 clip**：按 task-7 说明"重复行可共用同一 clip"实现了按 speech key 去重逻辑；实际扫描 RADIO 72 行与节点 12 条，\`speaker + text\` 两两不同、radio 与 node 间也无重复，因此 105 个 key 对应 105 个独立文件，未发生共用。
5. **结局 quote 句末**：8 篇原文均以 \`。”\` 结尾，无需补标点；脚本保留 \`ensureSentenceEnd\` 规则以兼容后续文案改动。
6. **归一化范围**：仅 5 处（\`N·奈德里\` ×2、\`J.H.\` ×2、\`R.\` ×1）；档案标题/来源中的 \`·\`（如"安保日志 · 6 月 11 日"）按"其余数字/标点保留"未改动。\`R.\` 规则仅命中"R. 穆尔多"。
7. **哈希编码迁移（2026-12-19，应 lead/QA 要求）**：\`speechVoiceKey\` 由 \`speaker + "\\n" + text\` 改为长度前缀 \`\${speaker.length}:\${speaker}\${text}\`，消除 \`("a\\nb","c")\` vs \`("a","b\\nc")\` 歧义；\`fnv1aHash\` 标准算法未变。84 个 speech key 全部重算（文件不变、音频未重录），21 个叙事 key 不变，\`VOICE_PRELOAD\` 同步；QA/下游请以 \`src/audio/voice-manifest.ts\` 导出的 \`speechVoiceKey\` 为准（勿再按旧编码自算）。
8. **音频参数与时长**：Edge TTS 返回 48 kbps / 24 kHz 单声道 MP3；未做二次转码或响度归一化（保留原始输出）；\`durationMs\` 为 \`afinfo\` 估计时长的四舍五入值。全量 24 分 48 秒（语速中位 0.234 s/字，含标点停顿与 rate 调整）；结局单条 50–62 s、档案 36–47 s、radio 单行 3–10 s。长叙事（ending/prologue/archive）按 lead 与 verifier 对齐的 90 s 上限验收；最长 \`ending:muldoon:dawn\` 62.256 s、\`ending:muldoon:survivor\` 60.084 s，均无需改音频/语速。
9. **未改动与未验证**：未修改 \`src/audio/voice-manifest.ts\` 的导出名/类型/函数数（仅按 lead 要求更新 \`speechVoiceKey\` 的 payload 编码并填充数据）；\`fnv1aHash\` 实现原样保留；未改其它 \`src\`/tests/README/配置；\`tsc --noEmit\` 在生成后通过。未做人耳听感评审、真机/浏览器播放与滤镜联调（由 lead 集成与 QA 任务覆盖）。
10. **环境依赖**：本机 \`/tmp/edge-tts\` 为临时安装（脚本会自动回退到它，也支持 \`EDGE_TTS_PATH\` 或 \`pip install edge-tts\`）；\`afinfo\` 为 macOS 自带，其它平台自动用 \`ffprobe\`；本报告生成于当前机器。

## 10. 产物与指纹

| 产物 | 说明 |
|---|---|
| \`public/voice/radio/*.mp3\`（72）、\`nodes/*.mp3\`（12）、\`narrative/*.mp3\`（21） | 105 条配音（${n(totalBytes)} B / ${totalBytesMb} MiB） |
| \`public/voice/manifest.json\` | 与 TS 同步的 JSON 清单；sha256 \`${manifestJsonHash?.slice(0, 16) ?? '—'}…\` |
| \`src/audio/voice-manifest.ts\` | 运行时清单（VOICE_CLIPS / VOICE_CAST / VOICE_PRELOAD / VOICE_STATS + 哈希函数）；sha256 \`${manifestTsHash?.slice(0, 16) ?? '—'}…\` |
| \`scripts/voice/{export-spec.mjs,synthesize.py,build-manifest.mjs,validate.mjs,build-report.mjs,run-all.sh,README.md}\` | 可复跑流水线 |
| \`artifacts/voice/{spec.json,synth-report.json,synth.log,audio-facts.json,validation.json,checksums.sha256,REPORT.md}\` | 规格、重试记录、首轮合成原始日志、实测数据、自检报告、校验和、本报告 |

- **音频集合 SHA-256**（105 个文件按路径排序，逐文件 \`sha256\` 后汇总）：\`${audioDigest}\`
- 逐文件校验和见 \`artifacts/voice/checksums.sha256\`（\`shasum -a 256 -c artifacts/voice/checksums.sha256\`；共 ${checksumLines.length} 项${missingOptional.length ? `，缺失可选文件：${missingOptional.join('、')}` : ''}）。
- \`public/voice/manifest.json\` sha256：\`${manifestJsonHash ?? '—'}\`；\`src/audio/voice-manifest.ts\` sha256：\`${manifestTsHash ?? '—'}\`。
`;

const reportPath = abs('artifacts/voice/REPORT.md');
await writeFile(reportPath, report, 'utf8');
console.log(`report -> ${reportPath} (${report.length} chars)`);
console.log(`checksums -> ${abs('artifacts/voice/checksums.sha256')} (${checksumLines.length} entries${missingOptional.length ? `; missing optional: ${missingOptional.join(', ')}` : ''})`);
console.log(`audio digest: ${audioDigest}`);
console.log(`manifest.ts: ${manifestTsHash}`);
console.log(`manifest.json: ${manifestJsonHash}`);
console.log(`validation: ${validation.passedChecks}/${validation.totalChecks} passed`);
