# v2.0 写实生存重构 — QA 与验收计划（V2_PLAN）

> 验收人：verifier（QA）　｜　计划创建：2026-12-20 15:05　｜　对应任务：`task-21`
> 设计契约：`docs/V2_DESIGN.md`（锁定）　｜　最终报告：`docs/qa/V2_REPORT.md`　｜　证据：`artifacts/qa-v2/**`、`docs/screenshots/v2-*.png`
> 旧 v1.1 QA 保留在 `tests/e2e/**`、`artifacts/qa/**`、`docs/qa/{REPORT,VOICE_REPORT}.md`，**本任务不改旧文件**。

## 0. 范围与纪律

- **写范围**：`tests/v2/**`（QA 脚本/lib/fixtures）、`artifacts/qa-v2/**`、`docs/qa/V2_PLAN.md`、`docs/qa/V2_REPORT.md`、`docs/screenshots/v2-*.png`。
- **不改 `src/**`、`public/**`、`scripts/**`、`README`、旧 v1.1 测试**；发现产品 bug → 立即消息 lead + owner（操作序列、预期/实际、`getState()` 关键字段、截图/日志、可能原因）；P0/P1 立即上报；源码由 owner/lead 修，QA 只改测试脚本/测试数据。
- **真实输入优先**：键盘/鼠标/触控（`E`、`K`、`WASD`、`Space`、`Shift`、`R`、`Q/1/2/3`、`F`、`H`、`X`、`Esc/P`、`M`；触控左摇杆/右摇杆/各按钮/暂停）。`__JP_DEBUG__` 仅用于加速赶路（teleport）、场景搭建（startRun 跳章、spawnDino、grant*、setPhase、setArchives 等）、8 结局/失败矩阵覆盖，以及读取状态；**核心交互（E/触控交互、开火、换弹、技能、安全屋面板操作、支线对话/选择、结局按钮、暂停各页）走真实输入**。
- **环境**：macOS arm64；ego-browser（Chromium）无头；桌面 1440×900、手机 844×390（`?touch=1` 触控，CDP `Input.dispatchTouchEvent`）；不装依赖、不用 Playwright、不另起浏览器。
- **服务**（与 lead 确认）：
  - `5174` = QA 集成服（`./scripts/pnpm qa:v2`，无 HMR；**主 QA 服**，lead 已起）；
  - `5175` = vite dev，保留给 art/UI 预览/截图（不用于计时/长跑）；
  - `4174` = v2 预览（`build:v2` → `dist-v2` + `preview:v2`；lead 构建后通知跑 preview-smoke）；
  - `4173` = 最终构建预览（`build` → `dist`；最终由 lead 切换，QA 复跑 preview-smoke/截图核验）。
- **构建/源码状态**：当前 UI（`src/v2/ui/*`）与 `art/screens.ts`、`art/creatures.ts`、`art/world.ts`、`art/endings.ts` 落盘中；`ui.css` 尚缺时 5174 会加载失败（正常）。QA 先落 lib/计划/脚本，UI 就绪后立即跑 smoke 并按结果迭代。

## 1. 验收门禁（来自 V2_DESIGN §10 / 用户要求）

1. `./scripts/pnpm typecheck` 0 error；单测全绿（content / economy / progression / audio / engine.sim / maps；QA 复核全量计数）。
2. 真实输入主流程不依赖 debug（Grant 键盘、Sattler 触控各一条完整三章→结局；Ch1→Ch2→Ch3 与登船结局）。
3. 8 结局（4 角色 × dawn/survivor）与失败结算、读档继续、再玩/换角色。
4. 写实生存系统可玩可验：武器/换弹/瞄准辅助/体力/手电/死亡应急针/硬核/安全屋（休息/等待/补给/升级/制作/存档）/支线/NPC/动态事件/昼夜/电围栏/爆炸桶/T-Rex Boss 击杀/追猎。
5. 暂停（地图/任务日志/图鉴档案/背包/设置/操作说明）、档案朗读、配音开关、静音/音量；252 条配音抽检 + duck 恢复。
6. 手机 844×390 无溢出、热区 ≥44px、触控可完成关键流程；无 console error / 404 / 外网；`?reset=1`/存档清理；LAN 预览（4174/4173）。
7. 截图 `docs/screenshots/v2-*.png`；报告 `docs/qa/V2_REPORT.md`（P0/P1、通过数、失败、artifact、未验证项、证据索引）。

## 2. 测试资产（`tests/v2/`）

| 文件 | 作用 | 预估耗时 |
|---|---|---|
| `lib/qa.mjs` | ego-browser harness：viewport/touch/键鼠/CDP 触控/截图/事件网络分析/`__JP_DEBUG__` 封装/等待与命中/摇杆与多点触控/世界→屏幕坐标（真实鼠标瞄准）/checker/evidence | — |
| `lib/play.mjs` | v2 bot 辅助：真实移动/接近/真实 `E` 交互/真实 `K` 或鼠标开火/触控摇杆与攻击/暂停与面板操作/截图/传送加速 | — |
| `smoke.mjs` | 冒烟：加载→标题（制作信息/AI 声明/配音开关/音效）→选角（4 卡/难度）→序章→章节卡→进入游戏→HUD→暂停（各 tab）→继续→无外网/错误/截图 | ~20–40 s |
| `flow-keyboard.mjs` | **真实键盘/鼠标 Grant 三章全流程**：Ch1 日→夜（ranger-radio→paddock 风暴入夜/T-Rex→breaker→exit）→Ch2（lobby→power→terminal→exit）→Ch3（lure→breaker→console→gate→boat）→结局；穿插真实战斗/拾取/安全屋/支线/NPC/事件；真实移动+真实 E（teleport 仅加速赶路）；记录死亡/回退/耗时 | ~4–8 min |
| `flow-touch.mjs` | **真实触控 Sattler 三章**：左摇杆移动、右摇杆瞄准/开火、触控交互/闪避/技能/手电/医疗/换弹/切枪/暂停；真实 E 等价交互 + 触控面板；到结局 | ~5–9 min |
| `combat-systems.mjs` | 武器切换/换弹/准星/辅助瞄准（开/关）/弱点/体力冲刺/手电/夜间视野/追猎（T-Rex 追猎、Boss 血条、心跳/危险指示）/电围栏/爆炸桶/陷阱/诱饵/信号枪/麻醉/技能（4 角色）/应急针复活/硬核失败/死亡结算/读档 | ~3–5 min |
| `world-systems.mjs` | 安全屋（进入/存档/休息/等待至黄昏/天亮/补给/升级/制作/工作台等级/折扣/床铺/医疗/照明/路障/储物/无线电/被救 NPC 增益）；9 支线（接受/步骤/完成/拒绝/失败/错过/NPC 获救）；4 NPC 对话/选择；动态事件（storm_front/power_out/fence_fault/migration/pack_hunt/distress_call/supply_drop/radio_signal）；昼夜切换与地图迷雾/标记；背包/图鉴/档案阅读+朗读+duck | ~4–7 min |
| `endings.mjs` | 8 结局矩阵（`showEnding` 4×2 + 至少 1 条真实通关结局）；失败结算（debug + 真实 0 针死亡）；再玩一次、换角色、返回标题；存档清理/`?reset=1`；meta 持久化（endings/codex/lastCharacter） | ~3–5 min |
| `voice.mjs` | 252 条配音抽检：manifest 数量/覆盖/文件 200/解码；prologue、chapter:1..3、ending（每角色/档位至少若干）、radio（ch1/ch2/ch3 抽样多句）、npc/event、node、archive 实播；标题/暂停开关持久化；结局自动朗读/停止/重播；档案朗读/停止；duck 恢复；无外网 | ~2–4 min |
| `preview-smoke.mjs` | 4174/4173 预览：加载、标题、键盘开局、HUD、暂停、刷新继续、手机标题/开局、无外网/404/错误、静态资源 hash、LAN 可达 | ~20–40 s |
| `run-all.sh` | 顺序执行并汇总（供最终全量复跑） | — |

> 说明：若时间紧，优先 `smoke → flow-keyboard → flow-touch → combat/world 合并 → endings → voice → preview-smoke`；任何未跑项在 `V2_REPORT.md` §未重跑 明确标注。

## 3. 覆盖矩阵（验收点 → 方法 → 判定）

### A. 入口与叙事壳（smoke + flow）
| ID | 验收点 | 方法 | 判定 |
|---|---|---|---|
| A1 | 加载/标题渲染（主视觉、无外部图/字体） | 真实打开；截图 | 标题可见、无 console error/外网 |
| A2 | 制作信息/同人声明/16+/AI 配音声明/版本 v2.0 | 真实点击 `title-about`，读取 `.v2-about` 文本；`title-ai-notice`/`title-fan-disclaimer`/`title-warning` | 含「AI」「同人」「16+」「v2.0」、制作名单；Esc/关闭可退 |
| A3 | 操作说明（桌面/触控） | 真实点击 `title-help` | 含键位/触控说明；关闭可退 |
| A4 | 声音开关/音量/配音开关持久化 | 真实点击 `title-sound-toggle`、`title-voice-toggle`；读 `meta.settings`；reload | 切换生效、`jp_v2_meta` 持久化、重载保持 |
| A5 | 选角 4 卡（肖像/中英名/定位/技能/被动/初始武器/难度） | 真实打开 `title-start`；遍历 4 卡 | 4 卡可见，选中态/详情正确；难度 3 档可切（`select-difficulty-*`） |
| A6 | 继续存档/覆盖确认/返回标题 | 真实开始一次→回标题→`title-continue`/`select-continue-save`；`select-confirm-*` | 存档摘要正确；继续进入章节卡而非序章；确认弹窗可取消/确认 |
| A7 | 序章（自动朗读 + 点击/空格/Enter 立即切） | 真实点击 `select-start`；截图；短等后点击 | 序章显示；配音 `prologue` 播放；点击后停声进章节卡 |
| A8 | 章节卡（自动朗读 + 点击/Space/`chapter-continue`） | 真实点击/空格；截图 | 章节卡显示；`chapter:N` 播放；进入游戏 HUD |
| A9 | 无外网/无 404/无 console error | CDP events 分析（每个脚本） | 0 外网、0 badStatus、0 error/exception |
| A10 | 首次进入教学/提示（若有 tutorial 覆盖） | 读 state/HUD/toast/dialogue | 教程提示出现且不阻塞 |

### B. Ch1 真实键盘 Grant 全流程（flow-keyboard）
| ID | 验收点 | 方法 | 判定 |
|---|---|---|---|
| B1 | 开局状态：角色/难度/章节/区域/时间/武器/弹药/应急针/HP/体力 | 真实选角开始；`getState` | Grant、day、pistol+hammer、hp100、syringes=2/3（按难度） |
| B2 | 真实移动（WASD）与碰撞；HUD 位置/指南针/目标 | 真实按键；读 player.x/y、HUD | 位移发生、不穿主要障碍、目标文本匹配 `main:1:ranger-radio` |
| B3 | 真实 E 交互 `main:1:ranger-radio`（护林站/老周） | teleport 近点→真实走近→真实 `E`；对话/朗读 | mainStep 1→2；无线电/对话；`rangerContacted` |
| B4 | 真实 E `main:1:paddock` → 风暴/入夜/T-Rex 出笼 | 同上 | `storm=true`、phase=night、`trex` 激活、HUD 夜间/风暴/危险提示；Boss 血条出现条件 |
| B5 | 夜间 T-Rex 追猎/危险方向/心跳/手电/视野 | 站在 T-Rex 巡猎路径近旁（真实等待/移动）；F 开关手电；读 dino state/aggro、HUD danger/boss、音频 duck/心跳 | 追猎状态出现；手电亮/灭与电量；夜间可见性/HUD 危险指示变化 |
| B6 | 真实战斗击杀（手枪/武器弱点/击杀计数/尸体/枪声噪音） | 真实鼠标瞄准或 `K` 自动瞄准开火；读 dino.hp、kills、尸体保留 | 目标 hp 下降→死亡；kills 增加；无 console error |
| B7 | 拾取（武器/弹药/材料/物品/日志） | 走近自动拾取 + 武器真实 `E`；读 inventory/reserve/materials/logs | 拾取生效、提示/音效、无重复 |
| B8 | 死亡→应急针自动复活（最近安全屋，保留弹药/物品/档案/节点；恐龙回位） | 真实被恐龙打到 HP≤0 或 `killPlayer()`；读 syringes、hp、位置、dinos | syringes-1；hp 满；安全屋复活；保留进度；追猎解除 |
| B9 | 硬核单命失败（0 针，死亡即失败） | 硬核难度真实开局 + `killPlayer()`（或真实死亡）；或 `showGameOver` | `gameover` 页；槽清空；meta 保留 |
| B10 | 安全屋（`ch1-ranger`/`ch1-shed`）：真实 E 进入面板、存档、休息、等待、补给、升级、制作 | 真实 E + 面板点击（`base-*`） | 面板打开；存档 `savedAt` 更新；升级/制作消耗材料并生效；`run.bases` 更新 |
| B11 | 制作（medkit/battery/decoy/trap/emergency_syringe/parts；workbench 限制/折扣） | 真实面板点击 + debug 材料补给前置 | 材料扣减、产物+1、等级门槛生效、不能制作武器/弹药 |
| B12 | 支线（Ch1 三条：接受/步骤/完成/奖励；NPC 获救） | 真实 NPC 对话选择（`dialogue-choice-*`）接受；真实 E 目标；返回交任务 | quest 状态 done；奖励入包；NPC rescued 驻留 |
| B13 | NPC 对话/选择（老周/小满；配音）；拒绝路径 | 真实接近 NPC→E→选项 | 对话显示/配音；拒绝后状态不入 active；无卡死 |
| B14 | 动态事件（Ch1 至少 2 类：如 storm_front / distress_call / supply_drop / pack_hunt） | 等待/触发 `triggerEvent(id)`；真实处理（拾取空投/避险） | 事件 banner/HUD event/日志；不永久毁基地/不强制必死；状态进 `run.events` |
| B15 | 电围栏/爆炸桶/陷阱/诱饵/信号枪（Ch1 至少 2 项） | 真实射击爆炸桶（鼠标瞄准）或电围栏触发；读 dino hp/状态 | 爆炸伤害/电击/陷阱禁锢/诱饵吸引生效；玩家自伤规则 |
| B16 | `main:1:breaker` → 供电恢复；`main:1:exit` → 章节完成→Ch2 卡 | 真实 E；观察章节切换 | powerOn=true；exit 后 1.2s+无线电播完→Ch2 章节卡→HUD |
| B17 | 三章衔接与状态延续（HP/弹药/物品/档案/节点/支线/基地不跨章/槽存档） | 读 run/state + 存档键 | 跨章保留约定项；基地独立；自动存档 |
| B18 | T-Rex Boss 击杀（HP 2600，弱点头/眼/心脏；重武器/环境） | 真实鼠标/`K` 持续射击 + 爆炸桶/电围栏辅助（可 debug 设 HP 加速最后一次击杀）；读 trexKilled/kills.trex/尸体 | Boss 击杀成功、播报/toast、`trexKilled=true`、尸体保留；无 error |
| B19 | 结束：登船 `main:3:boat` → 结局；结局自动朗读、停止/重播、底栏按钮；再玩一次（同名新局）；换角色 | Ch3 真实走到 boat；结局真实点击 | 结局页正确；语音自动/停止；replay 从 Ch1 开始新局；select-other 到选角 |
| B20 | 全程 0 死亡/0 debug 回退统计（或如实记录） | bot 记录 | 报告如实列出 deaths/falls/耗时 |

### C. Ch2 / Ch3 关键流程（flow-keyboard + world-systems）
| ID | 验收点 | 方法 | 判定 |
|---|---|---|---|
| C1 | Ch2 `lobby`（林岚）→`power`→`terminal`→`exit`；T-Rex/迅猛龙/双脊龙分布；主控数据/码头通道 | 真实走到/E（可 teleport 加速）；读 mainStep/flags | 4 步依次完成；章节结束→Ch3 卡 |
| C2 | Ch2 安全屋（`ch2-lobby`/`ch2-security`）、NPC 林岚支线 3 条、事件（power_out/fence_fault/pack_hunt 等） | 真实面板/对话/E；triggerEvent 抽样 | 状态/奖励/事件正确 |
| C3 | Ch3 `lure`（阿海）→`breaker`→`console`（乱斗/破晓）→`gate`→`boat`；猛龙/T-Rex 乱斗；电围栏/诱饵 | 真实走到/E + 战斗；读 phase/dawn/dinos | 步骤完成、dawn、乱斗激活、Boss 出现、登船 |
| C4 | Ch3 安全屋（`ch3-lure`/`ch3-dock`）、阿海支线 3 条、Ch3 事件、林岚无线电 | 真实对话/E/triggerEvent | 状态/奖励正确 |

### D. 真实触控 Sattler 全流程（flow-touch，844×390 + `?touch=1`）
| ID | 验收点 | 方法 | 判定 |
|---|---|---|---|
| D1 | 触控标题/选角/角色卡/难度/开始/序章/章节卡（tap） | CDP touch；截图 | 全部可点、热区 ≥44、无溢出 |
| D2 | 左摇杆移动；右摇杆推离自动开火 + 辅助瞄准；真实移动位移/击杀 | 多点触控 `sticks`/`stick` | 位移发生；开火命中；目标 hp 下降→死亡 |
| D3 | 触控按钮：交互 `touch-interact`、闪避 `touch-dodge`、换弹 `touch-reload`、技能 `touch-skill`、手电 `touch-flashlight`、医疗 `touch-medkit`、切枪 `touch-switch`、暂停 `touch-pause` | 真实 tap + 读 state | 各动作生效（冷却/弹药/电量/HP/武器切换） |
| D4 | 三章主线真实触控交互（E 等价 `touch-interact`）→结局 | 触控走到/E/战斗；teleport 仅加速 | Ch1→Ch2→Ch3→结局；Sattler 结局标题正确 |
| D5 | 触控暂停各 tab 可滚动/可点；档案朗读；设置；退出 | 真实 tap；溢出检查 | 无溢出、可读、可操作 |
| D6 | 844×390 无横向溢出；控制/文本不遮挡关键区；HUD 关键信息可读 | overflow + 截图 + 命中 | 溢出 ≤1px；按钮命中自身 |
| D7 | 触控战斗/死亡/应急针/安全屋面板 | 真实触控 + 状态 | 与键盘口径一致 |

### E. 战斗/系统专项（combat-systems）
| ID | 验收点 | 方法 | 判定 |
|---|---|---|---|
| E1 | 6 武器：切换（Q/1/2/3）、弹匣/备弹、换弹（R/自动）、干火、射速/后坐/噪音 | 真实键鼠；读 weapons/reserve/reloading | 切枪/换弹/弹药扣减/干火提示正确 |
| E2 | 准星/瞄准（鼠标世界坐标）/辅助瞄准开/关/纯键盘自动锁定 | 真实鼠标移动/开火；`aimAssist` 设置切换；`K` | 准星跟随、辅助开启时角度吸附、关闭后不吸附 |
| E3 | 弱点/伤害差异（pistol vs rifle、Grant +15%、Muldoon +15%、T-Rex 弱点头） | 真实射击 + 读 dino.hp；对比角度/武器 | 弱点倍率生效、角色被动生效 |
| E4 | 体力：冲刺耗体力/耗尽/恢复；闪避耗体力+无敌帧 | 真实 Shift/W + 读 stamina；Space | 数值变化符合 DATA；无穿墙 |
| E5 | 手电/电池/夜间视野；关灯潜行/草丛隐藏 | F 切换、读 flashlight/battery/hidden；读 HUD | 手电耗电/电池补充；隐藏条件生效 |
| E6 | 技能 4 角色：Grant 足迹直觉/Sattler 急救/Malcolm 诱饵/Muldoon 陷阱 | 分别 startRun 4 角色 + 真实 X；读 CD/状态/效果 | CD/效果/被动生效；无 error |
| E7 | 恐龙 AI/追猎：视线/声音/嗅觉；T-Rex/迅猛龙追猎、撞毁可破坏物；受伤跛行/逃窜/狂暴；麻醉/电击/陷阱非致命 | 真实战斗/观察 + debug spawnDino 定点；读 state | 状态转换合理；可击杀/可制服；无卡死 |
| E8 | 环境：爆炸桶（范围 170/对恐龙 120/对玩家 80）、电围栏/电闸、陷阱、诱饵、信号枪照明/引燃、可破坏掩体 | 真实射击/触发；读 dino hp / player hp / 状态 | 伤害/效果符合 DATA；玩家自伤/燃烧规则 |
| E9 | 死亡/应急针/硬核/检查点：HP≤0 消耗针→安全屋复活；针耗尽→失败；硬核 0 针；从安全屋/章节存档继续 | 真实死亡/`killPlayer`；读 syringes/hp/位置；重载 | 复活保留约定项；失败清槽；硬核死亡即失败；读档正确 |
| E10 | 4 角色差异化（初始武器/技能/被动/无选角之外登场） | 4 角色 startRun 检查 | 与 DATA/设计一致 |

### F. 探索/经济/任务（world-systems）
| ID | 验收点 | 方法 | 判定 |
|---|---|---|---|
| F1 | 暂停-地图：迷雾/玩家/主目标/安全屋/已发现 POI；不显示恐龙头部；指南针指向 | 真实暂停→`pause-tab-map`；读 `mapDebug`/HUD markers；截图 | 地图绘制、迷雾更新（探索后 bits 变化）、标记合理 |
| F2 | 暂停-任务日志：进行中/已完成/失败/错过；追踪切换 | 真实 tab/`pause-track-*`；读 sideQuests | 状态与步骤显示正确；追踪影响 HUD |
| F3 | 暂停-图鉴档案：9 档案/6 日志/8 结局/NPC；未解锁态；阅读；朗读/停止；关闭 | 真实 tab/`pause-open-archive-*`/`archive-*`；读 state | 列表正确；阅读器可滚动；朗读 `archive:<id>` 播放/停止；关闭停声 |
| F4 | 暂停-背包：武器/弹药/耗材/材料/应急针 | 真实 tab；读 DOM/state | 与 run 数据一致 |
| F5 | 暂停-设置：音量/静音/配音/辅助瞄准；持久化 | 真实操作 `pause-setting-*`/`pause-setting-volume`；reload | 设置写入 meta 并生效（duck/静音/辅助） |
| F6 | 暂停-操作说明；继续/重开本章/返回标题（含确认）；Esc/P 暂停；M 地图 | 真实按键/点击 | 弹窗/确认/恢复正确；重开本章保留本章进度语义（按实现） |
| F7 | 安全屋 7 类升级（lights/barricade/medical/workbench/storage/radio/bed）L1–L3 效果与消耗（含部件、L3 折扣、材料不足原因） | 真实面板 + debug 材料/部件；逐项升级；读 run.bases/效果 | 等级/消耗/效果/门槛正确；不可升时禁用+原因 |
| F8 | 制作 7 配方与工作台门槛/高级配方/应急针未满限制 | 真实面板 + debug 材料 | 可制作/禁用/扣减/产物正确 |
| F9 | 安全屋动作：存档/休息（回血）/等待至黄昏/天亮/补给（有限）/应急针补满/被救 NPC 增益 | 真实点击 `base-*`；读 state/time | 血/时间/补给/存档变化正确；等待条件限制 |
| F10 | 9 支线（Ch1/Ch2/Ch3 各 3）：接受/拒绝/步骤/完成/奖励/失败/错过/NPC 结局；不卡主线、不影响档位 | 真实对话/E + debug 加速（completeQuest 仅作对照）；读 sideQuests/npcs | 状态机正确；奖励入包；章节结束 missed/left 规则；主线可继续 |
| F11 | 4 NPC：对话/肖像/配音/选择/驻留增益；未选主角不登场 | 真实接近 E；读 npcs/dialogue | 对话/选择/状态正确；增益生效 |
| F12 | 动态事件 8 类：触发/公告/处理/冷却/安全阀（不永久毁基地、不强制必死、一次一个、存读档一致） | 真实等待部分 + `triggerEvent` 抽检 6–8 类；存档/读档 | 事件状态/效果/记录正确；无叠加/无卡死 |
| F13 | 昼夜：Ch1 日→风暴夜（paddock）；Ch2 整夜；Ch3 黎明前→破晓（console）；HUD 时钟/阶段/光照变化 | 真实推进 + 截图；读 phase/clock/darkness 渲染 | 阶段/时钟/视觉变化符合设计 |
| F14 | 探索：POI 发现/迷雾/日志 6 条/档案 9 份/节点 12（当前角色 3）/隐藏路线/补给箱 | 真实探索 + debug 定位；抽检各章 | 收集入 codex/run；地图/图鉴更新 |
| F15 | 失败/错过结算：章节结束未完成支线 missed、NPC left/missing、已接受失败 failed；不卡主线 | 真实章节结束 + 构造未完成支线；读 npcs/sideQuests/结局附记 | 状态正确；结局附记按击杀/NPC 变化 |

### G. 8 结局矩阵与失败（endings）
| ID | 验收点 | 方法 | 判定 |
|---|---|---|---|
| G1 | `dawn`：3/3 节点；`survivor`：任一缺失；4 角色 × 2 = 8 | `showEnding(char, tier, {nodes})` 矩阵 + 真实通关结局（Grant） | 8 页标题/副题/引语/正文/附记/统计/结局卡正确；tier 标签正确 |
| G2 | 结局页：自动朗读 + 停止/重播；`ending-replay`/`ending-select`/`ending-title` 均停声；语音关闭时禁用提示 | 真实点击；读 voice/state/DOM | 语音/按钮/跳转正确；meta.endings/codex 解锁 |
| G3 | 失败结算：`showGameOver`（原因文案/统计/槽清空/重试/换角色/回标题）+ 真实 0 针死亡 | debug + 真实死亡路径 | 失败页正确；清槽；重试新局；meta 保留 |
| G4 | 再玩一次（同名新局 Ch1）/换角色（选角）/返回标题；存档槽清理；`?reset=1` 清空 meta+槽；meta 持久化 | 真实点击 + 重载/`?reset=1` | 行为与存储正确 |

### H. 配音（voice）
| ID | 验收点 | 方法 | 判定 |
|---|---|---|---|
| H1 | 252 条 manifest：key 覆盖（219 SCRIPT + 1 prologue + 3 card + 12 node + 8 ending + 9 archive）、文件存在、HTTP 200、非空、总大小/时长与 `docs/v2/VOICE.md` 一致、无外链 | 单测/脚本 + 浏览器 fetch 实测 | 252/252 存在且 200；统计一致；dist 120?（v2 版路径 voice-v2） |
| H2 | 实播抽检：prologue、chapter:1..3、ending 4 角色/2 档抽样、radio 每章多句、npc、event、node、archive | 真实流程触发 + debug `voice` 读取 + 探针（fetch/decode/duck） | key 正确、播放/结束/停声、duck 生效并恢复 |
| H3 | 开关：标题/暂停/设置 `voiceEnabled`；关闭后不播、按钮提示、存档记忆；重开恢复 | 真实切换 + 重载 | 行为正确、meta 持久化 |
| H4 | 停声路径：暂停/死亡/切章/回标题/结局按钮/档案关闭/阅读器切档案 | 真实触发 + voice 状态 | 立即停声、无幽灵播放、duck 恢复 |
| H5 | 无外网/无 404/无错误；`voice-v2` 资产 200、decode 失败 0 | events + probe | 0 外网/0 bad/0 error |

### I. 移动端与可访问性（flow-touch + 专项）
| ID | 验收点 | 方法 | 判定 |
|---|---|---|---|
| I1 | 844×390 标题/选角/序章/章节卡/暂停/基地/地图/图鉴/档案/结局/失败无溢出、无遮挡关键按钮 | overflow + 截图 + 命中 | 溢出 ≤1px；关键按钮命中自身；可滚动区可用 |
| I2 | 触控热区 ≥44px（HUD 按钮/摇杆/暂停/面板按钮/结局/失败/档案） | rect + hitTest | 尺寸/命中达标 |
| I3 | 竖屏提示/旋转；安全区；文本可读（字号/对比） | 视口切换 + 截图 | 竖屏提示出现；关键文本可读（目检） |
| I4 | 触控控件仅在触控/`?touch=1` 显示；桌面不显示 | DOM 检查 | 正确显示/隐藏 |
| I5 | 关键截图 `docs/screenshots/v2-*.png` | 见 §4 | 存在且内容正确 |

### J. 构建/预览/存档
| ID | 验收点 | 方法 | 判定 |
|---|---|---|---|
| J1 | `typecheck` 0；全量单测（content/economy/progression/audio/engine/maps）全绿 | 运行命令 | 全绿并记录计数 |
| J2 | `preview:v2`（4174）：加载/标题/键盘开局/HUD/暂停/刷新继续/手机/无外网/404 | `preview-smoke.mjs` | 全通过；资源 hash 记录 |
| J3 | 最终 4173：同 J2 + 截图核验；LAN 可达（`0.0.0.0` 绑定/本机 IP 访问） | 复跑 preview-smoke + curl | 通过；记录构建 hash |
| J4 | 存档：`?reset=1` 清空；槽清除；meta 保留；自动存档点（章节开始/安全屋/章节结束/退出刷新） | 真实流程 + 重载 | 与设计 §3 一致 |

## 4. 截图清单（`docs/screenshots/v2-*.png`，按最终可用性取舍）

| 文件 | 内容 |
|---|---|
| `v2-01-title.png` | 标题（主视觉/按钮/AI/同人/版本） |
| `v2-02-about.png` | 制作信息与声明 |
| `v2-03-select.png` | 选角（4 卡/难度/初始武器） |
| `v2-04-prologue.png` | 序章 |
| `v2-05-chapter-card.png` | 章节卡（Ch1） |
| `v2-06-ch1-day.png` | Ch1 日间玩法/HUD/武器 |
| `v2-07-ch1-combat.png` | 武器/击杀/战斗（或爆炸桶） |
| `v2-08-ch1-night-trex.png` | Ch1 夜间 T-Rex/追猎/Boss 血条 |
| `v2-09-safehouse-base.png` | 安全屋基地面板（升级/制作） |
| `v2-10-pause-map.png` | 暂停-地图 |
| `v2-11-pause-codex.png` | 暂停-图鉴/档案阅读 |
| `v2-12-sidequest-npc.png` | 支线/NPC 对话选择 |
| `v2-13-ch2.png` | Ch2 游客中心（夜） |
| `v2-14-ch3.png` | Ch3 诱饵站/码头（乱斗/破晓） |
| `v2-15-ending.png` | 结局页（朗读按钮/统计） |
| `v2-16-gameover.png` | 失败结算 |
| `v2-17-mobile-hud.png` | 手机 HUD/触控 |
| `v2-18-mobile-pause.png` | 手机暂停/地图 |
| `v2-19-mobile-ending.png` | 手机结局 |
| `v2-20-trex-boss.png` / `v2-21-craft.png` 等按实际增补 | 视证据而定 |

> 截图统一由终构建（4174/4173）或冻结源码（5174）产出；过程截图放 `artifacts/qa-v2/shots/**`。

## 5. 缺陷分级与报告口径

- **P0**：无法加载/启动、核心流程无法完成、存档损坏/丢失、白屏/崩溃、严重外网/资源 404、数据丢失。
- **P1**：主流程/结局/失败/存档/触控关键路径阻断或错误结果；核心战斗/安全屋/支线不可用；严重溢出/遮挡导致无法操作；语音/duck 明显错误。
- **P2**：非阻断功能缺陷、显著视觉/布局/文案问题、状态不一致、性能明显问题。
- **P3**：轻微视觉/文案/一致性/体验建议、debug 接口偏差、可访问性小项。
- **Artifact（非缺陷）**：QA 脚本/启发式/探针/环境（并发页面、低帧率）导致的误报或计数偏差，须记录原因与修正。
- 报告字段：套件/用例 ID、结果、实测数据、证据路径；未验证项、未重跑项、已知限制（真机/听感/长时/性能）如实列出；`P0/P1` 在交付前必须为 0 或经 lead 明确豁免。

## 6. 排期与依赖（动态更新）

| 时间 | 事项 | 状态 |
|---|---|---|
| 15:00–15:20 | 读设计/契约/main/engine；建 `tests/v2/lib/qa.mjs`；写本计划；`smoke.mjs` 骨架 | 进行中 |
| UI/`screens.ts`/`ui.css` 落盘（ETA 10–20 min） | 5174 可加载；跑 smoke；抓首轮 bug 报 lead | 等待 |
| UI 稳定后 | `flow-keyboard` → `flow-touch` → `combat-systems` → `world-systems` → `endings` → `voice`；截图 | 待跑 |
| lead `build:v2` → 4174 | `preview-smoke`（4174） | ✅ 39/39（含 4173；终构建 `CknsNvWg`） |
| lead 最终 `build` → 4173 | 复跑 `preview-smoke`（4173）+ 终截图 | ✅ 39/39 + 34 张 `docs/screenshots/v2-*.png` |
| 最终 | 全量复跑、`docs/qa/V2_REPORT.md`、收尾 | ✅ 见 `docs/qa/V2_REPORT.md`（PASS；P0=0、P1 已清零；未跑/口径见报告 §6–§7） |

**风险/说明**：v2 地图 5000×2800，真实步行全程耗时长——bot 采用「真实移动+真实 E/触控完成核心交互；teleport 仅作赶路加速」并在报告如实记录；T-Rex 击杀（HP 2600）在真实射击验证后允许用 debug 降低剩余血量以控制时长，并单列「真实击杀 vs 加速」口径；UI 样式/布局可能在落盘首轮后调整，届时同步更新选择器与截图。
