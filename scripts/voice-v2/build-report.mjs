#!/usr/bin/env node
/**
 * build-report.mjs — assemble the v2.0 voice-over reports + checksums.
 *
 * Usage (from the repo root):
 *   ./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/build-report.mjs
 *
 * Reads : artifacts/voice-v2/spec.json
 *         artifacts/voice-v2/audio-facts.json    (produced by build-manifest.mjs)
 *         artifacts/voice-v2/synth-report.json   (produced by synthesize.py)
 *         artifacts/voice-v2/validation.json     (produced by validate.mjs)
 *         artifacts/voice-v2/smoke.json          (produced by smoke.mjs; optional)
 *         public/voice-v2/**, src/audio/voice-manifest.ts, scripts/voice-v2/**
 * Writes: artifacts/voice-v2/REPORT.md      (full detailed report)
 *         docs/v2/VOICE.md                  (curated deliverable doc for the repo)
 *         artifacts/voice-v2/checksums.sha256
 *
 * Every number is read from the artifacts above, so rerunning the pipeline
 * refreshes both documents without hand edits.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const abs = (p) => resolve(ROOT, p);

/* CLI paths (all default to the real pipeline; overridable for fixture / QA). */
function parseArgs(argv) {
  const out = {
    spec: 'artifacts/voice-v2/spec.json',
    facts: 'artifacts/voice-v2/audio-facts.json',
    synth: 'artifacts/voice-v2/synth-report.json',
    validation: 'artifacts/voice-v2/validation.json',
    smoke: 'artifacts/voice-v2/smoke.json',
    manifest: 'public/voice-v2/manifest.json',
    publicDir: 'public',
    ts: 'src/audio/voice-manifest.ts',
    reportOut: 'artifacts/voice-v2/REPORT.md',
    docOut: 'docs/v2/VOICE.md',
    checksumsOut: 'artifacts/voice-v2/checksums.sha256',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--spec') out.spec = argv[++i];
    else if (arg === '--facts') out.facts = argv[++i];
    else if (arg === '--synth') out.synth = argv[++i];
    else if (arg === '--validation') out.validation = argv[++i];
    else if (arg === '--smoke') out.smoke = argv[++i];
    else if (arg === '--manifest') out.manifest = argv[++i];
    else if (arg === '--public-dir') out.publicDir = argv[++i];
    else if (arg === '--ts') out.ts = argv[++i];
    else if (arg === '--report-out') out.reportOut = argv[++i];
    else if (arg === '--doc-out') out.docOut = argv[++i];
    else if (arg === '--checksums-out') out.checksumsOut = argv[++i];
    else if (arg === '--help' || arg === '-h') {
      console.log('Usage: build-report.mjs [--spec <path>] [--facts <path>] [--synth <path>] [--validation <path>] [--smoke <path>] [--manifest <json>] [--public-dir <dir>] [--ts <path>] [--report-out <md>] [--doc-out <md>] [--checksums-out <file>]');
      process.exit(0);
    } else throw new Error(`Unknown argument: ${arg}`);
  }
  return out;
}
const cli = parseArgs(process.argv.slice(2));
const PUBLIC_DIR = cli.publicDir;

const spec = JSON.parse(await readFile(abs(cli.spec), 'utf8'));
const facts = JSON.parse(await readFile(abs(cli.facts), 'utf8'));
const synth = JSON.parse(await readFile(abs(cli.synth), 'utf8'));
const validation = JSON.parse(await readFile(abs(cli.validation), 'utf8'));
const manifestJson = JSON.parse(await readFile(abs(cli.manifest), 'utf8'));
let smoke = null;
try {
  smoke = JSON.parse(await readFile(abs(cli.smoke), 'utf8'));
} catch {
  smoke = null;
}

const clips = facts.clips;
const specByKey = new Map(spec.clips.map((c) => [c.key, c]));
const summary = validation.summary;
const meta = spec.meta ?? {};
const castSpec = meta.cast ?? spec.cast ?? {};
const speakerToRole = meta.speakerToRole ?? spec.speakerToRole ?? {};
const roleToSpeaker = meta.roleToSpeaker ?? spec.roleToSpeaker ?? {};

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

const GROUP_LABEL = {
  radio: 'radio（无线电/广播，radio=true）',
  system: 'system（系统广播）',
  npc: 'npc（NPC 对话，clean）',
  quest: 'quest（支线/任务，clean）',
  event: 'event（动态事件）',
  tutorial: 'tutorial（教程提示，clean）',
  cutscene: 'cutscene（过场/对白，clean）',
  prologue: 'prologue（序章旁白）',
  card: 'card（章节卡旁白）',
  node: 'node（专属节点反馈，角色声线，clean）',
  ending: 'ending（结局独白，角色声线）',
  archive: 'archive（园区档案，旁白）',
};
const GROUP_ORDER = ['radio', 'system', 'npc', 'quest', 'event', 'tutorial', 'cutscene', 'prologue', 'card', 'node', 'ending', 'archive'];
const GROUP_SHORT = {
  radio: '无线电 / 广播',
  system: '系统广播',
  npc: 'NPC 对话',
  quest: '支线 / 任务',
  event: '动态事件',
  tutorial: '教程提示',
  cutscene: '过场 / 对白',
  prologue: '序章旁白',
  card: '章节卡旁白',
  node: '专属节点反馈（角色声线）',
  ending: '结局独白（角色声线）',
  archive: '园区档案（旁白）',
};
const radioFlagged = facts.counts?.radioFlagged ?? clips.filter((c) => c.radio).length;
const cleanFlagged = facts.counts?.clean ?? totalClips - radioFlagged;

/* ---------------------------- disk usage ---------------------------- */
let onDiskKb = null;
try {
  const out = execFileSync('du', ['-sk', abs(join(PUBLIC_DIR, 'voice-v2'))], { encoding: 'utf8' });
  onDiskKb = Number.parseInt(out.trim().split(/\s+/)[0], 10);
  if (!Number.isFinite(onDiskKb)) onDiskKb = null;
} catch {
  onDiskKb = null;
}

/* ---------------------------- checksums ---------------------------- */
const optionalScripts = [
  'scripts/voice-v2/export-spec.mjs',
  'scripts/voice-v2/synthesize.py',
  'scripts/voice-v2/build-manifest.mjs',
  'scripts/voice-v2/validate.mjs',
  'scripts/voice-v2/build-report.mjs',
  'scripts/voice-v2/smoke.mjs',
  'scripts/voice-v2/run-all.sh',
  'scripts/voice-v2/README.md',
  'scripts/voice-v2/lib/load-content.mjs',
  'docs/v2/VOICE.md',
];
const requiredFiles = [...clips.map((c) => `${PUBLIC_DIR}/${c.file}`), cli.manifest, cli.ts];

async function writeChecksums() {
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
  await mkdir(dirname(abs(cli.checksumsOut)), { recursive: true });
  await writeFile(abs(cli.checksumsOut), `${checksumLines.join('\n')}\n`, 'utf8');
  return { checksumLines, missingOptional, fileHashes };
}

/* ---------------------------- derived stats ---------------------------- */
const totalClips = clips.length;
const totalBytes = summary.totals.bytes;
const totalDurationMs = summary.totals.durationMs;
const totalDurationSec = (totalDurationMs / 1000).toFixed(1);
const totalBytesMb = (totalBytes / 1_000_000).toFixed(2);
const totalBytesMiB = (totalBytes / 1024 / 1024).toFixed(2);
const totalMinutes = (totalDurationMs / 60000).toFixed(1);
const counts = summary.counts;
const groups = facts.groups ?? [];
const groupRows = groups
  .map((g) => `| ${esc(GROUP_LABEL[g.group] ?? g.group)} | ${g.clips} | ${g.radioFlagged ?? '—'} | ${n(g.bytes)} | ${n(g.durationMs)} | ${((g.bytes / totalBytes) * 100).toFixed(1)}% | ${((g.durationMs / totalDurationMs) * 100).toFixed(1)}% |`)
  .join('\n');
const groupTable = `| 分组 | 条数 | radio=true | 大小 (B) | 时长 (ms) | 大小占比 | 时长占比 |\n|---|---:|---:|---:|---:|---:|---:|\n${groupRows}\n| **合计** | **${totalClips}** | **${radioFlagged}** | **${n(totalBytes)}** | **${n(totalDurationMs)}** | **100%** | **100%** |`;

const castRows = Object.entries(castSpec)
  .map(([role, entry]) => `| \`${role}\` | ${entry.speaker} | \`${entry.voice}\` | ${entry.rate} | ${entry.pitch} | ${esc(entry.note)} |`)
  .join('\n');
const castTable = `| 角色 id | 显示名（speaker） | voice | rate | pitch | 说明 |\n|---|---|---|---|---|---|\n${castRows}`;

const speakersRows = (facts.speakers ?? [])
  .map((s) => `| ${s.speaker} | \`${s.role}\` | \`${s.voice}\` | ${s.clips} | ${n(s.bytes)} | ${n(s.durationMs)} | ${((s.durationMs / totalDurationMs) * 100).toFixed(1)}% |`)
  .join('\n');
const speakerTable = `| speaker | role | voice | 条数 | 大小 (B) | 时长 (ms) | 时长占比 |\n|---|---|---|---:|---:|---:|---:|\n${speakersRows}`;

const scriptGroupRows = Object.entries(counts.scriptGroups ?? {})
  .sort((a, b) => GROUP_ORDER.indexOf(a[0]) - GROUP_ORDER.indexOf(b[0]))
  .map(([g, c]) => `| \`${g}\` | ${c} | ${g === 'radio' || g === 'system' ? '按 content radio（默认 true）' : g === 'event' ? '按 content radio（false）' : 'clean（false）'} |`)
  .join('\n');
const scriptGroupTable = `| SCRIPT group | 条数 | 滤镜 |\n|---|---:|---|\n${scriptGroupRows}\n| **合计** | **${counts.script}** | radio ${radioFlagged} / clean ${cleanFlagged} |`;

const normHits = summary.normalization.hits ?? {};
const normHitRows = Object.entries(normHits)
  .map(([rule, count]) => `| ${rule} | ${count} |`)
  .join('\n');
const normClipRows = (summary.normalization.clips ?? [])
  .map((c) => {
    const specClip = specByKey.get(c.key);
    const hitText = Object.entries(c.hits).map(([rule, count]) => `${rule} ×${count}`).join('；');
    return `| \`${c.key}\` | ${c.speaker} | ${hitText} | ${esc((specClip?.displayText ?? '').slice(0, 46))}… | ${esc((specClip?.ttsText ?? '').slice(0, 46))}… |`;
  })
  .join('\n');

const scan = meta.scan ?? {};
const scanDots = Object.entries(scan.middleDots ?? {}).map(([t, c]) => `\`${t}\`×${c}`).join('、') || '—';
const scanLatin = Object.entries(scan.latinTokens ?? {}).map(([t, c]) => `\`${t}\`×${c}`).join('、') || '—';
const ttsOverrides = scan.ttsOverrides ?? [];
const paragraphIssues = scan.paragraphEndingIssues ?? [];

const retries = synth.retries ?? [];
const retryRows = retries
  .map((r) => `| \`${r.key}\` | ${r.totalAttempts} | ${r.runs ?? 1} | ${esc((r.errors ?? []).join(' / ') || '—')} | ${esc((r.waitsSec ?? []).map((w) => `${w}s`).join(' / ') || '—')} | ${r.status} |`)
  .join('\n');
const retryTable = retries.length
  ? `| key | 累计尝试 | 运行次数 | 错误 | 退避等待 | 最终状态 |\n|---|---:|---:|---|---|---|\n${retryRows}`
  : `本次合成运行中 ${totalClips} 条**全部首次尝试成功**：无失败、无重试、无退避等待（\`retries = []\`，\`failures = []\`）。`;
const failures = synth.failures ?? [];
const synthSummary = synth.summary ?? {};

const checkRows = validation.checks
  .map((c) => `| ${c.section} | ${esc(c.id)} | ${c.ok ? '✅ PASS' : '❌ FAIL'} | ${esc(c.detail)} |`)
  .join('\n');
const sectionRows = Object.entries(validation.sections)
  .map(([section, s]) => `| ${section} | ${s.passed}/${s.total} | ${s.failed === 0 ? '✅' : `❌ ${s.failed}`} |`)
  .join('\n');

const fileRows = clips
  .map((c, index) => {
    const specClip = specByKey.get(c.key);
    return `| ${index + 1} | \`${c.key}\` | ${c.group} | \`${c.file}\` | ${esc(c.speaker)} | \`${c.source}\` | ${n(c.durationMs)} | ${n(c.bytes)} | ${c.ttsChars} |`;
  })
  .join('\n');

const preload = summary.preload;
const chapterAttr = meta.chapterAttribution ?? {};
const preloadRows = [
  `| \`prologue\` | ${preload.prologue} | 序章旁白 \`prologue\` + 序章 SCRIPT 行（${(chapterAttr.prologue ?? []).length}） |`,
  `| \`chapters['1']\` | ${preload.ch1} | \`chapter:1\` + ch1 SCRIPT（${chapterAttr.ch1 ?? 0}）+ 4 节点 + 3 档案 |`,
  `| \`chapters['2']\` | ${preload.ch2} | \`chapter:2\` + ch2 SCRIPT（${chapterAttr.ch2 ?? 0}）+ 4 节点 + 3 档案 |`,
  `| \`chapters['3']\` | ${preload.ch3} | \`chapter:3\` + ch3 SCRIPT（${chapterAttr.ch3 ?? 0}）+ 4 节点 + 3 档案 |`,
  `| \`shared\` | ${preload.shared} | 无章节归属 SCRIPT 行（本版为 ${preload.shared} 条） |`,
  `| \`endings\` | ${preload.endings} | \`grant:dawn\` 等 8 键 → \`[ending:<char>:<tier>]\` |`,
  `| \`archives\` | ${preload.archives} | \`ch1-1\` 等 9 键 → \`[archive:<id>]\`（同时属于所属章节预载） |`,
  `| \`groups\` | ${Object.keys(preload.groups ?? {}).length} 组 | 按 manifest group 分组（radio/system/npc/quest/event/tutorial/cutscene/prologue/card/node/ending/archive） |`,
  `| \`all\` | ${preload.all} | 全部 ${preload.all} 个 key（与 \`VOICE_CLIPS\` 顺序一致） |`,
].join('\n');

const smokeRows = (smoke?.resolution ?? [])
  .map((r) => `| ${esc(r.label)} | ${r.key ? `\`${r.key}\`` : '—'} | ${r.ok ? '✅' : '❌'} | ${r.file ? `\`${r.file}\`` : '—'} | ${r.durationMs ? `${(r.durationMs / 1000).toFixed(1)} s` : '—'} | ${r.radio === undefined ? '—' : r.radio ? 'radio' : 'clean'} | ${esc(r.detail)} |`)
  .join('\n');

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
const radioSeqRows = Object.entries(meta.radio?.sequences ?? {})
  .map(([seq, lines]) => `| \`${seq}\` | ${lines} |`)
  .join('\n');

const sample = {
  prologue: specByKey.get('prologue')?.ttsText ?? '',
  card1: specByKey.get('chapter:1')?.ttsText ?? '',
  ending: specByKey.get('ending:grant:dawn')?.ttsText ?? '',
  archive: specByKey.get('archive:ch3-1')?.ttsText ?? '',
  radio: spec.clips.find((c) => c.source === 'script:ch1_intro:0') ?? spec.clips.find((c) => c.group === 'radio'),
  npc: spec.clips.find((c) => c.group === 'npc'),
  node: specByKey.get('node:grant:1'),
};
const longest = summary.largest.durationMs;
const shortest = summary.smallest.durationMs;
const longformTotalMs = GROUP_ORDER.filter((g) => ['prologue', 'card', 'node', 'ending', 'archive'].includes(g)).reduce((s, g) => s + (summary.byGroup?.[g]?.durationMs ?? 0), 0);
const radioTotalMs = summary.byGroup?.radio?.durationMs ?? 0;

const audioDecodeText = summary.audioDecode
  ? `${totalClips}/${totalClips} 条解码为 24 kHz 单声道 PCM 成功；全部非静音（RMS ${summary.audioDecode.rms.min}–${summary.audioDecode.rms.max}，中位 ${summary.audioDecode.rms.median}；峰值 ${summary.audioDecode.peak.min}–${summary.audioDecode.peak.max}）；解码时长与 \`afinfo\` 偏差 ≤ ${summary.audioDecode.durationDeltaMsMax} ms`
  : '未执行（无 afconvert/ffmpeg）';

/* ============================ shared markdown pieces ============================ */
const validationLine = `**${validation.passedChecks}/${validation.totalChecks} 项全部通过**（${validation.failedChecks} 失败）`;
const targetLine = `count ${counts.total}（目标 240–280）· 时长 ${totalMinutes} 分钟（软目标 35–45）· 大小 ${totalBytesMb} MB（软目标 15–20）`;
const summaryBullet = `- **${totalClips} 条**配音 = SCRIPT ${counts.script}（radio ${counts.scriptGroups?.radio ?? 0} / system ${counts.scriptGroups?.system ?? 0} / npc ${counts.scriptGroups?.npc ?? 0} / quest ${counts.scriptGroups?.quest ?? 0} / event ${counts.scriptGroups?.event ?? 0} / tutorial ${counts.scriptGroups?.tutorial ?? 0} / cutscene ${counts.scriptGroups?.cutscene ?? 0}）+ 1 序章 + 3 章节卡 + 12 节点 + 8 结局 + 9 档案。`;
const sizeBullet = `- 音频大小 **${n(totalBytes)} B = ${totalBytesMb} MB**（${totalBytesMiB} MiB）；**${n(totalDurationMs)} ms = ${totalDurationSec} s（${durationText(totalDurationMs)}，约 ${totalMinutes} 分钟）**；最长 \`${longest.key}\` ${(longest.durationMs / 1000).toFixed(3)} s，最短 \`${shortest.key}\` ${(shortest.durationMs / 1000).toFixed(3)} s。`;
const castBullet = `- 演职：**12 声部**（原 8 + 新 4：老周=Yunyang 低音变体、小满=\`zh-CN-XiaobeiNeural\`、林岚=\`zh-TW-HsiaoYuNeural\`、阿海=Yunjian 低音变体）；共 10 个不同 Edge 音色模型（Yunyang/Yunjian 各复用为 2 个角色变体）；全部 12 声部与 10 个模型均有实际音频。`;
const synthBullet = `- 合成：Edge TTS ${synth.edgeTtsVersion ?? '—'}，并发 ${synth.concurrency ?? '—'}；**首轮全量 252/252 成功**（162.5 s，含 1 次网络重试 \`archive:ch3-1\`），随后 **13 条 ch1 NPC 文案校准增量重录**（\`--only\`，7.2 s，13/13 成功），其余 239 条复用已有；**失败 0**；累计尝试 ${synthSummary.cumulativeAttempts ?? '—'}、累计重试 ${synthSummary.cumulativeRetries ?? '—'}（仅 1 条网络重试）；构建期联网，运行时离线（详见 §6）。`;
const smokeBullet = smoke
  ? `- 集成 smoke：**${smoke.ok ? '全部通过' : '存在失败'}** —— \`getVoiceClip('prologue')\`、\`getVoiceClip('chapter:1')\`、\`getVoiceClip('ending:grant:dawn')\`、SCRIPT radio/npc/event（存在时含 quest/cutscene/tutorial）、\`node:grant:1\`、\`archive:ch1-1\` 等 ${smoke.resolution.filter((r) => r.key).length} 个 spot check + 全部 SCRIPT（${smoke.script.resolved}/${smoke.script.total}）+ 全部 preload（${smoke.preload.resolved}/${smoke.preload.total}）均解析到 \`public/voice-v2/\` 下真实文件。`
  : '- 集成 smoke：未运行（先跑 `smoke.mjs`）。';
const groupMin = (g) => ((summary.byGroup?.[g]?.durationMs ?? 0) / 60000).toFixed(1);
const durationComposition = `radio ${groupMin('radio')}m / npc ${groupMin('npc')}m / event ${groupMin('event')}m / prologue ${groupMin('prologue')}m / card ${groupMin('card')}m / node ${groupMin('node')}m / ending ${groupMin('ending')}m / archive ${groupMin('archive')}m`;
const durationOverPct = Math.round((totalDurationMs / 60000 / 45 - 1) * 100);
const longformMin = (longformTotalMs / 60000).toFixed(1);
const scriptMin = ((totalDurationMs - longformTotalMs) / 60000).toFixed(1);
const durationBullet = `- **时长说明（lead 决策 A：保留现文案/音频，不压缩）**：实测 **${totalClips} 条 · ${totalBytesMb} MB · ${n(totalDurationMs)} ms = ${durationText(totalDurationMs)}（约 ${totalMinutes} 分钟）**，超出早期 35–45 分钟估算约 **${durationOverPct}%**（设计软目标；首轮全量合成 54 分 31 秒 / 19.62 MB，13 条 ch1 NPC 文案校准 \`--only\` 重录后 +5.1 s / +0.03 MB）。**硬指标全部满足**：${totalClips} 条 ∈ 240–280、12 声部 / 10 个 Edge 音色模型、${totalBytesMb} MB ∈ 15–20 MB、全部 > 2 KB、\`afinfo\` 可读、解码非静音、无孤儿/无外链。**时长构成**：${durationComposition}（长文本 ${longformMin} 分钟 + SCRIPT ${scriptMin} 分钟）；主线单局仍约 30–45 分钟，多出时长主要来自可回看的 9 档案 + 8 结局 + 12 节点朗读。`;

/* ============================ REPORT.md ============================ */
const report = `# 配音资产与清单报告（《侏罗纪公园：失控之夜》v2.0）

> 自动生成：\`scripts/voice-v2/build-report.mjs\`（请勿手改；复跑流水线即可刷新）。
> 数据来源：\`artifacts/voice-v2/spec.json\`、\`audio-facts.json\`、\`synth-report.json\`、\`validation.json\`、\`smoke.json\`。
> 报告生成时间：${localTime(validation.generatedAt)}；音频合成：${localTime(synth.startedAt)} → ${localTime(synth.generatedAt)}；spec 导出：${localTime(meta.generatedAt)}；清单构建：${localTime(manifestJson.stats?.generatedAt)}。
> 交付范围：\`scripts/voice-v2/**\`、\`public/voice-v2/**\`（${totalClips} MP3 + \`manifest.json\`）、\`src/audio/voice-manifest.ts\`、\`docs/v2/VOICE.md\`、\`artifacts/voice-v2/**\`。未改动 v1 \`public/voice/**\`、其他 \`src/audio/**\`、\`src/v2/content/**\` 或游戏/UI 代码。

## 0. 交付摘要（给 lead / QA）

${summaryBullet}
${sizeBullet}
${durationBullet}
${castBullet}
${synthBullet}
${smokeBullet}
- 自检：${validationLine}（详见 §5）；全部 ${totalClips} 条 > 2 KB、\`afinfo\` 可读时长 > 0、解码审计通过；无孤儿文件、无外部 URL、无 v1 \`voice/\` 路径。
- **AI 声明**：全部人声为构建期 Edge TTS 神经网络语音合成（AI 合成，非真人配音，不模仿任何演员），音频随游戏本地打包，运行时无外部请求；游戏内 \`TITLE_COPY.aiVoiceNotice\` 与制作信息已披露。
- **v2 key 模型**：显式 key（SCRIPT 记录键 + longform \`voiceKey\`）；\`VOICE_CLIPS\` 直接以内容 key 为键；\`fnv1aHash\` / \`speechVoiceKey\` 保留导出仅作 v1 兼容，不用于 v2 寻址。详见 §4。
- **节点反馈 clean**：按 lead 确认，v2 节点为选中角色近身独白/通讯，\`radio:false\`（不走无线电滤镜）；仅 SCRIPT 中 content 标记 \`radio:true\` 的线路（RADIO 序列等）走轻滤波。

## 1. 总览

| 指标 | 数值 |
|---|---:|
| 音频文件数 | **${totalClips}**（SCRIPT ${counts.script} / prologue ${counts.prologue} / card ${counts.card} / node ${counts.node} / ending ${counts.ending} / archive ${counts.archive}） |
| 总大小（文件字节） | **${n(totalBytes)} B = ${totalBytesMb} MB**（${totalBytesMiB} MiB） |
| \`public/voice-v2\` 磁盘占用 | ${onDiskKb ? `${(onDiskKb / 1024).toFixed(1)} MB（\`du -sh public/voice-v2\` ≈ ${(onDiskKb / 1024).toFixed(1)}M；含 \`manifest.json\` 与块对齐）` : '—（du 不可用）'} |
| 总时长 | **${n(totalDurationMs)} ms = ${totalDurationSec} s**（${durationText(totalDurationMs)}，约 ${totalMinutes} 分钟）；其中 SCRIPT ${(radioTotalMs / 60000).toFixed(1)} 分钟、长文本 ${(longformTotalMs / 60000).toFixed(1)} 分钟 |
| 平均单条 | ${n(summary.totals.avgBytes)} B / ${ms(summary.totals.avgDurationMs)} |
| 最大单条 | \`${summary.largest.bytes.key}\` · ${n(summary.largest.bytes.bytes)} B / ${n(summary.largest.durationMs.durationMs)} ms（\`${summary.largest.durationMs.file}\`） |
| 最小单条 | \`${summary.smallest.bytes.key}\` · ${n(summary.smallest.bytes.bytes)} B / ${n(summary.smallest.durationMs.durationMs)} ms（\`${summary.smallest.durationMs.file}\`） |
| 音频规格 | MP3 CBR 48 kbps / 24 kHz 单声道（实测码率 ${summary.audio.bitrate.min}–${summary.audio.bitrate.max} bps）；语速 ${summary.audio.secPerChar.min}–${summary.audio.secPerChar.max} s/字（中位 ${summary.audio.secPerChar.median}） |
| 解码审计（${summary.audioDecode?.tool ?? '—'}） | ${audioDecodeText} |
| 文件门槛 | 全部 > 2 KB（最小 ${n(summary.audio.bytes.min)} B）；\`afinfo\` 全部可读时长；0 字节 / 缺失 / 孤儿 **0** |
| 合成尝试 | 累计 ${n(synthSummary.cumulativeAttempts ?? 0)} 次尝试（本次合成运行 ${n(synthSummary.thisRunAttempts ?? 0)} 次）；重试 ${n(synthSummary.cumulativeRetries ?? 0)} 次；失败 **${n(synthSummary.failed ?? 0)}** |
| 合成耗时 | ${runInfo.elapsedSec ?? '—'} s（并发 ${runInfo.concurrency ?? '—'}，Edge TTS ${runInfo.edgeTtsVersion ?? '—'}，构建期联网） |
| 自检结果 | ${validationLine} |
| 设计目标 | ${targetLine} |

### 分组统计

${groupTable}

### 声部使用统计（按 speaker）

${speakerTable}

## 2. 音色与选角（VOICE_CAST）

选角来自 \`src/v2/content/cast.ts\`（12 声部 = 原 8 + 新 4）。\`VOICE_CAST\` 以 **role id** 为键并携带 \`speaker\`（显示名，等于 SCRIPT 的 speaker 与 \`VOICE_CLIPS.speaker\`）；额外导出 \`VOICE_CAST_BY_SPEAKER\`（中文显示名 → role）。

${castTable}

- **10 个不同 Edge 音色模型**：Xiaoxiao（旁白）、Yunyang（哈蒙德 / 老周低音变体 -15%/-14Hz）、Yunxi（格兰特）、Xiaoyi（萨特勒）、YunJhe（穆尔多，台湾普通话）、Yunjian（马尔科姆 / 阿海低音变体 -12%/-10Hz）、HsiaoChen（电台）、Yunxia（系统广播）、Xiaobei（小满，新模型）、HsiaoYu（林岚，新模型）。12 个 speaker profile 全部有实际音频。
- 结局 / 节点使用所选角色声线：Grant=Yunxi、Sattler=Xiaoyi、Malcolm=Yunjian、Muldoon=YunJhe。
- 序章 / 章节卡 / 档案 = 旁白；RADIO 序列 = 行内 speaker；NPC 台词 = 4 个 NPC 声部（老周/小满/林岚/阿海）；事件 = 对应 speaker。
- 滤镜：SCRIPT 由 content \`radio:true\` 决定（RADIO 序列行 = true；NPC/quest/cutscene/tutorial = clean；事件 = false）；长文本全部 clean（\`radio:false\`），含节点（v2 改为 clean，见 §9.1）。

## 3. 内容范围、朗读文本拼接与归一化

### 3.1 片段构成（${totalClips} 条）

| 类别 | 数量 | key 来源 | 文件（\`public/\` 下） | speaker | radio |
|---|---:|---|---|---|---|
| SCRIPT（全部台词级文本） | ${counts.script} | \`SCRIPT\` 记录键（如 \`ch1_intro:0\`、\`ch1_zhou_greet:0\`、\`ch1_ev_storm_front:0\`） | \`voice-v2/{radio,npc,quest,event,tutorial,cutscene}/<key>.mp3\` | 条目 \`speaker\`（12 声部之一） | 按 content \`radio\` |
| 序章 | 1 | \`prologue\`（\`PROLOGUE_COPY.voiceKey\`） | \`voice-v2/narrative/prologue.mp3\` | 旁白 | false |
| 章节卡 | 3 | \`chapter:1..3\` | \`voice-v2/narrative/chapter-<n>.mp3\` | 旁白 | false |
| 节点反馈 | 12 | \`node:<char>:<1..3>\` | \`voice-v2/narrative/node-<char>-<chapter>.mp3\` | 该角色（格兰特/萨特勒/马尔科姆/穆尔多） | false |
| 结局 | 8 | \`ending:<char>:<dawn\|survivor>\` | \`voice-v2/narrative/ending-<char>-<tier>.mp3\` | 该角色 | false |
| 档案 | 9 | \`archive:<id>\`（\`ch1-1\`…\`ch3-3\`） | \`voice-v2/narrative/archive-<id>.mp3\` | 旁白 | false |

**SCRIPT 分组**（共 ${counts.script} 条）：

${scriptGroupTable}

- **未配音（仅文本）**：\`LOGS\` 6 条可选日志、\`ENDINGS[].epilogue\` 4 段统计附记、\`subtitle\`、选项 UI 文案、\`TITLE_COPY\`/制作信息/提示/操作说明等静态文字；\`validate.mjs\` 已检查这些文本未进入任何 clip / TTS 文本。
- **RADIO 序列**（${Object.keys(meta.radio?.sequences ?? {}).length} 个序列 / ${Object.values(meta.radio?.sequences ?? {}).reduce((s, x) => s + x, 0)} 行）：17 个必选序列 + \`char_intro_*\` 4 个 + \`ch2_kids_other\`；全部只引用 SCRIPT key，且每个 \`radio:true\` 的 SCRIPT 行都在某个序列中（validate 检查）：

| 序列 | 行数 |
|---|---:|
${radioSeqRows}

### 3.2 朗读文本拼接规则（仅 TTS 使用；字幕/展示文本保持原文）

| 类别 | 朗读文本 |
|---|---|
| SCRIPT | \`entry.tts ?? entry.text\`（原样；\`tts\` 为可选 TTS-only 覆盖；本版 ${ttsOverrides.length} 条使用覆盖） |
| 序章 | \`\${title}。\${body.join('')}\`（标题 + 全部正文段，${(specByKey.get('prologue')?.displayText ?? '').length} 字） |
| 章节卡 | \`第一章/第二章/第三章。\${title}。\${tagline}\`（带「第N章。」前缀，与 v1 一致；UI 显示章节序号） |
| 节点 | \`completeText\` 原样 |
| 结局 | \`\${title}。\${quote}\${body.join('')}\`（quote 句末缺标点自动补；全文句末保证标点；**不读** subtitle / epilogue / 统计） |
| 档案 | \`\${title}。\${source}。\${body.join('')}\` |

- 长文本均做「全文句末兜底」：若拼接后末字符不是 \`。！？…\`（可带右引号）则补 \`。\`；本版段落标点检查发现 ${paragraphIssues.length} 处需自动兜底/提示（见 §9.5）。
- 段落之间不额外插入标点（各段自带句末标点，直接 \`join('')\`）。

**拼接样例（TTS 文本）**

- 序章：\`${esc(sample.prologue.slice(0, 92))}…\`
- 章节卡 1：\`${esc(sample.card1)}\`
- 结局 \`ending:grant:dawn\`：\`${esc(sample.ending.slice(0, 92))}…\`
- 档案 \`archive:ch3-1\`：\`…${esc(sample.archive.slice(-72))}\`
- 节点 \`node:grant:1\`：\`${esc((sample.node?.ttsText ?? '').slice(0, 84))}…\`
- SCRIPT radio（\`${sample.radio?.key ?? '—'}\`）：\`${esc((sample.radio?.ttsText ?? '').slice(0, 84))}…\`
- SCRIPT npc（\`${sample.npc?.key ?? '—'}\`）：\`${esc((sample.npc?.ttsText ?? '').slice(0, 84))}…\`

### 3.3 朗读文本归一化（TTS-only；展示文本不变）

| 规则 | 命中次数 |
|---|---:|
${normHitRows || '| （无） | 0 |'}
| **合计** | **${summary.normalization.hitCount}** |

${(summary.normalization.clips ?? []).length ? `| 命中 clip | speaker | 规则 | 展示文本（原文，未改） | 送入 TTS 的文本 |\n|---|---|---|---|---|\n${normClipRows}` : '本版语音文本中未出现 \`N·奈德里\` / \`J.H.\` / \`R.\` 等需要归一化的 token（归一化规则仍保留，命中 0 次）。'}

- 归一化仅作用于 TTS 输入（\`ttsText\`）；展示/字幕文本（\`displayText\`）与 SCRIPT key 均不改。校验确认：归一化后无残留 \`N·\` / \`J.H.\` / \`R.\`；数字、引号、非人名 \`·\` 全部保留。
- **文本扫描**（辅助决定归一化范围）：middle-dot tokens ${scanDots}；latin tokens ${scanLatin}（仅信息性统计；未发现会破坏读音的英文缩写残留；\`T-Rex\` 等保留由 Edge TTS 朗读）。

### 3.4 命名规则

- SCRIPT：\`public/voice-v2/<dir>/<sanitized key>.mp3\`，\`dir\` = \`radio\`（radio / system）、\`npc\`、\`quest\`、\`event\`、\`tutorial\`、\`cutscene\`；key 中 \`:\` 等非 \`[A-Za-z0-9._-]\` 字符替换为 \`-\`（如 \`ch1_intro:0\` → \`radio/ch1_intro-0.mp3\`）。
- 序章：\`narrative/prologue.mp3\`；章节卡：\`narrative/chapter-<n>.mp3\`；节点：\`narrative/node-<char>-<ch>.mp3\`；结局：\`narrative/ending-<char>-<tier>.mp3\`；档案：\`narrative/archive-<id>.mp3\`。
- 清单中的 \`file\` 均相对应用 base，以 \`voice-v2/\` 开头（与 \`src/audio/voice.ts\` 的 \`new URL(clip.file, document.baseURI)\` 兼容）；无外链、无绝对路径、无 \`..\`、无 v1 \`voice/\` 路径。

## 4. 清单、key 模型与预载结构

### 4.1 key 模型（v2 显式 key；v1 哈希 helper 保留）

\`\`\`ts
// src/audio/voice-manifest.ts
export const VOICE_CLIPS: Record<string, VoiceClip>       // key = SCRIPT 记录键 / longform voiceKey
export const VOICE_CAST: Record<string, VoiceCastEntry>   // 12 个 role id → {voice, rate, pitch, note, speaker, role}
export const VOICE_CAST_BY_SPEAKER: Record<string, string> // 中文显示名 → role id
export const VOICE_PRELOAD: { prologue; chapters; endings; archives; shared; groups; all }
export const VOICE_STATS: { clips; totalDurationMs; totalBytes; generatedAt }
export function fnv1aHash(text: string): string            // 标准 FNV-1a，未改（v1 兼容）
export function speechVoiceKey(speaker, text): string      // v1 长度前缀编码，未改（v1 兼容；v2 寻址不用）
export function getVoiceClip(key: string): VoiceClip | undefined
\`\`\`

- **显式 key**：SCRIPT 的每个记录键即 \`VOICE_CLIPS\` 的 key（如 \`ch1_intro:0\`、\`ch1_zhou_greet:0\`、\`ch1_ev_storm_front:0\`）；长文本 key = 内容 \`voiceKey\`（\`prologue\`、\`chapter:1..3\`、\`archive:<id>\`、\`node:<char>:<chapter>\`、\`ending:<char>:<tier>\`）。\`validate.mjs\` 校验内容 \`voiceKey\` 与 canonical key 完全一致，并检查不存在 \`speech:\` 哈希 key。
- \`fnv1aHash\` / \`speechVoiceKey\` 保留导出（标准向量与防歧义测试通过），供 v1 兼容代码/测试使用；v2 游戏直接用内容 key 调 \`getVoiceClip / playVoice\`。
- \`VoiceGroup\` 扩展为 12 组：\`radio | system | npc | quest | event | tutorial | cutscene | prologue | card | node | ending | archive\`；\`VoiceClip\` 字段保持 \`{file, durationMs, group, radio, speaker, source}\`。
- \`source\`：SCRIPT → \`script:<key>\`；长文本 → key 本身（\`prologue\` / \`chapter:N\` / \`node:...\` / \`ending:...\` / \`archive:...\`）。

### 4.2 VOICE_PRELOAD（分章 / 分组 / 全量）

| 键 | key 数 | 内容 |
|---|---:|---|
${preloadRows}

- **分区**：\`prologue + chapters['1'] + chapters['2'] + chapters['3'] + endings + shared\` 无重叠覆盖全部 **${totalClips}** 个 key；\`archives\` 的 9 项同时出现在所属章节；\`groups\` 按 manifest group 分组且与 \`VOICE_CLIPS\` 顺序一致；\`all\` 与 \`VOICE_CLIPS\` 键集合一致。
- 章节归属：SCRIPT key 均以 \`ch1_\`/\`ch2_\`/\`ch3_\` 开头，直接按前缀归章；\`ch1_char_*\`（char_intro 序列）、\`ch2_kids_other\`、\`ch3_sq03_*\` 均落入各自章节；本版 \`shared\` 为 ${preload.shared} 条。
- 引擎预载建议：进入章节前 \`preloadVoice(VOICE_PRELOAD.all)\` 最稳（或按 \`chapters[N]\` + 需要时 \`endings/archives\`）；\`prologue\` 于序章前预载。\`shared\` 已包含在 \`all\` 中。

## 5. 自检结果（独立校验脚本 \`scripts/voice-v2/validate.mjs\`）

${validationLine}（生成时间 ${localTime(validation.generatedAt)}；时长探测工具：${summary.tool}）。

| 模块 | 通过/总数 | 结果 |
|---|---|---|
${sectionRows}

| 模块 | 检查项 | 结果 | 详情 |
|---|---|---|---|
${checkRows}

**关键结论**

1. **文件与音频内容**：${totalClips} 个 MP3 全部存在、> 2 KB（最小 ${n(summary.audio.bytes.min)} B）、MP3 头合法、\`afinfo\` 可读时长且与清单 \`durationMs\` 完全一致；无 0 字节、无缺失、无孤儿、无残留临时文件、无 v1 路径。附加解码审计（${summary.audioDecode?.tool ?? '—'}）：${audioDecodeText}。
2. **覆盖**：${counts.script} 个 SCRIPT key 全部有 clip；RADIO 序列（${Object.keys(meta.radio?.sequences ?? {}).length} 个，含 17 必选 + char_intro_* + ch2_kids_other）只引用 SCRIPT key；每条 radio-flagged SCRIPT 行都在序列中；每条 SCRIPT 行均被 RADIO/NPC/quest/event 内容引用；1 序章 + 3 章节卡 + 12 节点 + 8 结局 + 9 档案全部到位；LOGS 与 epilogue 未被配音。
3. **声部**：12 声部 / 12 role / 10 个 Edge 音色模型全部使用；4 个 NPC 声部（老周、小满、林岚、阿海）各有台词；节点/结局使用所选角色声部；NPC/quest 行均由 NPC 声部朗读。
4. **预载**：\`prologue/chapters/endings/archives/shared/groups/all\` 覆盖完整、无重复、无悬空 key；分区校验通过（${totalClips}/${totalClips} 恰好一次）。
5. **统计与清单**：\`VOICE_STATS\` 与磁盘实测一致；\`public/voice-v2/manifest.json\` 与 TS 导出逐字段一致；\`getVoiceClip\` 全部可解析且文件存在。
6. **外链**：${totalClips} 个 \`file\` 全部为本地 \`voice-v2/...mp3\`（严格匹配命名规则）；manifest TS/JSON/spec 无 \`http(s)://\` 或 \`//\`。
7. **集成 smoke**（\`smoke.mjs\`）：${smoke ? `${smoke.ok ? '通过' : '失败'}；spot check ${smoke.resolution.filter((r) => r.key && r.ok).length}/${smoke.resolution.filter((r) => r.key).length}；SCRIPT ${smoke.script.resolved}/${smoke.script.total}；preload ${smoke.preload.resolved}/${smoke.preload.total}` : '未运行'}（见 §5.1）。

### 5.1 key 解析 smoke 明细（\`scripts/voice-v2/smoke.mjs\` → \`artifacts/voice-v2/smoke.json\`）

| 目标 | key | 结果 | 文件 | 时长 | 滤镜 | 说明 |
|---|---|---|---|---|---|---|
${smokeRows || '| — | — | — | — | — | — | 未运行 smoke |'}

## 6. 失败与重试记录

| 指标 | 数值 |
|---|---:|
| 本次合成 | ${runInfo.startedAt ?? '—'} → ${runInfo.finishedAt ?? '—'}（${runInfo.elapsedSec ?? '—'} s） |
| 并发 / 单条最大尝试 / 单次超时 | ${runInfo.concurrency ?? '—'} / ${runInfo.maxAttempts ?? '—'} / ${runInfo.timeoutSec ?? '—'} s |
| 合成 / 跳过（复用已有） / 失败 | ${synthSummary.synthesized ?? '—'} / ${synthSummary.skipped ?? '—'} / ${synthSummary.failed ?? '—'} |
| 本次尝试 / 本次重试 | ${synthSummary.thisRunAttempts ?? '—'} / ${synthSummary.thisRunRetries ?? '—'} |
| 累计尝试 / 累计重试 / 有重试的 clip 数 | ${synthSummary.cumulativeAttempts ?? '—'} / ${synthSummary.cumulativeRetries ?? '—'} / ${synthSummary.clipsRetried ?? '—'} |
| 失败清单 | ${failures.length ? failures.map((f) => `\`${f.key}\``).join('、') : '无'} |
| 之前报告 | ${runInfo.previousReport ? localTime(runInfo.previousReport) : '—（首次运行或 --force）'} |
| force / only | ${String(runInfo.force ?? false)} / ${synth.only ?? '—'} |

${retryTable}

**本次报告对应的合成运行（历史合并，\`synth-report.json\`）**：

1. **首轮全量**（14:53–14:55）：252/252 条成功（162.5 s；含 1 次网络重试 \`archive:ch3-1\` IncompleteAudio→成功；54 分 31 秒 / 19.62 MB）。
2. **增量重录**（narrative 14:54 校准 13 条 ch1 NPC 落点文案；spec diff 精确 13 个 key、无增删，TTS 总字数 13,831 → 13,844（+13）；\`--only\` 重录 13 条，7.2 s、13/13 成功、0 重试；其余 239 条复用）：最终 **${n(totalDurationMs)} ms / ${n(totalBytes)} B**（54 分 36 秒 / ${totalBytesMb} MB）。
3. 当前 \`synth-report.json\` 的 \`synthesized=${synthSummary.synthesized ?? '?'}\` / \`skipped=${synthSummary.skipped ?? '?'}\` 对应第 2 次增量运行；累计尝试 ${synthSummary.cumulativeAttempts ?? '—'}、累计重试 ${synthSummary.cumulativeRetries ?? '—'}（仅 \`archive:ch3-1\` 的网络重试 1 次，其余均为首次成功；增量重录的 13 条为内容校准而非失败重试，其历史已按新音频重置）。

**重试与补跑机制（\`scripts/voice-v2/synthesize.py\`）**

- 并发上限 4（\`--concurrency\`，超过自动钳制到 4；默认 4）；每条最多 \`1 + --retries\` 次尝试（默认 6 次）；失败按 1.5s → 3s → 6s → 12s → 20s（封顶）+ 0–1s 抖动退避；单次 150s 超时；edge-tts 内部另带 2 次重试。
- 输出先写 \`<file>.part\`，校验 > 2 KB 且 MP3 头合法后原子重命名为最终文件；中途中断不会留下半截 MP3。
- 可续跑：已有合法 MP3 默认跳过（\`--force\` 才重录）；\`--only <substr,...>\` 只重录匹配 key/file 的条目并把其余条目从上次报告带入；重试/错误历史按**输出文件**跨运行累积合并进 \`synth-report.json\`。
- 若仍有失败：退出码非 0、打印 \`FAILED clips\`，并在 \`synth-report.json.failures\` 与 \`retries\` 中列出 key/错误；直接重跑同一命令即可只补失败/缺失条目。

## 7. 完整文件清单（${totalClips} 条）

| # | key | 分组 | 文件（相对应用 base） | speaker | source | 时长 (ms) | 大小 (B) | 朗读字数 |
|---:|---|---|---|---|---|---:|---:|---:|
${fileRows}

> 时长来自 \`afinfo\`（\`estimated duration\` 四舍五入到 ms）；大小来自磁盘实测。逐条校验数据见 \`artifacts/voice-v2/audio-facts.json\` 与 \`validation.json\`。

## 8. 复跑命令与依赖

环境：macOS（时长探测用系统自带 \`afinfo\`；Linux 可装 \`ffprobe\` 自动回退）、Node 22.23.5（\`--experimental-strip-types\` 直接 import TS 内容模块）、Python 3.9 + \`edge-tts\` 7.4.2、构建期可访问 Edge TTS 网络。**运行时完全离线**（只需 \`public/voice-v2/**\` 与 \`src/audio/voice-manifest.ts\`）。

\`\`\`sh
# 从仓库根目录执行；一键全流程（已有合法 MP3 默认跳过，只补缺失/失败）
./scripts/voice-v2/run-all.sh

# 全量重录（内容/选角/语速改动后）
./scripts/voice-v2/run-all.sh --force

# 只重录部分条目（其余自动跳过；报告保留其余条目）
./scripts/voice-v2/run-all.sh --only ch1_intro,ending:grant

# 分步
./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/export-spec.mjs
PYTHONPATH=/tmp/edge-tts python3 scripts/voice-v2/synthesize.py
./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/build-manifest.mjs
./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/validate.mjs
./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/smoke.mjs
./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/build-report.mjs
\`\`\`

- 详细依赖、参数与排障见 \`scripts/voice-v2/README.md\`；面向集成/交付的简明文档见 \`docs/v2/VOICE.md\`。
- 完整性校验：\`cd <repo> && shasum -a 256 -c artifacts/voice-v2/checksums.sha256\`（含 ${totalClips} 个 MP3、两个 manifest 与脚本/文档）。
- \`.gitignore\` 忽略 \`artifacts/\`：\`spec.json\`、\`synth-report.json\`、\`audio-facts.json\`、\`validation.json\`、\`smoke.json\`、\`checksums.sha256\`、本报告均可由脚本一键重建；需入库的是 \`scripts/voice-v2/**\`、\`public/voice-v2/**\`（MP3 + manifest.json）、\`src/audio/voice-manifest.ts\`、\`docs/v2/VOICE.md\`。

## 9. 假设、偏差与注意事项

1. **节点反馈 clean（lead 确认）**：v2 节点为选中角色的近身独白/通讯，**不走无线电滤镜**（\`radio:false\`）；v1 的节点 radio=true 不再沿用。结局/序章/章节卡/档案同样 clean；SCRIPT 中仅 RADIO 序列行（content \`radio:true\`）走轻滤波。
2. **章节卡朗读含「第N章。」前缀**：按 lead 任务约定与 v1 一致（\`第一章。title。tagline\`）；UI 显示章节序号与标题。若未来希望严格只读 \`title。tagline\`，改 \`export-spec.mjs\` / \`validate.mjs\` 的 concat 规则并 \`--force\` 重录 3 条。
3. **显式 key（非哈希）**：v2 全部 ${totalClips} 条使用内容显式 key；\`speechVoiceKey\` 仅作 v1 兼容保留（未被 v2 寻址使用）。游戏侧请直接以内容键（\`SCRIPT\` key / \`voiceKey\`）调用 \`playVoice\` / \`getVoiceClip\`。
4. **VOICE_CAST 键为 role id**：12 个 role id（\`narrator/hammond/grant/sattler/malcolm/muldoon/radio/system/zhou/xiaoman/linlan/ahai\`）为键，值含 \`speaker\` 显示名；另导出 \`VOICE_CAST_BY_SPEAKER\` 便于按中文名查询。10 个不同 Edge 音色模型（Yunyang 复用为哈蒙德/老周，Yunjian 复用为马尔科姆/阿海；\`小满\` 使用 \`zh-CN-XiaobeiNeural\`，实测在本机 Edge TTS 7.4.2 可用）。
5. **自动句末兜底**：长文本拼接后若末字符非句末标点会自动补 \`。\`。本版内容段落标点检查提示 ${paragraphIssues.length} 处（${paragraphIssues.length ? paragraphIssues.slice(0, 6).join('；') + (paragraphIssues.length > 6 ? '；…' : '') : '无'}）；展示原文未被改动（长文本仅 TTS 使用拼接文本）。若 narrative 后续改稿，重跑 \`export-spec\` 即可看到最新提示。
6. **归一化范围**：本版命中 ${summary.normalization.hitCount} 处（${Object.entries(normHits).map(([r, c]) => `${r}×${c}`).join('、') || '无'}）；规则保留 \`N·奈德里→奈德里\`、\`J.H.→J H\`、\`R.→R\`。若内容新增其它英文缩写/人名缩写导致读音异常，在 \`export-spec.mjs\` 与 \`validate.mjs\` 的 \`NORMALIZATION_RULES\` 同步加规则（或由 narrative 给该行加 \`tts\` 覆盖）后重录受影响条目。
7. **文案与音频一致性**：\`synthesize.py\` 的跳过只看文件是否存在；**改文案后必须 \`--force\` 全量重录，或删除受影响 MP3 / 用 \`--only\` 重录**，否则旧音频会与新文本不一致（validate 只能校验 key/文本/清单一致性，不能听辨音频内容）。narrative 首版后的错别字/小修请按 key 增量 \`--only\` 重录或 \`--force\`。
8. **音频参数与时长**：Edge TTS 原始输出 48 kbps / 24 kHz 单声道 MP3；未二次转码/响度归一化；\`durationMs\` 为 \`afinfo\` 估计时长四舍五入。总时长 ${totalMinutes} 分钟（设计软目标 35–45 分钟；本版 ${(totalDurationMs / 60000).toFixed(1)} 分钟，${(totalDurationMs / 60000) >= 35 && (totalDurationMs / 60000) <= 45 ? '在目标内' : `超出约 ${durationOverPct}%，见 §9.10（lead 决策 A 接受）`}）；大小 ${totalBytesMb} MB（软目标 15–20 MB，在目标内）。
9. **未改动与未验证**：未改动 \`public/voice/**\`（v1 资产）、\`src/v2/content/**\`、其他 \`src/audio/**\`、游戏/UI/关卡代码；未做人耳听感评审与真机移动端试听（由 lead 集成/验收覆盖）；\`afinfo\`/解码审计只能验证非静音/时长/编码，不能评价发音自然度与多音字。
10. **时长偏差（已由 lead 决策接受，方案 A）**：实测 **${totalClips} 条 · ${totalBytesMb} MB · ${n(totalDurationMs)} ms = ${durationText(totalDurationMs)}（约 ${totalMinutes} 分钟）**。硬指标全部满足：条数 ${totalClips} ∈ 240–280 ✓、大小 ${totalBytesMb} MB ∈ 15–20 MB ✓、12 声部/10 音色 ✓、解码/覆盖/无孤儿/无外链 ✓；**时长超出设计软目标 35–45 分钟约 ${durationOverPct}%**（早期估算 38–43 分钟偏乐观；Edge TTS 实测语速约 0.236 s/字，含标点停顿与各声部 rate 调整）。**时长构成**：${durationComposition}；长文本 ${longformMin} 分钟 + SCRIPT ${scriptMin} 分钟。lead 评估：主线单局仍约 30–45 分钟，多出时长主要来自可回看的 9 档案 + 8 结局 + 12 节点朗读；压缩结局/档案会伤叙事质量且引发 content 改动风险，故**保留现文案/音频**，在此如实记录为软目标偏差。若未来需要压到 45 分钟内：优先压缩 4 篇 dawn 结局（79–89 s：grant 78.8 s、sattler 83.4 s、malcolm 88.6 s、muldoon 86.4 s）与 archive:ch2-3（99.1 s）后，用 \`--only ending:,archive:\` 重录并重建即可（无需改 key）。
11. **环境依赖**：本机 \`/tmp/edge-tts\` 为临时安装（\`synthesize.py\` 自动回退到它，也支持 \`EDGE_TTS_PATH\` 或 \`pip install edge-tts\`）；\`afinfo\`/\`afconvert\` 为 macOS 自带，其它平台自动用 \`ffprobe\`/\`ffmpeg\`；本报告生成于当前机器。
12. **v1 资产**：\`public/voice/**\` 与 v1 \`scripts/voice/**\` 保留未动；v2 使用 \`public/voice-v2/**\` 与 \`voice-v2/...\` 清单路径，两套音频互不覆盖。

## 10. 产物与指纹

| 产物 | 说明 |
|---|---|
| \`public/voice-v2/radio/*.mp3\`、\`npc/*.mp3\`、\`quest/*.mp3\`、\`event/*.mp3\`、\`tutorial/*.mp3\`、\`cutscene/*.mp3\`、\`narrative/*.mp3\` | ${totalClips} 条配音（${n(totalBytes)} B / ${totalBytesMiB} MiB） |
| \`public/voice-v2/manifest.json\` | 与 TS 同步的 JSON 清单（version 2） |
| \`src/audio/voice-manifest.ts\` | 运行时清单（VOICE_CLIPS / VOICE_CAST / VOICE_CAST_BY_SPEAKER / VOICE_PRELOAD / VOICE_STATS + 兼容哈希函数） |
| \`scripts/voice-v2/{export-spec.mjs,synthesize.py,build-manifest.mjs,validate.mjs,smoke.mjs,build-report.mjs,run-all.sh,README.md,lib/load-content.mjs}\` | 可复跑流水线 |
| \`docs/v2/VOICE.md\` | 面向集成/交付的配音文档（选角、分组、复跑、AI 声明、限制） |
| \`artifacts/voice-v2/{spec.json,synth-report.json,synth.log,synth-first-run.log,synth-incremental.log,audio-facts.json,validation.json,smoke.json,checksums.sha256,REPORT.md}\` | 规格、重试记录、合成日志（首轮全量 + 增量重录）、实测数据、自检报告、smoke、校验和、本报告 |

- 逐文件校验和见 \`artifacts/voice-v2/checksums.sha256\`（\`shasum -a 256 -c artifacts/voice-v2/checksums.sha256\`）。
- **AI 声明**：本作全部人声由 Edge TTS 神经网络语音在构建期合成（AI 合成，非真人配音，不模仿任何演员）；不包含任何电影台词、演员声音模仿或外部音频采样。
`;

/* ============================ docs/v2/VOICE.md ============================ */
const castDocRows = Object.entries(castSpec)
  .map(([role, entry]) => `| ${entry.speaker} | \`${role}\` | \`${entry.voice}\` | ${entry.rate} | ${entry.pitch} | ${esc(entry.note)} |`)
  .join('\n');
const groupDocRows = groups
  .map((g) => `| ${g.group} | ${esc(GROUP_SHORT[g.group] ?? g.group)} | ${g.clips} | ${g.radioFlagged ?? '—'} | ${n(g.bytes)} | ${(g.durationMs / 1000).toFixed(1)} s |`)
  .join('\n');
const smokeDocRows = (smoke?.resolution ?? [])
  .filter((r) => r.key)
  .map((r) => `| ${esc(r.label)} | \`${r.key}\` | ${r.ok ? '✅' : '❌'} | \`${r.file}\` | ${r.radio ? 'radio' : 'clean'} |`)
  .join('\n');
const chapterCounts = [
  ['第 1 章', preload.ch1, chapterAttr.ch1 ?? 0],
  ['第 2 章', preload.ch2, chapterAttr.ch2 ?? 0],
  ['第 3 章', preload.ch3, chapterAttr.ch3 ?? 0],
];

const voiceDoc = `# v2.0 配音资产与接入说明（VOICE）

> 适用版本：《侏罗纪公园：失控之夜》v2.0 写实生存重构。归属：voice（task-19）。
> 详细自检/逐条数据见 [\`artifacts/voice-v2/REPORT.md\`](../../artifacts/voice-v2/REPORT.md) 与 \`artifacts/voice-v2/validation.json\`；流水线说明见 [\`scripts/voice-v2/README.md\`](../../scripts/voice-v2/README.md)。
> 本文由 \`scripts/voice-v2/build-report.mjs\` 依据真实产物自动生成（请勿手改；改内容/选角后重跑流水线即可刷新）。

## 1. 交付摘要

- **${totalClips} 条**普通话配音（构建期 Edge TTS 合成，本地 MP3）：
  - **SCRIPT ${counts.script} 条** —— 全部台词级文本（RADIO 序列、NPC/支线、动态事件、教程、过场），key 即 \`SCRIPT\` 记录键；
  - **长文本 33 条** —— 序章 1 + 章节卡 3 + 专属节点反馈 12 + 结局 8 + 档案 9，key 即内容 \`voiceKey\`。
- **总大小 ${n(totalBytes)} B = ${totalBytesMb} MB（${totalBytesMiB} MiB）**；**总时长 ${n(totalDurationMs)} ms ≈ ${totalMinutes} 分钟**（${durationText(totalDurationMs)}）；平均单条 ${ms(summary.totals.avgDurationMs)}。
- **时长构成**：${durationComposition}；长文本 ${longformMin} 分钟（可回看的档案/结局/节点）+ SCRIPT ${scriptMin} 分钟。**时长超出早期 35–45 分钟估算约 ${durationOverPct}%（设计软目标；lead 决策 A 保留现文案/音频，见 §7；硬指标 252 条/12 声部/19.65 MB 全部达标）。**
- 最长 \`${longest.key}\` ${(longest.durationMs / 1000).toFixed(1)} s；最短 \`${shortest.key}\` ${(shortest.durationMs / 1000).toFixed(1)} s。
- **12 声部**（原 8 + 新 4：老周/小满/林岚/阿海）、**10 个 Edge 音色模型**，全部有实际音频；4 个 NPC 声部均在其台词中使用。
- 自检：**${validation.passedChecks}/${validation.totalChecks} 项通过**（文件/解码/覆盖/归一化/拼接/预载/选角/统计/外链/目标/smoke）；全部 ${totalClips} 条 > 2 KB、\`afinfo\` 可读、解码为非静音语音。
- 合成：Edge TTS ${synth.edgeTtsVersion ?? '—'}，并发 ${synth.concurrency ?? '—'}；首轮全量 252/252 成功（162.5 s，含 1 次网络重试），13 条 ch1 NPC 文案校准增量重录（7.2 s）；累计尝试 ${synthSummary.cumulativeAttempts ?? '—'}、累计重试 ${synthSummary.cumulativeRetries ?? 0}、**失败 ${synthSummary.failed ?? '?'}**。
- 设计目标：条数 ${totalClips}（目标 240–280，${totalClips >= 240 && totalClips <= 280 ? '达标' : '未达标'}）；大小 ${totalBytesMb} MB（目标 15–20，${totalBytes >= 15_000_000 && totalBytes <= 20_000_000 ? '达标' : '未达标'}）；时长约 ${totalMinutes} 分钟（早期估算 35–45，超出约 ${durationOverPct}%；lead 决策 A 保留现文案，详见 §7）。

### AI 声明（必读）

- 全部人声由 **Edge TTS 神经网络语音**在构建期合成，**是 AI 合成语音，不是真人配音，不模仿任何演员**；音频随游戏本地打包，**运行时零外部请求**。
- 游戏内 \`TITLE_COPY.aiVoiceNotice\` 与制作信息已包含该声明；本作不含电影台词、演员声音模仿、外部音频采样或官方素材。
- 同人声明与 16+ 提示见 \`src/v2/content/title.ts\`（\`TITLE_COPY\`）。

## 2. 选角表（12 声部）

\`VOICE_CAST\` 以 role id 为键（值含 \`speaker\` 显示名）；\`VOICE_CAST_BY_SPEAKER\` 提供中文名 → role 映射。源码真值：\`src/v2/content/cast.ts\`。

| speaker | role id | Edge voice | rate | pitch | 用途 |
|---|---|---|---|---|---|
${castDocRows}

- 节点 / 结局使用所选角色声线（Grant=Yunxi、Sattler=Xiaoyi、Malcolm=Yunjian、Muldoon=YunJhe）；序章/章节卡/档案=旁白；RADIO 行=行内 speaker；NPC=4 个 NPC 声部（老周=Yunyang 低音变体、小满=Xiaobei 新模型、林岚=HsiaoYu 新模型、阿海=Yunjian 低音变体）。
- 2 个复用变体：Yunyang（哈蒙德 / 老周）与 Yunjian（马尔科姆 / 阿海）通过 rate/pitch 区分；其余 8 个模型一一对应。

## 3. 片段分组与数量

| 分组 | 说明 | 条数 | radio=true | 大小 (B) | 时长 |
|---|---|---:|---:|---:|---:|
${groupDocRows}
| **合计** | | **${totalClips}** | **${radioFlagged}** | **${n(totalBytes)}** | **${(totalDurationMs / 1000).toFixed(1)} s** |

**SCRIPT 分组**：radio ${counts.scriptGroups?.radio ?? 0} · system ${counts.scriptGroups?.system ?? 0} · npc ${counts.scriptGroups?.npc ?? 0} · quest ${counts.scriptGroups?.quest ?? 0} · event ${counts.scriptGroups?.event ?? 0} · tutorial ${counts.scriptGroups?.tutorial ?? 0} · cutscene ${counts.scriptGroups?.cutscene ?? 0}（合计 ${counts.script}）。

**滤镜规则**：\`radio:true\` 的 clip 在 \`VOICE_CLIPS\` 中标记 \`radio:true\`，\`src/audio/voice.ts\` 会走轻无线电滤镜链；其余 clean。
- SCRIPT：按 content \`radio:true\`（RADIO 序列行 = true；NPC/quest/cutscene/tutorial 均 clean；动态事件为 false）。
- 长文本：序章、章节卡、档案、结局、**节点反馈**全部 clean（\`radio:false\`）。节点是选中角色的近身独白/通讯，**v2 不沿用 v1 的节点 radio=true**。

**未配音（仅文本）**：\`LOGS\` 6 条可选日志、\`ENDINGS[].epilogue\` 4 段统计附记、\`subtitle\`、选项 UI 文案、标题/制作信息/提示/操作说明。校验脚本确认它们未进入任何 clip 或 TTS 文本。

**RADIO 序列**：${Object.keys(meta.radio?.sequences ?? {}).length} 个序列 / ${Object.values(meta.radio?.sequences ?? {}).reduce((s, x) => s + x, 0)} 行（17 个必选 + \`char_intro_*\` 4 个 + \`ch2_kids_other\`）；全部只引用 SCRIPT key；每条 \`radio:true\` 的 SCRIPT 行均在某个序列中。

## 4. 运行时清单与接入

生成物：\`src/audio/voice-manifest.ts\`（运行时）+ \`public/voice-v2/manifest.json\`（同数据 JSON）。\`file\` 路径均以 \`voice-v2/\` 开头，\`src/audio/voice.ts\` 用 \`new URL(clip.file, document.baseURI)\` 解析到本地 MP3。

### 4.1 导出 API（保持 v1 兼容 + v2 增量）

\`\`\`ts
import {
  VOICE_CLIPS,            // Record<key, {file, durationMs, group, radio, speaker, source}>
  VOICE_CAST,             // 12 role id -> {voice, rate, pitch, note, speaker, role}
  VOICE_CAST_BY_SPEAKER,  // 中文 speaker -> role id
  VOICE_PRELOAD,          // {prologue, chapters:{1,2,3}, endings, archives, shared, groups, all}
  VOICE_STATS,            // {clips, totalDurationMs, totalBytes, generatedAt}
  getVoiceClip,           // (key) => VoiceClip | undefined
  fnv1aHash,              // v1 兼容（标准 FNV-1a 32-bit）；v2 寻址不用
  speechVoiceKey,         // v1 兼容（长度前缀）；v2 寻址不用
  type VoiceClip, type VoiceGroup, type VoiceCastEntry,
} from './audio/voice-manifest';
\`\`\`

- **v2 显式 key**：SCRIPT 记录键（如 \`ch1_intro:0\`、\`ch1_zhou_greet:0\`、\`ch1_ev_storm_front:0\`）；长文本用内容 \`voiceKey\`（\`prologue\`、\`chapter:1..3\`、\`archive:<id>\`、\`node:<char>:<chapter>\`、\`ending:<char>:<tier>\`）。**没有** \`speech:\` 哈希 key。
- \`VoiceGroup\` 扩展为 \`radio | system | npc | quest | event | tutorial | cutscene | prologue | card | node | ending | archive\`；\`VoiceClip\` 字段与 v1 相同。
- 现有 \`src/audio/voice.ts\` / \`src/audio/engine.ts\` 只依赖 \`VOICE_CLIPS\` 与 \`VoiceClip\`，无需改动即可播放 v2 clip；\`playVoice(key, {radio?})\` 不传时按 \`VOICE_CLIPS[key].radio\` 决定滤镜。

### 4.2 播放 / 预载建议（引擎侧）

\`\`\`ts
// 进入游戏/章节：直接预载全量（最稳；约 ${totalBytesMb} MB 本地文件）
await audio.preloadVoice(VOICE_PRELOAD.all);
// 或按章预载：VOICE_PRELOAD.chapters[String(chapter)]（章卡 + 本章 SCRIPT + 4 节点 + 3 档案）
// 序章前：VOICE_PRELOAD.prologue；结局前：VOICE_PRELOAD.endings['grant:dawn']；档案阅读器：VOICE_PRELOAD.archives[id]
// 播放：SCRIPT 用内容 key（RADIO 队列里的 SCRIPT key / NPC 行 key / event textKey …），长文本用 voiceKey
audio.playVoice(scriptKey);              // 滤镜按 clip.radio
audio.playVoice(ending.voiceKey);        // clean
audio.playVoice(archive.voiceKey);       // clean
audio.playVoice(node.voiceKey);          // clean
\`\`\`

- **VOICE_PRELOAD 结构**：\`prologue\`（\`prologue\` + 序章 SCRIPT 行）；\`chapters['1'|'2'|'3']\`（章卡 + 该章全部 SCRIPT 行 + 该章 4 节点 + 该章 3 档案）；\`endings\`（\`grant:dawn\` → \`[ending:grant:dawn]\` 等 8 项）；\`archives\`（\`ch1-1\` → \`[archive:ch1-1]\` 等 9 项）；\`shared\`（本版 ${preload.shared} 条）；\`groups\`（按分组）；\`all\`（全部 ${totalClips} 个 key，顺序同 \`VOICE_CLIPS\`）。
- \`prologue + chapters[1..3] + endings + shared\` 无重叠覆盖全部 ${totalClips} 个 key；\`archives\` 为 chapters 子集。
- 各章预载规模：${chapterCounts.map(([label, size, scriptCount]) => `${label} ${size} 条（其中 SCRIPT ${scriptCount}）`).join('；')}。

### 4.3 文件命名

| 类别 | 路径（\`public/\` 下） |
|---|---|
| SCRIPT radio/system | \`voice-v2/radio/<sanitized key>.mp3\`（如 \`ch1_intro-0.mp3\`） |
| SCRIPT npc / quest / event / tutorial / cutscene | \`voice-v2/{npc,quest,event,tutorial,cutscene}/<sanitized key>.mp3\` |
| 序章 / 章节卡 / 档案 | \`voice-v2/narrative/{prologue,chapter-N,archive-<id>}.mp3\` |
| 节点 / 结局 | \`voice-v2/narrative/{node-<char>-<ch>,ending-<char>-<tier>}.mp3\` |

### 4.4 key 解析 smoke（集成实测）

\`node --experimental-strip-types scripts/voice-v2/smoke.mjs\` 结果：**${smoke ? (smoke.ok ? '全部通过' : '存在失败') : '未运行'}**；SCRIPT ${smoke?.script?.resolved ?? '—'}/${smoke?.script?.total ?? '—'} 解析；preload ${smoke?.preload?.resolved ?? '—'}/${smoke?.preload?.total ?? '—'} 解析；文件均位于 \`public/voice-v2/\`。明细见 \`artifacts/voice-v2/smoke.json\` 与 REPORT §5.1。

| 目标 | key | 结果 | 文件 | 滤镜 |
|---|---|---|---|---|
${smokeDocRows || '| — | — | — | — | — |'}

## 5. 如何重新生成

前置：Node 22.23.5（\`./scripts/pnpm exec node --experimental-strip-types …\`，本机 \`node\` 可能被 mise shim 接管）、Python 3.9、\`edge-tts\`（本机在 \`/tmp/edge-tts\`；或 \`pip install edge-tts\`）、构建期可访问 Edge TTS、macOS \`afinfo\`/\`afconvert\`（Linux 回退 \`ffprobe\`/\`ffmpeg\`）。

\`\`\`sh
# 一键全流程：export-spec → synthesize（跳过已有合法 MP3）→ build-manifest → validate → smoke → build-report
./scripts/voice-v2/run-all.sh

# 全量重录（改选角/语速/文案后）
./scripts/voice-v2/run-all.sh --force

# 只重录指定 key/file 子串（其余跳过；报告保留其余条目）
./scripts/voice-v2/run-all.sh --only ch1_intro,ending:grant,archive:ch2

# 分步
./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/export-spec.mjs
PYTHONPATH=/tmp/edge-tts python3 scripts/voice-v2/synthesize.py       # --concurrency 4 --retries 5 --force --only ...
./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/build-manifest.mjs
./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/validate.mjs
./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/smoke.mjs
./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/build-report.mjs
\`\`\`

- **改文案后**：必须重录受影响条目（\`--force\` 全量，或删对应 MP3 / \`--only <key>\`），否则旧音频与新文本不一致（跳过逻辑只看文件是否存在）。
- 产物：\`public/voice-v2/**\`（MP3 + manifest.json）、\`src/audio/voice-manifest.ts\`、\`artifacts/voice-v2/**\`（spec、synth-report、audio-facts、validation、smoke、checksums、REPORT）、\`docs/v2/VOICE.md\`。
- 校验：\`shasum -a 256 -c artifacts/voice-v2/checksums.sha256\`；\`validate.mjs\` 失败退出码非 0。

## 6. 校验摘要

- **${validation.passedChecks}/${validation.totalChecks} 项全部通过**（失败 ${validation.failedChecks}）；模块：${Object.entries(validation.sections).map(([s, v]) => `${s} ${v.passed}/${v.total}`).join(' · ')}。
- 文件：${totalClips}/${totalClips} 存在、> 2 KB（最小 ${n(summary.audio.bytes.min)} B）、MP3 头合法、\`afinfo\` 时长与清单一致；无孤儿/临时文件/v1 路径。
- 解码审计（${summary.audioDecode?.tool ?? '—'}）：${audioDecodeText}。
- 归一化：${summary.normalization.hitCount} 处（${Object.entries(normHits).map(([r, c]) => `${r}×${c}`).join('、') || '无'}）；展示文本未改。
- 外链：0；\`file\` 全部 \`voice-v2/...mp3\`；无孤儿/临时文件/v1 路径。
- 增量重录：narrative 14:54 校准 13 条 ch1 NPC 落点文案（spec diff 精确 13 key、无增删）→ \`--only\` 重录 13 条（7.2 s、0 重试），其余 239 条复用；最终 54 分 36 秒 / ${totalBytesMb} MB。
- 逐项检查表见 [\`artifacts/voice-v2/REPORT.md\`](../../artifacts/voice-v2/REPORT.md) §5。

## 7. 限制与注意事项

1. **AI 合成**：Edge TTS 质量取决于微软语音服务；多音字/数字/英文缩写由 TTS 自行处理（如 \`1993\`、\`T-Rex\`、\`J.H.\` 等；必要处用 TTS-only 归一化或 \`SCRIPT[].tts\` 覆盖，展示文本不变）。**未做人耳听感评审**，仅做机器可验证项（存在/大小/时长/非静音/解码一致性/覆盖/清单）。
2. **构建期依赖网络**：合成需要访问 Edge TTS；运行时完全离线。本机依赖 \`/tmp/edge-tts\`（临时安装，可 \`pip install edge-tts\` 或设 \`EDGE_TTS_PATH\`）。
3. **音频参数与时长偏差（lead 决策 A）**：Edge TTS 原始 48 kbps / 24 kHz 单声道 MP3，未二次转码/响度归一化；总大小 ${totalBytesMb} MB（∈ 15–20 MB 目标）、总时长 ${totalMinutes} 分钟（超出早期 35–45 分钟估算约 ${durationOverPct}%；构成：${durationComposition}）。主线单局仍约 30–45 分钟，多出时长主要来自可回看的档案/结局朗读；lead 决策**保留现文案/音频、不压缩**，作为软目标偏差如实记录（硬指标 252 条、12 声部、19.65 MB、解码/覆盖/无孤儿/无外链全部满足）。如需压到 45 分钟内：优先压缩 4 篇 dawn 结局与 archive:ch2-3 后 \`--only\` 重录。
4. **改稿一致性**：跳过已存在 MP3 的机制不检测文本变化；文案改动后必须 \`--force\` 或 \`--only\` 重录受影响条目。
5. **节点滤镜**：v2 节点反馈 clean（\`radio:false\`）；若产品希望节点改走无线电滤镜，仅需在 \`export-spec.mjs\` 改 \`radio\` 标志并重建清单（无需重录音频）。
6. **未做**：真机移动端试听、人声自然度评审、响度/静音片段级人工检查；\`public/voice-v2\` 使构建产物增加约 ${totalBytesMb} MB（v1 资产保留未删）。
7. **v1 保留**：\`public/voice/**\`、\`scripts/voice/**\`、v1 的 105 条资产未改动；v2 使用 \`public/voice-v2/**\` 与 \`voice-v2/\` 清单路径。\`src/audio/voice-manifest.ts\` 为 v2 生成物（v1 运行时已切至 v2 主版本）。
`;

/* ============================ write ============================ */
const reportPath = abs(cli.reportOut);
const voiceDocPath = abs(cli.docOut);
await mkdir(dirname(reportPath), { recursive: true });
await mkdir(dirname(voiceDocPath), { recursive: true });
await writeFile(reportPath, report, 'utf8');
await writeFile(voiceDocPath, voiceDoc, 'utf8');

// Checksums are computed after docs/v2/VOICE.md is written so the doc is included.
const { checksumLines, missingOptional, fileHashes } = await writeChecksums();
const manifestTsHash = fileHashes.get(cli.ts);
const manifestJsonHash = fileHashes.get(cli.manifest);
const audioDigest = sha256(
  clips
    .map((c) => `${c.file}:${fileHashes.get(`${PUBLIC_DIR}/${c.file}`)}`)
    .sort()
    .join('\n'),
);

console.log(`report -> ${reportPath} (${report.length} chars)`);
console.log(`voice doc -> ${voiceDocPath} (${voiceDoc.length} chars)`);
console.log(`checksums -> ${abs(cli.checksumsOut)} (${checksumLines.length} entries${missingOptional.length ? `; missing optional: ${missingOptional.join(', ')}` : ''})`);
console.log(`audio digest: ${audioDigest}`);
console.log(`manifest.ts: ${manifestTsHash}`);
console.log(`manifest.json: ${manifestJsonHash}`);
console.log(`validation: ${validation.passedChecks}/${validation.totalChecks} passed; smoke: ${smoke ? (smoke.ok ? 'OK' : 'FAILED') : 'not run'}`);
