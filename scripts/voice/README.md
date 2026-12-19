# 配音流水线（scripts/voice）

《侏罗纪公园：失控之夜》的 105 条普通话配音与运行时清单，全部由本目录脚本**在构建期**生成：
Edge TTS 联网合成 → 本地 MP3（`public/voice/**`）→ 清单（`src/audio/voice-manifest.ts` + `public/voice/manifest.json`）→ 独立自检 → 报告（`artifacts/voice/REPORT.md`）。
**运行时完全离线**：游戏只读取 `public/voice/` 下的本地 MP3，不访问任何第三方服务。

本目录是 task-7 的交付物；对应报告见 [`artifacts/voice/REPORT.md`](../../artifacts/voice/REPORT.md)（本地生成，`artifacts/` 被 `.gitignore` 忽略，可随时重建）。

## 1. 一键复跑

```sh
# 仓库根目录；已有合法 MP3 默认跳过，只补缺失/失败条目
./scripts/voice/run-all.sh

# 全量重录（105 条，约 90 秒；仅当改选角/文案/语速时需要）
./scripts/voice/run-all.sh --force

# 仅重录指定条目：删掉对应 MP3 后重跑（其余自动跳过），再重建清单/校验/报告
rm public/voice/radio/ch2_security-0.mp3
./scripts/voice/run-all.sh
```

分步命令（任一步可单独重跑，详见 §3）：

```sh
# 1) 从 src/content 导出 spec（拼接 / 归一化 / speech key / preload）
./scripts/pnpm exec node --experimental-strip-types scripts/voice/export-spec.mjs

# 2) Edge TTS 合成 MP3
PYTHONPATH=/tmp/edge-tts python3 scripts/voice/synthesize.py
#   已 pip install edge-tts 时可省略 PYTHONPATH：python3 scripts/voice/synthesize.py

# 3) 探测时长，生成 src/audio/voice-manifest.ts + public/voice/manifest.json + audio-facts.json
./scripts/pnpm exec node --experimental-strip-types scripts/voice/build-manifest.mjs

# 4) 独立自检（34 项：32 核心 + 2 解码审计；失败退出码非 0）
./scripts/pnpm exec node --experimental-strip-types scripts/voice/validate.mjs

# 5) 生成 artifacts/voice/REPORT.md + checksums.sha256
./scripts/pnpm exec node --experimental-strip-types scripts/voice/build-report.mjs
```

> Node 说明：若本机 `node` 被 mise shim 接管导致直接调用报 `No version is set for shim`，请用仓库提供的 `./scripts/pnpm exec node --experimental-strip-types …`（与 `scripts/package.json` 的 `typecheck`/`test` 一致）。`run-all.sh` 已封装这一步。

## 2. 依赖

| 依赖 | 版本/位置 | 用途 | 缺失时 |
|---|---|---|---|
| Node.js | 22.23.5（见 `scripts/pnpm`） | 运行 `.mjs` 并用 `--experimental-strip-types` 直接 import `src/content/*.ts` | — |
| Python | 3.9（系统 `python3`） | 运行 `synthesize.py` | — |
| `edge-tts` | 7.4.2；本机在 `/tmp/edge-tts` | 构建期调用微软 Edge TTS 合成 MP3 | `synthesize.py` 自动尝试 `EDGE_TTS_PATH` 与 `/tmp/edge-tts`；否则 `python3 -m pip install edge-tts` |
| 时长探测 | macOS 自带 `afinfo`；Linux 用 `ffprobe`（ffmpeg） | 读取真实 MP3 时长写入 `durationMs` | 两者都缺时 `build-manifest.mjs` / `validate.mjs` 报错退出（提示安装 ffprobe） |
| 解码审计（可选） | macOS 自带 `afconvert` 或 `ffmpeg` | `validate.mjs` 附加的 PCM 解码/非静音/时长复核 | 无解码器时仅跳过该 2 项并记 warning，核心 32 项仍执行 |
| 网络 | 仅构建期访问 Edge TTS | 合成语音 | 运行时不联网 |

- `synthesize.py` 的 import 回退顺序：`import edge_tts` → `EDGE_TTS_PATH` → `/tmp/edge-tts`；因此本机可直接 `PYTHONPATH=/tmp/edge-tts python3 scripts/voice/synthesize.py`，也可 `pip install edge-tts` 后直接运行。
- 本仓库固定用 `/tmp/edge-tts` 仅为本机便利；脚本不依赖它存在。

## 3. 脚本职责与参数

### 3.1 `export-spec.mjs` — 内容 → spec（105 条）

- 读取 `src/content/{title,characters,chapters,archives,nodes,endings,radio}.ts`（逐个 import；`index.ts` 的 extensionless re-export 在 Node ESM 下无法直接解析，故不经过 `index.ts`）。
- 选角（冻结，全部 A 方案）与拼接/归一化/命名/预载规则全部集中在本脚本；生成 `artifacts/voice/spec.json`（`--out` 可改）。
- 输出每条 clip：`key`、`file`、`group`、`radio`、`speaker`、`source`、`role`、`voice`、`rate`、`pitch`、`displayText`（原展示文本，用于 hash/字幕）、`ttsText`（归一化后，送入 TTS）、`textLength`；外加 `meta`（规则、计数、哈希示例、归一化命中、`speakerToRole`）与 `preload`。
- 内建自检：105 条 = 72 radio（34 组）+ 12 node + 1 prologue + 3 card + 8 ending + 9 archive；key/文件唯一；preload 覆盖与分区（105 恰好一次）；归一化无残留；哈希自洽；歧义对 `("a\nb","c")` / `("a","b\nc")` 不再碰撞。

### 3.2 `synthesize.py` — Edge TTS 合成（构建期）

```sh
PYTHONPATH=/tmp/edge-tts python3 scripts/voice/synthesize.py [选项]
```

| 选项 | 默认 | 说明 |
|---|---|---|
| `--spec` | `artifacts/voice/spec.json` | 输入 spec |
| `--out` | `public/voice` | MP3 输出目录（相对仓库根；clip 的 `voice/...` 去掉 `voice/` 前缀） |
| `--report` | `artifacts/voice/synth-report.json` | 合成/重试记录 |
| `--concurrency` | `4` | 并发请求数，钳制到 1–4 | 
| `--retries` | `5` | 首次失败后的重试次数（即每条约最多 `1 + retries = 6` 次尝试） |
| `--timeout` | `150` | 单次尝试超时（秒） |
| `--force` | 关 | 忽略已有 MP3，全部重录 |

- 重试/退避：1.5s → 3s → 6s → 12s → 20s（封顶）+ 0–1s 抖动；edge-tts 内部默认另带 2 次重试。
- 原子写入：先写 `<file>.part`，校验 > 2 KB 且 MP3 头合法后 `os.replace` 为最终文件；中断不会留半截 MP3。
- 可续跑：已有合法 MP3（>2 KB 且 ID3/帧同步头）默认跳过；重跑同一命令只补缺失/失败条目。
- 历史合并：重试/错误记录按**输出文件（file）**跨运行累积（`totalAttempts`/`allErrors`/`allWaitsSec`/`runs`），因此 speech key 重新编码后重跑也不会丢失历史；`--force` 则从零开始记录。
- 退出码：全部成功为 0；仍有失败为 1，并打印 `FAILED clips` 与 `synth-report.json.failures`。
- 限流处理：默认并发 4 已足够；若遇 `NoAudioReceived`/`403` 等，脚本自动退避重试；仍多时 `--concurrency 3 --retries 8`。

### 3.3 `build-manifest.mjs` — 探测时长 + 生成清单

```sh
./scripts/pnpm exec node --experimental-strip-types scripts/voice/build-manifest.mjs [--generated-at <ISO>]
```

- 对每个 clip：检查文件存在、> 2 KB、`afinfo`（回退 `ffprobe`）可读时长 > 0；失败则列出并以非 0 退出（不会写出半成品清单）。
- 生成 `src/audio/voice-manifest.ts`：保留骨架的导出名/类型（`VoiceGroup`、`VoiceClip`、`VoiceCastEntry`、`VOICE_CLIPS`、`VOICE_CAST`、`VOICE_PRELOAD`、`VOICE_STATS`）与 `fnv1aHash` / `speechVoiceKey` / `getVoiceClip` 实现，只填数据；头注释写明快照统计、speaker→角色映射与生成方式。
- 生成 `public/voice/manifest.json`：`version`、`project`、`generatedAt`、`stats`、`cast`、`preload`、`clips`；与 TS 导出逐字段一致。
- 生成 `artifacts/voice/audio-facts.json`：逐条 `bytes` / `durationMs` / `secPerChar` / `bitrate` / 分组汇总 / 极值，供校验与报告使用。
- `--generated-at` 或环境变量 `VOICE_GENERATED_AT` 可固定时间戳（默认当前 UTC 时间）。
- 注意：`src/audio/voice-manifest.ts` 与 `public/voice/manifest.json` 是生成物，**不要手改**；改内容/选角后重跑流水线。

### 3.4 `validate.mjs` — 独立验收（34 项：32 核心 + 2 解码审计）

```sh
./scripts/pnpm exec node --experimental-strip-types scripts/voice/validate.mjs
```

不信任生成脚本的中间结果：重新 import `src/content/*.ts` 与 `src/audio/voice-manifest.ts`，用**独立实现**的 FNV-1a / 归一化 / 拼接规则构建期望模型，再与磁盘 MP3、`afinfo` 实测、清单、`synth-report.json`、`public/voice/manifest.json` 交叉比对。结果写入 `artifacts/voice/validation.json`（含每条检查的 `ok/detail` 与统计），失败退出码为 1。覆盖：

| 模块 | 检查 |
|---|---|
| `files` | 105 个 MP3 存在、>2 KB、MP3 头合法、`afinfo` 时长与 `durationMs` 一致、语速/码率合理、无缺失/孤儿/`.part`；时长工具可用 |
| `audio-decode`（附加，需 `afconvert` 或 `ffmpeg`） | 105 条全部解码为 24 kHz PCM 成功；全部非静音（RMS ≥ 0.01、峰值 ≥ 0.05）；解码时长与 `afinfo` 偏差 ≤ 100 ms（无截断/静音占位）。无解码器时跳过并记 warning，核心 32 项仍生效 |
| `content` | `fnv1aHash` 标准向量（`""`/`a`/`foobar`/`hello`/`hello world`）；`speechVoiceKey` 长度前缀编码与歧义对；72 RADIO + 12 节点命中；`prologue`/`chapter:1..3`/8 endings/9 archives 命中；105 key 顺序与内容；旧编码 key 已清除；每文件存在 |
| `normalize` | TTS 文本 = 原文 + 3 条规则；命中统计（N·奈德里 ×2、J.H. ×2、R. ×1）；字幕保留原文；数字/引号/非人名 `·` 保留；无残留 token |
| `concat` | 序章 / 章节卡 / 结局 / 档案拼接规则；结局不读副题/统计、quote 句末完整 |
| `preload` | 分章预载结构（内容 + 顺序）；所有列表无重复、key 存在、文件存在；`prologue + chapters + endings` 恰好覆盖 105 且无重叠；archives 为章节子集 |
| `cast` | 8 个冻结音色/语速/音高与互异；每条 clip 的 voice/rate/pitch 归属正确；`synth-report` 105 条记录、0 失败、重试历史自洽、并发 ≤4 |
| `stats` | `VOICE_STATS` 与磁盘实测一致；`manifest.json` 与 TS 导出逐字段一致；`getVoiceClip` 全量可用 |
| `links` | 全部 `file` 为本地 `voice/...mp3` 且符合命名规则；TS/JSON 无外链、无 `//` |

### 3.5 `build-report.mjs` — 报告与校验和

```sh
./scripts/pnpm exec node --experimental-strip-types scripts/voice/build-report.mjs
```

- 读取 `spec.json`、`audio-facts.json`、`synth-report.json`、`validation.json`，生成 `artifacts/voice/REPORT.md`（总览/分组/选角/拼接与归一化/哈希规则/预载/自检/重试/105 行文件清单/复跑命令/偏差/指纹）。
- 同时写 `artifacts/voice/checksums.sha256`（105 MP3 + 两个 manifest + 脚本），可用 `shasum -a 256 -c artifacts/voice/checksums.sha256` 校验。
- 报告中的数字均来自上述产物，重跑流水线即刷新；`artifacts/` 被 `.gitignore` 忽略。

## 4. 冻结契约（task-7 + lead 确认）

### 4.1 音色与选角（全部 A）

| 角色 id | 显示名 | voice | rate | pitch | 用途 |
|---|---|---|---|---|---|
| `narrator` | 旁白 | `zh-CN-XiaoxiaoNeural` | `-7%` | `-2Hz` | 序章、章节卡、档案 |
| `hammond` | 哈蒙德 | `zh-CN-YunyangNeural` | `-8%` | `-6Hz` | 无线电（码头安全屋） |
| `grant` | 艾伦·格兰特（radio 短名：格兰特） | `zh-CN-YunxiNeural` | `-4%` | `-3Hz` | 无线电、节点、结局 |
| `sattler` | 艾莉·萨特勒（radio 短名：萨特勒） | `zh-CN-XiaoyiNeural` | `-5%` | `-1Hz` | 无线电、节点、结局 |
| `malcolm` | 伊恩·马尔科姆（radio 短名：马尔科姆） | `zh-CN-YunjianNeural` | `+2%` | `+0Hz` | 无线电、节点、结局 |
| `muldoon` | 罗伯特·穆尔多（radio 短名：穆尔多） | `zh-TW-YunJheNeural` | `-10%` | `-8Hz` | 无线电、节点、结局 |
| `radio` | 电台 | `zh-TW-HsiaoChenNeural` | `+3%` | `+0Hz` | 电台播报 |
| `system` | 系统广播 | `zh-CN-YunxiaNeural` | `-2%` | `-4Hz` | 安保/门禁广播 |

- 结局使用对应角色声线（`grant`→Yunxi、`sattler`→Xiaoyi、`malcolm`→Yunjian、`muldoon`→YunJhe）；节点反馈同上。
- `VOICE_CAST` 以角色 id 为键；`speaker` 显示名：无线电用短名（`格兰特` 等），节点/结局用角色全名（`艾伦·格兰特` 等），旁白用 `旁白`。
- 选角表集中在 `export-spec.mjs` 的 `CAST`；改选角即改此处并重录（`--force`）。

### 4.2 105 条范围与命名

| 类别 | 数量 | key | 文件（`public/` 下） | speaker | radio |
|---|---:|---|---|---|---|
| 无线电 | 72（34 组） | `speech:<hash>` | `voice/radio/<radioKey>-<idx>.mp3` | 原文 speaker（短名） | `true` |
| 节点反馈 | 12（4 人 × 3 章） | `speech:<hash>` | `voice/nodes/<char>-<chapter>.mp3` | `CHARACTER_COPY[char].name` | `true` |
| 序章 | 1 | `prologue` | `voice/narrative/prologue.mp3` | `旁白` | `false` |
| 章节卡 | 3 | `chapter:1..3` | `voice/narrative/chapter-1..3.mp3` | `旁白` | `false` |
| 结局 | 8 | `ending:<char>:<tier>` | `voice/narrative/ending-<char>-<tier>.mp3` | 角色全名 | `false` |
| 档案 | 9 | `archive:<id>` | `voice/narrative/archive-<id>.mp3` | `旁白` | `false` |

- `source`：`radio:<group>:<idx>`、`node:<char>:<chapter>`、`prologue`、`chapter:<n>`、`ending:<char>:<tier>`、`archive:<id>`。
- 含未使用的 `RADIO.prologue` 3 行；`RADIO` 全部 34 组 / 72 行均生成。当前无重复行，故 105 key ↔ 105 文件；脚本保留按 speech key 去重（共用 clip）逻辑以兼容未来重复行。

### 4.3 朗读文本拼接（只影响 TTS；字幕/展示文本不变）

| 类别 | 送入 TTS 的文本 |
|---|---|
| 无线电 | `line.text` 原样 |
| 节点 | `node.completeText` 原样 |
| 序章 | `${PROLOGUE_COPY.title}。${PROLOGUE_COPY.body.join('')}`（标题 + 4 段） |
| 章节卡 | `第一章/第二章/第三章。${title}。${tagline}`（与 UI 一致） |
| 结局 | `${title}。${quote ?? ''}${body.join('')}`（quote 句末缺标点时自动补 `。`；不读副题/统计） |
| 档案 | `${title}。${source}。${body}` |

**归一化（仅 TTS 文本）**：`N·奈德里` → `奈德里`；`J.H.` → `J H`；`R.` → `R`；其余数字/标点（含档案标题/来源中的 `·`）保留。原文用于字幕与 hash：当前命中 5 处（`N·奈德里` ×2、`J.H.` ×2、`R.` ×1）。

### 4.4 speech key 哈希规则（2026-12-19 去歧义迁移，**以代码为准**）

```ts
// src/audio/voice-manifest.ts
export function fnv1aHash(text: string): string;        // 标准 FNV-1a 32-bit，UTF-16 code units，hex 8 位（未改）
export function speechVoiceKey(speaker: string, text: string): string {
  return `speech:${fnv1aHash(`${speaker.length}:${speaker}${text}`)}`;
}
```

- 旧编码 `speaker + '\n' + text` 有歧义（`("a\nb","c")` 与 `("a","b\nc")` 同 payload），已废弃；新编码在 payload 前加 speaker 的 UTF-16 长度前缀，可无歧义解析。
- `fnv1aHash` 标准向量：`""=811c9dc5`、`a=e40c292c`、`foobar=bf9cf968`、`hello=4f9f2cab`、`hello world=d58b3fa7`。
- 示例：`speechVoiceKey('a\nb','c') = speech:cdd3a5e0` ≠ `speechVoiceKey('a','b\nc') = speech:9e7c68a6`。
- `text` 为**原展示文本**（radio `line.text`；node `completeText`），不归一化；`speaker` 为原 speaker（节点用 `CHARACTER_COPY[char].name`）。
- 下游请调用 `voice-manifest.ts` 导出的 `speechVoiceKey`，不要自行按旧编码计算。
- 迁移影响：84 个 speech key 重算（音频/文件未变），21 个叙事 key 不变，`VOICE_PRELOAD` 同步；`synth-report.json` 的 key 按 file 重映射并保留首次合成记录（见 REPORT §6/§9）。

### 4.5 `VOICE_PRELOAD`（分章预载，已与 lead 确认）

| 键 | 数量 | 内容 |
|---|---:|---|
| `prologue` | 4 | 序章旁白 `prologue` + `RADIO.prologue` 3 行 |
| `chapters['1']` | 37 | `chapter:1` + ch1 10 组 radio（21 行）+ `char_intro_*` 4 组（8 行）+ 4 节点 + 3 档案 |
| `chapters['2']` | 30 | `chapter:2` + ch2 11 组 radio（22 行）+ 4 节点 + 3 档案 |
| `chapters['3']` | 26 | `chapter:3` + ch3 8 组 radio（18 行）+ 4 节点 + 3 档案 |
| `endings` | 8 | `'grant:dawn'` 等 → `['ending:<char>:<tier>']` |
| `archives` | 9 | `'ch1-1'` 等 → `['archive:<id>']`（同时属于所属章节预载） |
| `all` | 105 | 全部 key，顺序同 `VOICE_CLIPS` |

`prologue + chapters['1'] + chapters['2'] + chapters['3'] + endings` 恰好无重叠覆盖全部 105 key；`archives` 为 chapters 子集。`RADIO.prologue` 为未使用备用（当前 main 未播放），预载无害。

## 5. 修改内容 / 选角后的更新流程

1. **只改文案**：改 `src/content/**` → 重跑 `export-spec`（key 可能变；文件名不变）→ 重跑 `synthesize.py`（只重录内容变化的文件？注意：`synthesize.py` 的跳过只看文件是否存在，不看文本；**文案变化后对应旧 MP3 不会自动重录**，需 `--force` 全量重录，或删除受影响的 MP3 后重跑）→ `build-manifest` → `validate` → `build-report`。
   - 建议：文案改动后 `./scripts/voice/run-all.sh --force`（约 90 s），保证音频与新文案一致；`validate.mjs` 只能校验 key/文本/时长一致性，不能校验音频内容是否读的是新文案，故务必重录受影响条目。
   - 若增删 RADIO 行导致 `<radioKey>-<idx>` 序号变化，旧序号文件会成为孤儿；`validate.mjs` 会报孤儿 MP3，清理 `public/voice/radio/` 后重录即可。
2. **只改选角/语速**：改 `export-spec.mjs` 的 `CAST`，倾向用 `--force` 全量重录，再重建清单/校验/报告。
3. **只改拼接/归一化**：改 `export-spec.mjs` 与 `validate.mjs` 对应规则（两处独立实现需同步），`--force` 重录，重建。
4. **只重算 hash / 清单（不重录）**：改 `export-spec.mjs`、`build-manifest.mjs`、`validate.mjs` 及 `build-manifest.mjs` 中 `speechVoiceKey` 模板；重跑 `export-spec` → `build-manifest` → `validate` → `build-report`；`synth-report.json` 需按 file 重映射 key（或重跑 `synthesize.py`，已有文件会被跳过并按 file 继承历史，但该次运行的 `synthesized` 计数会变为 0/skipped 105）。

## 6. 排障

| 现象 | 处理 |
|---|---|
| `edge-tts is not importable` | `PYTHONPATH=/tmp/edge-tts python3 scripts/voice/synthesize.py`，或 `python3 -m pip install edge-tts`，或设 `EDGE_TTS_PATH` |
| 偶发 `NoAudioReceived` / 超时 / 403 | 脚本自动退避重试；仍多时 `--concurrency 3 --retries 8`；已成功的会自动跳过 |
| 中途 Ctrl-C | 直接重跑同一命令：已有合法 MP3 跳过，`.part` 临时文件会被清理/覆盖 |
| `Cannot read MP3 duration` | 装 `ffprobe`（macOS 自带 `afinfo` 正常不会遇到） |
| `node: No version is set for shim` | 用 `./scripts/pnpm exec node --experimental-strip-types …` 或 `./scripts/voice/run-all.sh` |
| `validate.mjs` 报 `missing on disk` / 孤儿 | 删除多余 MP3 / 补跑 `synthesize.py` 后重建清单 |
| 报告数字/证据需要刷新 | 依次重跑 `validate.mjs` → `build-report.mjs`（依赖前序产物） |

## 7. 文件一览

```
scripts/voice/
  export-spec.mjs     内容 → artifacts/voice/spec.json（105 条；拼接/归一化/哈希/preload）
  synthesize.py       Edge TTS 并发合成（重试/退避/原子写/续跑/历史合并）→ public/voice/**/*.mp3
  build-manifest.mjs  afinfo/ffprobe 时长 + 生成 src/audio/voice-manifest.ts、public/voice/manifest.json、audio-facts.json
  validate.mjs        独立 34 项验收（含解码审计）→ artifacts/voice/validation.json
  build-report.mjs    生成 artifacts/voice/REPORT.md + checksums.sha256
  run-all.sh          一键执行 1–5（参数透传 synthesize.py）
  README.md           本文件

产物：
  public/voice/radio/*.mp3（72）、nodes/*.mp3（12）、narrative/*.mp3（21）、manifest.json
  src/audio/voice-manifest.ts
  artifacts/voice/{spec.json,synth-report.json,synth.log,audio-facts.json,validation.json,checksums.sha256,REPORT.md}
```

## 8. 变更记录

- **2026-12-19 初始交付**：按 task-7 生成 105 条（8,926,992 B / 1,487,832 ms = 1487.8 s；Edge TTS 7.4.2，并发 4，105/105 首次成功，0 重试/0 失败，87.7 s）。
- **2026-12-19 哈希去歧义迁移（lead/QA）**：`speechVoiceKey` 改为长度前缀 `speaker.length + ':' + speaker + text`；重算 84 个 speech key（音频/文件未重录），21 个叙事 key 不变，`VOICE_PRELOAD` 同步，`synth-report.json` 按 file 重映射并标注迁移；`validate.mjs` 增补旧编码清除、歧义对、`hello` 向量与解码审计等检查（共 34 项）；`synthesize.py` 历史改为按 file 继承以兼容 key 变更；报告补充哈希规则与总时长/大小说明。
- **长结局验收**：`ending:muldoon:dawn` 62.3 s / `ending:muldoon:survivor` 60.1 s；lead 已与 verifier 对齐长叙事（ending/prologue/archive）上限为 90 s，未改音频/语速。
