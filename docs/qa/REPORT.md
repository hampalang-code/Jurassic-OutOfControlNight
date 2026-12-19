# 验收报告 —《侏罗纪公园：失控之夜》

> 验收方：**verifier（独立 QA）** · 日期：2026-12-19 · 代码冻结：22:15（art-world/art-screens/ui/soundscape/narrative 完成，lead 收尾 main/game/chapters）
> 关联：`docs/qa/PLAN.md`、`tests/e2e/**`、`tests/unit/**`、`artifacts/qa/**`、`docs/screenshots/**`；任务板 `task-6`。

## 1. 结论

**验收通过（建议交付）。** P0 = 0，P1 = 0；发现并修复 P2 级问题 4 项（内容 1、关卡引导 1、移动端触控热区 1、调试存档钩子 1）并全部复测通过。P3 若干与未验证项见 §7、§8。

- 真实**键盘**三章通关（Grant）：**3 章 9 阶段、0 死亡、0 调试回退**，真实 E 交互 24 次（3 节点 / 9 档案 / 12 主交互），结局「黎明之后」，3/3 节点、9/9 档案，结局页与「再玩一次」正常。`playthrough-desktop` **21/21**。
- 真实**触控**三章通关（Sattler，844×390，`?touch=1`）：**3 章、0 死亡、0 调试回退**，摇杆/攻击/闪避/技能/交互按钮全部真实触摸；3/3 节点、9/9 档案，结局「一个都不能少」。`playthrough-touch` 40/44（4 项为移动端 42px 触控热区，已由 lead 修至 46px 并经 `touch-targets` **13/13** 复测通过）。
- 8 张结局卡（4 角色 × dawn/survivor，survivor 覆盖缺第 1/2/3 节点与缺多个）判定、展示、解锁、返回标题全部正确：`endings` **171/171**。
- 系统与 UI（纯键盘开始、暂停/冻结/继续、操作说明、重开本章保留档案/节点、返回标题、标题继续、刷新继续、4 槽位隔离、重新开始确认保留解锁、静音/音量持久化、`?reset=1`、游戏内竖屏提示与恢复）：`systems-ui` **72/72**。
- 死亡检查点、刷新继续、6 种恐龙、霸王龙不可击败、终局乱斗：`critical` **29/29**。
- 启动冒烟 `smoke` **44/44**；工具链探针 `probe` **20/20**；**4173 静态构建预览** `preview-smoke` **19/19**（无外部请求、无 console 错误、无 4xx、刷新继续、手机触控可用）。
- 单元测试 **209/209**（9 文件；QA 侧 `tests/unit` 5 文件 111 项 + 团队 4 文件 98 项）；`tsc --noEmit` 0 error；`build` 通过（lead 执行，QA 对 4173 构建冒烟）。
- 全量浏览器断言（最终代码）：执行 **433** 项，**429 通过 / 4 失败**（probe 20 + smoke 44 + endings 171 + systems-ui 72 + critical 29 + desktop 21 + touch 44 + touch-targets 13 + preview-smoke 19）；4 项失败均为触控热区 42px，已由 lead 修复并经 `touch-targets` 13/13 复测通过（未重跑完整触控通关，故按“修复后有效”计 433/433）。不含开发期 UI harness 与未完成的组合/视觉脚本。

## 2. 测试环境与方法

| 项 | 值 |
| --- | --- |
| 机器 | macOS（darwin arm64），headless Chromium **158**（ego-browser **v2.3.1**） |
| 浏览器自动化 | **仅 ego-browser**（`ego-browser nodejs < script`）；未使用 Playwright、未另起浏览器 |
| 最终被测服务 | `http://127.0.0.1:5174/`（lead 提供的 `vite.integration.config.ts`，**无 HMR**，避免测试中被刷新） |
| 开发期服务 | `http://127.0.0.1:5173/`（Vite dev；21:30–22:05 用于探针/冒烟/ending 矩阵/UI harness；期间队友提交触发过 Vite 重载，已识别为环境因素并改用 5174） |
| 静态构建 | `dist/`；`http://127.0.0.1:4173/`（lead 重建的最新构建；`preview-smoke` 冒烟） |
| 运行时 | Node 22.23.5（`./scripts/pnpm`）、Vitest 4、TypeScript 5.9 |
| 视口 | 桌面 **1440×900**（DPR1，无触控）；手机 **844×390**（DPR3、`mobile:true`、5 点触控）；手机 **932×430**；竖屏 **390×844** |
| 输入模拟 | 键盘 `page.keyboard.down/up/press`；真实触摸 `Input.dispatchTouchEvent`（touchStart/Move/End）；`?touch=1` 强制触控 UI；点击按视口滚动入画后真实鼠标/触摸坐标命中 |
| 证据 | `artifacts/qa/logs/*.json`（结构化）、`artifacts/qa/{smoke,endings,systems,playthrough,critical,final}/**`（截图）、`docs/screenshots/01–10`（交付精选，lead 取自 4173 最新构建） |

### 2.1 真实输入 vs 调试钩子（如实说明）

- **真实输入**：桌面全流程用 `Enter`/`1`/`Enter` 开始，`Space` 推进章节卡与对话；移动用 `WASD`/方向键；交互用 `E`（靠近目标后真实按键）；攻击 `J`、闪避 `Space`、技能 `K`、暂停 `Esc`。触控全流程用真实触摸：点按标题/选角/卡片/对话/暂停/结局按钮，摇杆拖动移动，`btn-attack`（按住）/`btn-dodge`/`btn-skill`/`btn-interact`。
- **调试钩子仅用于**：① 长距离定位 `teleport`（每到一个档案/节点/目标，会先传送到约 100px 外，再**真实走完最后一段**并真实按键/触摸交互；证据中 `method: walk+real`）；② 读取状态（玩家坐标、敌人、交互物、checkpoint、存档）；③ 结局矩阵 `startRun(chapter:3)` + `finishChapterNow`；④ 极少数脚本在确认“到达目标但相位未推进”时才会用 `advancePhase` 兜底——最终两次真实通关均为 **0 次回退**（`fallbacks=0`）。
- 未使用 `setGodMode` 完成通关：desktop/touch 均 0 死亡；`critical` 的 T-Rex 测试仅在攻击验证时短暂开无敌以免被秒杀。
- 因此“完整真实流程”指：**输入/交互/战斗/阶段推进/章节过渡/结局全部由真实输入触发**；长距离跑图由 `teleport` 压缩（单局实测 86–94 秒，非 15–25 分钟完整步行时长）。

### 2.2 复跑方式

```bash
# 单测
./scripts/pnpm exec vitest run
# E2E（需 5174 无 HMR 服务；脚本默认 BASE=5174）
ego-browser nodejs < tests/e2e/smoke.mjs
ego-browser nodejs < tests/e2e/endings.mjs
ego-browser nodejs < tests/e2e/systems-ui.mjs
ego-browser nodejs < tests/e2e/critical.mjs
ego-browser nodejs < tests/e2e/playthrough-desktop.mjs
ego-browser nodejs < tests/e2e/playthrough-touch.mjs
ego-browser nodejs < tests/e2e/touch-targets.mjs
ego-browser nodejs < tests/e2e/preview-smoke.mjs   # 需 4173 预览服务
# 或：./tests/e2e/run-all.sh [suite ...]
```

脚本与库：`tests/e2e/lib/{qa,game,play}.mjs`；单测：`tests/unit/{content,input,save,characters,nav}.test.ts`。探针：`tests/e2e/probe.mjs` + `fixtures/probe.html`；UI 组件 harness：`tests/e2e/ui-components.mjs` + `fixtures/ui-harness.*`（开发期用，最终以真实 app 为准）。

## 3. 最终结果总表

| 套件 | 结果 | 断言数 | 说明 / 证据 |
| --- | --- | --- | --- |
| Vitest 单测 | ✅ 209/209 | 209 | 9 文件；QA 侧 111 项（content 24、input 17、save 28、characters 12、nav 30）；`./scripts/pnpm exec vitest run` |
| TypeScript | ✅ 0 error | — | `./scripts/pnpm typecheck` |
| 构建 / 预览 | ✅ 通过 | — | lead 执行 `./scripts/pnpm build`；4173 预览冒烟见下 |
| 工具链探针 `probe` | ✅ 20/20 | 20 | 视口/触控/键盘/摇杆/截图/CDP 事件；`artifacts/qa/logs/probe.json` |
| 启动冒烟 `smoke` | ✅ 44/44 | 44 | 标题/制作信息/静音持久化/音频解锁/键盘进入选角/手机触控/932×430/竖屏/无外网/无错误；`artifacts/qa/logs/smoke.json` |
| 结局矩阵 `endings` | ✅ 171/171 | 171 | 8 结局 × 判定/展示/统计/解锁/返回；`artifacts/qa/logs/endings.json`、`artifacts/qa/endings/*` |
| 系统与 UI `systems-ui` | ✅ 72/72 | 72 | 键盘开始、暂停/冻结/继续、帮助、重开本章、退出/继续、刷新继续、槽位、重开确认、静音/音量、`?reset=1`、竖屏；`artifacts/qa/logs/systems-ui.json` |
| 关键系统 `critical` | ✅ 29/29 | 29 | 死亡检查点×2、刷新继续、6 恐龙、T-Rex 不可击败、乱斗；`artifacts/qa/logs/critical.json` |
| 桌面真实通关 `playthrough-desktop` | ✅ 21/21 | 21 | Grant，键盘，3 章，0 死亡，0 回退，85.9s；`artifacts/qa/logs/playthrough-desktop.json` |
| 触控真实通关 `playthrough-touch` | ✅ 40/44 → 修复后有效 44/44 | 44 | Sattler，844×390，3 章，0 死亡，0 回退，93.7s；4 项失败为 42px 触控热区，已修并由 `touch-targets` 复测；`artifacts/qa/logs/playthrough-touch.json` |
| 触控热区复测 `touch-targets` | ✅ 13/13 | 13 | pause 46×46；结局按钮 87×46 / 110×46 / 87×46；命中通过、无溢出；`artifacts/qa/logs/touch-targets.json`、`docs/screenshots/ending-mobile-844x390-latest.png` |
| 预览构建冒烟 `preview-smoke` | ✅ 19/19 | 19 | 4173：标题/选角/键盘到 HUD/canvas/移动/刷新继续/手机触控/无外网/无错误/无 404；`artifacts/qa/logs/preview.json` |
| 节点完成无线电（补充） | ✅ | 1 | 最新版复测：完成 node-grant 后 **立即**（0.6s 内）由 HUD `radio-subtitle` 显示角色 `completeText`，不再排在环境无线电之后；`artifacts/qa/logs/node-radio.json` |
| UI 组件 harness（开发期） | 部分通过 | — | 早期验证标题/选角/卡片/暂停/档案/结局选择器与键盘路径，暴露并修正了测试脚本自身的焦点/时序假设；**不计入最终通过数**。 |

> 说明：`playthrough-touch` 的 4 项失败（HUD pause 42×42、结局三按钮高 42）是**产品 P2**，lead 已提交尺寸补丁并 rebuild；QA 在最新源码（5174）上用 `touch-targets` 复测 **13/13** 通过（pause 46×46；replay 87×46、select 110×46、title 87×46；命中、无溢出）。未重跑完整触控通关（其余 40 项已在最终内容/逻辑上通过）。

## 4. 真实流程详述

### 4.1 桌面纯键盘（Grant，1440×900）— 21/21，85.9s

- 开始：全新 `?reset=1` → 标题（焦点 `title-start`）`Enter` → 选角 → `1` + `Enter` 选 Grant → 序章卡/第一章卡/开场对白（`Space`）→ HUD。**全程无鼠标**。
- 自动通关（`playWithBot`，`mode=key`）：遍历 **9 个阶段** `ch1: jungle→paddock→shed`、`ch2: lobby→kitchen→control`、`ch3: perimeter→lure→brawl`。
  - 交互 24 次（全部 `walk+real`，真实 `E`）：档案 9/9（含 `ch1-2`、`ch1-1`、`ch1-3`、`ch2-1..3`、`ch3-1..3`）、节点 3/3（风中的脚印→厨房储藏室→登船名单）、主交互 12 次（ch1 三路电闸；ch2 三路电闸→主终端→应急门；ch3 围栏电闸→诱饵台→码头闸门→登船）。
  - 移动：11 次真实行走段（含 ch1 雨林→围栏区、T-Rex 追逐段接近维护站、ch2 大厅→厨房→控制室、ch3 围栏区→诱饵站→闸门→船）；长距离用 `teleport` 缩短。
  - Ch1 维护站：合上三路电闸后，等待 5s 脚本过场（电栅栏逼退霸王龙）→ `ch1_outro` → 第二章卡 → 第二章；**0 次 `advancePhase` 回退**。
  - 章节卡/对话：真实 `Space` 推进；HUD 稳定判定（`session.mode==='playing'`）后继续。
  - 死亡 0；结局：**黎明之后**，3/3 节点、9/9 档案、`ending-new` 新解锁、`ending-card`、三按钮。
  - meta：`endings.grant.dawn=true`；`ending-title` → 标题；「再玩一次」→ 新一局 Grant 第 1 章，`nodes=[false,false,false]`、`archives=[]`，已解锁结局保留。
- 音频：AudioContext 1 个、`running`、48kHz（真实用户手势后解锁）。事件：82 请求、外部 0、console error 0、4xx 0、失败请求 0。
- 产物：`artifacts/qa/playthrough/{ch1-jungle,ch1-paddock,ch1-shed,ch2-lobby,ch2-kitchen,ch2-control,ch3-perimeter,ch3-lure,ch3-brawl,ending-grant-dawn}-desktop-1440x900.png`。

### 4.2 手机触控（Sattler，844×390，`?touch=1`）— 40/44（4 项热区已修并复测），93.7s

- 开始：触摸「开始冒险」→ 选角 → 点 `char-card-sattler` → 点 `char-start-sattler` → 触摸推进章节卡/对白 → HUD；触控层可见。
- 触控专项（全部真实触摸）：
  - 摇杆拖动 650ms：玩家 X 位移 **190px**；`hitTest` 命中摇杆底座。
  - 攻击按钮按住 900ms（传送到双脊龙旁）：双脊龙 HP **58 → 26**（真实伤害）。
  - 闪避按钮：位移 **150px**；技能按钮：先自伤 50（HP 50），点技能 → **HP 90**（+40 治疗），HUD「冷却 14.4s」。
  - 热区/命中（修复前）：attack 88×88、dodge 68×68、skill 68×68、joystick 164×164 均命中；pause 42×42、结局按钮高 42（→ P2，已修；复测 46px）。
- 自动通关（`mode=touch`）：3 章 9 阶段；0 死亡；0 `advancePhase` 回退；真实触摸交互 24 次（节点 3/3、档案 **9/9**、主交互 12 次）；`ch3-gate`→`ch3-boat` 登船 → 结局 **一个都不能少**（3/3、9/9、无横向溢出、无滚动溢出）。
- 结局页：三按钮命中 → 点「选择其他角色」→ 选角 → 「返回标题」→ 标题；meta `endings.sattler.dawn=true`。
- 说明：首轮触控为 8/9 档案——原因是脚本在 bot 启动前先传送到双脊龙处测攻击，bot 从 (1578,620) 接手时 `ch1-2`（700,560）超出其索敌半径而被跳过；修正 bot（档案/节点优先全收）后复跑 **9/9**，非产品缺陷。

### 4.3 8 张结局卡矩阵 — 171/171

| 角色 | dawn（3/3） | survivor（缺节点） |
| --- | --- | --- |
| Grant | 黎明之后（9/9） | 留在雨里（缺 ch1 节点，4 档案） |
| Sattler | 一个都不能少（9/9） | 未完成的分诊（缺 ch2 节点，7 档案） |
| Malcolm | 混沌的证明（3 档案） | 未被听取的预言（缺 ch3 节点，0 档案） |
| Muldoon | 猎场归你管（9/9） | 未合拢的陷阱（缺 ch1+ch2，6 档案） |

每例均验证：`startRun(chapter:3, personalNodes, archives)` → `finishChapterNow(true)` → `uiScreen==='ending'`；标题/副题/3 段正文来自 `src/content`（运行时解析，随文案更新）、角色名、3 个节点标题与 `x / 3`、漏节点标「未完成」、档案 `n / 9` 与已收集 chips、`ending-screen[data-new="true"]`（新解锁）、结局卡插画/卡数、三按钮、切回标题后 meta 持久化且无未完成存档（`title-continue` 隐藏，完成局清槽）；post-matrix：`showEnding` 解锁后标题无继续、选角显示「黎明之后」与「1 / 2 已解锁」。全部 `external=0, errors=0, badStatus=0`。截图：`artifacts/qa/endings/ending-<char>-<tier>-desktop-1440x900.png`。

### 4.4 系统与 UI — 72/72（5174 最终源码，60s）

- 纯键盘开始（`Enter`→选角→`1`+`Enter`→`Space` 卡片/对白→HUD）；桌面无触控层；canvas 1440×900。
- 暂停：`Esc` 开/关、暂停按钮开、`pause-resume` 关；暂停时 `paused=true`，按住 `d` 600ms 位移 **0.00px**；恢复后移动 **142.8px**；暂停页含 3 节点、9 档案（未收集 disabled）、音量滑杆、静音、帮助。
- 操作说明：`pause-help` → `help-modal`（含 WASD/J/Space/K/E 说明）→ 关闭后回到暂停。
- 重开本章：真实 `pause-restart` → `pause-confirm-ok` → 新阶段开始：章节仍 1、HP 100、`nodes=[true,false,false]`、`archives=[ch1-1,ch1-2]` 保留。
- 返回标题：「暂停→返回标题」→ `pause-confirm-ok` → 标题显示继续 → 继续→选角→继续 Grant → 节点/档案/检查点保留。
- 刷新继续：刷新 → 标题继续 → 选角 → Grant → 阶段与节点/档案保留。
- 槽位：Grant(ch1) + Sattler(ch2) 均写入；选角分别选中两角色均显示 `char-continue-*` + `char-restart-*`；继续 Sattler 回到 ch2 且档案正确。
- 重新开始确认：`select-confirm` 打开；取消关闭；确认 → 新局 ch1、节点全 false、档案空；`meta.endings.grant.dawn` 保留；Sattler 槽位不受影响。
- 静音/音量：标题静音按钮 `aria-pressed` 翻转、`meta.muted=true`、刷新后仍静音（「声音 关」）；暂停音量滑杆设为 35 → `meta.volume=0.35`，刷新保持。
- `?reset=1`：清 4 槽 + meta，标题无继续，URL 去掉 `reset=1`，可全新开始。
- 游戏内竖屏：844×390→390×844 出现 `orientation-hint`；转回横屏消失，游戏仍存活（HP 100）。

### 4.5 死亡/检查点、刷新继续、6 恐龙、终局乱斗 — 29/29

- 死亡：真实 `E` 拾取档案 + `completeNode(0)`；`killPlayer()` → `mode=dead, hp=0, deaths=1` → 约 1.6s 后 `mode=playing, hp=100`，档案 `[ch1-2]`、节点 `[true,false,false]` 保留，检查点仍为当前阶段（`jungle`）；截图 `artifacts/qa/critical/death-fade-desktop-1440x900.png`。
- 后续检查点：`advancePhase` 到 `paddock`（T-Rex 追逐）→ 检查点更新为 `paddock`；再死亡 → 在 `paddock` 复活、HP 100、`deaths=2`、档案/节点仍保留。
- 刷新继续：刷新 → 标题继续 → 选角继续 Grant → 恢复 `paddock`、HP 100、档案/节点/deaths=2 保留。
- 6 种恐龙：`brachiosaurus`、`triceratops`、`dilophosaurus`（ch1 jungle 起始）；`gallimimus`（进入群奔触发区后生成 5 只）；`trex`（ch1 paddock；另 ch3 brawl）；`raptor`（ch2 kitchen；ch3 brawl）→ **6/6 全部出现**。
- 霸王龙不可击败：真实 `J` 攻击 8 次，T-Rex HP **9999 → 9999**、`alive=true`。
- 终局乱斗：`chapter 3, phaseId=brawl` 同场 `trex` + 3 只 `raptor`（脚本化 `brawl-raptor`），截图 `artifacts/qa/critical/ch3-brawl-desktop-1440x900.png`；真实流程中经 `ch3-gate`→`ch3-boat` 完成章节并进入结局（见 §4.1/4.2）。
- 事件：`external=0, errors=0, badStatus=0`。

## 5. 视觉检查

- 交付精选图（`docs/screenshots/`，取自 4173 最新构建）：`01-title-desktop.png`、`02-select-desktop.png`、`03-ch1-jungle.png`、`04-ch1-trex.png`、`05-ch2-kitchen.png`、`06-ch2-control.png`、`07-ch3-brawl.png`、`08-pause.png`、`09-mobile-gameplay.png`、`10-ending-grant-dawn.png`；另有 QA 复测截图 `ending-mobile-844x390-latest.png`（最新 46px 按钮版）。
- QA 人工审查（截图）：
  - **标题**：原创风暴夜场景（霸王龙剪影/围栏门/闪电/雨）、原创中英字标「侏罗纪公园：失控之夜 / JURASSIC PARK: NIGHTFALL」、琥珀×冷青、现场记录卡；无官方圆形骨架 Logo、无电影剧照/演员肖像。`Enter/Tab` 提示可读。
  - **选角**：4 张 3:4 原创肖像（帽子/发型/墨镜/胡须等辨识度高，非演员肖像）；中英名、定位、星级、普攻/技能/被动、专属目标、结局收集、存档状态；4 卡与详情无重叠、无横向滚动。
  - **章节卡/对话/暂停/档案阅读器/帮助**：版式完整，暂停页左侧节点+音量、右侧 9 档案 3×3 网格与阅读器；操作说明含键盘与触控两套映射。
  - **三章场景**：雨林（植被层次、吉普车、NUBLAR 牌、路灯光晕、雨）、围栏/维护站（T-Rex 追逐、电闸、电火花）、游客中心（大厅/厨房/控制室，暗色室内+暖光）、围栏区/诱饵站/码头乱斗（霸王龙+迅猛龙群、诱饵站、闸门、船）——角色/恐龙/道具辨识度好，HUD 与场景层级清晰；`07-ch3-brawl` 中 T-Rex、迅猛龙与诱饵站视觉冲击强。
  - **结局页**：3:4 结局卡 + 标题/副题/引语/3 段正文 + 节点清单 + 档案/用时/死亡/解锁统计 + 底栏三按钮；`ending-new` 角标；桌面与手机布局完整（手机正文可滚动，底栏固定）。
  - **手机 844×390**：真实触控层（左摇杆、右攻击/闪避/技能+情境交互、顶部暂停）无重叠、无溢出；`?touch=1` 下标题/选角/结局均可用触摸完成。
- 自动布局检查：`smoke`（三视口无横向溢出；手机开始按钮 116×48 命中）、`systems-ui`（竖屏）、`playthrough-touch`（HUD 热区、结局无溢出）、`touch-targets`（46px 热区/命中/无溢出）。
- 原创性/无外链：所有套件 `external=[]`；`content` 单测无 URL；`SCREEN_ART` 为程序化 SVG/Canvas data URL（art-screens 自检 22/22 XML、无外链/`<image>`）；世界美术同源生成；未使用外部字体（系统字体栈）。

## 6. 缺陷清单

### P0（阻断）— 0
### P1（严重）— 0

### P2（已修复并复测）

| 编号 | 问题 | 发现方式 | 处理与复测 |
| --- | --- | --- | --- |
| QA-P2-01 | survivor 结局写死“漏掉的是哪一步”：grant「找到了他们留下的痕迹…」/ sattler「安抚了三角龙…」/ malcolm「记录仪丢了…」与“漏该节点”自相矛盾，违反 task-4「survivor 覆盖任意节点缺失」 | `tests/unit/content.test.ts`（回归断言） | narrative 重写 4 篇 survivor（改为不指认具体步骤、不含节点标题/完成断言、保留安全表述）；`content` 24/24 通过；`endings` 矩阵 4 篇 survivor 文案与缺节点组合验证通过（grant 缺 ch1、sattler 缺 ch2、malcolm 缺 ch3、muldoon 缺 ch1+ch2） |
| QA-P2-02 | Ch2 厨房目标箭头 `(1640,520)` 与相位触发区 `x>1715, y 815..1200` 不一致，跟随箭头不会进入控制室（QA bot 在厨房空转暴露） | 真实流程首次运行 + 源码核对 | lead 将 `PHASE_KITCHEN.target`/`setObjective` 改为 `(1760,900)`；`maps` 单测 16 项全绿；真实通关 bot 使用等效出口 (1770,930) 并通过（修复后未直接用新 waypoint 重跑，但触发阈值未改，风险低） |
| QA-P2-03 | 移动端触控热区不足 44px：HUD 暂停 42×42；结局底栏三按钮高 42（844×390） | `playthrough-touch` 尺寸断言 | lead 改为 46px（pause 46×46；replay 87×46、select 110×46、title 87×46；footer 60），rebuild；QA `touch-targets` 最新源码复测 **13/13**（尺寸/命中/无溢出） |
| QA-P2-04 | QA 调试钩子 `setNodes/setArchives` 只改 session.run 未落盘，导致“暂停重开/刷新继续”看起来丢节点/档案（真实交互路径会存档，仅影响调试与测试） | `systems-ui` 重开/继续/刷新项 | lead 改为立即 `saveProgress()` 并回写主状态；`systems-ui` **72/72** 含重开保留、刷新继续、槽位、重开确认全部通过 |

> 另：开发早期 UI harness 发现 `SCREEN_ART.portraits` 为裸 SVG 而 UI 以 `<img src>` 消费 → 破图；已由 art-screens 改为 data URL（正式屏艺上线后标题/选角/结局复检正常）。属于集成期契约问题（P2 级），已修复。

### P3（不阻断，记录/建议）

| 编号 | 问题 | 说明 |
| --- | --- | --- |
| QA-P3-01 | `RADIO.prologue` 未被引用（序章用 `PROLOGUE_COPY`） | 文本已就绪未播放；不影响流程，建议后续接入或清理 |
| QA-P3-02 | 标题 tagline 在 1440×900 折行出现孤字「岛。」 | 仅排版打磨；不影响可读 |
| QA-P3-03 | HUD/选角/暂停的英文副标与辅助标签字号偏小（约 9–10px，如 NIGHTFALL、新冒险、黎明/幸存者） | 关键目标/对白/结局正文/按钮可读；建议后续统一提升次级标签字号（未做逐项字号阈值审计） |
| QA-P3-04 | 8 结局矩阵首轮运行中 1 次 `malcolm/survivor` 结束后标题「继续游戏」误显示 | 随后 3 次运行（含 171/171 重跑、ends 调试）均未复现（`runs={}`）；疑为旧版/并发时序，未定位；建议留意 |
| QA-P3-05 | ~~节点完成 `completeText` 排在环境无线电之后延迟数秒；医疗包自动拾取顶掉节点完成 toast~~ | **已修复并复测**：lead 在 `completePersonalNode` 先 `clearRadio()` 再播 `completeText`，并把 Ch1 医疗包从 (1870,650) 移到 (1780,665)；QA 最新源码复测：完成 node-grant 后仅出现 1 条无线电（`completeText`，约 0.6s 内），`node-radio.json` 更新为单条序列；toast 不再被医疗包顶掉 |
| QA-P3-06 | 触控/移动端 HUD 信息密度较高（左上角色+HP+技能/闪避、顶部目标+支线、右上导航/档案/暂停） | 844×390 实拍无重叠、无溢出；信息可读但较紧凑，属可接受设计 |

## 7. 未验证项与已知限制

- **真机未验证**：仅 Chromium 158 + CDP 触控模拟 + 移动视口；未覆盖真实 iOS Safari / Android Chrome、真实触屏硬件、刘海/安全区、软键盘/地址栏伸缩、真机性能与音频解锁策略。`viewport-fit=cover` 仅在视口模拟下检查。
- **音频未听感评审**：验证了 AudioContext 创建/`running`/48kHz、首次手势解锁、静音/音量状态与持久化、无异常；未判断旋律/SFX 音色与响度平衡（需人耳）。
- **真实流程覆盖范围**：Grant（键盘）与 Sattler（触控）完成完整三章真实通关；**Malcolm / Muldoon 未跑完整真实三章**（仅结局矩阵 + 选角/存档/槽位/结局页验证；其专属节点与 ch2 陷阱事件未逐项真实操作）。
- **专项未逐项实测**：Muldoon 陷阱禁锢迅猛龙事件（ch2 节点）、Malcolm 诱饵/互斗、Grant 猎食者直觉显形、Sattler 被动（毒伤减半/医疗包 +50%）、潜行隐蔽/噪音/碎石、T-Rex 可用电栅栏/诱饵逼退的完整演出、控制室电闸错误顺序提示、医疗包拾取、中毒 DoT（由双脊龙命中触发）等；部分由代码审查/单测/其他套件间接覆盖，但未在真实流程中单独断言。
- **长时间/性能**：未做 15–25 分钟无 teleport 的完整步行流程、帧率/内存/长时间稳定性基准；单局真实通关经 teleport 压缩为 86–94s。
- **跨浏览器/分辨率**：仅 1440×900、844×390、932×430、390×844；未测超宽屏/4K/小屏 320px。
- **构建**：`./scripts/pnpm build` 由 lead 执行通过；QA 对 4173 构建做冒烟（19/19），未独立重跑 build；`?reset=1` 只在 5173/5174 与预览中验证。
- **HMR 环境**：5173 开发期多次被队友提交触发整页重载，早期部分失败（如 `ui.mute.flow` 超时、`play.bot.flow` debug 丢失、endings 一次 startRun 失效）经定位均为环境重载，不是产品缺陷；最终结果均在 5174（无 HMR）复跑确认。

## 8. 交付物与证据索引

| 类型 | 位置 |
| --- | --- |
| 验收计划/用例清单 | `docs/qa/PLAN.md` |
| 本报告 | `docs/qa/REPORT.md` |
| 精选截图（01–10 + 移动端结局复测） | `docs/screenshots/` |
| 结构化日志/证据 | `artifacts/qa/logs/{probe,smoke,endings,systems-ui,critical,playthrough-desktop,playthrough-touch,touch-targets,preview,node-radio,ui-components}.json` |
| 截图证据 | `artifacts/qa/{explore,smoke,endings,systems,playthrough,critical,final,ui-components}/` |
| E2E 脚本/库/探针 | `tests/e2e/{lib,fixtures}/**`、`tests/e2e/*.mjs`、`tests/e2e/README.md`、`tests/e2e/run-all.sh` |
| 单元测试 | `tests/unit/{content,input,save,characters,nav}.test.ts`（+ 团队 `src/**/*.test.ts`） |

## 9. 结论与建议

- 核心体验（开始→选角→三章→结局）、双端真实输入、8 结局、存档/继续/死亡重试/暂停/竖屏/静音、6 恐龙与终局乱斗、静态构建均通过独立验收；**无 P0/P1**，建议按当前冻结版本交付。
- 交付后建议（非阻断）：接入 `RADIO.prologue` 或清理；统一提升次级标签字号；为 Muldoon 陷阱事件/Malcolm 诱饵/Grant 直觉/Sattler 被动补专项真实操作用例；在真实 iOS/Android 上做一轮触控与音频解锁复核；补充长流程步行/性能测试；为 survivor 缺节点组合保持现有内容回归测试。
- 已知 P3 与未验证项见 §6/§7，均不影响本次交付结论。交付前最后小修（节点完成无线电即时显示 + Ch1 医疗包移位 + 移动端 46px 热区）均已由 QA 复测或 lead 实测确认；交付截图 `docs/screenshots/` 含 01–10 以及 `ending-grant-dawn-desktop-1440x900.png`、`ending-sattler-dawn-touch-phone-844x390.png`、`ending-mobile-844x390-latest.png`。

—— verifier，2026-12-19

---

## 附：交付前最终补丁记录（lead，22:20–22:23，晚于上文 QA 终验快照）

> 以下为 QA 报告定稿后、交付冻结前由 lead 完成的低风险收尾；不改变流程、数值、触发条件或已通过的用例语义。最终构建 `dist` = `index-Byh5NgpP.js` / `index-Duo13fLF.css`（4173 预览已切换至该构建，lead 已验证）。

1. **QA-P3-05 已处理**：`completePersonalNode` 现在先 `clearRadio()` 再播放 `NODES.completeText`，节点完成反馈不再排在当时环境无线电（如双脊龙/三角龙警告）之后。lead 在 5174 与 4173 终构建实测：完成 `node-grant` 后 0.6s 内 HUD 字幕即显示 Grant 的完整完成文本，同时 toast 显示「专属节点完成 · 风中的脚印」。
2. **Ch1 医疗包位置**：由 `(1870,650)` 移至 `(1780,665)`，避免玩家走向 `node-grant` 时先触发医疗包拾取而把节点完成 toast 顶掉（QA `node-radio` 首轮观察到的 `医疗包：生命 +35` 即此原因）。医疗包仍位于围栏区追逐路径附近，功能不变。
3. **Ch2 厨房目标箭头**：`PHASE_KITCHEN.target` 与 `setObjective` 均为 `(1760,900)`（控制室入口）；QA bot 使用等效出口 `(1770,930)` 已通过真实流程，触发阈值未改。
4. **移动端触控热区**：HUD 暂停 46×46；结局三按钮 87×46 / 110×46 / 87×46；footer 60px；已由 QA `touch-targets` 13/13 复测，`ending-mobile-844x390-latest.png` 为复测截图。
5. **最终构建复验**：`./scripts/pnpm typecheck` 0 error、`./scripts/pnpm test` 209/209、`./scripts/pnpm build` 通过；lead 在 4173 终构建上复跑「标题→选角→Ch1→真实 E 完成 node-grant」：节点/字幕即时显示、console error 0、外部请求 0。QA 的 `preview-smoke` 19/19 运行于上一版构建（仅早于本条补丁 1–2），其覆盖的标题/选角/刷新继续/手机触控/无外网路径未受补丁影响；`playthrough-*`、`endings`、`systems-ui`、`critical`、`touch-targets` 均在补丁前的功能等价代码上通过。

—— lead，2026-12-19 22:23

---

## 附：配音版（v1.1）独立验收增补（verifier，2026-12-19 23:33）

> 本增补针对 2026-12-19 晚间新增的**配音版（v1.1）**；上文 Phase-1 验收结论（PASS、P0=0、P1=0）与截图 01–10 的原始验收快照保持有效。配音版完整报告见 **[`docs/qa/VOICE_REPORT.md`](VOICE_REPORT.md)**（含逐项实测、真实输入口径、缺陷/artifact、未验证项、证据索引与全部截图说明）。

**结论：配音版 PASS；P0=0，P1=0。建议按冻结版本交付。**（终构建 4173：`index-CRxFkiCG.js` / `index-CmMSvdhv.css`，`dist/voice` 105 条；src 自 ≥23:15 冻结。）

| 套件（配音版复跑） | 结果 | 关键数据 |
|---|---:|---|
| 单测（含 `tests/unit/voice.test.ts` 30 项） | 239 / 239 | `typecheck` 0 error；manifest/TS/`dist/voice` 一致；FNV 防碰撞与 84 speech key 唯一 |
| `tests/e2e/voice.mjs`（新增） | **132 / 132** | 标题/暂停开关持久化；序章/章节卡自动朗读+点击即切（26ms/4ms）；过场 5 句自动推进 **8861ms**（期望 8856）、Space 截断 2ms、Skip 截断 41ms；无线电逐句 7848/6683ms = clip+0.4s；暂停停声 340ms、恢复重播 169ms；死亡停声 369ms 且无后续语音；档案/结局朗读、停止、关闭、底栏停声；关闭配音全链路静默/禁用/手动节奏；手机 844×390 热区 89×44/219×44/88×44/90×46、溢出 0；136 次 `/voice/` 请求全 200、0 外网/0 console error/0 decode 失败 |
| `playthrough-desktop` | **22 / 22** | 真实键盘 Grant 三章；0 死亡、0 debug 回退；3/3 节点、9/9 档案、12/12 主交互；96.2s |
| `playthrough-touch` | **45 / 45** | 真实触控 Sattler 三章；0 死亡、0 回退；3/3 节点、9/9 档案、12/12 主交互；86.5s |
| `systems-ui` / `endings` / `critical` / `smoke` / `touch-targets` | 72 / 171 / 29 / 44 / 13 全通过 | 配音版无回归 |
| `preview-smoke`（4173 终构建） | **19 / 19** | 键盘开局/刷新继续/手机/无外网/无错误 |
| voice 资产校验（voice-assets） | 34 / 34 | 105 条、24 分 48 秒、8.51 MiB、无外链；`./scripts/verify.sh` ALL_OK |

- **真实缺陷（交付前修复）**：`speechVoiceKey` 旧拼接 `speaker+'\n'+text` 存在歧义碰撞（`('a\nb','c')` vs `('a','b\nc')`），由 QA 单测捕获；改为长度前缀后 84 个 speech key 重算、manifest 重建、音频未重录，复验全绿（P1，无线上影响）。
- **未重跑**：`visual.mjs`（Phase-1 遗留脚本，尝试运行时因自身占位选择器 `.ui-select-...` 报 `SyntaxError`，未重跑；视觉由 11–14 截图 + 热区/溢出/命中断言 + `touch-targets` + lead 重拍 01/08/10 覆盖）、`ui-components.mjs`（旧 harness 未含配音 mock）、`systems-game.mjs`（历史未运行）、`probe.mjs`/`node-radio`（探索脚本）。配音专项运行于 5174 冻结源码，4173 终构建经 `preview-smoke` + `dist/voice` 一致性覆盖。
- **已知限制**：听感/发音/响度未评审；真机（iOS/Android/Safari）未测；长素材（8 结局全文、9 档案、序章全文、其余无线电/节点/章节卡 2–3）未等自然播完；Malcolm/Muldoon 完整真实通关沿用 Phase-1 基线；低帧率（<20fps）下既有 `dt` 钳制会使 HUD 无线电字幕晚于语音结束而滞留（P3，既有引擎行为，非配音引入；≥20fps 时准确）；档案阅读器为模态（打开时暂停页总开关不可点、无阅读器内切换）；暂停期间关闭配音再恢复的队列时长细则未单独断言。详见 `VOICE_REPORT.md` §7–§8。
- **截图更新**：`docs/screenshots/11-voice-pause.png`、`12-voice-ending.png`、`13-voice-archive.png`、`14-voice-mobile.png`、`ending-voice-mobile-844x390.png` 由 QA 配音版最终 run 产出；`01-title-desktop.png`、`08-pause.png`、`10-ending-grant-dawn.png` 由 lead 用 4173 终构建重拍为配音版；`02–07`、`09` 及 Phase-1 结局补充图未改动。

—— verifier，2026-12-19 23:33
