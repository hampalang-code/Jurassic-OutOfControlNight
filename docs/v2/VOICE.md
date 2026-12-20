# v2.0 配音资产与接入说明（VOICE）

> 适用版本：《侏罗纪公园：失控之夜》v2.0 写实生存重构。归属：voice（task-19）。
> 详细自检/逐条数据见 [`artifacts/voice-v2/REPORT.md`](../../artifacts/voice-v2/REPORT.md) 与 `artifacts/voice-v2/validation.json`；流水线说明见 [`scripts/voice-v2/README.md`](../../scripts/voice-v2/README.md)。
> 本文由 `scripts/voice-v2/build-report.mjs` 依据真实产物自动生成（请勿手改；改内容/选角后重跑流水线即可刷新）。

## 1. 交付摘要

- **252 条**普通话配音（构建期 Edge TTS 合成，本地 MP3）：
  - **SCRIPT 219 条** —— 全部台词级文本（RADIO 序列、NPC/支线、动态事件、教程、过场），key 即 `SCRIPT` 记录键；
  - **长文本 33 条** —— 序章 1 + 章节卡 3 + 专属节点反馈 12 + 结局 8 + 档案 9，key 即内容 `voiceKey`。
- **总大小 19,654,992 B = 19.65 MB（18.74 MiB）**；**总时长 3,275,832 ms ≈ 54.6 分钟**（54 分 36 秒）；平均单条 12.999 s。
- **时长构成**：radio 13.9m / npc 10.9m / event 3.5m / prologue 0.9m / card 0.4m / node 4.9m / ending 9.7m / archive 10.6m；长文本 26.4 分钟（可回看的档案/结局/节点）+ SCRIPT 28.2 分钟。**时长超出早期 35–45 分钟估算约 21%（设计软目标；lead 决策 A 保留现文案/音频，见 §7；硬指标 252 条/12 声部/19.65 MB 全部达标）。**
- 最长 `archive:ch2-3` 99.1 s；最短 `ch3_ahai_offer_02:2` 3.9 s。
- **12 声部**（原 8 + 新 4：老周/小满/林岚/阿海）、**10 个 Edge 音色模型**，全部有实际音频；4 个 NPC 声部均在其台词中使用。
- 自检：**34/34 项通过**（文件/解码/覆盖/归一化/拼接/预载/选角/统计/外链/目标/smoke）；全部 252 条 > 2 KB、`afinfo` 可读、解码为非静音语音。
- 合成：Edge TTS 7.4.2，并发 4；首轮全量 252/252 成功（162.5 s，含 1 次网络重试），13 条 ch1 NPC 文案校准增量重录（7.2 s）；累计尝试 253、累计重试 1、**失败 0**。
- 设计目标：条数 252（目标 240–280，达标）；大小 19.65 MB（目标 15–20，达标）；时长约 54.6 分钟（早期估算 35–45，超出约 21%；lead 决策 A 保留现文案，详见 §7）。

### AI 声明（必读）

- 全部人声由 **Edge TTS 神经网络语音**在构建期合成，**是 AI 合成语音，不是真人配音，不模仿任何演员**；音频随游戏本地打包，**运行时零外部请求**。
- 游戏内 `TITLE_COPY.aiVoiceNotice` 与制作信息已包含该声明；本作不含电影台词、演员声音模仿、外部音频采样或官方素材。
- 同人声明与 16+ 提示见 `src/v2/content/title.ts`（`TITLE_COPY`）。

## 2. 选角表（12 声部）

`VOICE_CAST` 以 role id 为键（值含 `speaker` 显示名）；`VOICE_CAST_BY_SPEAKER` 提供中文名 → role 映射。源码真值：`src/v2/content/cast.ts`。

| speaker | role id | Edge voice | rate | pitch | 用途 |
|---|---|---|---|---|---|
| 旁白 | `narrator` | `zh-CN-XiaoxiaoNeural` | -7% | -2Hz | 旁白：序章、章节卡、档案、结局附记外的叙事 |
| 哈蒙德 | `hammond` | `zh-CN-YunyangNeural` | -8% | -6Hz | 哈蒙德：码头安全屋无线电 |
| 格兰特 | `grant` | `zh-CN-YunxiNeural` | -4% | -3Hz | 艾伦·格兰特：无线电/节点/结局 |
| 萨特勒 | `sattler` | `zh-CN-XiaoyiNeural` | -5% | -1Hz | 艾莉·萨特勒：无线电/节点/结局 |
| 穆尔多 | `muldoon` | `zh-TW-YunJheNeural` | -10% | -8Hz | 罗伯特·穆尔多：无线电/节点/结局 |
| 马尔科姆 | `malcolm` | `zh-CN-YunjianNeural` | +2% | +0Hz | 伊恩·马尔科姆：无线电/节点/结局 |
| 电台 | `radio` | `zh-TW-HsiaoChenNeural` | +3% | +0Hz | 园区电台/自动广播 |
| 系统广播 | `system` | `zh-CN-YunxiaNeural` | -2% | -4Hz | 园区系统广播/警报 |
| 老周 | `zhou` | `zh-CN-YunyangNeural` | -15% | -14Hz | 老周（护林员）：新增声线，Yunyang 低沉变体 |
| 小满 | `xiaoman` | `zh-CN-XiaobeiNeural` | +4% | +3Hz | 小满（兽医实习生）：新增模型 Xiaobei |
| 林岚 | `linlan` | `zh-TW-HsiaoYuNeural` | -1% | -2Hz | 林岚（系统工程师）：新增模型 HsiaoYu |
| 阿海 | `ahai` | `zh-CN-YunjianNeural` | -12% | -10Hz | 阿海（船工）：新增声线，Yunjian 低沉变体 |

- 节点 / 结局使用所选角色声线（Grant=Yunxi、Sattler=Xiaoyi、Malcolm=Yunjian、Muldoon=YunJhe）；序章/章节卡/档案=旁白；RADIO 行=行内 speaker；NPC=4 个 NPC 声部（老周=Yunyang 低音变体、小满=Xiaobei 新模型、林岚=HsiaoYu 新模型、阿海=Yunjian 低音变体）。
- 2 个复用变体：Yunyang（哈蒙德 / 老周）与 Yunjian（马尔科姆 / 阿海）通过 rate/pitch 区分；其余 8 个模型一一对应。

## 3. 片段分组与数量

| 分组 | 说明 | 条数 | radio=true | 大小 (B) | 时长 |
|---|---|---:|---:|---:|---:|
| radio | 无线电 / 广播 | 107 | 107 | 4,991,184 | 831.9 s |
| npc | NPC 对话 | 88 | 0 | 3,907,584 | 651.3 s |
| event | 动态事件 | 24 | 0 | 1,249,632 | 208.3 s |
| prologue | 序章旁白 | 1 | 0 | 309,024 | 51.5 s |
| card | 章节卡旁白 | 3 | 0 | 131,328 | 21.9 s |
| node | 专属节点反馈（角色声线） | 12 | 0 | 1,749,744 | 291.6 s |
| ending | 结局独白（角色声线） | 8 | 0 | 3,498,336 | 583.1 s |
| archive | 园区档案（旁白） | 9 | 0 | 3,818,160 | 636.4 s |
| **合计** | | **252** | **107** | **19,654,992** | **3275.8 s** |

**SCRIPT 分组**：radio 107 · system 0 · npc 88 · quest 0 · event 24 · tutorial 0 · cutscene 0（合计 219）。

**滤镜规则**：`radio:true` 的 clip 在 `VOICE_CLIPS` 中标记 `radio:true`，`src/audio/voice.ts` 会走轻无线电滤镜链；其余 clean。
- SCRIPT：按 content `radio:true`（RADIO 序列行 = true；NPC/quest/cutscene/tutorial 均 clean；动态事件为 false）。
- 长文本：序章、章节卡、档案、结局、**节点反馈**全部 clean（`radio:false`）。节点是选中角色的近身独白/通讯，**v2 不沿用 v1 的节点 radio=true**。

**未配音（仅文本）**：`LOGS` 6 条可选日志、`ENDINGS[].epilogue` 4 段统计附记、`subtitle`、选项 UI 文案、标题/制作信息/提示/操作说明。校验脚本确认它们未进入任何 clip 或 TTS 文本。

**RADIO 序列**：22 个序列 / 107 行（17 个必选 + `char_intro_*` 4 个 + `ch2_kids_other`）；全部只引用 SCRIPT key；每条 `radio:true` 的 SCRIPT 行均在某个序列中。

## 4. 运行时清单与接入

生成物：`src/audio/voice-manifest.ts`（运行时）+ `public/voice-v2/manifest.json`（同数据 JSON）。`file` 路径均以 `voice-v2/` 开头，`src/audio/voice.ts` 用 `new URL(clip.file, document.baseURI)` 解析到本地 MP3。

### 4.1 导出 API（保持 v1 兼容 + v2 增量）

```ts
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
```

- **v2 显式 key**：SCRIPT 记录键（如 `ch1_intro:0`、`ch1_zhou_greet:0`、`ch1_ev_storm_front:0`）；长文本用内容 `voiceKey`（`prologue`、`chapter:1..3`、`archive:<id>`、`node:<char>:<chapter>`、`ending:<char>:<tier>`）。**没有** `speech:` 哈希 key。
- `VoiceGroup` 扩展为 `radio | system | npc | quest | event | tutorial | cutscene | prologue | card | node | ending | archive`；`VoiceClip` 字段与 v1 相同。
- 现有 `src/audio/voice.ts` / `src/audio/engine.ts` 只依赖 `VOICE_CLIPS` 与 `VoiceClip`，无需改动即可播放 v2 clip；`playVoice(key, {radio?})` 不传时按 `VOICE_CLIPS[key].radio` 决定滤镜。

### 4.2 播放 / 预载建议（引擎侧）

```ts
// 进入游戏/章节：直接预载全量（最稳；约 19.65 MB 本地文件）
await audio.preloadVoice(VOICE_PRELOAD.all);
// 或按章预载：VOICE_PRELOAD.chapters[String(chapter)]（章卡 + 本章 SCRIPT + 4 节点 + 3 档案）
// 序章前：VOICE_PRELOAD.prologue；结局前：VOICE_PRELOAD.endings['grant:dawn']；档案阅读器：VOICE_PRELOAD.archives[id]
// 播放：SCRIPT 用内容 key（RADIO 队列里的 SCRIPT key / NPC 行 key / event textKey …），长文本用 voiceKey
audio.playVoice(scriptKey);              // 滤镜按 clip.radio
audio.playVoice(ending.voiceKey);        // clean
audio.playVoice(archive.voiceKey);       // clean
audio.playVoice(node.voiceKey);          // clean
```

- **VOICE_PRELOAD 结构**：`prologue`（`prologue` + 序章 SCRIPT 行）；`chapters['1'|'2'|'3']`（章卡 + 该章全部 SCRIPT 行 + 该章 4 节点 + 该章 3 档案）；`endings`（`grant:dawn` → `[ending:grant:dawn]` 等 8 项）；`archives`（`ch1-1` → `[archive:ch1-1]` 等 9 项）；`shared`（本版 0 条）；`groups`（按分组）；`all`（全部 252 个 key，顺序同 `VOICE_CLIPS`）。
- `prologue + chapters[1..3] + endings + shared` 无重叠覆盖全部 252 个 key；`archives` 为 chapters 子集。
- 各章预载规模：第 1 章 97 条（其中 SCRIPT 89）；第 2 章 73 条（其中 SCRIPT 65）；第 3 章 73 条（其中 SCRIPT 65）。

### 4.3 文件命名

| 类别 | 路径（`public/` 下） |
|---|---|
| SCRIPT radio/system | `voice-v2/radio/<sanitized key>.mp3`（如 `ch1_intro-0.mp3`） |
| SCRIPT npc / quest / event / tutorial / cutscene | `voice-v2/{npc,quest,event,tutorial,cutscene}/<sanitized key>.mp3` |
| 序章 / 章节卡 / 档案 | `voice-v2/narrative/{prologue,chapter-N,archive-<id>}.mp3` |
| 节点 / 结局 | `voice-v2/narrative/{node-<char>-<ch>,ending-<char>-<tier>}.mp3` |

### 4.4 key 解析 smoke（集成实测）

`node --experimental-strip-types scripts/voice-v2/smoke.mjs` 结果：**全部通过**；SCRIPT 219/219 解析；preload 252/252 解析；文件均位于 `public/voice-v2/`。明细见 `artifacts/voice-v2/smoke.json` 与 REPORT §5.1。

| 目标 | key | 结果 | 文件 | 滤镜 |
|---|---|---|---|---|
| prologue | `prologue` | ✅ | `voice-v2/narrative/prologue.mp3` | clean |
| chapter:1 | `chapter:1` | ✅ | `voice-v2/narrative/chapter-1.mp3` | clean |
| chapter:2 | `chapter:2` | ✅ | `voice-v2/narrative/chapter-2.mp3` | clean |
| chapter:3 | `chapter:3` | ✅ | `voice-v2/narrative/chapter-3.mp3` | clean |
| ending:grant:dawn | `ending:grant:dawn` | ✅ | `voice-v2/narrative/ending-grant-dawn.mp3` | clean |
| ending:grant:survivor | `ending:grant:survivor` | ✅ | `voice-v2/narrative/ending-grant-survivor.mp3` | clean |
| ending:sattler:dawn | `ending:sattler:dawn` | ✅ | `voice-v2/narrative/ending-sattler-dawn.mp3` | clean |
| ending:sattler:survivor | `ending:sattler:survivor` | ✅ | `voice-v2/narrative/ending-sattler-survivor.mp3` | clean |
| ending:malcolm:dawn | `ending:malcolm:dawn` | ✅ | `voice-v2/narrative/ending-malcolm-dawn.mp3` | clean |
| ending:malcolm:survivor | `ending:malcolm:survivor` | ✅ | `voice-v2/narrative/ending-malcolm-survivor.mp3` | clean |
| ending:muldoon:dawn | `ending:muldoon:dawn` | ✅ | `voice-v2/narrative/ending-muldoon-dawn.mp3` | clean |
| ending:muldoon:survivor | `ending:muldoon:survivor` | ✅ | `voice-v2/narrative/ending-muldoon-survivor.mp3` | clean |
| node grant:1 | `node:grant:1` | ✅ | `voice-v2/narrative/node-grant-1.mp3` | clean |
| node sattler:1 | `node:sattler:1` | ✅ | `voice-v2/narrative/node-sattler-1.mp3` | clean |
| node malcolm:1 | `node:malcolm:1` | ✅ | `voice-v2/narrative/node-malcolm-1.mp3` | clean |
| node muldoon:1 | `node:muldoon:1` | ✅ | `voice-v2/narrative/node-muldoon-1.mp3` | clean |
| node grant:2 | `node:grant:2` | ✅ | `voice-v2/narrative/node-grant-2.mp3` | clean |
| node sattler:2 | `node:sattler:2` | ✅ | `voice-v2/narrative/node-sattler-2.mp3` | clean |
| node malcolm:2 | `node:malcolm:2` | ✅ | `voice-v2/narrative/node-malcolm-2.mp3` | clean |
| node muldoon:2 | `node:muldoon:2` | ✅ | `voice-v2/narrative/node-muldoon-2.mp3` | clean |
| node grant:3 | `node:grant:3` | ✅ | `voice-v2/narrative/node-grant-3.mp3` | clean |
| node sattler:3 | `node:sattler:3` | ✅ | `voice-v2/narrative/node-sattler-3.mp3` | clean |
| node malcolm:3 | `node:malcolm:3` | ✅ | `voice-v2/narrative/node-malcolm-3.mp3` | clean |
| node muldoon:3 | `node:muldoon:3` | ✅ | `voice-v2/narrative/node-muldoon-3.mp3` | clean |
| archive ch1-1 | `archive:ch1-1` | ✅ | `voice-v2/narrative/archive-ch1-1.mp3` | clean |
| archive ch1-2 | `archive:ch1-2` | ✅ | `voice-v2/narrative/archive-ch1-2.mp3` | clean |
| archive ch1-3 | `archive:ch1-3` | ✅ | `voice-v2/narrative/archive-ch1-3.mp3` | clean |
| archive ch2-1 | `archive:ch2-1` | ✅ | `voice-v2/narrative/archive-ch2-1.mp3` | clean |
| archive ch2-2 | `archive:ch2-2` | ✅ | `voice-v2/narrative/archive-ch2-2.mp3` | clean |
| archive ch2-3 | `archive:ch2-3` | ✅ | `voice-v2/narrative/archive-ch2-3.mp3` | clean |
| archive ch3-1 | `archive:ch3-1` | ✅ | `voice-v2/narrative/archive-ch3-1.mp3` | clean |
| archive ch3-2 | `archive:ch3-2` | ✅ | `voice-v2/narrative/archive-ch3-2.mp3` | clean |
| archive ch3-3 | `archive:ch3-3` | ✅ | `voice-v2/narrative/archive-ch3-3.mp3` | clean |
| SCRIPT radio | `ch1_intro:0` | ✅ | `voice-v2/radio/ch1_intro-0.mp3` | radio |
| SCRIPT npc | `ch1_zhou_greet:0` | ✅ | `voice-v2/npc/ch1_zhou_greet-0.mp3` | clean |
| SCRIPT event | `ch1_ev_storm_front:0` | ✅ | `voice-v2/event/ch1_ev_storm_front-0.mp3` | clean |

## 5. 如何重新生成

前置：Node 22.23.5（`./scripts/pnpm exec node --experimental-strip-types …`，本机 `node` 可能被 mise shim 接管）、Python 3.9、`edge-tts`（本机在 `/tmp/edge-tts`；或 `pip install edge-tts`）、构建期可访问 Edge TTS、macOS `afinfo`/`afconvert`（Linux 回退 `ffprobe`/`ffmpeg`）。

```sh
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
```

- **改文案后**：必须重录受影响条目（`--force` 全量，或删对应 MP3 / `--only <key>`），否则旧音频与新文本不一致（跳过逻辑只看文件是否存在）。
- 产物：`public/voice-v2/**`（MP3 + manifest.json）、`src/audio/voice-manifest.ts`、`artifacts/voice-v2/**`（spec、synth-report、audio-facts、validation、smoke、checksums、REPORT）、`docs/v2/VOICE.md`。
- 校验：`shasum -a 256 -c artifacts/voice-v2/checksums.sha256`；`validate.mjs` 失败退出码非 0。

## 6. 校验摘要

- **34/34 项全部通过**（失败 0）；模块：files 5/5 · audio-decode 2/2 · content 9/9 · normalize 3/3 · concat 2/2 · preload 3/3 · cast 3/3 · stats 4/4 · smoke 1/1 · links 1/1 · targets 1/1。
- 文件：252/252 存在、> 2 KB（最小 23,616 B）、MP3 头合法、`afinfo` 时长与清单一致；无孤儿/临时文件/v1 路径。
- 解码审计（afconvert）：252/252 条解码为 24 kHz 单声道 PCM 成功；全部非静音（RMS 0.0378–0.1181，中位 0.0649；峰值 0.3978–0.876）；解码时长与 `afinfo` 偏差 ≤ 0 ms。
- 归一化：2 处（R.→R×1、J.H.→J H×1）；展示文本未改。
- 外链：0；`file` 全部 `voice-v2/...mp3`；无孤儿/临时文件/v1 路径。
- 增量重录：narrative 14:54 校准 13 条 ch1 NPC 落点文案（spec diff 精确 13 key、无增删）→ `--only` 重录 13 条（7.2 s、0 重试），其余 239 条复用；最终 54 分 36 秒 / 19.65 MB。
- 逐项检查表见 [`artifacts/voice-v2/REPORT.md`](../../artifacts/voice-v2/REPORT.md) §5。

## 7. 限制与注意事项

1. **AI 合成**：Edge TTS 质量取决于微软语音服务；多音字/数字/英文缩写由 TTS 自行处理（如 `1993`、`T-Rex`、`J.H.` 等；必要处用 TTS-only 归一化或 `SCRIPT[].tts` 覆盖，展示文本不变）。**未做人耳听感评审**，仅做机器可验证项（存在/大小/时长/非静音/解码一致性/覆盖/清单）。
2. **构建期依赖网络**：合成需要访问 Edge TTS；运行时完全离线。本机依赖 `/tmp/edge-tts`（临时安装，可 `pip install edge-tts` 或设 `EDGE_TTS_PATH`）。
3. **音频参数与时长偏差（lead 决策 A）**：Edge TTS 原始 48 kbps / 24 kHz 单声道 MP3，未二次转码/响度归一化；总大小 19.65 MB（∈ 15–20 MB 目标）、总时长 54.6 分钟（超出早期 35–45 分钟估算约 21%；构成：radio 13.9m / npc 10.9m / event 3.5m / prologue 0.9m / card 0.4m / node 4.9m / ending 9.7m / archive 10.6m）。主线单局仍约 30–45 分钟，多出时长主要来自可回看的档案/结局朗读；lead 决策**保留现文案/音频、不压缩**，作为软目标偏差如实记录（硬指标 252 条、12 声部、19.65 MB、解码/覆盖/无孤儿/无外链全部满足）。如需压到 45 分钟内：优先压缩 4 篇 dawn 结局与 archive:ch2-3 后 `--only` 重录。
4. **改稿一致性**：跳过已存在 MP3 的机制不检测文本变化；文案改动后必须 `--force` 或 `--only` 重录受影响条目。
5. **节点滤镜**：v2 节点反馈 clean（`radio:false`）；若产品希望节点改走无线电滤镜，仅需在 `export-spec.mjs` 改 `radio` 标志并重建清单（无需重录音频）。
6. **未做**：真机移动端试听、人声自然度评审、响度/静音片段级人工检查；`public/voice-v2` 使构建产物增加约 19.65 MB（v1 资产保留未删）。
7. **v1 保留**：`public/voice/**`、`scripts/voice/**`、v1 的 105 条资产未改动；v2 使用 `public/voice-v2/**` 与 `voice-v2/` 清单路径。`src/audio/voice-manifest.ts` 为 v2 生成物（v1 运行时已切至 v2 主版本）。
