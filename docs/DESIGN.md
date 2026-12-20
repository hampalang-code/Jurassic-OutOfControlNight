# 《侏罗纪公园：失控之夜》v2.0 — 实现设计（Implementation Design）

> 设计契约（锁定决策 Q1–Q29）见 [`docs/V2_DESIGN.md`](V2_DESIGN.md)。
> 本文记录 **v2.0 写实生存重构** 的落地架构、模块边界、数据流、验证方式与已知限制。
> v1.1 经典版设计保留在 [`docs/DESIGN-v1.1.md`](DESIGN-v1.1.md) 与 git tag `v1.1-classic`。

## 1. 总体结构

```
index.html ──► src/v2/main.ts           App：屏幕流转 / 存档 meta / 配音路由 / QA debug 桥
                 │
                 ├─ src/v2/art/**       程序化 Canvas 美术（生物 / 世界 / 屏幕 / 结局卡）
                 ├─ src/v2/ui/**        DOM UI（标题/选角/序章/章节卡/HUD/对话/暂停/安全屋/档案/结局/失败）
                 ├─ src/v2/content/**   叙事内容（SCRIPT/RADIO/档案/日志/节点/结局/NPC/支线/事件/教程）
                 ├─ src/v2/world/**     三张半开放地图（地图数据 + 校验 + 测试 + MAPS.md）
                 ├─ src/v2/game/**      类型/data/章节/存档/economy/progression/渲染器/引擎
                 ├─ src/v2/core/**      InputManager + 数学/随机工具
                 ├─ src/audio/**        原创 WebAudio 音乐（12 mood）+ 56 SFX + 252 条配音清单
                 └─ public/voice-v2/**  Edge TTS 构建期生成的 252 条 MP3（19.65MB）
```

v1.1 源码（`src/{art,ui,game,content,audio}`、`tests/e2e/**`、`public/voice/**`、`scripts/voice/**`）完整保留；`v1.1-classic` tag 可随时对比/回退。`index.html` 只加载 v2 入口。

## 2. 关键模块

### 2.1 `src/v2/game/engine.ts`（约 4.7k 行）
单一 `GameEngine` 持有 run 状态与全部实时逻辑，由 `App` 以 `EngineHost` 注入依赖：

- **契约**：`EngineHost = { content, maps, audio, ui, input, getMeta, getSettings, saveRun, unlockCodex, portraitUrl, openArchive, onChapterComplete, onEnding, onRunFailed }`。
- **主循环**：`requestAnimationFrame` → `update(dt)`（输入/瞄准/移动/碰撞/闪避/体力/手电/换弹/开火/技能/道具/投射物/恐龙 AI/交互/事件/环境/无线电/结局检查）→ `render(dt)`（构建 `RenderScene` 交渲染器）。
- **玩家**：HP 100、体力、冲刺、闪避（无敌帧/体力）、潜行（藏身区 + 蹲伏/隐蔽判定）、手电电量、医疗包/电池/诱饵/陷阱/应急针、受击/死亡/复活、硬核单命。
- **战斗**：6 武器 + 2 工具；弹匣/备弹/换弹/切枪；投射物（手枪/霰弹多弹丸/步枪/麻醉镖/信号弹）；近战（地质锤/电击器）；弱点（头部/正面胸腹）；6 种恐龙独立 HP、感官、AI 状态机（idle/patrol/alert/chase/attack/stunned/sedated/flee/dead）；T-Rex 2600 HP、怒态、咆哮、破掩体、踩踏震屏、Boss 血条、掉落；环境击杀（电围栏 175/130、爆炸桶 165/130、陷阱/信号枪诱饵/麻醉）。
- **生存/成长**：安全屋升级 7 类、制作 7 配方、补给/休息/等待/存档、NPC 救援增益、动态事件 24 个（暴风/断电/围栏故障/迁徙/猎群/求救/空投/无线电信号/营地袭击）、支线 9 条、档案/日志/节点。
- **流程**：主线步骤（Ch1 4 步 / Ch2 4 步 / Ch3 5 步）；章节末结算（`Progression.resolveChapterEnd`）→ 无线电尾声 → `onChapterComplete` / `onEnding`；死亡 → `onRunFailed`。
- **渲染**：`buildScene` 输出 `RenderScene`（地图、环境、玩家、角色、恐龙、拾取物、标记、动态灯、贴花、特效、隐藏道具）；`RenderEnv` 含 phase/darkness/rain/storm/interior/visibility/flashlight/zoom/powerOut/`camX,camY`（T-Rex Boss 镜头构图）。
- **调试桥**：`getDebugState()` 与 `debug*` 方法（teleport/interact/damageDino/spawnDino/setPhase/completeMain/openBase/acceptQuest/completeQuest/triggerEvent/killPlayer…）；`main.ts` 对 QA 暴露 `window.__JP_DEBUG__`。
- **2.5D 命中/瞄准**：恐龙按绘制体尺寸定义命中半径（T-Rex 148、腕龙 120、三角龙 88、迅猛/双脊 46–48）；头部/正面胸腹为弱点；鼠标悬停在恐龙绘制体上时瞄准辅助把射线吸附到其地面位置；纯键盘 `K` 自动瞄准最近威胁；触屏右摇杆同辅助；可在设置关闭 `aimAssist`。

### 2.2 `src/v2/game/renderer.ts`（Three.js 2.5D）
- 正交相机，世界 y 向下 → Three y = -world y；地面 1 张全图 Canvas（0.5px/世界单位），道具/角色按 y 排序（`renderOrder`），支持前景层、阴影、发光、贴花、特效池、动态灯。
- 夜/暗：全屏 Shader 叠加层（`darkness`、`visibility`、玩家手电锥、最多 14 盏近邻灯、安全屋灯）；`powerOut` 时静态地图灯熄灭，仅升级安全屋灯保留；静态灯 bloom 按黑暗度门控（白天不洗白角色/道具）。
- 天气/受击/危险/闪屏：CSS `v2-stage / v2-weather / v2-vignette / v2-flash` 程序化雨、风暴、暗角；闪光弹屏幕闪白；Boss 相机拉远并朝霸王龙构图（`camX/camY` + 平滑 zoom）。
- 交互坐标：`screenToWorld`（鼠标瞄准）、`worldToScreen`（标记/QA/命中辅助）、`getViewMetrics`（绘制体命中盒）。

### 2.3 `src/v2/game/economy.ts` / `progression.ts`（纯函数系统）
- **economy（~74KB）**：`createRun`、武器/弹匣/换弹/切枪/grantWeapon、弹药/物品/材料/资源、`applyPickup`、制作（工作台/蓝图/折扣/上限/应急针/Malcolm 被动）、升级（成本/部件/折扣/校验/应用/派生）、任务奖励、补给、`endingTier`、`restEffect/applyRest`、全部基地效果 getter、`syncDerived`。
- **progression（~43KB）**：侧任务 offer/accept/decline/recordEvent/完成奖励/章节末失败/错过/NPC 营救、动态事件安全调度（pick/start/finish/expire/campAttack）、阶段/等待（`waitOptionsFor`、`canWaitTo`）、`dinoSlowAt` 等。
- 191 个单测（economy 120 + progression 71）；API 说明：`artifacts/v2-systems/API.md`。

### 2.4 `src/v2/world/**`
- 三张地图：Ch1 5000×2800（雨林/围栏/护林站/维护站/观察哨）、Ch2 4800×2700（游客中心室内外）、Ch3 5000×2800（诱饵站/乱斗场/码头/岸线）。
- 数据：props 共 1157、obstacles 390、interactables 78、caches 120、safehouses 6、NPC 4、spawns 33、nests 6、anchors 177、hideZones 66、lights 62。
- 校验：`validateMap` + 104 个 `maps.test.ts`（必选 ID、BFS 可达、重叠/间距、武器/弹药/材料、T-Rex 路线、barrel 安全距、确定性）；布局说明 `docs/v2/MAPS.md`。

### 2.5 `src/v2/content/**` + `public/voice-v2/**`
- 219 条 SCRIPT（radio 107 / npc 88 / event 24）+ 33 条长文本（序章 1、章节卡 3、档案 9、节点 12、结局 8）= **252 条配音**；6 日志、24 事件、9 支线、4 NPC、8 结局 + 32 段 epilogue、12 声部。
- 叙事正典/埋点见 `src/v2/content/NARRATIVE_V2.md`；配音工程见 `scripts/voice-v2/**`、`docs/v2/VOICE.md`。
- 配音：Edge TTS 7.4.2（构建期），显式 key；运行时按 manifest 预载/播放、duck 音乐；`VOICE_PRELOAD` 分 prologue/ch1/ch2/ch3/endings/archives/shared；无外链。

### 2.6 `src/v2/art/**`
- `creatures.ts`：6 恐龙（各 22 帧）+ 4 英雄（13 动作帧 + 6 武器 aim + 肖像）+ 4 NPC（10 帧 + 肖像）= 252 帧；全部右向、脚底锚点 (0.5, 0.9)。
- `world.ts`：84 个道具 + 3 张 0.5px/单位全图地面（按 `MAPS` 动态对齐 forest/fence/vc-wall，硬编码路径/房间材质与最终地图对齐）。
- `screens.ts`：8 张 1600×900 主视觉（title/select/prologue/chapters×3/map/emblem）+ 48 个 128×128 图标。
- `endings.ts`：8 张 1600×900 结局卡（4 角色 × dawn/survivor）。
- `index.ts`：`loadArtBundle()` → 数据 URL（72 张）给 UI；渲染器直接用 Canvas 作为 `CanvasTexture`。

### 2.7 `src/v2/ui/**`
- 完全独立于 v1 的写实暗调 DOM/CSS UI；`createV2UI(root, hooks): V2UI` 实现 `src/v2/ui/contract.ts`。
- 屏幕：Title、Select、Prologue、Chapter Card、HUD（HP/体力/应急针/物品/手电/技能/武器/目标/指南针/无线电/交互/危险/Boss/事件/toasts/受击）、Touch 控件（左摇杆/右摇杆自动开火/9 键/暂停）、Dialogue（打字机、autoAdvanceAtMs、选择、立绘、跳过）、Pause（地图迷雾+标记、任务日志、图鉴/档案、背包、设置、操作说明）、Base（升级/制作/休息/等待/存档/补给）、Archive（朗读）、Ending（自动朗读/统计/附记/三按钮）、GameOver。
- `startGame()`/`stopGame()` 由引擎/主程序控制；`getModal()` 驱动引擎/主程序暂停与输入；`setHud` 高频增量更新。

### 2.8 `src/v2/main.ts`（App）
- 启动：`?reset=1` 清存档 → 加载 meta → `loadArtBundle`（加载画面）→ `createV2UI` → 标题；音频手势解锁；`?touch=1` 触控。
- 流程：Title → Select（新局/继续、4 角色、生存/硬核）→ 序章 → 章节卡 → 游戏；章节完成 → 下一章卡（重置章节 flags/探索/事件、保留角色成长与收集）→ Ch3 登船 → 结局；死亡 → 失败结算；结局/失败 → 再玩/换角色/标题。
- 存档：`jp_v2_run_<char>`（4 槽）+ `jp_v2_meta`；节点：章节开始、安全屋（进入/操作）、章节完成；死亡不回滚；硬核失败清槽；meta（结局/图鉴/设置）保留。
- 配音路由：序章/章节卡/结局自动播放；档案/结局手动朗读；`setVoicePlaying` 同步按钮；toggle 持久化。
- QA bridge：`window.__JP_DEBUG__`（见 `main.ts` installDebug）：`getState/startRun/teleport/interact/damageDino/spawnDino/setPhase/completeMain/openSafehouse/baseAction/grant*/acceptQuest/completeQuest/triggerEvent/killPlayer/showEnding/showGameOver/gotoTitle/gotoSelect/pause/resume/setVoiceEnabled/audioDebug` 等。

### 2.9 `src/audio/**`
- 12 moods + silence（旧 7 + 新 day/night/safehouse/boss/dawn + title/select/jungle/chase/interior/climax/ending）与 56 SFX（旧 31 + 新 25）；全部 WebAudio 实时合成，无采样；`moodForContext` 映射见 `src/v2/audio/index.ts`。
- 引擎按阶段/追猎/Boss/安全屋/结局切换音乐，按雨势切雨声，受击/低血心跳/危险音效；语音到时 duck 音乐。

## 3. 数据流（一局）

```
Select → Eco.createRun(character, difficulty)
  → App 保存 run（章节开始）
  → GameEngine.start() → buildWorld(caches/NPC/safehouse/dinos) → radio intro → rAF loop
  → 玩家行动 → economy/progression 纯函数修改 run → 引擎事件 → HUD / 渲染 / 音效
  → 安全屋：Eco.applyRest / applyResupply / craft / applyUpgrade → host.saveRun('safehouse')
  → 章节末：Prog.resolveChapterEnd → 无线电尾声 → host.onChapterComplete
       → App 重置到下一章 → saveRun('chapter') → 章节卡 → 新引擎
  → Ch3 登船：host.onEnding → Eco.endingTier(run) → EndingModel → meta.endings + 清槽
  → 0 应急针/硬核死亡：handleDeath → host.onRunFailed → clearRun → GameOverModel
```

## 4. 验证策略

- **单元/模拟**（`pnpm test`，399 个）：economy/progression/content/maps/audio + `tests/v2/engine.sim.test.ts`（无头驱动真实引擎：主线三章、T-Rex 追猎/绕围栏/击杀、支线 9 条、基地制作/升级/休息/等待/补给、动态事件、电围栏、结局档位、死亡复活/硬核失败）+ `maps.check.test.ts`。
- **浏览器 E2E**（`tests/v2/**`，ego-browser）：真实键鼠 Grant 三章、真实触控 Sattler、暂停/基地/档案/结局/配音/触屏尺寸/无外网/无 404/无 console 错误；截图 `docs/screenshots/v2-*.png`；报告 `docs/qa/V2_REPORT.md`。
- **构建冒烟**：`build:v2` → 4174；最终 `build` → 4173（LAN）。
- **证据**：`artifacts/v2-*/**`（美术/UI/音频/配音/QA 预览与报告）。

## 5. 已知限制（如实）

1. **美术风格**：全原创程序化 Canvas 2D 的“电影感写实插画”，不是照片/3D 渲染；人物面部/恐龙侧面为插画化 2D 精灵；T-Rex 以巨大体型+镜头拉远+灯光/雨/震屏营造压迫感；不复制电影演员肖像/Logo/镜头。
2. **视角**：2.5D 俯视/斜俯视；命中盒为视觉体近似（T-Rex 半径 148 等），已加鼠标悬停吸附与正面/头部弱点，但极端角度仍以“面朝方向/正面”判断弱点。
3. **时长**：全量配音实测 54 分 36 秒，超出早期 35–45 分钟软估算（252 条/19.65MB 仍在硬范围）；单次主线仍约 30–45 分钟，超出主要来自可回看的 9 档案/8 结局/12 节点。
4. **性能**：美术画布内存约 190MB（生物 ≈128MB + 世界 ≈63MB）；首屏加载 1.5–3s（本机）；建议桌面 Chrome/Safari/Edge 与近 3 年手机；低端机未做画质档/降采样切换（设计允许的 P2 优化未实施）。
5. **听感**：音频/配音为自动化 RMS/峰值/频谱/解码审计，无真人听感评审；TTS 多音字/英文缩写依赖 Edge（已做 R./J.H. 归一化）。
6. **QA 环境**：自动化在 macOS Chromium 1440×900 与 844×390 模拟触控完成；未在真机 iOS/Safari/Firefox 上人工长时试玩。
7. **v1.1**：旧源码与旧构建证据保留在 tag `v1.1-classic`；v2 不复用旧内容/美术/配音；旧 `tests/e2e/**` 未迁移为 v2（新增 `tests/v2/**`）。
