# v2.0 配音流水线（scripts/voice-v2）

《侏罗纪公园：失控之夜》v2.0 写实生存重构的 **240–280 条**普通话配音与运行时清单，全部由本目录脚本**在构建期**生成：
`src/v2/content/**`（narrative 维护）→ spec → Edge TTS 联网合成 → 本地 MP3（`public/voice-v2/**`）→ 清单（`src/audio/voice-manifest.ts` + `public/voice-v2/manifest.json`）→ 独立自检（含解码审计）→ 集成 smoke → 报告（`artifacts/voice-v2/REPORT.md` + `docs/v2/VOICE.md`）。
**运行时完全离线**：游戏只读取 `public/voice-v2/` 下的本地 MP3，不访问任何第三方服务。全部人声为 **AI 合成**（Edge TTS 神经网络语音，非真人、不模仿演员），游戏内已披露。

- 交付文档：[`docs/v2/VOICE.md`](../../docs/v2/VOICE.md)（选角、分组、接入、复跑、AI 声明、限制）。
- 详细报告：[`artifacts/voice-v2/REPORT.md`](../../artifacts/voice-v2/REPORT.md)（本地产物，`artifacts/` 被 `.gitignore` 忽略，可随时重建）。
- v1 的 `scripts/voice/**` 与 `public/voice/**` 保留未动；v2 使用 `public/voice-v2/**` 与 `voice-v2/...` 清单路径。

## 1. 一键复跑

```sh
# 仓库根目录；已有合法 MP3 默认跳过，只补缺失/失败条目
./scripts/voice-v2/run-all.sh

# 全量重录（改选角/语速/文案后；约 4–6 分钟，视条数）
./scripts/voice-v2/run-all.sh --force

# 只重录匹配的 key/file 子串（其余跳过；报告保留其余条目）
./scripts/voice-v2/run-all.sh --only ch1_intro,ending:grant,archive:ch2

# 分步命令（任一步可单独重跑，详见 §3）
./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/export-spec.mjs
PYTHONPATH=/tmp/edge-tts python3 scripts/voice-v2/synthesize.py
./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/build-manifest.mjs
./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/validate.mjs
./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/smoke.mjs
./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/build-report.mjs
```

`run-all.sh` 依次执行：**1/6** export-spec → **2/6** synthesize（`tee` 到 `artifacts/voice-v2/synth.log`；失败即中止）→ **3/6** build-manifest → **4/6** validate → **5/6** smoke → **6/6** build-report；全部成功输出 `ALL_OK`。`--force` / `--only` / `--concurrency` / `--retries` 等参数原样透传给 `synthesize.py`。

> Node 说明：若本机 `node` 被 mise shim 接管导致 `No version is set for shim`，请用 `./scripts/pnpm exec node --experimental-strip-types …`（与 `scripts/package.json` 的 `typecheck`/`test` 一致）；`run-all.sh` 已封装。`run-all.sh` 使用 bash（`pipefail`）。

## 2. 依赖

| 依赖 | 版本/位置 | 用途 | 缺失时 |
|---|---|---|---|
| Node.js | 22.23.5（见 `scripts/pnpm`） | 运行 `.mjs` 并用 `--experimental-strip-types` 直接 import `src/v2/content/*.ts` | — |
| Python | 3.9（系统 `python3`） | 运行 `synthesize.py` | — |
| `edge-tts` | 7.4.2；本机在 `/tmp/edge-tts` | 构建期调用 Edge TTS 合成 MP3 | `synthesize.py` 自动尝试 `EDGE_TTS_PATH` 与 `/tmp/edge-tts`；否则 `python3 -m pip install edge-tts` |
| 时长探测 | macOS 自带 `afinfo`；Linux 用 `ffprobe` | 读取真实 MP3 时长写入 `durationMs` | 两者都缺时 `build-manifest.mjs` / `validate.mjs` 报错退出 |
| 解码审计 | macOS 自带 `afconvert` 或 `ffmpeg` | `validate.mjs` 解码全部 MP3 为 24 kHz PCM，检查非静音/时长一致 | 无解码器时跳过该 2 项并记 warning |
| 网络 | 仅构建期访问 Edge TTS | 合成语音 | 运行时不联网 |

- 选角真值在 `src/v2/content/cast.ts`（12 声部）；`export-spec.mjs` 从其读取，不在此重复硬编码。12 声部使用 10 个不同 Edge 音色模型（`Yunyang` 复用为哈蒙德/老周低音变体；`Yunjian` 复用为马尔科姆/阿海低音变体；`小满` = `zh-CN-XiaobeiNeural`，`林岚` = `zh-TW-HsiaoYuNeural`）。
- `src/v2/content/*.ts` 单文件只含 `import type` 时可被 Node 直接 import；`load-content.mjs` 另注册了 TS 解析 hook，兼容 `./ids` 这类无扩展名相对 import 与 `index.ts` 的 `CONTENT` 聚合（优先按文件 import）。

## 3. 脚本职责与参数

### 3.1 `lib/load-content.mjs` — 内容加载器（形状容错）

- 逐个动态 import `src/v2/content/{cast,ids,title,chapters,characters,script,radio,archives,nodes,endings,npcs,sidequests,events,tutorial,index}.ts`；按候选导出名定位：`TITLE_COPY`、`PROLOGUE_COPY`、`CHAPTER_COPY`、`CHARACTER_COPY`、`SCRIPT`、`RADIO`、`ARCHIVES`、`NODES`/`PERSONAL_NODES`、`ENDINGS`、`NPCS`、`SIDE_QUESTS`、`EVENTS`、`CAST`；也支持 `index.ts` 的 `CONTENT` pack 作兜底。
- 仅做形状归一化（数组/记录、排序、默认 `voiceKey`），**不做**配音规则（拼接/归一化/预载/命名在 export-spec 与 validate 中各自实现）。
- `VOICE_V2_CONTENT_DIR` 环境变量可指向替代内容目录（用于 fixture dry-run，不触碰真实内容）。

### 3.2 `export-spec.mjs` — 内容 → spec

```sh
./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/export-spec.mjs [--out <spec.json>]
```

- 生成 `artifacts/voice-v2/spec.json`（默认）。每条 clip：`key`、`file`（`voice-v2/...`）、`group`、`radio`、`speaker`、`source`、`role`、`voice`/`rate`/`pitch`、`displayText`（原展示文本，字幕/展示用，不改）、`ttsText`（归一化后送入 TTS）、`textLength`、`concat`，以及可选 `ttsOverride`。
- 范围：**全部 `SCRIPT` 条目** + 1 序章 + 3 章节卡 + 9 档案 + 12 节点 + 8 结局；硬校验总条数 **240–280**、SCRIPT **207–247**、longform 33（1/3/9/12/8）。
- key：SCRIPT 用记录键；longform 用内容 `voiceKey`，且必须等于 canonical（`prologue` / `chapter:1..3` / `archive:<id>` / `node:<char>:<chapter>` / `ending:<char>:<tier>`）。
- 分组 / 目录映射：
  - SCRIPT `group: 'radio'|'system'` → `voice-v2/radio/<sanitized key>.mp3`；`npc` → `npc/`；`quest` → `quest/`；`event` → `event/`；`tutorial` → `tutorial/`；`cutscene` → `cutscene/`；缺省按 `radio`/`cutscene`。key 中非 `[A-Za-z0-9._-]` 字符替换为 `-`（`ch1_intro:0` → `ch1_intro-0.mp3`）。
  - 长文本 → `voice-v2/narrative/{prologue,chapter-N,node-<char>-<ch>,ending-<char>-<tier>,archive-<id>}.mp3`。
- 滤镜：SCRIPT `radio` = content `radio`（缺省 `group` 为 radio/system 时 true）；NPC/quest/cutscene/tutorial 为 false；**长文本全部 false（含节点）**。
- 朗读文本（仅 TTS；展示/字幕不变）：
  - SCRIPT：`entry.tts ?? entry.text`
  - 序章：`${title}。${body.join('')}`
  - 章节卡：`第一章/第二章/第三章。${title}。${tagline}`
  - 节点：`completeText`
  - 结局：`${title}。${quote}${body.join('')}`（quote 句末保证标点；不读 subtitle/epilogue；全文句末兜底）
  - 档案：`${title}。${source}。${body.join('')}`
- TTS-only 归一化：`N·奈德里→奈德里`、`J.H.→J H`、`R.→R`（`NORMALIZATION_RULES`）；展示文本与 key 不变。若新增缩写/人名需特殊读法，在此与 `validate.mjs` 的 `NORMALIZATION_RULES` 同步加规则，或由 narrative 给该行加 `tts` 覆盖。
- 章节归属（用于 `VOICE_PRELOAD`）：SCRIPT key 以 `ch1_`/`ch2_`/`ch3_` 开头 → 对应章；其余依次按 RADIO 序列、event `textKey`、quest `radioOffer/radioDone`、NPC 前缀/`NPC_CHAPTER` 推断；仍无法归属 → `shared`（本版 0 条）。
- 内建自检：计数/范围；key/文件唯一；longform canonical；12 声部全部使用、4 NPC 声部使用；RADIO 序列只引用 SCRIPT key；17 个必选序列 + `char_intro_*` + `ch2_kids_other`；preload 分区无重叠覆盖全部；无外链、无 v1 `voice/` 路径。
- 输出 `meta`：计数、拼接/归一化规则、哈希兼容说明、RADIO 序列映射、章节归属、scan（`·`/latin token 统计、`tts` 覆盖、长文本段落句末提示）、cast 映射、内容来源文件。

### 3.3 `synthesize.py` — Edge TTS 合成（构建期）

```sh
PYTHONPATH=/tmp/edge-tts python3 scripts/voice-v2/synthesize.py [选项]
```

| 选项 | 默认 | 说明 |
|---|---|---|
| `--spec` | `artifacts/voice-v2/spec.json` | 输入 spec |
| `--out` | `public/voice-v2` | MP3 输出目录（clip 的 `voice-v2/...` 去掉 `voice-v2/` 前缀） |
| `--report` | `artifacts/voice-v2/synth-report.json` | 合成/重试记录 |
| `--concurrency` | `4` | 并发请求数，钳制到 1–4 |
| `--retries` | `5` | 首次失败后的重试次数（每条约最多 6 次尝试） |
| `--timeout` | `150` | 单次尝试超时（秒） |
| `--force` | 关 | 忽略已有 MP3，全部重录 |
| `--only` | 空 | 逗号分隔子串；只合成 key/file 命中者，其余条目从上次报告带入 |

- 重试/退避：1.5s → 3s → 6s → 12s → 20s（封顶）+ 0–1s 抖动；edge-tts 内部默认另带 2 次重试。
- 原子写入：先写 `<file>.part`，校验 > 2 KB 且 MP3 头合法后 `os.replace`；中断不会留半截 MP3。
- 可续跑：已有合法 MP3（>2 KB 且 ID3/帧同步头）默认跳过；重跑同一命令只补缺失/失败条目。
- 历史合并：重试/错误按**输出文件**跨运行累积（`totalAttempts`/`allErrors`/`allWaitsSec`/`runs`）；`--force` 从零记录。
- 退出码：全部成功 0；仍有失败 1，并打印 `FAILED clips` 与 `synth-report.json.failures`。
- 限流处理：默认并发 4 已足够；若遇 `NoAudioReceived`/`403`，脚本自动退避重试；仍多时 `--concurrency 3 --retries 8`。

### 3.4 `build-manifest.mjs` — 探测时长 + 生成清单

```sh
./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/build-manifest.mjs [--generated-at <ISO>]
```

- 对每个 clip：文件存在、> 2 KB、`afinfo`（回退 `ffprobe`）可读时长 > 0；失败则列出并非 0 退出（不写半成品清单）。
- 生成 `src/audio/voice-manifest.ts`：保持 v1 导出 API（`VoiceGroup`、`VoiceClip`、`VoiceCastEntry`、`VOICE_CLIPS`、`VOICE_CAST`、`VOICE_PRELOAD`、`VOICE_STATS`、`fnv1aHash`、`speechVoiceKey`、`getVoiceClip`），新增 `VOICE_CAST_BY_SPEAKER`、`VOICE_PRELOAD.shared`/`.groups`；`VoiceGroup` 扩展为 12 组；`file` 为 `voice-v2/...`。
- 生成 `public/voice-v2/manifest.json`（`version: 2`、`edition`、`generatedAt`、`stats`、`cast`、`castBySpeaker`、`preload`、`clips`）。
- 生成 `artifacts/voice-v2/audio-facts.json`：逐条 `bytes`/`durationMs`/`secPerChar`/`bitrate`/分组汇总/声部汇总/极值。
- `--generated-at` 或环境变量 `VOICE_GENERATED_AT` 可固定时间戳；`--spec`/`--public`/`--ts`/`--json`/`--facts` 可覆盖路径（fixture 用）。
- 注意：`src/audio/voice-manifest.ts` 与 `public/voice-v2/manifest.json` 是生成物，**不要手改**。

### 3.5 `validate.mjs` — 独立验收（失败退出码非 0）

```sh
./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/validate.mjs
```

不信任生成脚本的中间结果：重新 import `src/v2/content/**` 与 `src/audio/voice-manifest.ts`，用**独立实现**的归一化/拼接/章节归属/文件命名/preload 构建期望模型，再与磁盘 MP3、`afinfo` 实测、清单、`synth-report.json`、`public/voice-v2/manifest.json` 交叉比对。结果写入 `artifacts/voice-v2/validation.json`。覆盖：

| 模块 | 检查 |
|---|---|
| `files` | 240–280 个 MP3 存在、>2 KB、MP3 头合法、`afinfo` 时长与 `durationMs` 一致、语速/码率合理、无缺失/孤儿/临时文件/非 MP3 杂项；总大小/时长/极值 |
| `audio-decode` | 全部解码为 24 kHz PCM；全部非静音（RMS ≥ 0.01、峰值 ≥ 0.05）；解码时长与 `afinfo` 偏差 ≤ 100 ms |
| `content` | 总条数 240–280 / SCRIPT 207–247；`VOICE_CLIPS` 恰为期望 key 且顺序一致；每个 SCRIPT key 有 clip 且字段/文件正确；RADIO 序列（17 必选 + char_intro_* + ch2_kids_other）只引用 SCRIPT key；每条 radio-flagged 行都在序列中、每条 SCRIPT 行都被 RADIO/NPC/quest/event 引用；长文本 1+3+12+8+9 与必需 ID 集；12 声部/12 role/4 NPC 声部全部使用、NPC/quest 行使用 NPC 声部；LOGS 与 ending epilogue/subtitle 未配音 |
| `normalize` | TTS 文本 = 原文 + 规则（或 `entry.tts` 覆盖）；展示文本不变；数字/引号/非人名 `·` 保留；无 `N·`/`J.H.`/`R.` 残留；spec 命中统计与独立重扫一致 |
| `concat` | 序章/章节卡/结局/档案/节点/SCRIPT 拼接规则；长文本句末标点；结局不读副题/epilogue；无 `。。` |
| `preload` | prologue/chapters[1..3]/endings/archives/shared/groups/all 与期望逐项一致；无重复/悬空；分区覆盖全部 key 恰好一次；archives 为章节子集；groups 与 `VOICE_CLIPS` 一致 |
| `cast` | `VOICE_CAST` 12 项 + `VOICE_CAST_BY_SPEAKER` 与 cast.ts 一致；10 个不同 Edge 音色；每条 clip 的 voice/rate/pitch/speaker 归属正确；节点/结局使用角色声部；synth-report 全覆盖、0 失败、重试历史自洽、并发 ≤ 4、10 个模型均被使用 |
| `stats` | `VOICE_STATS` 与磁盘实测一致；`manifest.json` 与 TS 导出逐字段一致；`getVoiceClip` 全量/未知 key；`fnv1aHash` 标准向量、`speechVoiceKey` 长度前缀防歧义；0 个 `speech:` 哈希 key |
| `smoke` | `prologue`、`chapter:1..3`、`ending:grant:dawn`、`node:grant:1`、`archive:ch1-1`、SCRIPT radio/npc/quest/event/cutscene/tutorial 全部 `getVoiceClip` 命中且文件存在；全部 key 解析 |
| `links` | 全部 `file` 为本地 `voice-v2/...mp3` 且符合命名规则；无 v1 `voice/` 路径；TS/JSON/spec 无外链；`source` 规范 |
| `targets` | 条数 240–280 硬指标；35–45 分钟 / 15–20 MB 软目标记录（超出记 warning，不失败） |

### 3.6 `smoke.mjs` — 集成 key 解析冒烟

```sh
./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/smoke.mjs
```

- 直接 import `src/audio/voice-manifest.ts` + 内容，检查：`getVoiceClip('prologue')`、`chapter:1..3`、全部 8 个 `ending:*`、全部 12 个 `node:*`、全部 9 个 `archive:*`、SCRIPT radio/npc/quest/event/cutscene/tutorial 各 1 个、全部 SCRIPT key、全部 `VOICE_PRELOAD.all`；每个解析到的 `file` 在 `public/voice-v2/` 下存在且 > 2 KB；TS 与 JSON 清单 key 数一致。
- 写 `artifacts/voice-v2/smoke.json`；失败退出码 1。游戏接入前可单独跑，秒级完成。

### 3.7 `build-report.mjs` — 报告、文档与校验和

```sh
./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/build-report.mjs
```

- 读取 `spec.json`、`audio-facts.json`、`synth-report.json`、`validation.json`、`smoke.json`，生成：
  - `artifacts/voice-v2/REPORT.md`（总览/分组/声部/选角/拼接/归一化/key 模型/预载/自检/重试/全量文件清单/复跑/偏差/指纹）；
  - `docs/v2/VOICE.md`（面向集成与交付的简明文档：选角表、分组数量、清单 API、接入建议、key 解析 smoke、复跑命令、AI 声明、限制）；
  - `artifacts/voice-v2/checksums.sha256`（全部 MP3 + 两个 manifest + 脚本 + `docs/v2/VOICE.md`）。
- 报告数字全部来自上述产物，重跑即刷新。

## 4. 内容契约（与 narrative 对齐）

- **SCRIPT**：`Record<string, { speaker, text, radio?, group?, tts? }>`；key 全部以 `ch1_`/`ch2_`/`ch3_` 开头（按前缀归章）；`speaker` ∈ 12 个 SpeakerId（`旁白/哈蒙德/格兰特/萨特勒/穆尔多/马尔科姆/电台/系统广播/老周/小满/林岚/阿海`）；`radio:true` + `group:'radio'` 仅用于 RADIO 序列（含 `char_intro_*`、`ch2_kids_other`、`sq_ch3_03_*`）；NPC 用 `radio:false, group:'npc'`；事件 `radio:false, group:'event'`；`tts` 可选（TTS-only 覆盖）。
- **RADIO**：`Record<seqId, string[]>`，值仅引用 SCRIPT key；17 个必选序列（`RADIO_SEQUENCE_IDS`）+ `char_intro_*` 4 个 + `ch2_kids_other`。
- **长文本**：`PROLOGUE_COPY`（`voiceKey: 'prologue'`）、`CHAPTER_COPY[1..3]`（`voiceKey: 'chapter:N'`）、`ARCHIVES`（9 条，`voiceKey: 'archive:<id>'`）、`NODES`/`PERSONAL_NODES`（12 条，`voiceKey: 'node:<char>:<ch>'`）、`ENDINGS`（8 条，`voiceKey: 'ending:<char>:<tier>'`）。
- **不配音**：`LOGS` 6 条、`ENDINGS[].epilogue` 4 段、`subtitle`、选项 UI 文案、标题/制作信息/提示/操作说明。
- **选角**：`src/v2/content/cast.ts` 的 `CAST`（12 项）为唯一真值；改选角即改 cast.ts 后 `--force` 重录。

## 5. 修改内容 / 选角后的更新流程

1. **只改文案**：改 `src/v2/content/**` → `./scripts/voice-v2/run-all.sh --force`（或删除受影响 MP3 / `--only <key 子串>` 重录）→ 自动重建清单/校验/smoke/报告。
   - **注意**：`synthesize.py` 的跳过只看文件是否存在，不看文本；文案变化后对应旧 MP3 不会自动重录。`validate.mjs` 只校验 key/文本/清单一致性，不能听辨音频内容。
   - 若增删 SCRIPT 行导致 key/文件变化：旧文件会成为孤儿，`validate.mjs` 会报孤儿 MP3；删除 `public/voice-v2/` 下多余文件后重跑即可（或整目录清空后 `--force` 全量重录）。
2. **只改选角/语速**：改 `src/v2/content/cast.ts` → `run-all.sh --force`。
3. **只改拼接/归一化/滤镜**：改 `export-spec.mjs` 与 `validate.mjs` 对应规则（两处独立实现需同步）；滤镜/命名/预载改动只需重建清单（无需重录），朗读文本改动需重录受影响条目。
4. **只改长文本**：改 `src/v2/content/{title,chapters,archives,nodes,endings}.ts` → `run-all.sh --force`（或 `--only prologue,chapter:,archive:,node:,ending:`）。

## 6. 排障

| 现象 | 处理 |
|---|---|
| `edge-tts is not importable` | `PYTHONPATH=/tmp/edge-tts python3 scripts/voice-v2/synthesize.py`，或 `pip install edge-tts`，或设 `EDGE_TTS_PATH` |
| 偶发 `NoAudioReceived` / 超时 / 403 | 自动退避重试；仍多时 `--concurrency 3 --retries 8`；已成功的自动跳过 |
| 中途 Ctrl-C | 重跑同一命令：已有合法 MP3 跳过，`.part` 会被清理/覆盖 |
| `export-spec: v2 content is not ready yet` | 看输出的 missing exports / import errors；等 narrative 落盘或修 `src/v2/content/**` 导出名 |
| `voiceKey "..." != canonical "..."` | 让 narrative 把内容 `voiceKey` 改成 canonical（`prologue`/`chapter:N`/`archive:<id>`/`node:<char>:<ch>`/`ending:<char>:<tier>`） |
| `SCRIPT.<key>: unknown speaker` | `speaker` 必须是 12 个 SpeakerId 之一（见 `cast.ts`） |
| `Normalization left "N·"/"J.H."/"R."` | 在 `export-spec.mjs` + `validate.mjs` 的 `NORMALIZATION_RULES` 同步加规则，或让 narrative 给该行加 `tts` 覆盖 |
| `Cannot read MP3 duration` | 装 `ffprobe`（macOS 自带 `afinfo` 正常不会遇到） |
| `node: No version is set for shim` | 用 `./scripts/pnpm exec node --experimental-strip-types …` 或 `./scripts/voice-v2/run-all.sh` |
| `validate.mjs` 报 `orphan mp3` / `missing on disk` | 清理多余 MP3 / 补跑 `synthesize.py` 后重建清单 |
| `node --check` / 语法 | 所有脚本通过 Node 22 `--check` 与 `python3 -m py_compile` |
| 报告数字/证据需刷新 | 依次重跑 `validate.mjs` → `smoke.mjs` → `build-report.mjs`（依赖前序产物） |

## 7. 文件一览

```
scripts/voice-v2/
  lib/load-content.mjs  形状容错内容加载器（按文件 import + TS 无扩展名解析 hook + CONTENT 兜底）
  export-spec.mjs       内容 → artifacts/voice-v2/spec.json（key/命名/拼接/归一化/预载/自检）
  synthesize.py         Edge TTS 并发合成（重试/退避/原子写/续跑/--only/历史合并）→ public/voice-v2/**/*.mp3
  build-manifest.mjs    afinfo/ffprobe 时长 + 生成 src/audio/voice-manifest.ts、public/voice-v2/manifest.json、audio-facts.json
  validate.mjs          独立验收（files/audio-decode/content/normalize/concat/preload/cast/stats/smoke/links/targets）→ validation.json
  smoke.mjs             集成 key 解析冒烟 → artifacts/voice-v2/smoke.json
  build-report.mjs      生成 artifacts/voice-v2/REPORT.md + docs/v2/VOICE.md + checksums.sha256
  run-all.sh            一键执行 1–6（参数透传 synthesize.py）
  README.md             本文件

产物：
  public/voice-v2/{radio,npc,quest,event,tutorial,cutscene,narrative}/*.mp3、manifest.json
  src/audio/voice-manifest.ts（生成物）
  docs/v2/VOICE.md
  artifacts/voice-v2/{spec.json,synth-report.json,synth.log,synth-first-run.log,synth-incremental.log,audio-facts.json,validation.json,smoke.json,checksums.sha256,REPORT.md}
```

## 8. Fixture dry-run / 回归（不触碰真实产物）

内容未就绪或想回归脚本时：准备一份合成内容目录（导出名与形状同 §4；需要 207–247 条 SCRIPT + 33 条长文本才通过计数自检），设置 `VOICE_V2_CONTENT_DIR=<dir>`，并把各步输出指向隔离路径即可演练全部 6 步，**不会写入真实 `public/voice-v2/`、`src/audio/voice-manifest.ts`、`docs/v2/VOICE.md`**：

```sh
FIX=artifacts/voice-v2/fixture
VOICE_V2_CONTENT_DIR=$FIX/content ./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/export-spec.mjs --out $FIX/spec.json
PYTHONPATH=/tmp/edge-tts python3 scripts/voice-v2/synthesize.py --spec $FIX/spec.json --out $FIX/public/voice-v2 --report $FIX/synth-report.json
./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/build-manifest.mjs --spec $FIX/spec.json --public $FIX/public --ts $FIX/voice-manifest.ts --json $FIX/public/voice-v2/manifest.json --facts $FIX/audio-facts.json
VOICE_V2_CONTENT_DIR=$FIX/content ./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/validate.mjs --spec $FIX/spec.json --synth $FIX/synth-report.json --public $FIX/public --ts $FIX/voice-manifest.ts --json $FIX/public/voice-v2/manifest.json --out $FIX/validation.json
VOICE_V2_CONTENT_DIR=$FIX/content ./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/smoke.mjs --public $FIX/public --manifest $FIX/voice-manifest.ts --json $FIX/smoke.json
./scripts/pnpm exec node --experimental-strip-types scripts/voice-v2/build-report.mjs --spec $FIX/spec.json --facts $FIX/audio-facts.json --synth $FIX/synth-report.json --validation $FIX/validation.json --smoke $FIX/smoke.json --manifest $FIX/public/voice-v2/manifest.json --public-dir $FIX/public --ts $FIX/voice-manifest.ts --report-out $FIX/REPORT.md --doc-out $FIX/VOICE.md --checksums-out $FIX/checksums.sha256
```

- 2026-12-20 已用一份 255 条（SCRIPT 222 + 33 长文本）合成内容做过全流程 dry-run：`validate.mjs` 34/34、`smoke.mjs` 255/255 解析、`build-report.mjs` 正常产出；fixture 产物为本地临时（本次已清理，避免与真实产物混淆）。
- fixture 的 `validate` 会按 `content.logs` 校验 LOGS 不配音；`smoke`/`build-report` 的路径参数仅用于 fixture/QA，默认值即真实流水线。

## 9. 变更记录

- **2026-12-20 初始交付（task-19）**：
  - 稳定版内容（SCRIPT 219 + 长文本 33 = **252 条**）全量 Edge TTS 合成：首轮 252/252 成功、0 失败、1 次网络重试（`archive:ch3-1` IncompleteAudio→重试成功），162.5 s，54 分 31 秒 / 19.62 MB。
  - narrative 14:54 校准 13 条 ch1 NPC 落点文案（`ch1_zhou_offer_01:0/1`、`ch1_zhou_active_01:0`、`ch1_zhou_offer_03:0/2`、`ch1_zhou_active_03:0/1`、`ch1_xiaoman_idle:1`、`ch1_xiaoman_offer_02:0/1/2`、`ch1_xiaoman_active_02:0/1`；key 未变、无增删）→ `export-spec` diff 精确 13 key → `run-all.sh --only <13 keys>` 增量重录（7.2 s、13/13 成功、0 重试；其余 239 条复用）→ 重建 manifest/validate/smoke/report。`synthesize.py` 的 `--only` 语义：**对命中条目强制重录并重置其历史（视为内容校准重录），未命中条目从上次报告带入并标 skipped**；`--force` 仍为全量重录并清空历史。
  - 最终：**252 条 · 19,654,992 B = 19.65 MB · 3,275,832 ms = 54 分 36 秒**；`validate.mjs` **34/34**、`smoke.mjs` 252/252 解析、10 个 Edge 音色模型全部使用、4 个 NPC 声部全部使用、归一化 2 处（`R.→R`、`J.H.→J H`）、解码审计 252/252 非静音、无孤儿/外链/v1 路径。
  - **软目标偏差（lead 决策 A）**：时长 54.6 分钟超出早期 35–45 分钟估算约 21%（大小 19.65 MB ∈ 15–20 MB；条数 252 ∈ 240–280）；构成 radio 13.9m / npc 10.9m / event 3.5m / prologue 0.9m / card 0.4m / node 4.9m / ending 9.7m / archive 10.6m。lead 决定保留现文案/音频、不压缩（主线单局仍 30–45 分钟，多出时长主要来自可回看的档案/结局朗读）；已在 `REPORT.md` §9.10 与 `docs/v2/VOICE.md` §1/§7 如实记录。若未来需压到 45 分钟内，优先压缩 4 篇 dawn 结局与 `archive:ch2-3` 后 `--only ending:,archive:` 重录。
  - 交付：`public/voice-v2/**`（252 MP3 + `manifest.json`）、`src/audio/voice-manifest.ts`（v2 生成物；v1 导出 API 兼容 + `VOICE_CAST_BY_SPEAKER` + `VOICE_PRELOAD.shared/groups`）、`docs/v2/VOICE.md`、`artifacts/voice-v2/{spec,synth-report,synth.log,audio-facts,validation,smoke,checksums,REPORT}`。
