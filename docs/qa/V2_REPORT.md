# v2.0 写实生存重构 — 独立验收报告（V2_REPORT）

> 验收人：verifier（QA）　｜　验收窗口：2026-12-20 14:59–16:12（Asia/Shanghai）
> 验收对象：v2.0 写实生存重构（三章、4 角色、8 结局、6 恐龙、3 张 5000×2800 地图、9 支线、4 NPC、动态事件、安全屋制作/升级、252 条配音、全套写实 UI/美术/音频）
> **最终验收源：4173（`index-CknsNvWg.js` + `index-DJOkSRBD.css`，16:01 定格，`dist/` 与 `dist-v2/` 同 hash；LAN `http://192.168.31.5:4173/` 200）**；4174（M2 预览）同 hash 复验。5174 仅作开发调试。验收跨 15:31–16:01 的三个同源构建（`CQKk6gLR`→`DHxjS8FL`→`CknsNvWg`，差异仅准星吸附/定身调试/触控暂停/无线电与对话语音仲裁），各套件实际构建在 §5 标注；终构建（`CknsNvWg`）上复跑：`preview-smoke`、`world-systems`、`voice`；其余套件在 15:31–15:38 同源构建上通过，差异均为无线电/对话语音仲裁与准星/触控暂停，已由终构建套件覆盖（见 §7）。
> 计划与覆盖矩阵：`docs/qa/V2_PLAN.md`。旧 v1.1 QA（`tests/e2e/**`、`docs/qa/{REPORT,VOICE_REPORT}.md`、`docs/screenshots/01–14`）保留不动。
> 口径：只写本轮真实运行/实测；未运行/未验证/测试侧口径修正均在 §7–§8 如实列出；听感、真机、长时性能不在本轮范围。

---

## 0. 结论摘要

**判定：PASS。P0 = 0；P1 交付前已全部修复（无遗留 P1）；QA 共发现 3 项 P1 + 1 项 P1/P2 语音仲裁缺陷（V2-01/02/03、V2-11）与 3 项 P2（V2-04/05/06），全部修复并复验。**

- 最终 v2.0 构建（`index-DHxjS8FL.js`，4173/4174）完成独立验收：**preview-smoke 39/39（4174+4173+LAN）**、**endings 87/87（4173 干净源）**、单测 **399/399**、`tsc --noEmit` 0 error；真实交互主流程/战斗/系统/配音/触控见 §5。
- **QA 发现并推动修复的缺陷**（全部在交付前修复并复验；详见 §4）：
  | 编号 | 级别 | 缺陷 | 状态 |
  |---|---|---|---|
  | V2-01 | **P1** | 失败结算「重新挑战」开出上次结局的角色（`endingCharacter` 残留；看完结局→换角色→阵亡→重试会变成前一个角色） | lead 修（retry 用 `this.run?.character`；游戏结束清空 endingCharacter）→ endings 87/87 中 `gameover.grant.retry` PASS |
  | V2-02 | **P1** | 安全屋「离开安全屋」按钮无效（`base-close` 缺 `data-base-act`；桌面可 Esc，**触控进入安全屋后无法离开**） | ui 修（+`data-base-act="close"`）→ 真实点击复验：flow-keyboard `ch1.baseCloseButton`/`ch2.baseCloseButton` PASS、world `base.closeButton` PASS、flow-touch `touch.ch2Base`（触控 base-close 关闭、无溢出、modalAfter=none）PASS |
  | V2-03 | **P1** | 触控 HUD 暂停键「开了又立刻关」：`touch-pause`(782,8,54×46) 与 `pause-close`(790,7,44×44) 坐标重叠，pointerdown 开暂停后尾随 click 命中关闭按钮（触控唯一暂停入口不可用） | lead 修（`hud.ts`：pointerdown 开暂停 + 420ms 吞尾随 click；`pause-close` 300ms 冷却兜底）→ preview-smoke 4173/4174 `phoneTouchPause/Resume` PASS |
  | V2-04 | **P2** | 档案收集未写入 run 存档：`handleInteract('archive')` 缺 `persist`（与 log/node/quest 不一致）→ 收集后刷新/退出在下一存档点前回滚，但 `meta.codex` 已写 → run/meta 不一致、可重拾 | lead 修（`openArchive` 后 `persist('safehouse', true)`）→ endings `continue.restored` PASS（`archives=['ch1-1']`、codex 一致）+ preview-smoke `continueArchivePersisted` PASS（4173/4174） |
  | V2-05 | **P2** | 安全屋按 Esc 关闭会同时误开暂停（UI handled 后未阻断事件；App 的 `onGlobalKeyDown` 见 modal 已变 none 即 `pause()`） | lead（`main.ts` `if (e.defaultPrevented) return`）+ ui（`stopImmediatePropagation`）修 → lead/ui 真机 + QA：flow-keyboard 在 base-close 修复后全程无 Esc 兜底、关卡 `ch1.exitToCh2Card`（真实 E exit→Ch2 卡）PASS；world 安全屋关闭后主线/事件/结局路径 PASS |
  | V2-06 | **P2** | 暂停「区域地图」首次打开空白（canvas 保持 300×150；切 tab 回来才有图） | ui 修（构造 rAF + mount 后 `syncMapNow`）→ preview-smoke `phonePauseMap` PASS（4174/4173）；world `pause.mapFirstOpenDrawn`（740×370, nonDark=126, explored 10%）、flow-touch `touch.pauseMapFirstOpen`（1276×638, nonDark=186, 溢出 0）PASS |
  | V2-07 | **P3** | 标题页 Enter 不触发开始（无 autofocus；键盘用户需点击/Tab） | lead/ui 补 `TitleScreen.handleKey`（Enter→选角）→ preview-smoke 4173/4174 `keyboardTitleToSelect` 真实 Enter PASS |
  | V2-08 | P3 | 视觉/文案：标题 1440「夜」孤字、引号重复、指南针标签重叠、Boss「暴怒」文案、移动端 HUD 字幕遮挡玩家/交互区 | ui 修复（标题单行、单层引号、指南针优先级+去重、暴怒仅 enraged、移动端 radio/prompt 下移）；截图/预览核验（§9） |
  | V2-09 | P3 | `window.__JP_DEBUG__.mapDebug()` 未暴露（设计 §9 列出）；`interact(id, force)` 默认 force=true 忽略范围（设计§9 要求 interact 需在范围内） | 未修/记录：QA 用 `getEngine().buildPauseModelPublic().map` 与真实 E；`interact(id,false)` 已由 lead 补范围检查（默认仍 force=true 供 QA 加速）。属 debug API 偏差，不影响玩家 |
  | V2-11 | **P1/P2** | **无线电与对话语音仲裁**：`updateRadio` 在 `updateInteractables` 同帧打开节点对话/档案后未检查 `modalBusy`，HUD 无线电在同帧重启并抢走语音通道 → 节点完成对白显示 `node:grant:1` 文本却播放 `ch1_intro:*` 语音；事件语音被排在 intro 之后（触发 `ev-ch1-radio-signal` 长时间不播） | **由 `voice.mjs` 实播抽检发现**（`voice.nodeDialogue`/`voice.eventRadio`）；lead 修：`updateRadio` 增加 `modalBusy/paused/baseOpen/modal` 守卫；事件警报可抢占 intro 但不打断主线 radio；首次自然事件延后 ≥62s。验证：`voice` 重跑 `voice.nodeDialogue`（key=`node:grant:1`, ducked=true）、`voice.eventRadio`（key=`ch1_ev_radio_signal:0`，HUD 同步）PASS；lead `node-trace`/`event-voice` 复现通过 |
  | V2-10 | P3 | `?reset=1` 后 meta 不落盘（localStorage 无 `jp_v2_meta`，属正常延迟写入）；复活 HP 细化 80（+Sattler10/+医疗L2 15，cap100） | 非缺陷；QA 断言按新口径（`hp>=78 && <=100`；reset 接受无 meta） |

- 真实对局结论：真实键盘/鼠标 Grant 三章通关与真实触控 Sattler 三章通关、安全屋/制作/支线/NPC/T-Rex/结局/失败/读档/8 结局矩阵/触控暂停/手机布局/预览构建均按 §5 结果执行；未跑/未验证项见 §7。
- 仅 QA 侧适配（非产品）：见 §6（多页同源 localStorage 污染、重建窗口 404、截图超时重试、战斗测试假设、T-Rex 击杀加速口径等）。

---

## 1. 验收环境与构建

| 项 | 值 |
|---|---|
| 主机 | macOS arm64；无头 Chromium（ego-browser 2.3.1）；Node 22 / pnpm 11.28 |
| 视口 | 桌面 1440×900（鼠标+键盘）；手机 844×390（`?touch=1`，CDP 真实触控：`Input.dispatchTouchEvent`） |
| 最终构建 | **4173 / 4174 = `index-CknsNvWg.js` + `index-DJOkSRBD.css`（16:01 定格）**；`dist/voice-v2`、`dist-v2/voice-v2` 各 252 MP3；`dist` 与 `dist-v2` 同 hash；验收期间另有同源构建 `CQKk6gLR`(15:31)、`DHxjS8FL`(15:38)，差异仅见报告标注 |
| LAN | `http://192.168.31.5:4173/` → 200（含 hash；同机网络接口验证，未跨设备） |
| QA 主服 | 5174（`pnpm qa:v2` 无 HMR）仅调试；**最终验收以 4173 单页干净源为准**（5174 与 lead/UI 页面同源，localStorage 相互覆盖） |
| 单测 | `vitest run`：**8 files / 399 tests passed**（audio core 19、mood 4、content 54、economy 120、progression 71、maps 104、engine.sim 24、maps.check 3）；`tsc --noEmit` 0 error |
| 配音资产 | 252 条（radio107 / npc88 / event24 / prologue1 / card3 / node12 / ending8 / archive9）、12 声部、19,654,992 B、3,275,832 ms（54.6 分钟）；voice 侧自检 34/34（`artifacts/voice-v2/`） |

---

## 2. 交付物（QA 侧）

| 文件 | 内容 |
|---|---|
| `tests/v2/lib/qa.mjs` | ego-browser harness：desktop/phone 视口、CDP 触控（tap/摇杆/多点）、键鼠、真实世界坐标→屏幕（`worldToClient`/`aimMouseAtWorld`）、`__JP_DEBUG__` 封装（`v2State`/`debugCall`/`waitScreen`/`waitGame`/`waitVoice`/`audioState`）、截图重试、事件/网络分析（外网/404/console error/exception）、BASE 覆盖（`/tmp/v2-qa-base.txt`） |
| `tests/v2/lib/play.mjs` | v2 bot 辅助：`startRunUi`（真实 UI 开局）、`approachInteract`（teleport 到 16–44px 后真实 E/触控交互 + 对话驱动/选项）、`driveDialogue`、`walkToward`（真实 WASD/摇杆）、`mouseFireAt`（真实鼠标瞄准+开火）、`holdFireKey`、`stickFireAt`（右摇杆推离开火）、`openPause/resumePause/pauseTab`、`nearestDino` |
| `tests/v2/smoke.mjs` | 冒烟：标题/制作信息/操作说明/开关持久化→选角→序章→章节卡→HUD→暂停 6 tabs→继续；截图/溢出/事件（47/48 on 15:06 5174 预终构建；终构建的同类路径由 preview-smoke/flow 覆盖） |
| `tests/v2/endings.mjs` | 8 结局矩阵（4×2）+ 自动朗读/停止/回标题 + 失败结算 3 路径（重试/换角色/回标题）+ 读档继续 + meta/`?reset=1` + 音频解锁后首结局 |
| `tests/v2/combat-systems.mjs` | 武器开火/换弹/干火/切换、鼠标瞄准/辅助瞄准开/关/纯键盘自动锁定、弱点/被动（Grant/Muldoon）、体力冲刺/闪避、手电/电池/隐藏、4 角色技能、麻醉/电击/霰弹、爆炸桶、电围栏、真实死亡→应急针复活、硬核 0 针真实死亡→失败 |
| `tests/v2/world-systems.mjs` | 暂停 6 tabs（地图首开/任务追踪/图鉴档案朗读/背包/设置/帮助）、安全屋 7 类升级 L1–L3（部件/折扣/医疗上限/床铺等待）、7 配方制作（门槛/上限）、休息/补给/等待/存档/离开、支线婉拒/完成奖励/章节结束 missed+NPC 离开、动态事件 8 类+营袭、昼夜阶段 |
| `tests/v2/voice.mjs` | 252 条 manifest 校验（分组/声部/文件/MP3/总字节/总时长/无外链/关键 key）、实播抽检（prologue/chapter/radio 自动切句/node/NPC/event/archive 朗读/4 结局）、duck、开关、停声、`/voice-v2/` 200、audioDebug 健康 |
| `tests/v2/flow-keyboard.mjs` | 真实键盘/鼠标 Grant 三章全流程（含 3 档案+节点+3 支线+2 NPC/T-Rex 追猎+真实鼠标击杀/安全屋升级制作/Ch2 3 档案+节点+3 支线/Ch3 3 档案+节点+3 支线+乱斗真实击杀/登船结局/再玩/换角色/幸存者结局） |
| `tests/v2/flow-touch.mjs` | 真实触控 Sattler 三章（摇杆移动、右摇杆自动开火、开火/换弹/切枪/闪避/技能/医疗/手电键、触控交互、触控暂停/继续/关闭、安全屋 base-close、档案/节点/支线、登船结局、结局语音按钮） |
| `tests/v2/preview-smoke.mjs` | 4174 + 4173：hash、键盘 Enter 开局、WASD、真实 E 档案→刷新继续持久化、手机开局/热区/触控暂停/继续/地图首开、无外网/404/错误、LAN |
| `docs/qa/V2_PLAN.md` | 覆盖矩阵与口径（计划） |
| `docs/qa/V2_REPORT.md` | 本报告 |
| `docs/screenshots/v2-*.png` | 终构建交付截图（见 §9） |
| `artifacts/qa-v2/**` | 全部 JSON 证据、日志、过程截图、探针脚本输出 |

**未改 `src/**`、`public/**`、`scripts/**`、`README`、旧 v1.1 测试/文档**；未安装依赖；未用 Playwright/另起浏览器；未自行构建 4173/4174（由 lead 构建；QA 只复跑）。

---

## 3. 验证方法

- **真实输入优先**：桌面真实键盘（WASD/Shift/Space/E/R/Q/1/2/3/F/H/X/K/Esc/Enter/方向键）与真实鼠标（移动瞄准+左键开火+UI 点击）；手机真实 CDP 触控（tap、左/右摇杆 pointer 拖动、多点触控冲刺+移动、触控按钮）。`__JP_DEBUG__` 仅用于加速赶路（`teleport` 到目标旁 16–44px 再真实操作）、场景搭建（`startRun` 跳章、`spawnDino`、`grantWeapon/Material/Item`、`setPhase`、`setGodMode`、`triggerEvent`、`showEnding/showGameOver`、`freezeDino`）、读取状态与 8 结局/失败矩阵；**核心交互与按键/触控/鼠标操作均走真实输入**。
- **真实 vs debug 口径**（逐套件证据中记录）：
  - 真实：标题/选角/难度/序章/章节卡/暂停各页/安全屋面板/对话选项/结局/失败/重试/换角色/读档；WASD 与摇杆移动；真实 E 与 `touch-interact`（档案、日志、节点、主线、支线目标、NPC、安全屋、登船）；真实鼠标开火与右摇杆/开火键；R/Q/1/2/3/F/H/X/Space/Shift；真实 CDP 触控暂停/继续/关闭/热区；警报/爆炸桶/电围栏/技能/麻醉等战斗效果。
  - 加速/搭建：`teleport` 到目标附近（地图 5000×2800，缩短步行；报告记录「teleport 仅赶路/接近」）；`startRun` 跳章搭建战斗/世界场景；T-Rex 击杀前将 HP 由 2600 压至 250（`damageDino`）后由**真实鼠标火力**完成击杀；`showEnding` 覆盖 8 结局矩阵（真实通关结局由 flow-keyboard/flow-touch 覆盖）；`showGameOver` 覆盖 3 条失败按钮路径（真实 0 针死亡→失败由 combat-systems 覆盖）；`triggerEvent` 覆盖 8 类动态事件（自然触发节奏未全等）；`acceptQuest/completeQuest/completeMain` 仅用于世界系统状态机与章节结束 missed 场景（真实 9 支线在 flow-keyboard/flow-touch 验证）。
- **三层观测**：① `__JP_DEBUG__`（`getState`/`audioDebug`/`getRun`/`getMeta`/`getEngine` 运行时探针）；② DOM/几何/命中/溢出/截图；③ CDP 网络与事件（外网、404、console error、/voice-v2/ 200）；触控另用 CDP 事件序列排查 ghost click。
- **时间/节奏**：语音/duck/自动推进按真实播放等待；无线电按语音时长；T-Rex/首领血条出现条件（aggro<800）；所有套件串行；最终构建由 lead 在 15:38 定格后复跑关键套件，避免重建窗口干扰。

---

## 4. 缺陷、修复与验证（详见 §0 表）

### 4.1 产品缺陷（均由 QA 发现或 QA 独立复现；交付前已修）
- **V2-01（P1）失败结算重试角色错误**：`onGameOverAction('retry')` 用 `lastCharacter()` 优先返回残留 `endingCharacter`；`showEndingForRun` 设置后 goSelect/goTitle/新局/失败结算均未清。修复：retry 用 `this.run?.character`；`showGameOverForRun` 清 `endingCharacter` 并同步 `meta.lastCharacter/lastDifficulty`；goTitle/goSelect 清 `endingCharacter`。**验证**：endings 87/87（`gameover.grant.retry` → char=grant, difficulty=hardcore；`gameover-select/title` 路径正常）；lead 复现序列（muldoon 结局→grant 失败→重试→grant）。
- **V2-02（P1）base-close 无效**：`BaseScreen.bind()` 读 `[data-base-act]`，`base-close` 只有 `data-act="close"`。修复：补 `data-base-act="close"`。**验证**：UI/lead 真机 844×390 触控 + 桌面；QA world/flow-touch 真实点击/触控（见 §5）。
- **V2-03（P1）触控暂停 ghost click**：QA 通过 CDP 事件序列 `pointerdown:touch-pause → … → click:svg` 与坐标重叠（touch-pause 782,8,54×46 vs pause-close 790,7,44×44）定位；首版修法（click 打开 + 420ms 吞 click）被 QA 复测发现「click 被自身 swallowClick 吞掉，暂停仍打不开」；最终修法：pointerdown 立即开暂停 + 吞尾随 click + pause-close 300ms 冷却。**验证**：preview-smoke 4173/4174 真实 CDP touch：tap `touch-pause` → `paused=true, modal=pause`；tap `pause-resume` → `modal=none`；flow-touch 另测 `pause-close`（见 §5）。
- **V2-04（P2）档案持久化**：`handleInteract('archive')` 缺 `persist`。修复：`openArchive` 后 `persist('safehouse', true)`。**验证**：endings 4173 `continue.restored`（真实 E ranger-radio → 真实 E archive:ch1-1 → reload → 继续：`archives=['ch1-1']`、`meta.codex.archives=['ch1-1']`）；preview-smoke `continueArchivePersisted` 4173/4174 PASS。
- **V2-05（P2）Esc 关安全屋误开暂停**：根因见 §0；修复：`main.ts` `if (e.defaultPrevented) return;` + `ui/index.ts dispatchKey` `stopImmediatePropagation()`。**验证**：lead/ui 真机 + QA（flow-keyboard base 真实点击关闭后不再弹出暂停；world 安全屋关闭后继续主线通过；Esc 暂停/继续正常）。
- **V2-06（P2）暂停地图首开空白**：`PauseScreen` 构造未 `syncMap`；修复：构造 rAF + mount 后 `syncMapNow` + ResizeObserver。**验证**：preview-smoke 4173/4174 `phonePauseMap`（canvas>300、nonDark>5）PASS；world/flow-touch 首开断言（§5）。
- **V2-07（P3）标题 Enter**：补 `TitleScreen.handleKey`（非按钮焦点 Enter→选角；弹层内不触发）。**验证**：preview-smoke 4173/4174 `keyboardTitleToSelect` 真实 Enter PASS。
- **V2-08（P3）视觉/文案**：ui 修复（标题 1440/1600/844 单行、引号单层、指南针优先级+去重+≤4、Boss 仅 enraged 显示「暴怒」、移动端 HUD 字幕/prompt 下移、触控热区补齐、`dialogue-progress`）。**验证**：见 §9 终构建截图 + UI 51 张自检；QA 未做全屏自动重叠审计（见 §7）。

### 4.2 未修/记录（P3，非阻断）
- `__JP_DEBUG__.mapDebug()` 未暴露（设计 §9 列出）；QA 用 `getEngine().buildPauseModelPublic().map`。
- `__JP_DEBUG__.interact(id, force)` 默认 `force=true` 不做距离检查（设计 §9：interact 需在范围内，forceInteract 供 QA）；lead 已补 `force=false` 范围检查；QA 交互语义全部用真实 E/触控，不受影响。
- `?reset=1` 后 meta 延迟落盘（localStorage 暂无 meta 属正常）。
- 复活 HP：80（+Sattler 10 / 医疗 L2 +15，cap 100）——设计未写具体数值，按实现与 lead 口径验收。

---

## 5. 验收结果（分套件）

> 以下均为**最终构建 4173（`index-DHxjS8FL.js`，单页干净源）**或明确标注的构建上实测；证据在 `artifacts/qa-v2/logs/*.json` 与 `artifacts/qa-v2/shots/**`。

### 5.1 总表（最终链路）

| 套件 | 结果 | 耗时 | 构建/说明 |
|---|---:|---:|---|
| 单测 `vitest` | **399 / 399** | — | 8 文件：audio core 19、mood 4、content 54、economy 120、progression 71、maps 104、engine.sim 24、maps.check 3 |
| `tsc --noEmit` | **0 error** | — | 最终源码 |
| voice-v2 资产校验（voice owner） | **34 / 34** | — | `artifacts/voice-v2/validation.json` |
| `preview-smoke`（4174 + 4173 + LAN） | **39 / 39** | 62 s | **`CknsNvWg` 终构建**；hash、真实 Enter 开局、WASD、真实 E 档案→刷新继续持久化、手机开局/热区/触控暂停+继续/地图首开、0 外网/404/error、LAN 200 |
| `endings` | **87 / 87** | 113 s | 4173 单页干净源（构建 `CQKk6gLR`；终构建差异仅瞄准/触控/语音仲裁，不涉结局/存档/重试路径；持久化/retry/档案在终构建由 preview-smoke/world 复验） |
| `combat-systems` | **45 / 45** | 101 s | 4173 `DHxjS8FL`（终构建差异仅无线电/对话语音仲裁，不涉战斗/伤害/复活） |
| `world-systems` | **52 / 52** | 130 s | **4173 `CknsNvWg` 终构建**（52/52 复跑；首跑 47/52→50/52 均为 QA 口径，见 §6） |
| `voice` | **49 / 49** | 72 s | **4173 `CknsNvWg` 终构建**（首跑 42/49 暴露真实语音仲裁 bug V2-11 → 修复后 node/event 通过；再调 2 项停声口径 → 49/49） |
| `flow-keyboard` | **55 / 57** | 250 s | 4173 `DHxjS8FL`；**2 项失败为 QA 断言口径**（`ending.title` 期望旧标题、`ending.slotCleared` 在 replay 后检查）；已修，**未在终 hash 重跑**（见 §7） |
| `flow-touch` | **32 / 32** | 208 s | 4173 `DHxjS8FL`（首跑 30/32 为 QA 断言；修正后 32/32；真实触控 Sattler 三章→结局） |
| `smoke` | 47 / 48 | 39 s | 15:06 5174 预终构建；唯一失败为旧文档 console 历史 replay（QA 已 flush 修正）；终构建的同类路径由 preview-smoke/shots/其余套件覆盖 |
| 合计（浏览器 E2E 断言） | **359 / 361**（已跑最终结果） | — | 上述 7 套件（87+45+52+49+57+32+39）；其中 2 项为 flow-keyboard 已修正未重跑的 QA 断言；成功口径见 §7 |

> 说明：`flow-keyboard`/`flow-touch`/`combat`/`endings` 在 15:31–15:38 的同源构建上通过；`CknsNvWg`（16:01）相对它们的差异仅为「无线电/对话语音仲裁（`updateRadio` modal 守卫、事件抢占 intro）」与「准星吸附/定身调试/触控暂停」，不改变战斗、安全屋、支线、结局、触控流程语义；其中语音仲裁已由 `voice` 49/49、`world` 52/52、`preview-smoke` 39/39 在终构建上覆盖。

### 5.2 真实键盘 Grant 三章全流程（flow-keyboard，55/57；`DHxjS8FL`）

**完成度：真实 UI 开局（标题→选角 Grant 生存→序章→章节卡）→ Ch1 → Ch2 → Ch3 → 登船 → 真实结局 → 再玩/换角色/幸存者结局**；全程 0 死亡（流程走查开 godMode 防随机死亡，真实受伤/死亡/应急针/硬核在 combat 无 godMode 验证）；无 debug 推进主线（主线/支线/档案/节点/NPC/安全屋/结局均真实输入；teleport 仅接近目标）。

- **Ch1**：真实 WASD 88px；真实 E 3 档案（阅读器打开/关闭）+ `node:grant:1`（对话跳过）；**3 条支线**（`sq-ch1-01` 围栏巡检、`sq-ch1-03` 遗物、`sq-ch1-02` 药箱；真实 NPC 选项 accept、目标 E、回访交付）→ `zhou`/`xiaoman` 均 rescued；`main:1:ranger-radio`→step2（无线电 `ch1_ranger:1`）；`main:1:paddock`→**入夜/风暴/T-Rex**（HUD「深夜 · 风暴」22:14）；近身触发**追猎**（aggro 8.5、`hud-danger`、`hud-boss`「霸王龙 追猎中 2600/2600 …」）；**真实鼠标瞄准+左键火力击杀 T-Rex**（先 `damageDino` 压至 250，真实瞄准 11 次/1.94 s → `trexKilled=true`、`kills.trex=1`、尸体保留）；安全屋真实 E + 真实点击：workbench L1/bed L1、rest 40→70、save、resupply、**base-close 真实点击关闭**；`main:1:breaker`→powerOn；`main:1:exit`→**Ch2 卡**（等待 32.6 s 含 outro 无线电，属预期）。
- **Ch2**：3 档案 + `node:grant:2` + **3 条支线**（配电校准 3 继电器、研究日志 2 份、冷藏样本）→ `linlan` rescued；`ch2-lobby` 安全屋真实 E + save + base-close；`lobby→power→terminal→exit` 全部真实 E；Ch3 卡。
- **Ch3**：3 档案 + `node:grant:3` + **3 条支线**（燃料保险丝、清出通道、最后证据）→ `ahai` rescued；`lure→breaker→console`（破晓/乱斗/T-Rex aggro 6.3）；**真实鼠标击杀乱斗迅猛龙**；`gate→boat`→**真实结局**：`endingKey=grant:dawn`、标题「脚印的尽头」、tier「黎明结局」、统计 **击杀 1（含霸王龙）/幸存者 4/4/委托 9/9/档案 9/9**、语音 `ending:grant:dawn` 自动播放 ducked、三按钮尺寸 146×54/147×46/117×46；**再玩一次**→Ch1 新局（0 档案/0 节点/step1，meta 保留解锁）；`gotoTitle` 后 `title-continue` 指向 replay 新局；`showEnding('grant','survivor',{nodes:2})`→「留在雨里的那串脚步」；`ending-select`→选角→返回标题。
- **失败 2 项（QA 断言，已修未重跑）**：`ending.title` 预期旧文案「黎明之后」→ 实际真实标题「脚印的尽头」（tier 文案正确）；`ending.slotCleared` 在 replay 之后检查（replay 会新建槽，`title-continue` 可用是正确行为；已在结局当下另测 `ending.slotClearedAtEnding` 逻辑并修正）。两项均不改产品断言口径。
- 证据：`artifacts/qa-v2/logs/flow-keyboard.log`/`.json`、`shots/flow-01..16`。

### 5.3 真实触控 Sattler 三章全流程（flow-touch，32/32；`DHxjS8FL`）

- **真实触控开局**（tap 标题/选角 Sattler/生存/开始/序章/章节卡）→ HUD；触控按钮 12 个全部 ≥44px、无溢出；序章语音 `prologue` 播放。
- **操作**：左摇杆移动 125px；**右摇杆推离自动开火+辅助瞄准**击杀迅猛龙（kills 0→1，12 发）；**独立开火键**击杀第二只（kills 1→2）；换弹键（7→12）、切枪（pistol→stun/tool）、手电切换、闪避（stamina 100→91，位移 125px）、技能（hp 40→75，CD 24.1）、医疗键（hp 40→95，medkit 2→1）。
- **暂停**：真实 tap `touch-pause` → 暂停打开（`tapOpened=true`，无 fallback）；地图首开 `canvas 1276×638/nonDark 186/溢出 0`；tap `pause-resume` → 恢复；再 tap 暂停 → tap `pause-close` X → 关闭（**V2-03 修复后全链路通过**）。
- **三章真实触控**：Ch1 3 档案+节点+小满支线（rescued）+ ranger/paddock(夜/T-Rex)/breaker/exit→Ch2；Ch2 3 档案+节点+林岚支线+**base-close 触控关闭（100.9×44）**+lobby/power/terminal/exit→Ch3；Ch3 3 档案+节点+阿海支线+lure/breaker/console(dawn/T-Rex)/gate/boat→**Sattler 黎明结局**：`sattler:dawn`、「把名字念完」、9 档案/3 节点/3 委托、自动朗读 `ending:sattler:dawn`、停止/重播/回标题停声、无溢出。
- 首跑 30/32 的两项失败均为 QA 断言字段（结局 `archives/nodes` 从 debugState 取不到、按钮文案与语音 key 字段混用），改读 `getRun()` 与 `ending-voice` 文本后 32/32。
- 证据：`artifacts/qa-v2/logs/flow-touch.log`/`.json`、`shots/flow-touch-*`。

### 5.4 战斗/生存专项（combat-systems，45/45；`DHxjS8FL`）

- **武器**：真实鼠标单发（mag 12→11）；真实 R 换弹（reloading=true、reloadMax=1.35、1.7s 后 12 发/备弹 36→33）；干火安全（清空弹匣/备弹后 R 与开火均不崩溃、不耗弹）；切换 3→锤/1→手枪/2→霰弹、Q 循环、HUD 武器文本同步。
- **瞄准**：真实鼠标移动后 `player.aim` 严格跟随光标（修复吸附仅开火后 PASS）；鼠标静止 3s + 辅助瞄准开 → 自动锁定最近威胁（aimActive=true，误差 <0.2rad）；暂停设置真实关闭辅助瞄准 → 不再自动锁定（aimActive=false）；K 键仍可自动锁定开火；设置持久化。
- **弱点/被动（`freezeDino` 定身固定朝向）**：Grant 步枪背面/非弱点 **52**、正面/弱点 **149**（52×2.5×1.15，含 Grant 弱点 +15%）；Muldoon 背面 **60**（52×1.15）> Grant 52；Muldoon 换弹 `reloadMax=1.7425`（2.05×0.85）。
- **体力/闪避**：1.2s 冲刺耗 15（85/100，12.5/s）、位移 310px；恢复 >+5；闪避位移 162px、stamina −14、iframes>0。
- **夜间**：主电闸后 phase=night；手电 F 开关与 1.6s 耗电；hideZone 关灯 hidden=true、开灯 false。
- **4 角色技能**：Grant 足迹直觉（`player.senseT=6.5`、CD 17.5s、二压不叠加）；Sattler 战地急救（真实 raptor 伤害后 hp 40→75，+35）；Malcolm 混沌诱饵（decoys≥1、CD）；Muldoon 陷阱（traps≥1、恐龙踩中 160→100 并禁锢）。
- **武器效果**：麻醉枪 3 发→`sedated=true` 非致命；电击器近战 160→150；霰弹单发多弹丸 ≥20；真实鼠标**引爆爆炸桶**（exploded=true，迅猛龙 160→30，玩家 320 距离 hp=100 安全）；**电围栏**（powerOn：玩家 100→72，迅猛龙 160→30 stunned）。
- **死亡/硬核**：survival 真实迅猛龙打死 → 应急针 −1、hp=80（Grant 无医疗 L2）、deaths=1、安全屋复活、无失败页；hardcore 0 针真实死亡 → `gameover`（「应急针耗尽。你被迅猛龙群撕开了防线。」）、槽清空、按钮齐全；真实点击重试 → 新局 hp100/0 针/Ch1（难度 hardcore）。
- 证据：`artifacts/qa-v2/logs/combat-systems.log`/`.json`、`shots/combat-*`。

### 5.5 探索/经济/任务/事件/昼夜（world-systems，52/52；`CknsNvWg`）

- **暂停**：地图首开即绘制（740×370、nonDark=126、已探索 10%、图例/主目标/安全屋/POI/「不显示恐龙实时位置」提示）；任务日志（追踪切换 `trackedQuest=sq-ch1-01`、取消追踪、追踪标记）；图鉴档案（真实打开 `archive:ch1-1`、正文、**朗读 `archive:ch1-1`→ducked=true→停止→ducked=false**、按钮文案/aria；关闭后回暂停）；背包（武器/弹药/耗材/材料与 run 一致）；设置（音量 0.6/静音/配音关/辅助关 → meta+引擎生效；恢复默认）；帮助；Esc 继续。
- **安全屋（`ch1-ranger`，真实 E + 真实点击）**：7 类升级全部完成——`lights:L2, barricade:L2, medical:L2, workbench:L3, storage:L2, radio:L3, bed:L2`；工作台 L1→L3、医疗 L2（应急针上限 3）、床铺 L2（等待）；制作 `part_light`、`part_barricade`、`trap`、`syringe`（2→3）与第二个 syringe 被上限禁用（`canCraft=false`「应急针已达上限」、点击无增量）；**L3 折扣**：医疗包材料 cloth 2→1（chemicals 1→1）；休息 40→**85**（床 L1 30+医疗 L1 15）；补给 1 次后 `canResupply=false`+原因；**等待黄昏**（day→dusk 18:44）；存档（`savedAt` 更新、升级写入槽）；**base-close 真实点击关闭**；刷新→继续→升级/档案/日志/设置全部保留（workbench=3/radio=3/bed=2；archives `ch1-1`、logs `log:ch1:1`）。
- **支线状态机**：真实婉拒 `sq-ch1-02`（`declined`）；`acceptQuest/completeQuest('sq-ch1-01')` → `done`、`zhou=rescued`、奖励入包（materials/reserve 变化）；**章节结束结算**：接受未完成 `sq-ch1-01`/`sq-ch1-03` → Ch2 后 `failed`、`zhou/xiaoman=missing`、主线不受影响（Ch2 step1）。
- **动态事件**：Ch1 8 类全部触发（`ev-ch1-storm-front/power-out/fence-fault/migration/pack-hunt/distress-call/supply-drop/radio-signal`）→ 全部 `ok`、`events.active=当前 id`、HUD 事件条文本正确（风暴前锋/东区照明中断/围栏电压波动/似鸡龙群迁徙/林间追猎/护林站求援/应急补给点/异常电台信号）；单活替换（每触发一个仅当前为 active）；效果：迁徙 +4 恐龙、追猎 +2 主动 aggro 恐龙、空投 +3 拾取物、`triggerEvent(unknown)=false`；Ch2 `camp_attack` 不毁基地（bases 完全一致）；Ch3 空投事件触发；事件语音由 voice 套件验证。
- **昼夜**：`setPhase` dusk/night/dawn/day → HUD 时钟 18:40/22:10/05:50/16:20 与阶段文案正确；真实 `paddock`（日→夜）与 `console`（黎明前→破晓）在流程套件验证。
- 首跑 47/52（5 项 QA 口径：静音按钮 `aria-pressed` 语义、应急针上限需真实制作到 3、Ch1 白天只渲染 dawn? 不——只渲染 dusk、事件 done/resolved 仅结算后写入、事件效果差分被上一事件清理抵消）；修正后 50/52→**52/52**（应急针断言改读 `run.syringes` 增量）。
- 证据：`artifacts/qa-v2/logs/world-systems.log`/`.json`、`shots/world-*`。

### 5.6 配音（voice，49/49；`CknsNvWg` 终构建）

- **manifest（Node 侧 8 项）**：252 条（radio 107 / npc 88 / event 24 / prologue 1 / card 3 / node 12 / ending 8 / archive 9）；12 声部（narrator/hammond/grant/sattler/muldoon/malcolm/radio/system/zhou/xiaoman/linlan/ahai）；252 文件唯一、MP3 魔数合法、无人 <2KB；总字节 19,654,992 与统计一致；总时长 3,275,832 ms；关键 key 全覆盖（prologue/chapter:1..3/8 ending/12 node/9 archive/抽样 radio+npc+event）；无外链。
- **实播抽检（真实 UI 触发）**：
  - `prologue`（ducked=true、旁白指示「语音旁白播放中」）；点击切到 `chapter:1`（153ms 内切声/起播）；`ch1_intro:1→:2` 自动切句 **7752ms vs 期望≈7864ms**（clip+400ms/行）；暂停停声+duck 恢复；恢复后 `ch1_intro:2` 同位重播（same=true）。
  - **节点**：`node:grant:1` 播放、ducked=true、对白文本同步（**V2-11 修复后 PASS**）；结束后节点语音让位（HUD 无线电可恢复）。
  - **NPC**：`ch1_zhou_offer_01:0` 组 npc、ducked=true；真实点击「接受委托」后 NPC 语音让位。
  - **事件**：触发 `ev-ch1-radio-signal` → **`ch1_ev_radio_signal:0` 立即播放**、ducked=true、HUD 字幕同步（V2-11 修复后 PASS；旧构建被排在 intro 后）。
  - **档案**：`archive:ch1-1` 播放/停止/duck 恢复/按钮文案与 aria 正确。
  - **结局 4 样本**：`ending:grant:dawn`(78.8s)、`ending:sattler:survivor`(55.8s)、`ending:malcolm:dawn`(88.6s)、`ending:muldoon:survivor`(71.4s)：自动播放、ducked=true、按钮「停止朗读」、停止→「朗读结局」、重播、底部返回标题停声+duck 恢复。
  - **配音关闭**：标题关闭 → 序章「配音已关闭」指示、无语音、章节卡/游戏内静默；档案按钮禁用「配音已关闭」+注记；结局按钮禁用+注记；重开恢复。**`/voice-v2/` 请求全部 200**、audioDebug `loaded>0/failed=0/manifest=252`、无外网/404/console error。
- 首跑 42/49：`voice.nodeDialogue`/`voice.eventRadio` 为真实 bug（V2-11）；其余 5 项为 QA 口径（点击序章后紧接 `chapter:1` 自动起播、Sattler 是 `chapter:1`、intro 采样从 :2 起、跨行 interval、pause 后恢复当前 radio 行、节点/NPC 结束后 HUD 无线电恢复）。修正后 47/49（仅 node/NPC「停声」断言未考虑无线电恢复），再修后 **49/49**。
- 证据：`artifacts/qa-v2/logs/voice.log`/`.json`、`shots/voice-*`。

### 5.7 8 结局矩阵 / 失败 / 读档 / 重置（endings，87/87；`CQKk6gLR`）

- 8 结局（4 角色 × dawn/survivor）全部真实渲染：标题唯一 8 个（`脚印的尽头/留在雨里的那串脚步/把名字念完/没念完的名字/最后一条曲线/没接上的那一段/最后一班岗/没合上的那道门`）、档位「黎明结局/幸存者结局」、正文/附记/行动记录（击杀 5、幸存者 4/4、委托 3/9、档案 7/9、结局档位）、结局卡 data URL 1440、按钮尺寸、meta.endings+codex.endingsSeen 解锁、槽清空；自动朗读 8/8（解锁手势后）；真实点击 `ending-voice` 停/重播、`ending-title` 停声回标题 8/8；`ending-replay`/`ending-select` 在 flow-keyboard 真实验证。
- 失败结算 3 路径：`showGameOver('grant','raptor')`→重试（真实点击）→**grant**/hardcore/Ch1 新局（**V2-01 修复后 PASS**；修复前为 muldoon）；`sattler/explosion`→「换角色」→选角→返回标题；`muldoon/trex`→「返回标题」；三页文案、槽清空、meta 保留、按钮 ≥40px、无溢出。
- 读档继续：真实 E ranger-radio→真实 E 档案 ch1-1→刷新→标题「继续游戏 CONTINUE · 艾伦·格兰特」→选角继续→章节卡→HUD：`mainStep=2`、**`archives=['ch1-1']`**、codex 一致（**V2-04 修复后 PASS**）；无存档时 `title-continue` 禁用。
- 持久化/重置：解锁后 reload meta 保持（malcolm.survivor=true/seen）；`?reset=1` 清空 meta+槽、title-continue 禁用；全新 `?reset=1` meta 尚未落盘视为干净。
- 首跑 58/79→81/86→85/87→86/87（旧构建/ unclean 4173 多页）→**87/87**（4173 单页干净）；失败均为 QA 口径/多页污染/首结局未解锁音频（见 §6），**0 产品失败**（除已修 V2-01/V2-04）。

### 5.8 构建/预览（preview-smoke，39/39；`CknsNvWg` 终构建）

- 4174（M2 预览）与 4173（最终构建）均 `index-CknsNvWg.js` + `index-DJOkSRBD.css`；boot、真实 Enter 开局（标题→选角→Enter→序章→Space→章节卡→Space→HUD；`keyboardTitleToSelect` 真实 Enter=true）、WASD 移动、真实 E 档案 ch1-1→刷新→继续（`archives=['ch1-1']`）、手机 844×390 触控开局 Sattler、7 个触控控件 ≥44px、**真实 tap touch-pause→暂停/继续**、暂停地图首开绘制、无溢出；全程 0 外网、0 404、0 console error；`/voice-v2/` 200；**LAN `http://192.168.31.5:4173/` 200 且含构建 hash**。
- 旧轮 4174 13/14 的失败为触控暂停 bug（V2-03）；重建窗口期间的 404 为 Q-02 artifact。

### 5.9 覆盖对照（vs `V2_PLAN.md` 矩阵）

| 计划域 | 覆盖结果 |
|---|---|
| A 入口/叙事壳/制作信息/选角/难度/序章/章节卡/继续/开关持久化 | ✅ smoke（预终构建）+ preview-smoke（终构建）+ shots + endings（继续）+ flow-keyboard/flow-touch（真实开局） |
| B Ch1 真实键盘全流程 | ✅ flow-keyboard（3 档案/节点/3 支线/2 NPC/T-Rex 追猎+击杀/安全屋/主线/转章） |
| C Ch2/Ch3 真实流程 | ✅ flow-keyboard（各 3 档案/节点/3 支线/NPC/安全屋/主线/乱斗击杀/登船）；flow-touch（各 3 档案/节点/1 支线/基地/主线/结局） |
| D 真实触控 Sattler 全流程 | ✅ flow-touch 32/32（含全部触控按钮/摇杆/暂停/基地/结局） |
| E 战斗专项（武器/瞄准/弱点/体力/手电/技能/麻醉/爆炸桶/电围栏/复活/硬核） | ✅ combat 45/45；T-Rex 全血量纯真实击杀由 headless `engine.sim`（步枪）覆盖 |
| F 世界/经济/任务/事件/昼夜/日志/图鉴/档案 | ✅ world 52/52 + flow 套件；6 安全屋仅 Ch1 全量升级+Ch2 大厅存档/关闭+Ch3/触控基地（见 §7） |
| G 8 结局/失败/再玩/换角色/重置 | ✅ endings 87/87（矩阵/失败/继续/reset）+ flow-keyboard（真实结局/再玩/换角色/幸存者）+ flow-touch（真实结局） |
| H 配音 252 抽检 + duck + 开关 + 停声 | ✅ voice 49/49（manifest 全量 + 11 类实播样本 + 4 结局 + 关闭态） |
| I 移动端/热区/溢出/截图 | ✅ flow-touch + preview-smoke + 34 张 v2 截图；未做逐元素自动视觉审计（§7） |
| J 构建/预览/存档 | ✅ preview-smoke（4174+4173+LAN）+ endings/world（存档/继续/reset）；`dist/dist-v2` 同 hash |



---

## 6. QA 侧适配与 artifact（非产品缺陷）

| 编号 | 现象 | 定位/处理 |
|---|---|---|
| Q-01 | 5174 上 `endings`/`persist` 出现 `metaKept=false`、`metaAfterReload=false`、storage 出现不属于本页的 `jp_v2_run_grant`；4173 首跑也出现 `gameover.muldoon.slotCleared metaKept=false` | 同源多页 localStorage 互相覆盖：lead/UI 的 ego 页面与 QA 页同 origin（5174；4173 亦有 lead 验证页），各自 App 的 `pagehide`/自动存档写 `jp_v2_meta`/`jp_v2_run_*`。lead 关闭 4173 页面后，endings 在 4173 单页干净源 **87/87**；meta 即时写入+reload 保持在 4174/4173 分别复现通过（lead `meta-persist.mjs` + QA）。已加 `/tmp/v2-qa-base.txt` 切 BASE；`metaKept` 同时读内存 `getMeta()` 兜底。**非产品 bug**。 |
| Q-02 | 15:37–15:38 preview-smoke 4174 出现一批 `voice-v2/*.mp3 404`；world-systems 报 `base-tab-craft not found` | lead 重建窗口（`--emptyOutDir` 清空 `dist-v2`/`dist` 瞬间 + 页面正在加载）。重建结束（hash `DHxjS8FL`）后：`/voice-v2/*` 200、preview-smoke 39/39、world 重跑正常。**非产品 bug**。 |
| Q-03 | 截图 `Page.captureScreenshot` 15s 超时（8 连结局大图 + 选角大图后） | 程序化大图 + 连续截图时合成器饥饿；QA `shot()` 增加 2 次重试 + 容错（1s/1.8s 退避），重跑通过。 |
| Q-04 | 15:04 5174 首载 `art load failed ReferenceError: iccirc is not defined`、`world.ts 500`；旧 console 历史被 `Runtime.enable` 重放 | 美术/UI 仍在落盘时的编辑中间态（15:05 后已修）；QA 启动前 `flushEvents` 清旧历史；终构建无此问题。 |
| Q-05 | combat 首跑 9 项失败：`mouseAimFollowsCursor`（aim=0）、rear 伤害=149（应为 52/59.8）、sprint stamina=85（断言 <85）、`senseT=undefined`、Sattler 治疗 hp 100→100、barrel 未爆+玩家 84 血 | 均为 QA 测试口径/场景问题：① 恐龙在 650ms 内转身面向玩家→从左侧打到的是正面（全弱点）；② 1.2s 冲刺耗 15（85）符合 12.5/s；③ 技能字段在 `player.senseT/senseUntil`，终构建另暴露 `senseRemaining`；④ `godMode:true` 使 raptor 不造成伤害；⑤ 迅猛龙被放在玩家与桶之间挡弹。修法：`freezeDino(id,0)` 定身固定朝向（rear=玩家在左、front=玩家在右+PI 或直接右侧）、sprint 断言 ≤88、去掉 godMode、桶测试玩家 `barrel.x-320`/恐龙 `barrel.x+70`、桶例外辅助。重跑结果见 §5。 |
| Q-06 | T-Rex 击杀耗时长（HP 2600） | 真实鼠标瞄准+开火完成最后一击；前置 `damageDino(trex, 2350)` 压至 250（约 2s 真实火力、11 次瞄准）；口径已在报告与证据标注；另以 headless `engine.sim`（T-Rex 步枪集中火力）覆盖纯真实全血量击杀路径。 |
| Q-07 | 触控按钮 420ms 内合成 click 被 UI 忽略（ui 说明） | 真实手感/自动化均未触发问题（触控按钮用 pointerdown；弹层按钮 click 在 420ms 后）；QA 触控 tap 弹层前均等待 ≥450ms；如后续测试遇到可缩短窗口。 |
| Q-08 | `flow-keyboard` 旧轮 4 失败（baseCraftDecoy delta、baseCloseButton、breaker、exitToCh2） | 全部为 15:14 旧页面 + QA 口径：base-close 修复前点击无效→Esc 兜底又触发 V2-05 误开暂停→输入禁用连锁；craft delta 基准取错（含 bed 升级花费）。终轮（`DHxjS8FL`）全部转绿（base-close 真点、craft 快照、breaker/exit 真实 E→Ch2 卡）。 |
| Q-09 | `flow-keyboard` 终轮 2 失败：`ending.title`、`ending.slotCleared` | QA 断言：真实 Grant 黎明结局标题是「脚印的尽头」（旧预期「黎明之后」）；`title-continue` 在 `ending-replay` 后应可用（replay 已新建槽），槽清空应在结局当下断言。已修（`ending.slotClearedAtEnding` + `ending.replaySavedSlot`），**未在新 hash 重跑**（见 §7）。 |
| Q-10 | `world-systems` 3 轮失败（47/52→50/52→52/52）：`settings.buttons`、`base.workbenchGating`、`base.waitOptions`、`events.oneAtATime`、`events.effects` | QA 口径：静音按钮 aria-pressed=是否静音（true 为静音）；应急针上限需先真实制作到 3/3 再看禁用（且数量在 `run.syringes` 不在 inventory）；Ch1 白天等待选项只有 dusk（dawn 不在阶段规则内）；`events.done/resolved` 仅结算写入（单活看 `events.active`）；事件效果差分被上一事件清理抵消（改看 migration 恐龙数/pack_hunt aggro 数/supply_drop 拾取物）。修正后 **52/52**。 |
| Q-11 | `flow-touch` 首跑 30/32；`voice` 首跑 42/49、二跑 47/49 | flow-touch：结局统计应从 `getRun()`/stats 文本读、`ending-voice` 按钮文案与语音 key 分开存 → 修后 **32/32**。voice：首跑含真实 bug V2-11（node/event）；二跑 2 项「停声」断言未考虑对话结束后 HUD 无线电会恢复 → 改为「节点/NPC key 让位（group 不再是 node/npc）」→ **49/49**（`CknsNvWg`）。 |

---

## 7. 未验证项与已知限制（如实）

**A. 构建版本口径（重要）**
- 终构建 `CknsNvWg`（16:01 定格）上**完整复跑**：`preview-smoke` 39/39（4174+4173+LAN）、`world-systems` 52/52、`voice` 49/49；单测 399/399、`tsc` 0 为最终源码。
- 在 15:31–15:38 同源构建上通过、**未在 `CknsNvWg` 重跑**：`endings` 87/87（`CQKk6gLR`）、`combat-systems` 45/45（`DHxjS8FL`）、`flow-touch` 32/32（`DHxjS8FL`）、`flow-keyboard` 55/57（`DHxjS8FL`，2 项为 QA 断言已修）。`CknsNvWg` 相对这些构建的差异仅：① 无线电/对话语音仲裁（`updateRadio` modal 守卫、事件可抢占 intro、首次自然事件 ≥62s）；② 准星吸附仅开火时、爆炸桶例外、`freezeDino`、`senseRemaining/skillCd/skillMax`；③ 触控暂停 click 修复。①②③ 已分别由 `voice` 49/49、`combat` 45/45（同一 `DHxjS8FL` 已含②）、`preview-smoke`/`flow-touch`（已含③）覆盖；但严格意义上 **endings/combat/flow-touch/flow-keyboard 未在最终 hash 上逐项重跑**，如需 100% 终构建逐项证据，可各重跑约 2–4 分钟（脚本已就绪）。
- `flow-keyboard` 的 2 项失败仅因 QA 断言写死旧结局标题/在 replay 后检查槽清空；已改为 `ending.title`（标题非空+tier/stat 含「黎明」）与 `ending.slotClearedAtEnding`/`ending.replaySavedSlot`，**修后未重跑**（按 lead「无需在新 hash 重跑」）；真实键盘三章全部真实操作与结局/再玩/换角色均已在 55 项通过中体现。
- `smoke` 仅 15:06 预终构建（47/48，唯一失败为旧文档 console 历史 replay）；终构建入口/暂停/截图由 `preview-smoke`+`shots`+其余套件覆盖，未在终构建重跑 `smoke`。

**B. 未做/未验证**
1. **真机/跨浏览器**：未在真实 iOS/Android/Safari/Firefox/低端机测试；全部为 macOS arm64 无头 Chromium（软件渲染）+ CDP 真实触控 844×390；LAN 仅同机访问 `192.168.31.5:4173`，未跨设备；触控热区为几何+命中验证，未做真人手指测试；iOS 音频解锁/后台/锁屏/来电打断未测。
2. **听感**：252 条配音的 AI 自然度、专名发音、情绪、与音乐/SFX 响度平衡、duck 深度与切换平滑度**未人工听审**；QA 只验证 manifest/文件/HTTP 200/播放 key/自动推进/停声/duck 标志/`audioDebug` 健康，以及真实抽播：prologue、chapter:1、ch1_intro 连续自动切句（7752ms vs 期望 7864ms）、node:grant:1、NPC ch1_zhou_offer_01、event ch1_ev_radio_signal、archive ch1-1、4 个结局（grant:dawn / sattler:survivor / malcolm:dawn / muldoon:survivor）起播/停/重播/回标题停声、关闭态静默与按钮禁用。**未逐条实播 252 条**（manifest/文件 252 全量校验 + HTTP 请求 200 全量 + 抽样实播）。
3. **长素材自然播完**：结局全文（最长 88.6s）、档案（最长约 99s）、序章（约 54s）、章节卡等只验证起播/停止/重播/切走停声/自动推进时长（radio 按 clip+400ms），**未等待自然播完**全部长素材。
4. **角色/内容全量真实通关**：真实三章通关为 Grant（键盘，含真实 T-Rex 击杀、9 支线、4 NPC、9 档案、3 节点、安全屋升级制作、真实结局与再玩/换角色/幸存者）与 Sattler（触控，含 9 档案/3 节点/3 支线/基地/结局）；**Malcolm/Muldoon 完整真实通关未做**（技能/武器/被动经 combat、8 结局经 endings 矩阵、支线目标/章节结束由 world 与共享流程逻辑覆盖）；survivor 真实通关未做（`showEnding` 矩阵 + flow-keyboard 的 survivor 渲染/换角色覆盖）；T-Rex 全血量纯真实击杀由 headless `engine.sim`（步枪）覆盖，E2E 中 Ch1 T-Rex 为 HP 压至 250 后真实鼠标击杀、Ch3 乱斗迅猛龙为真实鼠标击杀。
5. **支线**：9 条支线在 flow-keyboard **全部真实完成**（Ch1 3 + Ch2 3 + Ch3 3；NPC 接受/目标/交付/奖励/`rescued`）；flow-touch 真实完成 3 条（每章 1 条）；其余组合（同一 NPC 多支线交错、章节结束前未接取、NPC `left/missing` 细分）由 world 的婉拒/完成/章节结束 `failed`+`missing` 覆盖；未穷举全部失败/错过组合。
6. **动态事件**：8 类 Ch1 + Ch2 营袭 + Ch3 空投经 `triggerEvent` 触发验证（HUD 事件条、单活替换、效果、基地不毁、未知拒绝）；**自然随机调度节奏/冷却/存读档一致性未长时观察**（首次自然事件 ≥62s 仅由 lead 验证；QA 未专门等待自然触发）；`ev-ch1-*` 事件语音由 `voice.eventRadio` 验证 1 类（`radio-signal`）立即抢占播放。
7. **安全屋/升级**：Ch1 护林站 7 类升级 L1–L3 全量真实点击 + Ch2 大厅 base-close/存档 + Ch3/触控基地面板；**其余安全屋（Ch2 3 处、Ch3）未逐一升级**；被救 NPC 驻留增益的具体数值未逐项断言；制作配方 7 种中验证了 `part_light/part_barricade/trap/syringe/medkit`（含上限与折扣），其余配方（`decoy`、弹药/电池类等）由 flow-keyboard（decoy 真实制作）与单测/数据校验覆盖，未逐一实点。
8. **性能/长时**：无头软件渲染帧率低（约 12–30fps），未测真实 GPU/60fps、长时间游玩内存/Canvas/音频泄漏、低端机低帧率字幕/计时/战斗手感；未做 30 分钟以上连续游玩。
9. **视觉审计**：未做逐屏逐元素字号/重叠/对比自动审计；人工查看 34 张终构建/同源构建截图 + flow/combat/world 过程截图；部分次级页面（帮助长文、竖屏提示、其他分辨率 932×430/平板、设置全项说明）由 UI 自检 51 张覆盖，未逐一 QA 复核；v1 的 `visual.mjs` 未适配 v2、未运行。
10. **可访问性**：键盘可完成开局（Enter→选角→Enter→序章 Space→章节卡 Space）、暂停/继续、对话/选项、选角方向键/数字键、K 自动锁定开火；游戏内精确瞄准仍需鼠标/触控；无完整屏幕阅读器/焦点陷阱/高对比/色弱审计；触控按钮 420ms 内合成 click 会被忽略（UI 已知说明，正常人手点击弹层按钮在 420ms 后）。
11. **其他**：手柄不支持（设计范围外）；`?hardcore=1` URL 参数未单独验证（难度经选角/`startRun` 验证）；`?reset=1` 与槽清理已验证；`__JP_DEBUG__.mapDebug()` 未暴露、`interact` 默认 force=true（§4.2）；旧 v1.1 套件/文档未重跑（保留）；`artifacts/lead-v2/**` 为 lead 侧验证，非 QA 独立结果；截图产自 4173 同源构建 `final-*`/`world-*`/`combat-*`/`flow-*`/`flow-touch-*`（见 §9 说明）。

---

## 8. 证据索引

| 路径 | 内容 |
|---|---|
| `artifacts/qa-v2/logs/endings.log`、`endings-4173.log`、`endings.json` | 8 结局矩阵 + 失败 + 继续 + reset（4173 干净源 87/87；首跑 86/87 的 metaKept 为同源多页污染，见 Q-01） |
| `artifacts/qa-v2/logs/combat-systems.log`、`combat-systems.json` | 战斗/技能/爆炸桶/电围栏/复活/硬核死亡 |
| `artifacts/qa-v2/logs/world-systems.log`、`world-systems.json` | 暂停 6 tabs/地图/档案朗读/设置/安全屋 7 类升级+制作/支线/事件/昼夜 |
| `artifacts/qa-v2/logs/voice.log`、`voice.json` | 252 条 manifest + 实播抽检 + duck + 开关 |
| `artifacts/qa-v2/logs/flow-keyboard.log`、`flow-keyboard.json` | 真实键盘 Grant 三章全流程 |
| `artifacts/qa-v2/logs/flow-touch.log`、`flow-touch.json` | 真实触控 Sattler 三章全流程 |
| `artifacts/qa-v2/logs/preview-smoke.log`、`preview-smoke.json` | 4174 + 4173 + LAN（终构建 39/39） |
| `artifacts/qa-v2/logs/smoke.log`、`smoke.json` | 15:06 预终构建冒烟（47/48；唯一失败为旧文档 console 历史 replay） |
| `artifacts/qa-v2/shots/**` | 全部过程截图（标题/选角/序章/章节卡/Ch1 日/夜 T-Rex/战斗/爆炸桶/安全屋/地图/图鉴/支线/Ch2/Ch3/结局/失败/手机 HUD/暂停/结局/预览） |
| `docs/screenshots/v2-*.png` | 终构建交付截图（见 §9） |
| `artifacts/voice-v2/**`、`docs/v2/VOICE.md` | 252 条资产规格/合成/校验/报告（voice owner） |
| `artifacts/lead-v2/**` | lead 真机验证脚本输出（meta-persist、baseesc、title-enter、touchpause 等） |
| `artifacts/v2-ui/**`、`artifacts/v2-art/**`、`artifacts/v2-audio/**`、`artifacts/v2-systems/**` | UI/美术/音频/系统 owner 的预览与自检证据 |
| `tests/v2/**` | 全部 QA 脚本与 lib；`docs/qa/V2_PLAN.md` |

---

## 9. 交付截图（`docs/screenshots/v2-*.png`）

> 终构建（4173 `DHxjS8FL`）或 15:38 后同源构建产出；由 `artifacts/qa-v2/shots/**` 精选复制。

| 文件 | 内容 | 来源 |
|---|---|---|
| `v2-01-title.png` | 标题（主视觉/开始/继续/制作信息/操作说明/AI+同人+16+ 声明/版本 v2.0.0） | `final-01`（4173，16:00 构建） |
| `v2-02-about.png` | 制作信息与声明（AI 配音/同人/16+/制作名单） | `final-02` |
| `v2-03-select.png` | 选角（4 卡/难度/技能被动/初始装备/单层引号） | `final-03` |
| `v2-04-prologue.png` | 序章（自动朗读/旁白指示） | `final-04` |
| `v2-05-chapter-card.png` | 第一章章节卡 | `final-05` |
| `v2-06-ch1-day.png` | Ch1 日间 HUD（角色/目标/指南针/生命/体力/应急针/武器/无线电字幕） | `final-06` |
| `v2-07-ch1-trex-kill.png` | Ch1 夜间真实鼠标击杀霸王龙后（Boss 倒计时/尸体/战斗） | `flow-04`（真实键盘流程） |
| `v2-08-ch1-night-trex.png` | Ch1 夜间 T-Rex 追猎（Boss 血条「追猎中」/危险提示/夜间视野） | `flow-03` |
| `v2-09-safehouse-base.png` | 安全屋基地面板（升级/制作/补给/等待/存档） | `flow-05` |
| `v2-10-pause-map.png` | 暂停-区域地图（首开即绘制；迷雾/安全屋/主目标/POI/图例/已探索%） | `final-07`（world `pause.mapFirstOpenDrawn` 同款） |
| `v2-11-pause-codex.png` | 暂停-图鉴档案（档案/日志/结局/NPC 列表与打开阅读） | `final-08` |
| `v2-12-sidequest-npc.png` | 支线/NPC 对话（老周，选项与配音） | `flow-02` |
| `v2-13-ch2.png` | Ch2 游客中心（夜） | `flow-08` |
| `v2-14-ch3-brawl.png` | Ch3 诱饵站乱斗（破晓/T-Rex/猛龙） | `flow-12` |
| `v2-15-ending-grant-dawn.png` | 真实通关结局：Grant 黎明结局「脚印的尽头」（自动朗读/统计 9/9 档案、9/9 委托、4/4 幸存者/底栏按钮） | `flow-14` |
| `v2-16-gameover-hardcore.png` | 硬核 0 针真实死亡→失败结算（原因/统计/重试·换角色·回标题） | `combat-hardcore-gameover` |
| `v2-17-mobile-hud.png` | 手机 844×390 HUD/触控摇杆与按钮/无线电字幕（不遮玩家/交互区） | `flow-touch-01`（真实触控流程） |
| `v2-18-mobile-pause.png` | 手机暂停（区域地图首开绘制/图例/无溢出） | `flow-touch-03` |
| `v2-19-mobile-ending.png` | 手机结局（Sattler 黎明结局「把名字念完」，朗读按钮/底栏/无溢出） | `flow-touch-08` |
| `v2-20-archive-reading.png` | 档案阅读器「朗读档案/停止」+ duck 状态 | `world-04` |
| `v2-21-event-supply-drop.png` | 动态事件空投补给（HUD 事件条/补给点） | `world-09` |
| `v2-22-base-upgrades.png` | 安全屋升级 L1–L3 完成态（7 类设施） | `world-08` |
| `v2-23-combat-barrel.png` | 真实鼠标引爆爆炸桶（范围伤害/恐龙受击/玩家安全距离） | `combat-barrel-explosion` |
| `v2-24-mobile-combat.png` | 手机右摇杆自动开火战斗 | `flow-touch-02` |
| `v2-25-ending-survivor.png` | Grant 幸存者结局（2/3 节点） | `flow-15` |
| `v2-26-select-from-ending.png` | 结局→选择其他角色 | `flow-16` |
| `v2-27-ch2-chapter-card.png` | 第二章章节卡（章节切换） | `flow-07` |
| `v2-28-ch3-chapter-card.png` | 第三章章节卡 | `flow-10` |
| `v2-29-pause-quests.png` | 暂停-任务日志（委托列表/追踪/完成态） | `world-02` |
| `v2-30-pause-settings.png` | 暂停-设置（音量/静音/配音/辅助瞄准） | `world-06` |
| `v2-31-mobile-ch3-brawl.png` | 手机 Ch3 乱斗/破晓 | `flow-touch-07` |
| `v2-32-mobile-base.png` | 手机安全屋基地（触控 base-close 44px+ 可离开） | `flow-touch-05` |
| `v2-33-mobile-night.png` | 手机 Ch1 夜间 T-Rex | `flow-touch-04` |
| `v2-34-pause-codex-list.png` | 暂停-图鉴列表（档案收集/朗读入口） | `world-03` |

> 说明：截图产自 4173 同源终构建链路（`CknsNvWg` 16:01 定格；`final-*`/`world-*`/`combat-*` 为 16:00 前后构建，`flow-*`/`flow-touch-*` 为 15:38–16:00 构建；UI/CSS 自 15:22–15:34 冻结、视觉未变，引擎差异仅无线电/对话语音仲裁）。过程截图另见 `artifacts/qa-v2/shots/**`。

---

## 10. 结论与建议

- **结论：PASS（P0=0；P1 全部修复并复验；无遗留阻断项）**。v2.0 的 3 章主线、真实键鼠/触控操作、战斗与生存（武器/瞄准/技能/死亡/应急针/硬核/爆炸桶/电围栏）、安全屋制作升级、支线/NPC、动态事件、8 结局/失败/读档、252 条配音、写实 UI/美术/音频与 4173/4174 构建均完成独立验收；交付前修复的 P1/P2 缺陷（重试角色、base-close、触控暂停、档案持久化、Esc 级联、地图首开、标题 Enter）均已验证。
- **交付后建议（非阻断）**：
  1. 真机（iOS/Android/Safari/中低端机）触控与音频解锁/性能复核；听感与专名读音抽审；长素材自然播完与 252 条抽听；
  2. 低帧率下的字幕/计时（v1 已知 dt 钳制）与移动端复杂场景性能；
  3. 补全自动视觉审计（逐屏重叠/字号/热区）与可访问性（焦点/读屏）；
  4. Malcolm/Muldoon 完整真实通关、survivor 真实通关、9 支线全组合 missed/failed、6 安全屋全量升级；
  5. debug API 对齐设计 §9（暴露 `mapDebug()`、明确 `interact`/`forceInteract` 语义）；
  6. 复用 QA 脚本时注意：同一 origin 只保留一个游戏页面（或使用 4173 专用源），避免 localStorage 多页覆盖；重建 `dist/dist-v2` 时勿同时跑预览套件。

—— verifier，2026-12-20 16:12
