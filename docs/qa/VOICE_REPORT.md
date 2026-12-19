# 配音版（v1.1）独立验收报告 — 《侏罗纪公园：失控之夜》

> 验收人：verifier（QA）　｜　验收日期：2026-12-19 22:53–23:32（Asia/Shanghai）
> 验收对象：配音版（105 条 Edge TTS 旁白/对白 + 全流程语音联动 + 标题/暂停/档案/结局配音控件）
> 最终构建：4173 预览 `index-CRxFkiCG.js` / `index-CmMSvdhv.css`（`dist/voice` 105 条，dist 23:23）；5174 无 HMR 实时源码（与终构建同源，src 自 ≥23:15 冻结）
> 报告口径：只写本次真实运行与实测数据；未运行/未验证项在 §8 明确列出；听感评审与真机测试不在本轮范围内。

---

## 0. 结论摘要

**判定：PASS。P0 = 0，P1 = 0。**

- 配音版在**冻结源码 + 4173 终构建**上完成独立验收，**全部运行的套件 0 失败**：

| 套件 | 结果 | 耗时 | 说明 |
|---|---:|---:|---|
| 单测 `vitest`（含 `tests/unit/voice.test.ts` 30 项） | **239 / 239** | — | `typecheck` 0 error；`dist/voice` 与 `public/voice` 一致 |
| 配音专项 E2E `tests/e2e/voice.mjs` | **132 / 132** | 113 s | 桌面 1440×900 + 手机 844×390 触控；5174 冻结源码 |
| `playthrough-desktop`（真实键盘 Grant 三章） | **22 / 22** | 96.2 s | 0 死亡、0 debug 回退、3/3 节点、9/9 档案、12/12 主交互 |
| `playthrough-touch`（真实触控 Sattler 三章） | **45 / 45** | 86.5 s | 0 死亡、0 回退、3/3 节点、9/9 档案、12/12 主交互 |
| `systems-ui` | **72 / 72** | 52.7 s | 暂停/存档/音频/竖屏/无障碍等 UI 系统 |
| `endings` | **171 / 171** | 18.8 s | 8 结局矩阵、解锁、按钮、meta |
| `critical` | **29 / 29** | 23 s | 死亡/重试/存档/6 恐龙/乱斗/终局 |
| `smoke` | **44 / 44** | 7.1 s | 启动/选角/手机/音频解锁/无外网 |
| `touch-targets` | **13 / 13** | 4.4 s | 触控热区 46px 回归 |
| `preview-smoke`（4173 终构建） | **19 / 19** | 15.1 s | 键盘开局/刷新继续/手机/无外网/无错误 |
| voice 资产校验（voice-assets `artifacts/voice/validation.json`） | **34 / 34** | — | 105 文件存在/非静音/时长/清单/preload/去歧义 |
| `./scripts/verify.sh`（lead 运行） | **ALL_OK** | — | typecheck 0、239/239、voice validate 34/34、build 成功 |

> QA 运行的浏览器 E2E 断言合计 **547 项全通过**（voice 132 + 回归 415：smoke 44 + systems-ui 72 + endings 171 + critical 29 + playthrough-desktop 22 + playthrough-touch 45 + touch-targets 13 + preview-smoke 19）；单测 239/239；资产校验 34/34。

- **真实缺陷 1 项，已交付前修复**：`speechVoiceKey` 拼接歧义（`speaker + '\n' + text` 对 `('a\nb','c')` / `('a','b\nc')` 碰撞）→ 由 QA 单测捕获，voice-assets 改为长度前缀 `${speaker.length}:${speaker}${text}` 并重建 manifest（84 个 speech key 重算、音频未重录）；修复后单测 30/30、全量 239/239，真实 84 条 speech key 无碰撞。分级 **P1（数据完整性风险，交付前已修复；无线上影响）**。
- **未发现其它需修复的产品缺陷**；无 P0/P1 遗留。所有失败项均为 QA 计数/探针/自动化启发式或并发环境造成的 artifact，逐条记录于 §7。
- **已知限制/观察（P3，不阻断）**：① 既有游戏时钟 `dt = min(0.05, …)`：页面帧率 <20fps 时游戏时钟慢于墙钟，HUD 无线电字幕会晚于语音结束而滞留（音频按真实时间播放；最终 run `gameSpeed=1` 时字幕 = clip+0.4s 精确成立；见 §7 O-01）；② 档案阅读器为模态层，打开时暂停页总开关不可点（需先关阅读器；无「阅读器内直接切换档案」，切换 = 关闭后重开，两条路径均停声）；③ 听感/发音/响度平衡未评审（见 §8）。

---

## 1. 交付范围（QA 侧）

**新增/修改（均在 QA 写范围内；未修改 `src/**`、`public/**`、`scripts/**`、`README`、`package.json`、`index.html`）：**

| 文件 | 说明 |
|---|---|
| `tests/unit/voice.test.ts` | 30 项：105 key 覆盖、RADIO 72 + 节点 12 `speechVoiceKey`、分组/字段/命名/去重/无外链、8 声部、文件存在/大小/MP3 魔数/时长、`VOICE_STATS`、manifest JSON 与 TS 一致、`dist/voice` 一致、`VOICE_PRELOAD` 分区（prologue 4 / ch1 37 / ch2 30 / ch3 26 / endings 8 / archives 9 / all 105）、`meta.voice` 存档、FNV 向量、防碰撞（含真实 84 key 唯一性）、时长-字数粗检 |
| `tests/e2e/lib/voice.mjs` | 独立音频探针（`fetch` / `decodeAudioData` / `AudioBufferSourceNode` 起止与时长 + rAF 帧采样），以及 `audioDebug`/`getState().audio` 多形态读取、manifest 读取、game-clock 换算、等待/断言辅助 |
| `tests/e2e/voice.mjs` | 配音专项 E2E（132 checks）：标题/暂停开关持久化、序章与章节卡自动朗读+点击即切、过场 5 句自动推进/Space 截断/Skip、HUD 无线电逐句时长与 key、暂停/死亡/退出停声、档案阅读器朗读/停止/关闭、结局自动朗读/停止/重播/底栏停声、`voiceEnabled=false` 全链路、音乐压低（duck）、手机 844×390 热区/命中/溢出、无外网/无 404/无错误 |
| `tests/e2e/lib/play.mjs` | 按 E 实际触发「最近的可交互物」归属日志（避免跨章节同名 `node-*` 与重叠道具误记）；主目标不再受 720px 限制（修复 Ch3 `lure` 阶段 bot 走 waypoint 被 `advancePhase` 兜底的启发式问题） |
| `tests/e2e/lib/qa.mjs` | 「无外网」口径修正：仅 http(s)/ws(s) 非本地主机计外网；忽略新开 Page 初始 `chrome://new-tab-page` 等浏览器内部资源（原为误报） |
| `tests/e2e/playthrough-desktop.mjs` / `playthrough-touch.mjs` | 按「唯一 (kind,id) / 每章一次 node 交互」如实计数（桌面 24 交互 = 3 节点+9 档案+12 主交互；触控 45 项）；保留全部产品断言 |
| `tests/e2e/visual.mjs` | 仅删除了脚本内遗留的非法占位选择器 `.ui-select-...`（QA 测试文件；未重跑，见 §6） |
| `tests/e2e/README.md` | 增补配音 QA 运行/观测/证据说明 |
| `docs/qa/VOICE_REPORT.md` | 本报告 |
| `docs/qa/REPORT.md` | 追加「配音版（v1.1）验收增补」章节并链接本报告 |
| `docs/screenshots/` | 11–14 配音版截图 + `ending-voice-mobile-844x390.png`；01/08/10 已由 lead 用终构建覆盖为配音版 |
| `artifacts/qa/**`、`artifacts/qa/voice/**` | 全部 E2E 证据（JSON/日志/截图） |

**非 QA 改动（由对应 owner 完成、本报告仅验收）**：`src/audio/{voice,voice-manifest,engine,types}.ts`、`src/game/{session,save,types,contract}.ts`、`src/main.ts`、`src/ui/{title,pause,ending,dialogue,overlays,dom,index}.ts` + `ui.css`、`src/content/{radio,title}.ts`、`public/voice/**`（105 MP3 + `manifest.json`）、`scripts/voice/**`、`artifacts/voice/**`、`docs/DESIGN.md`、`README.md`、`scripts/verify.sh`。

---

## 2. 验收对象与最终构建

### 2.1 配音资产（105 条，构建期生成，运行时无外部请求）

| 分组 | 条数 | 实测时长范围 | 说明 |
|---|---:|---|---|
| radio | 72 | 3.1–8.4 s | RADIO 34 组全部台词（含 `prologue` 3 行，预载入序章分区） |
| node | 12 | 10.7–15.9 s | 4 角色 × 3 章 `completeText` |
| prologue | 1 | 52.7 s | 序章标题 + 4 段正文（旁白） |
| card | 3 | 6.6–8.7 s | `chapter:1..3` 章节卡 |
| ending | 8 | 50.3–62.3 s | 4 角色 × dawn / survivor 全文 |
| archive | 9 | 33.2–46.6 s | 9 份园区档案全文 |
| **合计** | **105** | **总 1,487,832 ms = 24 分 48 秒**；**8,926,992 B = 8.51 MiB**（`public/voice` 磁盘约 9.6 MB） | 8 声部（Edge Neural），无外链素材，无重复文件 |

- Key 设计：`speech:<fnv1aHash(`${speaker.length}:${speaker}${text}`)>`（84 条：72 RADIO + 12 节点）+ 显式 `prologue`、`chapter:1..3`、`ending:<char>:<tier>`、`archive:<id>`（21 条）= 105。
- 语音行为（设计，已验收）：无线电/过场/节点轻滤波；旁白/结局/档案干净；语音播放时音乐压低（`audioDebug().voice.ducked`，lead 实测 musicBus 0.68×0.48）；HUD 字幕 = max(旧文本公式, clip+0.4s)；过场逐句自动推进（语音播完 +0.6s 切句），点击/Space 可补全/跳句并截断语音，Skip 结束；序章/章节卡自动朗读但不自动推进，点击/Space 即切；结局自动朗读 +「朗读/停止」；档案「朗读档案/停止」；标题/暂停开关写 `meta.voice` 并即时生效；`voiceEnabled=false` 不播放、按钮禁用、过场保持旧手动节奏。
- 制作信息/页脚：`VERSION 1.1`，披露「原创配音（Microsoft Edge 神经网络语音…）」「AI 合成语音…不是真人演员录音，也不模仿电影演员；运行时无外部请求」。QA 在最终 `dist/assets/index-CRxFkiCG.js` 中 grep 确认上述文案与版本号已入包（2×AI 合成语音 / 2×不是真人演员录音 / 2×不模仿电影演员 / 原创配音 / VERSION 1.1）；`preview-smoke` 19/19 于含该文案的终构建运行。
- **说明**：配音为 AI 合成语音，非真人演员录音、不模仿电影演员；本报告只验收功能与行为，不对听感、发音、响度作评审（见 §8）。

### 2.2 测试入口与观测面

- 新 testid：`title-voice-toggle`、`pause-voice-toggle`、`archive-read-voice`、`ending-voice`；`dialogue-box` 增加 `data-auto="1|0"`、`is-complete`。
- 语义：标题/暂停开关 `aria-pressed` = 是否开启；档案/结局朗读按钮 `aria-pressed` = 是否正在播放；关闭时显示「配音已关闭」+ 说明（档案 `[data-archive-voice-note]`、结局 `[data-ending-voice-note]`）。
- Debug：`window.__JP_DEBUG__.getState().audio`（`muted/volume/voiceEnabled/voicePlaying/voiceKey`）、`getState().meta.voice`、`audioDebug()`（`voice:{enabled,playing,key,loaded,pending,failed,ducked,lastError}` + music）、`setVoiceEnabled(bool)`、`stopVoice()`；`getState().session` / `interactables` 等沿用。
- 独立探针（QA 注入，`Page.addScriptToEvaluateOnNewDocument`）：包装 `fetch`（记录 `/voice/` 请求状态/字节/错误）、`decodeAudioData`（成功/失败）、`createBufferSource`（start/stop/ended 与 buffer 时长，非循环且 ≥0.8s 记为语音源）、以及 rAF 采样（墙钟 vs 游戏时钟）。

---

## 3. 验证方法（含真实输入 vs debug/teleport 口径）

**三层互证**：① 产品 debug（`audio`/`audioDebug`/`state`）；② 独立音频探针（实际发起的请求、解码、音频源起止、时长与 `ended`/`stop` 时刻）；③ DOM/几何/命中/截图（按钮文案、`aria-pressed`、禁用、进度 `01 / 05`、字幕文本与可见性、热区尺寸与 `elementFromPoint`、横向溢出）。

**真实输入（未用 debug 替代）**：
- 桌面：真实鼠标点击标题开关/开始/角色卡/朗读按钮/档案项/结局按钮；真实键盘 `Space`（章节卡切屏、过场跳句、Skip 聚焦）、`Escape`（暂停）；真实 `E` 键与真实行走完成节点/档案/主交互（playthrough-desktop 24 次真实交互）；真实键盘开局。
- 触控 844×390：真实触控开标题/选角/角色卡/开始、点击章节卡、Skip、真实摇杆/技能/闪避/攻击、HUD 暂停、暂停开关、档案项/朗读/关闭、结局朗读/选择其他角色；真实触控完成三章（22 次 tap-interact + 行走）。
- 音频解锁均来自真实手势；实测 `AudioContext` running（桌面 contexts=1/running，触控 count=1/running @48k）。

**使用 debug/teleport 的部分（不替代核心验证，仅作场景搭建/加速）**：

| 用途 | 调用 | 说明 |
|---|---|---|
| 章节跳转与结局前状态（voice E2E） | `startRun('grant'|'sattler', {chapter:3, personalNodes, archives, skipCards, skipIntro})` + `finishChapterNow(true)` | voice 套件的结局场景；结局自动朗读/按钮/停声仍为真实输入 |
| 节点完成触发长语音（死亡测试） | `completeNode(0)` | 触发真实节点反馈语音与 HUD 字幕；随后 `killPlayer()` 验证死亡停声（真实 UI 路径外的定点场景） |
| 死亡 | `killPlayer()` | critical 套件用真实战斗/摔落死亡另验；voice 套件验证死亡瞬间停声 |
| 触发野外无线电（暂停/恢复测试） | `teleport(1020,470)` 进入似鸡龙区 | 进入触发区由真实传送完成，无线电/语音/暂停/恢复为真实逻辑与按键 |
| 档案前置收集 | `setArchives([...])` | 只为打开阅读器；朗读/停止/关闭为真实点击 |
| 移动端结局前置 | `startRun('sattler', ch3)` | 结局页自动语音与按钮为真实触控 |

**时间口径**：过场自动推进用墙钟 `setTimeout`（实测 8861ms ≈ clip 8256+600）；HUD 无线电倒计时在 `session.update(dt)` 中累加，`dt` 被钳制为 `min(0.05, frameΔ)`，帧率 <20fps 时游戏时钟慢于墙钟。voice 套件为此加入 rAF 采样，**无线电时长按游戏时钟断言**并同时报告实测墙钟与 `gameSpeed`；最终运行 `gameSpeed=1`（≥20fps），墙钟 = 游戏时钟（见 §5、§7 O-01）。切声时刻优先取 `stop()` 同步时间戳（`ended` 事件在主线程被饿死时可延迟数秒，属探针 artifact，见 §7 O-02）。

**复跑纪律**：每套件串行；voice 最终运行前 lead 关闭了 `lead-preview`/`ui-voice` 等其它 ego 页面（此前并发页面/CPU 抢占曾使墙钟计时拉长，见 §7 O-06）。

---

## 4. 单测与静态校验（239/239）

`./scripts/pnpm exec vitest run`：**10 files / 239 tests passed**；`./scripts/pnpm exec tsc --noEmit`：**0 error**。

`tests/unit/voice.test.ts`（30 项，全通过）覆盖：

1. 内容侧盘点：RADIO 34 组 72 行 + 节点 12 + 序章 1 + 章卡 3 + 结局 8 + 档案 9 = 105。
2. `VOICE_CLIPS` 恰为 105 key，无缺失/多余；72 RADIO 行与 12 节点 `completeText` 全部可由 `speechVoiceKey` 命中且 speaker 一致、组内 speaker 统一。
3. 分组数量；每条 `file/durationMs/group/radio/speaker/source` 完整；`radio` 标志与组一致；`source` 语义（`radio:<key>:<idx>` / `node:<char>:<1..3>` / 显式 key）；文件命名约定。
4. 无重复文件；无外链素材；8 声部选角（Edge Neural 音色、rate/pitch/note 非空）。
5. `public/voice` 105 文件存在、>2KB、ID3/MP3 魔数；时长分组范围（radio 2–15s、node 6–25s、card 3–15s、prologue 20–80s、archive 15–70s、ending 20–90s）与总量 22–27 分钟；长叙事实测范围（ending 50–63s、archive 33–47s、prologue ≈53s）；文件总字节 = `VOICE_STATS.totalBytes`；`generatedAt` 合法。
6. `public/voice/manifest.json` 与 TS 清单一致（key 集/文件/时长/分组）；`dist/voice` 与 `public/voice` 一致（构建后校验：105 文件 + manifest，逐字节/大小一致；本轮终构建已通过）。
7. `VOICE_PRELOAD`：`prologue` = prologue clip + RADIO.prologue 3 行（4）；`chapters['1']` 37 = 章卡1 + ch1_* + char_intro_* + 节点4 + 档案3；`['2']` 30；`['3']` 26；`endings` 8；`archives` 9；`all` 105 无重无漏；三章/序章不含 prologue 无线电。
8. `meta.voice`：`createEmptyMeta` 默认 true；`normalizeMeta` 保留 boolean、非法回退 true；`setMetaSettings` 不改入参、不影响其它设置；JSON 往返保持；`getVoiceClip` 命中/未知。
9. FNV-1a 32-bit 标准向量（`''`→`811c9dc5`、`'a'`→`e40c292c`、`'foobar'`→`bf9cf968`、`'hello'`→`4f9f2cab`）；`speechVoiceKey` 格式 `speech:<8 hex>`、稳定、不同输入不同；**防碰撞对**（`('ab','c')≠('a','bc')`、`('a\nb','c')≠('a','b\nc')`）；真实 84 speech key 唯一。
10. 每条台词时长与字数正相关（≥ max(600, 字数×45ms)，≤ 字数×550+2500ms）。

**发现的真实缺陷（QA → voice-assets → lead，已修复）**：旧实现 `fnv1aHash(speaker + '\n' + text)` 存在拼接歧义，`('a\nb','c')` 与 `('a','b\nc')` 同 key；若未来内容出现此类切分将静默覆盖。改为长度前缀 `${speaker.length}:${speaker}${text}` 后，84 个 speech key 重算（manifest 重建、音频文件未重录、21 个显式 key 不变）；修复后防碰撞断言、84 key 唯一性、manifest/TS/dist 一致性全部通过。旧→新映射与影响见 `artifacts/voice/REPORT.md` §4.1/§9。

`artifacts/voice/validation.json`（voice-assets）：34/34 通过（文件存在/时长/非静音/清单/preload/去歧义）；`./scripts/verify.sh`：ALL_OK（lead）。

---

## 5. 配音专项 E2E（`tests/e2e/voice.mjs`：132/132，113 s）

运行：`ego-browser nodejs < tests/e2e/voice.mjs`（5174 冻结源码；桌面 1440×900 → 手机 844×390）。证据：`artifacts/qa/logs/voice.json`、`voice-final.log`、`artifacts/qa/voice/*.png`。

### 5.1 行为与实测

| 场景 | 验收断言 | 实测（最终 run） |
|---|---|---|
| 标题配音开关 | 默认开、文案/`aria-pressed`、点击关闭、`meta.voice` 持久化、引擎禁用、刷新保持、再开 | 初始 `配音 开`/enabled=true；关：`配音 关`、meta.voice=false、enabled=false；reload 后仍关；再开 true |
| 序章卡 | 自动播 `prologue`；探针时长 = 清单；不自动推进；点击即切并进入下一卡 | `key=prologue`；探针 52.656s = 清单；2.1s 后仍在卡；点击后 **26ms** 停声（非自然结束）；随后 `chapter:1` 自动播 |
| 章节卡 1 | 自动播 `chapter:1`；不自动推进；Space 切声进入过场 | 1.2s 后仍在卡；Space 后 **4ms** 停声；过场 `01 / 05` |
| 过场 5 句（ch1_intro 3 + char_intro_grant 2） | 逐句自动推进 = 语音播完 +0.6s；提示自动播放；进度 02/05；Space 跳过当前句并截断；Skip 结束并停声 | line0→line1 间隔 **8861ms**（期望 8256+600=8856，偏差 +5ms）；提示「自动播放中…」`data-auto=1`；`02 / 05`；Space→`03 / 05` 延迟 **2ms**、旧 voice 2ms 停；Skip 后对话隐藏、line3 语音 **41ms** 截断；随后进入 HUD 无线电（属预期） |
| HUD 无线电（ch1_brachiosaurus 2 句） | 播放 key 与清单一致；字幕随语音逐句停留（≥ clip+0.4s，游戏时钟）；播完停声；duck 恢复 | line1 `speech:fd7fd009`（"看见前面那几道长影子了吗？腕龙…"）；line2 `speech:39c1a6e9`；line1→line2 语音间隔 **7848ms**（clip 7440+400=7840，speed=1）；字幕首现滞后语音 301ms；文本切换滞后 line2 语音 277ms；line2 语音→字幕隐藏 **6683ms**（clip 6264+400=6664）；line1 字幕保持 7824ms；播完 `playing=false`、ducked=false |
| 暂停 | 立即停声；duck 恢复；暂停页开关可见/可点/持久化；恢复后重播当前无线电；无线电播完静默 | 按 Esc 后 **340ms** 停声（playing=false）；duck=false；开关 219×44 命中；关→meta.voice=false/enabled=false；开→true；恢复后 **169ms** 重启 `speech:57254f8a`（似鸡龙 2 句）；播完 radio 隐藏、playing=false、ducked=false |
| 死亡停声 | 节点完成长语音播放中 `killPlayer`：立即停声、清 HUD 字幕、无后续语音；复活保持静默；节点进度保留 | 节点 `speech:9adf230f`（clip 15.912s）+ HUD 字幕显示中；kill 后 **369ms** 停声；`radio-subtitle` 立即消失；kill 后新增语音源 **0**；复活 hp=100/jungle；静默；`nodes=[true,false,false]` |
| 档案阅读器 | 打开阅读器；「朗读档案」→ `archive:<id>`；按钮→「停止朗读」+ pressed；再点停→「朗读档案」；播放中关闭阅读器停声；重开另一档案不自动播；关闭暂停静默 | `archive:ch2-2`（42.72s clip）播放；按钮「停止朗读」/pressed=true/注记「正在朗读档案…」；停止→「朗读档案」；重播→关闭阅读器 **521ms** 停声；重开 `ch3-3` 不自动播；点读→`archive:ch3-3` 播放；关闭阅读器停声；关闭暂停后 playing=false |
| 结局 | 自动播 `ending:<char>:<tier>`；duck；按钮「停止朗读」；停→「朗读结局」；重播；底栏按钮停声回标题 | `ending:grant:dawn`（54.264s clip）自动播；ducked=true；「停止朗读」106×46；点停 **612ms**→「朗读结局」；重播成功；点 `ending-title` 停声 **943ms** 并回标题 |
| 关闭配音全链路 | 关闭后：序章/章节卡/过场/HUD 不播、无语音请求；对白保持手动（2.4s 仍 01/05，`data-auto=0`）；点击可推进；暂停开关显示关；档案/结局按钮禁用「配音已关闭」+ 提示；点击无效；重开恢复 | 0 个语音源、无 prologue/chapter-1 请求；`01 / 05→01 / 05`、`data-auto=0`；点击→`02 / 05`；暂停开关 `配音 关`；档案按钮 disabled「配音已关闭」+ 注记「配音已关闭 · 可在暂停页开启」；结局按钮 disabled「配音已关闭」+ 提示；点击后仍 playing=false、0 语音源；重开 meta.voice=true/enabled=true |
| 手机 844×390 触控 | 标题/暂停/档案/结局控件可见、≥44px、命中；无横向溢出；真实触控触发的自动语音与停声 | 标题开关 89×44 命中；序章自动播；触控到 HUD（playing）；暂停开关 219×44 命中、溢出 0；档案按钮 88×44 命中，`archive:ch2-2` 播放、关闭停声；结局自动 `ending:sattler:dawn`、按钮 90×46 命中、溢出 0；点停、重播、`ending-select` 均停声 |
| 事件与资产 | 无外网、无 console error、无 4xx/5xx、无 fetch/decode 失败；语音全部本地 200 | 全页请求 439（含多轮重载），`/voice/` 请求 136 全部 200；外网 0、console error 0、bad status 0；`decodeAudioData` 68 成功 / 0 失败；fetch 错误 0 |

### 5.2 逐项明细

132 项逐条结果、实测值与耗时时间戳见 `artifacts/qa/logs/voice.json`（`summary.results[]`，`ok` 全为 true；含 `radioBrachio.timing`、`autoAdvance`、`deathStop`、`pauseStop`、`endingFooterStop`、`mobile*` 等原始测量值）。最终日志：`artifacts/qa/logs/voice-final.log`。

---

## 6. 回归套件（配音版全量复跑）

### 6.1 结果

| 套件 | 结果 | 耗时 | 关键实测 |
|---|---:|---:|---|
| `smoke` | 44/44 | 7.1 s | 标题/选角/手机/音频解锁/无外网/无错误；标题新增配音开关后布局与焦点无回归 |
| `systems-ui` | 72/72 | 52.7 s | 暂停/继续/重开/返回标题/帮助/存档/音量/静音/竖屏/键盘/触控；暂停页新增配音行与开关无回归 |
| `endings` | 171/171 | 18.8 s | 8 结局矩阵、解锁、meta、按钮与 `ending-voice` 存在性；结局页新语音行无回归 |
| `critical` | 29/29 | 23 s | 真实死亡→检查点、刷新继续、6 恐龙、终局乱斗、无外网；语音版未改变战斗/死亡语义 |
| `playthrough-desktop` | **22/22** | 96.2 s | 真实键盘开局；Grant 三章真实行走/`E`：**0 死亡、0 debug 回退**、3/3 节点、9/9 档案、12/12 主交互（24 次真实交互/44 动作）；结局「黎明之后」、meta 解锁、重玩从零且保留解锁；0 外网/错误/坏状态；13 张过程截图 |
| `playthrough-touch` | **45/45** | 86.5 s | 真实触控 Sattler：摇杆 190px、技能 50→90、闪避 150px、攻击双脊龙 58→26；三章 **0 死亡、0 回退**、3/3 节点、9/9 档案、12/12 主交互（含 ch3-breaker、ch3-lure-console）；结局「一个都不能少」自动语音播放中（文本含「停止朗读」）；按钮 87×46 / 110×46 / 87×46；横向溢出 0；`ending-select`→选角→返回标题；0 外网/错误/坏状态；15 张过程截图 |
| `touch-targets` | 13/13 | 4.4 s | HUD 暂停 46×46、结局三按钮 87×46/110×46/87×46、footer 60px、844×390 无溢出；语音版新增控件未破坏热区 |
| `preview-smoke` | **19/19** | 15.1 s | 4173 终构建 `index-CRxFkiCG.js`：键盘开局、HUD 状态、移动、刷新继续、手机触控、无外网/错误/坏状态 |
| 合计（回归） | **415 / 415** | — | 含 voice 共 547/547 |

- 过场自动推进与较长 HUD 字幕下，bot 的 `advanceToHud` / overlay dismiss / 交互逻辑均无需放宽产品断言即通过；实际流程中语音按新节奏播放（章节卡不自动推进、过场自动、HUD 按语音时长），真实键盘/触控均可推进。
- `playthrough-*` 真实交互计数已按「唯一 (kind,id) + 每章一次 node 交互」如实统计（三个章节的节点交互 id 均为 `node-<char>`；`E` 触发最近的可交互物，日志归属实际目标）；旧一轮的 `realArchives=10` / `realNodes=1` / `main` 重复均为 QA 计数 artifact，非产品问题（见 §7 O-03）。

### 6.2 未重跑项（如实标注）

| 套件 | 状态 | 原因/替代覆盖 |
|---|---|---|
| `visual.mjs`（全量视觉/响应式审计） | **未重跑** | 该脚本为 Phase-1 遗留、未纳入 Phase-1 最终证据；本次尝试运行在 audit 阶段因脚本自身遗留非法选择器 `.ui-select-...` 抛出 `SyntaxError`（非产品/页面错误，QA 已删除该占位选择器）。按 lead 要求不再重跑。配音版视觉由：`voice.mjs` 的 11–14 截图 + 手机溢出/热区/命中断言 + `touch-targets` 13/13 + lead 用终构建重拍的 01/08/10 覆盖；**未做**全屏逐元素字号/重叠自动审计。 |
| `ui-components.mjs`（隔离 UI harness，Phase-1 72 项） | **未重跑** | harness 的 mock 数据早于配音控件（未含 voice 字段/回调）；配音 UI 已由真实 app 的 `voice.mjs`（132 项）与 `systems-ui`、`endings` 覆盖；保留为历史基线。 |
| `systems-game.mjs` | **未运行（历史遗留）** | Phase-1 起即未能成功运行（依赖过时），最终证据从未采用；其覆盖（战斗/恐龙/阶段）由 `critical`、`playthrough-*` 真实通关覆盖。 |
| `probe.mjs`、`node-radio` 等探索脚本 | 不纳入 | 一次性诊断脚本，非验收套件。 |
| 配音专项对 4173 预览的直接重跑 | **未做** | `voice.mjs` 在 5174 冻结源码运行；4173 终构建通过 `preview-smoke` 19/19、`dist/voice` 一致性单测、bundle 文案 grep 校验。二者同源（src 冻结于 ≥23:15，dist 23:23）。 |
| Malcolm / Muldoon 完整真实通关 | **未做（沿用 Phase-1 基线）** | Phase-1 也未做完整真实实机通关；本轮真实通关为 Grant（键盘）与 Sattler（触控）。Malcolm/Muldoon 的结局 UI 由 `endings` 矩阵覆盖、战斗/技能由 `critical` 覆盖；其配音（结局/节点）未逐一实播。 |

---

## 7. 缺陷、修复与观察

### 7.1 产品缺陷（交付前已修复）

| 编号 | 级别 | 描述 | 处理与验证 |
|---|---|---|---|
| V-01 | **P1**（真实缺陷，交付前修复；无线上影响） | `speechVoiceKey(speaker,text)` 旧实现哈希 `speaker + '\n' + text` 存在拼接歧义：`('a\nb','c')` 与 `('a','b\nc')` 碰撞；理论上不同台词可映射同一 key 而互相覆盖。QA 单测（防碰撞对）捕获。 | voice-assets 改为长度前缀 `${speaker.length}:${speaker}${text}`；84 个 speech key 重算、manifest 重建、音频未重录；QA 复跑：防碰撞 ×2、84 key 唯一、manifest/TS/dist 一致、单测 30/30、全量 239/239、`voice.mjs` 132/132、`playthrough-*` 通过。映射与影响见 `artifacts/voice/REPORT.md`。 |

### 7.2 QA 侧适配与探针/自动化 artifact（非产品缺陷）

| 编号 | 现象 | 定位/处理 |
|---|---|---|
| O-02 | 并发/高负载下 `AudioBufferSourceNode` 的 `ended` 事件延迟数秒，导致用 `endT` 计算的「切声延迟」虚高（如 3.6s/8.9s）。 | 探针 artifact：`stop()` 同步时间戳才是真实切声时刻；QA 改为优先取 `stopT`，`ended` 仅作自然结束参考。修复后切声延迟 4–41ms。 |
| O-03 | `playthrough-*` 计数异常：`realArchives=10`、`realNodes=1`、main 重复。 | 自动化 artifact：`E` 触发「最近的可交互物」，与目标可能不同（如 ch3 档案 ch3-1 紧邻 ch3 电闸；ch1/ch3 电闸相邻）；且三章节点 id 均为 `node-grant`/`node-sattler`。QA 让 bot 按实际最近目标归属日志、按唯一 (kind,id) 与每章一次 node 交互计数；产品真实结果（9/9 档案、3/3 节点、12 主交互）与 ending 断言未变。 |
| O-04 | 触控 bot 在 Ch3 `lure` 阶段出现 1 次 `advancePhaseFallback`（跳过 ch3-breaker/诱饵台）。 | bot 启发式：先收 dock 侧档案/节点后，距 ch3 电闸/诱饵台约 790/723px，超过 bot 自设 720px 主目标阈值 → 走 waypoint 到 (1458,860) 后未重查 mains 即 fallback。QA 修正 bot：主目标（电闸/终端/诱饵台/船等）不再受 720px 限制；重跑 touch **45/45、0 fallback、12 主交互**。产品侧玩家到诱饵站可见提示并完成两交互（desktop 真实通关亦含全部 12 主交互）。 |
| O-05 | 新开 Page 初始 `chrome://new-tab-page` 的浏览器内部请求被计为「外网」。 | QA `isLocalUrl` 口径修正：仅 http(s)/ws(s) 非本地主机算外网；`smoke` 44/44、`voice` 外网 0。 |
| O-06 | 首轮最终 voice 复跑 123/128 / 124/128：切声/自动推进/无线电时长被拉长（radio line1 11.8–15.6s vs 7.84s）。 | 环境：lead-preview / ui-voice 等 ego 页面仍在跑 rAF/音频 + CPU 抢占（帧率 12–13fps；`dt` 钳制 → 游戏时钟 0.53–0.66×）。lead 关闭其它页面后复跑 **132/132**、`gameSpeed=1`；此前 23:05 无并发时亦 128/128。非产品/非语音逻辑问题。 |
| O-07 | 测试假设调整（非放宽产品断言）：过场由 3 句增至 5 句（ch1_intro 3 + char_intro_grant 2）；无线电组为多句（ch1_brachiosaurus 2 句、ch1_stampede 2 句）；档案阅读器为模态，无法在打开时切换档案；结局按钮初始为「停止朗读」；`voice` 关闭时按钮禁用而非隐藏。 | 按实际内容/UI 更新断言并为多句无线电加入逐句时间线测量；产品要求（自动推进/截断/字幕随语音/停声/禁用）均保持严格断言。 |

### 7.3 观察与建议（不阻断，源码已冻结）

| 编号 | 级别 | 说明 | 建议 |
|---|---|---|---|
| O-01 | P3（既有引擎行为，非配音回归） | `session.update` 将 `dt` 钳制为 ≤0.05s。帧率 <20fps 时游戏时钟慢于墙钟：实测 12–13fps（`gameSpeed` 0.53–0.66）下 HUD 无线电字幕墙钟 11.8–15.6s（clip+0.4=7.84s），而游戏时钟仍准确 ≈7.84s；语音按真实时间播放，故低帧率时字幕会**晚于语音结束而滞留**。≥20fps（最终 run `gameSpeed=1`）时字幕 = clip+0.4s（7848ms vs 7840ms）。该钳制在配音版之前即存在（旧无线电文本时长同样按游戏时钟），非本次引入。 | 低端机/低帧率下若需严格「字幕与语音同止」，可让无线电字幕倒计时改用墙钟/音频时钟（或按 `audioDebug` 播放状态收尾），或提高 dt 钳制上限；并纳入真机低帧率复核。 |
| O-08 | P3（设计） | 档案阅读器为模态覆盖暂停面板：打开时 `pause-voice-toggle` 不可点（既有暂停控件同样如此），需先关阅读器；阅读器内无直接切换档案，切换 = 关闭后重开（关闭即停声，已验证）。 | 如需在阅读器内直接切换，可加入「上一份/下一份」并复用停声逻辑；非缺陷。 |
| O-09 | P3（UX，未测） | 暂停期间关闭配音再恢复：若无线电在语音开启时入队，其 `entry.time` 已按语音拉长；恢复时 `voiceEnabled=false` 不会重播语音，剩余字幕可能按原计时静默停留。本轮未单独断言该组合路径。 | 可在 `setVoiceEnabled(false)` 时按旧文本公式收紧队列时长，或在恢复且关闭配音时重算；建议真机/下一版复核。 |

> 产品修复确认：`handleDeath()` 现调用 `cancelRadio()`（立即 `stopVoice` + 清队列），QA 实测死亡后 369ms 停声、HUD 字幕清除、无后续语音；`setPaused(false)` 恢复时按语音重排队列时长的小修之后，QA 暂停/恢复与「恢复后无线电完整播完」通过（`pauseAfterDone playing=false/ducked=false`）。

---

## 8. 未验证项与已知限制（如实）

1. **听感/发音/响度**：未做人工听审；AI 语音自然度、多音字/专名读音（腕龙、似鸡龙、双脊龙、努布拉、哈蒙德、萨特勒等）、语速节奏、与音乐/SFX 的响度平衡均未评估。QA 仅验证：文件非静音（voice-assets 34/34）、被正确加载/解码/播放（68 次 decode 全成功）、duck 标志与音乐恢复（`audioDebug().voice.ducked` true→false；lead 实测 musicBus 0.3264→0.68）。**未测**：人耳可感的 duck 深度/切换是否突兀、音量滑杆/静音对语音的实际衰减（仅验 meta/引擎标志与既有 systems-ui）。
2. **真机**：未在真实 iOS/Android/Safari/Firefox、蓝牙/耳机、锁屏/切后台/来电中断等场景测试；音频解锁、后台暂停、媒体焦点、低端机帧率下的字幕同步均未验证。全部为 macOS arm64 上无头 Chromium（ego-browser）软件渲染 + 真实触控事件模拟。
3. **长素材完整自然播放**：未等待完整播完的素材包括：序章（52.7s，仅播 ~1.6s 后点击切断）、章节卡 2/3（仅 `chapter:1` 与 `prologue` 断言自动朗读；ch2/ch3 卡在真实通关中由 bot 快速点击，未断言其语音）、8 篇结局全文（50–62s；仅验证 grant/sattler 的 dawn 自动开播、停止/重播/切走停声，未等自然播完；survivor 4 篇未实播）、9 份档案全文（33–47s；实播 ch2-2、ch3-3，均在数秒内停止/关闭；其余 7 份未实播）、72 条无线电（实播/断言 6 条：ch1_intro×3、ch1_brachiosaurus×2、ch1_stampede 第 1 句；另节点 1 条、prologue 3 条由序章场景覆盖预载但未逐句断言）、12 条节点语音（实播 1 条 `node:grant:1`；其余仅清单/预载校验）、`prologue` 内 3 条无线电未逐句断言。
4. **角色/结局覆盖**：真实完整通关 = Grant（键盘）+ Sattler（触控）；Malcolm/Muldoon 完整真实流程未做（沿用 Phase-1 基线；结局矩阵/技能/战斗另有覆盖）。Survivor 档位（缺节点）语音与结局未实播；`ending-voice` 的「播放中切到 replay/select」路径未逐一测试（已测 `ending-title`、`ending-select`、重播）。
5. **边界组合未逐一验证**：暂停期间关/开配音后恢复（O-09）；过场/章节卡播放中死亡或暂停（Esc 在过场中按设计被吞掉）；竖屏锁定暂停时的语音；阅读器打开时触发暂停/切章；音频未解锁时进入结局（测试均先有真实手势）；`?reset=1` 后 `meta.voice` 回默认 true（`resetAll` 逻辑有实现，未单列断言）；短时连点/快速切换开关；超长挂机内存（8.9MB 音频 + 解码缓存）；`prefers-reduced-motion` 下的自动推进节奏；键盘/手柄操作标题开关与朗读按钮（标题开关用鼠标/触控；`Space/Enter` 用于卡片与对白）。
6. **4173 终构建**：`preview-smoke` 19/19、`dist/voice` 一致性单测、生产 bundle 文案 grep 通过；未在 4173 上直接重跑 `voice.mjs`（其 132 项运行于同源 5174 冻结源码）。
7. **视觉审计**：`visual.mjs` 未重跑（见 §6.2），未做全屏逐元素字号/重叠自动审计；已由 11–14 截图、手机溢出/热区/命中断言、`touch-targets`、lead 重拍 01/08/10 覆盖关键界面。
8. **环境**：本机无头 Chromium 软件渲染在并发负载下仅 12–26fps；最终 voice run 时 `gameSpeed=1`（≥20fps）。未测真实 GPU 浏览器 60fps 表现；低帧率字幕滞留见 O-01。

---

## 9. 证据与截图索引

### 9.1 日志 / 证据（`artifacts/qa/logs/`）

| 文件 | 内容 |
|---|---|
| `voice.json`、`voice-final.log` | **最终 voice 132/132**（`summary.results[]` 132 条；含 radio/auto/cut/death/pause/ending/mobile 原始测量与事件统计） |
| `voice-firstrun.log`、`voice-run2.log`、`voice-run3.log` | 迭代记录（76/92 → 112/116 → 128/128；对应 QA 断言/内容更新与探针修正） |
| `voice.json` 备份说明 | 上述各轮 `voice.json` 会被下一次运行覆盖；最终文件为 132/132；失败轮细节见各 `.log` |
| `playthrough-desktop.json`、`playthrough-desktop-voice.log` | 桌面真实键盘 Grant 22/22；actions 44、真实交互 24、13 截图、0 外网/错误 |
| `playthrough-touch.json`、`playthrough-touch-voice.log` | 触控 Sattler 45/45；actions 47、真实交互 24、触控指标、15 截图、结局文本（含「停止朗读」） |
| `systems-ui.json`/`-voice.log`、`endings.json`/`-voice.log`、`critical.json`/`-voice.log`、`smoke.json`/`-voice.log`、`touch-targets.json`/`-voice.log` | 各回归套件最终结果 |
| `preview-smoke-voice.log`、`preview.json` | 4173 终构建 `index-CRxFkiCG.js` 19/19 |
| `visual-voice.log` | `visual.mjs` 尝试运行失败记录（脚本占位选择器 `SyntaxError`；非产品问题；未重跑） |

### 9.2 截图

**`docs/screenshots/`（交付用）**

| 文件 | 内容 | 状态 |
|---|---|---|
| `01-title-desktop.png` | 标题页（右上「配音 开」「声音 开」） | lead 用终构建重拍（23:13，配音版） |
| `02–07`、`09` | 选角/三章/手机玩法等 | Phase-1 既有；配音版未改这些界面控件（HUD 无线电时长变化见 11–14 与证据） |
| `08-pause.png` | 暂停页（音频区下方「配音 开 VOICE」） | lead 用终构建重拍（23:13，配音版） |
| `10-ending-grant-dawn.png` | 结局页（含「停止朗读」语音行） | lead 用终构建重拍（23:13，配音版） |
| `11-voice-pause.png` | 暂停页配音开关（桌面 1440×900） | QA voice 最终 run（23:21） |
| `12-voice-ending.png` | 结局自动朗读「停止朗读」+ 注记（桌面） | QA（23:21） |
| `13-voice-archive.png` | 档案阅读器「朗读档案/停止朗读」+ 注记（桌面） | QA（23:21） |
| `14-voice-mobile.png` | 手机 844×390 暂停页配音开关 + 档案网格（无溢出） | QA（23:22） |
| `ending-voice-mobile-844x390.png` | 手机结局自动朗读「停止朗读」+ 底部三按钮 | QA（23:22） |
| `ending-grant-dawn-desktop-1440x900.png`、`ending-sattler-dawn-touch-phone-844x390.png`、`ending-mobile-844x390-latest.png` | Phase-1 结局补充图（未改动） | Phase-1 |

**`artifacts/qa/voice/`（QA 过程与补充截图）**：`11–14` 同名原图、`ending-voice-mobile-844x390.png`、`archive-voice-mobile-844x390.png`、`ending-voice-off-desktop.png`、`pause-voice-off-desktop.png`、`title-voice-off-desktop.png`、`title-voice-mobile-844x390.png`、`prologue-voice-mobile-844x390.png`、`death-voice-stopped-desktop.png`。

**过程截图**：`artifacts/qa/playthrough/`（桌面 13 张）、`artifacts/qa/playthrough-touch/`（触控 15 张）；其余套件截图在 `artifacts/qa/{smoke,systems,endings,critical,preview}/` 等既有目录。

### 9.3 资产侧证据（voice-assets / lead）

- `artifacts/voice/{spec.json, audio-facts.json, synth-report.json, validation.json, checksums.sha256, REPORT.md, synth.log}`：105 条规格/合成/时长/校验/校验和；`validation.json` 34/34；`REPORT.md` 含 key 去歧义迁移说明。
- `public/voice/**`：105 MP3 + `manifest.json`（stats: 105 / 1,487,832ms / 8,926,992B / generatedAt 2026-12-19T15:01:31.206Z）；`dist/voice/**` 与之一致（单测校验）。
- `docs/DESIGN.md`、`README.md`：配音设计/制作信息/声明（lead 更新）。
- `scripts/verify.sh`：typecheck + 单测 + voice validate + build 一键校验（lead 运行 ALL_OK）。

---

## 10. 结论与建议

- **结论：PASS（P0=0，P1=0）**。配音版 105 条资产、全流程语音联动（标题/暂停开关、序章/章节卡、过场自动推进与截断、HUD 无线电、暂停/恢复/死亡/退出停声、结局与档案朗读、声音压低、关闭配音降级）、双端真实输入（键盘 Grant / 触控 Sattler）、全部既有回归与 4173 终构建均通过独立验收；唯一真实缺陷（hash 拼接歧义）已在交付前修复并复验。**建议按冻结版本交付。**
- **交付后可选改进（非阻断）**：
  1. O-01：低帧率（<20fps）下 HUD 字幕与语音收尾的同步（改用墙钟/音频时钟或提高 dt 钳制），并在低端真机复核；
  2. 真机听审：AI 语音自然度、专名读音、长叙事（结局/档案）听感、duck 深度与切换平滑度；
  3. 长素材完整自然播放存档（8 结局 + 9 档案 + 序章全文）与 Malcolm/Muldoon 实机通关；
  4. `visual.mjs` / `ui-components.mjs` 如保留，补配音控件与 mock 后纳入回归；`systems-game.mjs` 可归档移除；
  5. O-09：暂停期间关闭配音再恢复时的队列时长收紧；
  6. 档案阅读器内「上一份/下一份」直接切换（可选 UX）。
- **不复核项**：听感、真机、长素材自然播完、Malcolm/Muldoon 完整真实流程按 §8 如实保留为未验证。

—— verifier，2026-12-19 23:33
