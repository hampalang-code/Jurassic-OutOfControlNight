# 《侏罗纪公园：失控之夜》v2.0

> **JURASSIC PARK: NIGHTFALL — 2.0 写实生存重构**
>
> 原创非商业同人 2.5D 恐龙生存冒险。风暴登陆，围栏失守；天亮之前，把人带回来。
>
> **4 名可玩角色 · 3 章 · 6 种恐龙（含可击杀霸王龙）· 3 张半开放大地图 · 8 结局 · 9 支线 · 4 NPC · 252 条全量配音**

> **仓库状态（2026-12-21）**：`main` = **已验收 v2.0** + **动作打磨首轮**（代码动效层，试玩版、未打 tag；4174 = `index-B7fFKg0k.js`）。**`tag v2.0`** = 已验收 v2.0（`index-CknsNvWg.js`，4173）；`tag v1.1-classic` = v1.1 经典版。动作第二轮（补帧 / UI 转场 / 音效）与 `v2.0.1` 待试玩反馈，详见 **[docs/v2/MOTION.md](docs/v2/MOTION.md)**。

> **画风 Skill**：本作画风已抽成可复用 skill **`nightfall-art-style`**（落地页 / 应用 / 游戏三示例 + 零依赖 CSS/Canvas 工具箱）；入口 **[skills/nightfall-art-style/SKILL.md](skills/nightfall-art-style/SKILL.md)**，示例索引 **[examples/index.html](skills/nightfall-art-style/examples/index.html)**。本地已安装到 `~/.dsh/skills/nightfall-art-style`，可用 `/nightfall-art-style <需求>` 调用。

![标题画面](docs/screenshots/v2-01-title.png)

> **16+ 写实生存惊悚提示**：本作包含枪击、爆炸、恐龙受伤与死亡演出、血迹/尸体与角色死亡（生存难度消耗应急针复活；硬核难度倒下即结束）。不含肢解、虐杀与折磨特写；孩子（蒂姆、莱克斯）与同伴不会死亡。
> **配音声明**：252 条人声全部由构建期 Edge TTS 神经网络语音合成（AI 合成，非真人，不模仿任何演员），随游戏本地打包，运行时无外部请求。
> **同人声明**：非商业同人致敬作品，与 Universal Pictures、Amblin Entertainment 及相关权利人无关；全部美术、音乐、文本、配音脚本均为原创，不含电影片段、台词、配乐、演员肖像或官方标识。


### 画面预览

| | |
|---|---|
| ![标题](docs/screenshots/v2-01-title.png) **标题：暴风雨夜 NUBLAR 围栏区（AI 配音 / 16+ / 同人声明）** | ![选角](docs/screenshots/v2-03-select.png) **选角：4 角色 · 技能/被动/初始装备 · 生存/硬核** |
| ![序章](docs/screenshots/v2-04-prologue.png) **序章：风暴夜（自动朗读 + 可跳过）** | ![章节卡](docs/screenshots/v2-05-chapter-card.png) **章节卡：第一章 围栏之外** |
| ![第一章 白昼](docs/screenshots/v2-06-ch1-day.png) **第一章 白昼：雨林与围栏区自由探索** | ![霸王龙追猎](docs/screenshots/v2-08-ch1-night-trex.png) **霸王龙出笼：Boss 血条 · 追猎 · 镜头拉远** |
| ![击杀霸王龙](docs/screenshots/v2-07-ch1-trex-kill.png) **击杀霸王龙：尸体 · 血渍 · 掉落 · 统计** | ![安全屋](docs/screenshots/v2-09-safehouse-base.png) **安全屋：升级 7 类 · 制作 7 配方 · 休息/等待/补给/存档** |
| ![暂停地图](docs/screenshots/v2-10-pause-map.png) **暂停 · 探索地图（迷雾/标记/目标/图例）** | ![NPC 对话](docs/screenshots/v2-12-sidequest-npc.png) **NPC 对话：立绘 · 打字机 · 自动朗读 · 选项** |
| ![第二章](docs/screenshots/v2-13-ch2.png) **第二章 夜：游客中心** | ![第三章乱斗](docs/screenshots/v2-14-ch3-brawl.png) **第三章 破晓：乱斗（真实通关，HP 30/100）** |
| ![第三章 T-Rex 与迅猛龙](docs/screenshots/v2-ch3-dawn.png) **第三章 破晓：诱饵站 T-Rex 与迅猛龙群（Boss 构图）** | ![收集/事件](docs/screenshots/v2-21-event-supply-drop.png) **动态事件：空投补给（图鉴/档案/战斗/基地截图见 docs/screenshots/v2-*.png）** |
| ![结局](docs/screenshots/v2-15-ending-grant-dawn.png) **结局：8 张结局卡 · 附记 · 数据 · 自动朗读** | ![失败](docs/screenshots/v2-16-gameover-hardcore.png) **失败结算：槽清空 · 重试/换角色/标题** |
| ![手机 HUD](docs/screenshots/v2-17-mobile-hud.png) **手机 844×390 触控 HUD（左摇杆 + 右摇杆 + 9 键）** | ![手机暂停](docs/screenshots/v2-18-mobile-pause.png) **手机暂停：地图/日志/图鉴/背包/设置** |

> 截图来自最终构建实际运行（1440×900 桌面 / 844×390 触控），由独立 QA 在 4173 终构建链路采集，共 34 张精选（`docs/screenshots/v2-01..34-*.png`）；更多证据见 `docs/qa/V2_REPORT.md` 与 `artifacts/qa-v2/**`。

---

## 1. 立即开始

### 从 GitHub 获取并本地运行

```bash
git clone https://github.com/hampalang-code/Jurassic-OutOfControlNight.git
cd Jurassic-OutOfControlNight
./scripts/pnpm install
./scripts/pnpm build && ./scripts/pnpm preview   # → http://127.0.0.1:4173/（v2.0）
# 可选：动作首轮试玩（dist-v2 → 4174）
./scripts/pnpm build:v2 && ./scripts/pnpm preview:v2
```

> 需要 Node.js 22 + pnpm（`./scripts/pnpm` 会优先使用 mise Node 22，也可直接用 `pnpm`）。`dist/`、`dist-v2/`、`artifacts/`、`node_modules/` 不入库（见 `.gitignore`）。

构建机上的运行中预览（**仅在构建机同一 Wi-Fi 可用**；DHCP 变更后请替换 IP）：

| 入口 | 地址 | 说明 |
|---|---|---|
| 本机 v2.0 | <http://127.0.0.1:4173/> | **已验收 v2.0**（tag `v2.0`，`index-CknsNvWg.js`） |
| 局域网 v2.0 | **<http://192.168.31.5:4173/>** | 手机横屏加 `?touch=1` |
| 动作首轮试玩 | <http://192.168.31.5:4174/> | `dist-v2`（`index-B7fFKg0k.js`）：v2.0 + 首轮代码动效层，**试玩版** |

- 手机/平板：使用横屏（推荐 844×390 及以上）；访问 `http://192.168.31.5:4173/?touch=1` 可强制显示触控控件。
- 重置本地存档：访问 `?reset=1`（清除角色存档与图鉴/结局进度；或浏览器开发者工具清 `localStorage` 的 `jp_v2_*`）。
- 首次点击/按键后才会解锁 WebAudio（浏览器策略）；标题页右上角可切换「配音 / 声音」；暂停→设置可调音量/静音/配音/瞄准辅助。
- 运行环境：桌面 Chrome / Edge / Safari 16+ / Firefox 近两年版本，或近 3 年手机浏览器；需 WebGL2。**运行时无外网请求、无 CDN、无外部字体/图片**。
- 安全提示：预览服务无鉴权，仅用于可信内网演示，请勿在公共 Wi-Fi 长期开放。若 DHCP 改了 IP，用 `ipconfig getifaddr en0` 查看后替换上表 IP。

```bash
./scripts/pnpm build       # tsc + vite build → dist/（v2.0）
./scripts/pnpm preview     # 0.0.0.0:4173
./scripts/pnpm dev         # 开发服（默认 5173，HMR）
./scripts/pnpm test        # 406 个单测/模拟（v2.0 的 399 + 动作首轮 7；见 §9.1）
./scripts/pnpm typecheck   # tsc --noEmit
# 动作首轮试玩预览
./scripts/pnpm build:v2 && ./scripts/pnpm preview:v2   # dist-v2 → 0.0.0.0:4174
```

> 注：仓库使用 `./scripts/pnpm`（mise Node 22 + pnpm 的便携包装；无 mise 时回退到 PATH 上的 `pnpm`/`corepack`）。若直接 `pnpm`/`npm` 在别的 Node 版本下构建失败（Rollup 原生绑定），请改用 Node 22。

---

## 2. 这一版改了什么（对照你的要求）

| 你的要求 | v2.0 落地 |
|---|---|
| **恐龙模型更真实、整体更写实** | 全新原创程序化 Canvas 写实电影风美术：6 种恐龙 132 帧（T-Rex 800×550 重绘头骨/牙列/鳞片/湿反光/伤口/瘸行/死亡）、4 英雄 80 帧（13 动作 + 6 武器瞄准 + 肖像）、4 NPC 40 帧、84 个精细道具、3 张 0.5px/单位手绘地面、8 张 1600×900 主视觉 + 48 图标 + 8 张结局卡。**这是 2D 电影感插画写实，不是照片/3D 渲染**（见 §11）。 |
| **场景更大、可自由探索冒险** | 3 张半开放大地图（Ch1 5000×2800、Ch2 4800×2700、Ch3 5000×2800，三图合计约 41M 平方单位，约为 v1.1 三图合计（10.5M）的 3.9 倍）：1157 个道具、390 个障碍、120 个可拾取点、6 个安全屋、4 个 NPC、9 条支线、24 个动态事件、6 个恐龙巢、66 个藏身点、177 个地标锚点。非任务区域有武器/弹药/材料/档案/日志/节点/巢穴/伏击/空投/求救/营地袭击。 |
| **恐龙追击更紧迫** | 视野/听觉/嗅觉（噪声、气味追踪、夜雨衰减）、追猎状态与危险指示、心跳/追猎音乐、T-Rex 破掩体/咆哮/踩踏震屏、Boss 血条与**镜头自动拉远+朝霸王龙构图**、红边危险暗角、Boss 怒态（<45% HP 加速+更频繁咆哮）、暴雨雷电、追猎中可甩脱/藏身/诱饵/信号枪/陷阱/电围栏/爆炸桶。 |
| **生命值、会死亡、恐龙可被击毙** | 玩家 HP 100 + 体力；生存难度 2 支应急针（医疗 L2 可到 3），倒下在最近安全屋醒来（消耗 1 支）；硬核单命 0 支，倒下即结束并清空该角色槽（图鉴/结局保留）。6 种恐龙全部可击杀；T-Rex 2600 HP、头部/正面胸腹弱点、麻醉/陷阱/围栏/爆炸桶/多武器；击杀有尸休、血渍、掉落、图鉴/结局统计。 |
| **武器系统 + 野外捡取** | 6 武器：9mm 手枪、泵动霰弹枪、狩猎步枪、麻醉枪、信号枪、电击器（+地质锤工具）；2 主武器槽 + 1 工具槽；弹匣/备弹/换弹/切枪/后坐力散布/弱点倍率；**120 个野外缓存**含 6 武器×3、5 弹药×3 套、5 材料、消耗品与基地部件；武器不制作、不改造、无耐久（按锁定设计）。 |
| **白天与夜晚、夜晚视野更小** | Ch1 白昼→风暴入夜（22:10）、Ch2 全夜、Ch3 黎明前→破晓；夜晚可见半径 285（白天无限制）、镜头拉近（660→560）、手电锥（耗电，电量 0 自动灭；开手电更易暴露）；地图灯/应急灯/升级安全屋灯；安全屋床 L2 可等待至黄昏/天亮（不能跳过主线危机）；夜行恐龙更活跃、潜行更有效。 |
| **更写实的风格与 UI** | 全新暗调电影感 UI：墨绿/炭黑/骨白/琥珀/血红、宋体标题+无衬线正文；标题/选角/序章/章节卡/结局/失败全屏重做；HUD 信息密集但分区清晰；暂停含探索地图（迷雾/标记/已探索）、任务日志、图鉴/档案、背包、设置、操作说明；安全屋面板（升级/制作/休息/等待/存档/补给）；档案朗读；触控摇杆+9 键。 |
| **写实音频** | 原创 WebAudio 实时合成：12 个音乐 mood（新增 day/night/safehouse/boss/dawn）+ 56 个 SFX（新增 25 个写实枪声/换弹/命中/恐龙吼叫/死亡/爆炸/制作/升级/存档/空投/木裂等）；雨/风暴/雷/心跳/危险层；语音 duck；**无采样、无外链**。 |

**保留并强化的 v1.1 优点**：4 角色 3 章 8 结局骨架、9 档案/12 节点/6 日志的收集结构、全量中文配音（252 条，12 声部，AI 合成声明）、双端操作（桌面键鼠 + 手机触控）、原创非商业同人边界与 16+ 克制表达。**v1.1 经典版**完整保存在 git tag `v1.1-classic`（源码/构建/旧文档/旧 QA 证据）。

---

## 3. 操作

### 3.1 桌面（键鼠 / 纯键盘均可）

| 操作 | 键位 |
|---|---|
| 移动 | `WASD` / 方向键 |
| 瞄准 | 鼠标移动（默认开启瞄准辅助：悬停恐龙身体自动吸附；可在暂停→设置关闭） |
| 开火 / 近战 | 鼠标左键；纯键盘 `K`（自动瞄准最近威胁） |
| 交互（拾取/开关/对话/安全屋/登船） | `E` |
| 冲刺 / 闪避 | `Shift` / `Space`（消耗体力；闪避有无敌帧） |
| 换弹 / 切枪 | `R` / `Q`（或 `1` `2` `3` 直切主武器 I / II / 工具） |
| 手电 | `F`（耗电；夜间增加暴露） |
| 医疗包 / 电池 / 诱饵 / 陷阱 | `H` / `B` / `G` / `T` |
| 角色技能 | `X` |
| 暂停/菜单 | `Esc` / `P` |
| 地图/日志/图鉴/背包/设置 | 暂停后左侧标签；`Esc` 继续 |

### 3.2 手机 / 平板（横屏）

- 左摇杆移动；右摇杆瞄准（推离 ≥0.28 自动开火）；右侧 9 键：交互、开火、闪避、换弹、技能、切枪、手电、医疗、冲刺；左上/右上：暂停、目标与危险指示。
- 触控面板内按钮 ≥44px；844×390 无横向/纵向溢出；触控走 `?touch=1` 可强制显示。
- 触控建议：左手拇指移动、右手拇指瞄准/开火；`触控交互` 用于拾取/对话/进安全屋/登船；`触控暂停` 打开地图/背包/设置。

### 3.3 角色与初始装备

| 角色 | 定位 | 主动技能（X） | 被动 | 初始装备 |
|---|---|---|---|---|
| 艾伦·格兰特 Alan Grant | 古生物学家 | 足迹直觉：6.5 秒标记 900 内恐龙/巢穴/足迹，CD 18s | 古生物学的眼睛：命中恐龙弱点 +15% | 9mm 手枪 + 地质锤（备弹 36） |
| 艾莉·萨特勒 Ellie Sattler | 古植物学家 / 医疗顾问 | 战地急救：立刻回复 35 生命、止血并短暂提升移动速度，CD 25s | 急救训练：医疗包效果 +10；应急针复活额外 +10 生命 | 9mm 手枪 + 电击器（备弹 36） |
| 伊恩·马尔科姆 Ian Malcolm | 混沌学家 | 混沌诱饵：丢出诱饵，吸引 800 范围内恐龙 6 秒，CD 20s | 混沌理论：15% 概率闪避伤害；制作时有概率省 1 份材料 | 信号枪 + 9mm 手枪 + 地质锤 |
| 罗伯特·穆尔多 Robert Muldoon | 猎场看守 | 猎场陷阱：在脚下布置陷阱（60 伤害 + 禁锢 3 秒），CD 20s | 猎场看守：对恐龙伤害 +15%；换弹时间 -15% | 狩猎步枪 + 9mm 手枪 + 地质锤 |

> 数值以 `src/v2/game/data.ts` 为准（上表为设计摘要；如技能冷却/具体数值有微调以代码为准）。

### 3.4 难度

| 难度 | 应急针 | 死亡 | 说明 |
|---|---|---|---|
| 生存 SURVIVAL | 2 支（医疗 L2 后上限 3） | 消耗 1 支，在最近安全屋醒来：回复 80 HP（Sattler +10；医疗 L2 +15；上限 100）并获得 2.4 秒无敌；针尽则失败并清槽 | 推荐首次游玩；安全屋可补给/休息/制作 |
| 硬核 HARDCORE | 0 支 | 倒下即结束并清空角色槽；图鉴/结局保留 | 追求紧张感；需善用安全屋/闪避/潜行/诱饵 |

存档：每角色 1 槽（4 槽）+ 全局 `jp_v2_meta`（结局、图鉴、设置、最近角色/难度）；自动存档点：章节开始、安全屋（进入与操作）、章节完成；死亡**不回滚**；硬核失败清槽。继续游戏从最后存档点开始，已解锁档案/日志/节点/支线状态/基地升级保留。

---

## 4. 三章、三张地图

| 章 | 区域 | 时间 | 地图 | 主线步骤 | 区域特色 |
|---|---|---|---|---|---|
| 第一章「围栏之外」 Beyond the Fence | 雨林与围栏区 | 白昼 16:20 → 风暴入夜 22:10 | 5000×2800 | 护林站求援 → 检查围栏控制箱（风暴/入夜/T-Rex 出笼）→ 恢复围栏区供电 → 前往游客中心 | 护林站/小满饲喂站/旧观察哨/无线电塔/维护站/围场/溪谷/霸王龙围场；老周、小满；2 安全屋 |
| 第二章「闭园之后」 After Hours | 游客中心 | 全夜 22:10–04:30 | 4800×2700 | 进入游客中心 → 恢复主配电 → 读取实验室终端 → 前往码头 | 大厅/前台/厨房/档案室/实验室/控制室/医疗室/保安室/车库/庭院/后场；林岚；2 安全屋；营地袭击等事件 |
| 第三章「破晓之前」 Before Dawn | 诱饵站与码头 | 黎明前 04:30 → 破晓 05:50 | 5000×2800 | 到达诱饵站 → 恢复诱饵站电力 → 启动诱饵广播（破晓/乱斗/T-Rex 与迅猛龙）→ 打开码头闸门 → 登船离岛 | 广播塔/乱斗场/维护场/码头/栈桥/晨星号；阿海；2 安全屋；T-Rex 与迅猛龙乱斗、电围栏、爆炸桶、登船结局 |

每图均有：2 安全屋、2 个普通恐龙巢（迅猛龙/双脊龙）、1 个 T-Rex Boss、6 武器缓存、5 弹药缓存（多份）、5 材料缓存、消耗品/基地部件、2 档案 + 2 日志 + 4 个人节点、支线交互点、动态事件锚点。
地图布局/坐标/ID 全表见 [`docs/v2/MAPS.md`](docs/v2/MAPS.md)。

---

## 5. 生存系统

### 5.1 武器（6）与工具（2）

| 武器 | 伤害/弹匣/备弹 | 特点 |
|---|---|---|
| 9mm 手枪 | 16 / 12 / 72 | 初始武器；稳定、弹药多；弱点 ×2.0 |
| 泵动霰弹枪 | 11×5 弹丸 / 5 / 24 | 近距爆发、大散布；弱点 ×1.7；枪声大 |
| 狩猎步枪 | 52 / 5 / 30 | 远距高伤、精准；弱点 ×2.5；换弹慢；Muldoon 伤害 +15% |
| 麻醉枪 | 2 / 4 / 16 | 积累麻醉值（标记弱点 +10），满值制服 4–14 秒；不杀生（也可用其他武器击毙） |
| 信号枪 | 14 / 1 / 8 | 照明 + 引燃区域（12s 光/8s 燃烧），吸引恐龙；对 T-Rex 有奇效 |
| 电击器（工具） | 10+眩晕 / — | 近战电击，定身 0.5–1.4s；不耗弹；Sattler 初始 |
| 地质锤（工具） | 24 / — | 近战重击；可破木箱/易碎掩体；Grant/Malcolm/Muldoon 初始 |

- 2 主武器槽 + 工具槽；`Q` 循环，`1/2/3` 直切；拾取新枪自动装填并切换；重复武器补满弹匣。
- 弹药上限：手枪 72 / 霰弹 24 / 步枪 30 / 麻醉 16 / 信号弹 8；安全屋补给/空投/缓存补充。
- 换弹：弹匣打空后自动换弹；`R` 手动；换弹可被切枪/闪避取消。
- 瞄准辅助：默认开；鼠标悬停恐龙绘制体吸附到其地面位置；触屏右摇杆/纯键盘 `K` 角度吸附；可在设置关闭。

### 5.2 恐龙

| 恐龙 | HP | 威胁 | 行为与应对 |
|---|---|---|---|
| 霸王龙 T-Rex | 2600 | Boss | 追猎/破掩体/咆哮/怒态；头部与正面胸腹为弱点；步枪/霰弹/电围栏（175/次）/爆炸桶（165）/陷阱/信号枪/麻醉（240）可击杀；2600 HP 下建议先打掉 3 个爆炸桶或引到电围栏，再用步枪弱点射击；击杀掉医疗包+电池。 |
| 迅猛龙 Raptor | 160 | 高 | 群体（2–3 只）包抄；听觉/视觉敏锐；近战/手枪/霰弹；击杀后同类会警觉；T-Rex 也会攻击它们（Ch3 乱斗）。 |
| 双脊龙 Dilophosaurus | 130 | 中 | 保持距离喷毒（远程、减速）；可用掩体/冲刺/信号枪/麻醉；近身较脆。 |
| 似鸡龙 Gallimimus | 70 | 低 | 受惊逃窜；可猎取（统计）；不主动攻击。 |
| 腕龙 Brachiosaurus | 1400 | 环境 | 温和巨兽；靠近/受击会踩踏（不要站在脚下）；可被击杀但代价大。 |
| 三角龙 Triceratops | 900 | 高 | 被激怒后冲撞；不要挡在正面；可绕侧/麻醉/远程。 |

- 感官：视觉（受黑暗/手电/藏身影响）、听觉（枪声/爆炸/脚步；雨声衰减）、追踪（血迹/气味，T-Rex 与迅猛龙）、诱饵（G）/信号枪（T）/陷阱（T）/电围栏（恢复供电后）/爆炸桶。
- 潜行：藏身区/草丛/阴影内降低被发现；蹲伏（慢走）降低脚步噪声；夜晚更易潜行但视野更小。
- 尸体：留尸 60 秒+；血渍贴花；可被 T-Rex 食腐？无（固定设计）；T-Rex 死亡掉落物资；所有击杀计入统计与结局/支线。

### 5.3 安全屋与成长

每图 2 个安全屋（共 6 个）；进入后自动存档，可：

| 升级 | 等级 | 效果 |
|---|---|---|
| 照明 Lights | L1/L2/L3 | 安全屋灯范围↑；L2 地图标记邻近巢穴；L3 夜间视野 +15% |
| 路障 Barricade | L1/L2/L3 | 附近恐龙减速；营地袭击保护当前补给；L3 补给包 +1 |
| 医疗 Medical | L1/L2/L3 | 治疗/应急针上限；L2 应急针上限 3；复活 HP 提升 |
| 工作台 Workbench | L1/L2/L3 | 解锁制作；L3 原材料折扣 15%；L2 可做基地部件 |
| 储物 Storage | L1/L2/L3 | 补给弹药包/医疗包/材料增加 |
| 无线电 Radio | L1/L2/L3 | 地图情报（缓存/巢穴标记）；L3 显示 T-Rex 方位；营救求助情报 |
| 床铺 Bed | L1/L2 | L1 可休息（回 HP/体力，消耗时间/可能触发事件）；L2 可等待至黄昏/天亮（不能跳过主线危机） |

- **制作台**（需工作台 L1）：7 配方 — 医疗包、电池、诱饵、陷阱、应急针、路障部件、照明部件；消耗 5 种材料（电子元件/金属零件/布料/化学品/木料）+ 2 种部件。
- **补给**：每安全屋每阶段 1 次；弹药=已携带主武器各 1 弹匣、医疗包、电池、材料、应急针补满（按升级增加）。
- **休息**：恢复 HP/体力并推进少量时间；**等待**：L2 床可到黄昏/天亮。
- **NPC 驻留增益**：老周（工作台更省料/补给 +1）、小满（医疗更稳/应急针更耐用）、林岚（地图情报/终端解密）、阿海（登船/离港补给）——由救援任务完成触发，面板可见。
- 安全屋外：手工制作不可用；可随时使用医疗包/电池/诱饵/陷阱。

### 5.4 支线、NPC 与动态事件

- **4 NPC**：老周（护林员，Ch1 护林站）、小满（兽医组实习生，Ch1 饲喂站）、林岚（研究员，Ch2 游客中心）、阿海（码头调度/船员，Ch3 诱饵站/码头）。每人有主线外对话、委托、营救/完成反馈；被救后驻留安全屋提供增益；章节末未完成救援可能离开/失联（不出血、不虐童）。
- **9 条支线**（每章 3）：`sq-ch1-01/02/03`、`sq-ch2-01/02/03`、`sq-ch3-01/02/03`；`sq-ch3-03` 为无线电自动接取；步骤严格对应 `QUEST_TARGETS`，全部可完成并奖励弹药/材料/武器/配方/日志；完成救援任务使 NPC `rescued`，影响结局附记与统计。
- **24 个动态事件**（每章 8 个，9 类）：风暴前沿、停电、围栏故障、迁徙、猎群追猎、求救信号、空投、无线电信号、营地袭击；有权重/冷却/阶段限制/安全规则（不刷在安全屋/不毁基地升级/不杀 NPC/不刷 T-Rex 到出生点）；完成/驱离有奖励，超时/失败有惩罚（营地袭击 L0 消耗当前阶段补给，L1+ 路障保护）。

### 5.5 收集与结局

- **9 档案**（每章 3）：`archive:ch1-1..ch3-3`，地图/剧情获取；全屏阅读，可朗读；写入 meta 图鉴。
- **6 日志**（每章 2）：`log:ch1:1..log:ch3:2`；部分为支线奖励（`log:ch2:2`），文本阅读。
- **12 个人节点**（每角色每章 1）：`node:<char>:1..3`；到达角色专属地点触发专属独白（有配音）；**集齐 3 个 → 黎明结局（dawn）**，否则幸存者结局（survivor）。
- **8 结局**：4 角色 × 2 档（`dawn` / `survivor`）；每结局有专属 1600×900 结局卡、标题/副题/引语/正文/32 段 epilogue 变体（按击杀数、营救数、失败/失联触发：`hunt/mercy/rescue/loss`）、数据统计、完整朗读；写入 meta（跨局保留）。
- 主菜单收集进度：档案/结局；暂停→图鉴可回看已解锁档案与结局。
- 结局判定：`Eco.endingTier(run)` = 集齐当前角色 3 个个人节点 → `dawn`，否则 `survivor`；与 v1.1 规则一致，文本全部重写。

---

## 6. 结局与统计

8 结局：`grant:dawn / grant:survivor / sattler:dawn / sattler:survivor / malcolm:dawn / malcolm:survivor / muldoon:dawn / muldoon:survivor`。结局屏展示：结局卡、标题、副题、引语、正文、附记（按行为选择）、统计（击杀/霸王龙/营救/支线/档案/用时/难度）、自动朗读（可停/重播）、再玩一次（同角色同难度）/选择其他角色/返回标题。
**注意**：结局与失败会清空当前角色槽（`jp_v2_run_<char>`），但 `jp_v2_meta` 的结局、图鉴、设置保留；因此「继续游戏」不会回到已结束的一局。

---

## 7. 美术与音频（原创声明）

- **美术**：全部由代码在 Canvas 2D 实时/启动时绘制；无外部图片、字体文件、URL、影视素材。风格为**电影感写实插画**：雨林湿光、雷暴、车灯体积光、高压围栏、游客中心暖光大厅、破晓码头、T-Rex 压境；人物/恐龙为原创设计，不复刻演员或官方造型。素材明细与预览见 `artifacts/v2-art/**`（本地生成、不入库）与各模块 README；`src/v2/art/**` 为源码。
- **音乐**：12 个 mood（title/select/jungle/chase/interior/climax/ending + day/night/safehouse/boss/dawn）+ silence；全部 WebAudio 实时合成，共享原创 “Nightfall” 动机，无采样。
- **音效**：56 个（旧 31 + 新 25），包括 5 种枪声、换弹、空仓、弹壳、命中血肉、恐龙受伤/死亡/瘸行、倒地、爆炸、拾取、制作、升级、存档、任务、事件警报、空投、木裂/碎木等；全部实时合成。
- **配音**：252 条、12 声部、19.65MB、实测 54 分 36 秒（构建期 Edge TTS 7.4.2；本地 `public/voice-v2/`；`VOICE_CLIPS` 显式 key；`src/audio/voice-manifest.ts`）。包含序章、3 章节卡、219 条剧情/无线电/NPC/事件、12 节点、9 档案、8 结局；6 日志与 32 段附记不配音（文本）。详细工程与校验见 [`docs/v2/VOICE.md`](docs/v2/VOICE.md)。
- **无外网**：运行时不加载任何外部资源；美术/音频/语音全本地。构建期仅使用 Edge TTS 生成语音与 npm 依赖。

---

## 8. 与 v1.1 的关系

- **v1.1 经典版**（剪纸/丝网印刷风、16–25 分钟、105 条配音、单夜）保存在 git tag **`v1.1-classic`**（commit `fce21c9`）；旧源码路径 `src/{art,ui,game,content,audio}`、旧构建证据 `docs/screenshots/01-*.png`、`docs/qa/{PLAN,REPORT,VOICE_REPORT}.md`、`tests/e2e/**`、`public/voice/**` 仍在仓库/标签中，可对比/回退。
- **v2.0** 是 greenfield 重写（`src/v2/**`、`public/voice-v2/**`、`scripts/voice-v2/**`、`tests/v2/**`），不复用旧美术/旧 UI/旧文本/旧配音；只保留 v1.1 的「4 角色 3 章 8 结局 9 档案 12 节点 6 日志」骨架与双端/全配音/同人边界。`index.html` 现在只入口 v2。
- 旧 v1.1 文档保留：`docs/DESIGN-v1.1.md`、`docs/qa/{PLAN,REPORT,VOICE_REPORT}.md`；v2 文档：`docs/V2_DESIGN.md`（锁定设计）、`docs/DESIGN.md`（实现设计）、`docs/v2/MAPS.md`、`docs/v2/VOICE.md`、`docs/qa/V2_PLAN.md`、`docs/qa/V2_REPORT.md`。

---

## 8.5 画风 Skill：`nightfall-art-style`

把 v2.0 的「雨夜电影感写实 · 野外档案」画风抽成了独立、可复用的 skill（不依赖游戏代码，也不复刻 Jurassic IP；示例主题为原创虚构的「北境观测站 BOREAL FIELD STATION」）：

| 交付 | 位置 |
|---|---|
| Skill 入口（触发 / 12 条铁律 / API 速查 / 三类起手式） | [skills/nightfall-art-style/SKILL.md](skills/nightfall-art-style/SKILL.md) |
| 零依赖设计系统（tokens + 40+ primitives） | [assets/nightfall.css](skills/nightfall-art-style/assets/nightfall.css) |
| 零依赖 Canvas 美术工具箱（主视觉 / 地图 / 俯视地面 / 图表 / 雨 / 入场 / toast） | [assets/nightfall-kit.js](skills/nightfall-art-style/assets/nightfall-kit.js) |
| 示例 A：北境观测站 · 落地页 | [examples/expedition-landing.html](skills/nightfall-art-style/examples/expedition-landing.html) |
| 示例 B：北境现场指挥台 · 6 视图应用 | [examples/field-console.html](skills/nightfall-art-style/examples/field-console.html) |
| 示例 C：守夜 · LAST LIGHT（60 秒可玩小游戏，键鼠+触控） | [examples/perimeter-night.html](skills/nightfall-art-style/examples/perimeter-night.html) |
| 三张脸总览 / 截图 | [examples/index.html](skills/nightfall-art-style/examples/index.html) · [screenshots/](skills/nightfall-art-style/screenshots)（21 张） |
| 画风文档 | [style-dna](skills/nightfall-art-style/references/style-dna.md) · [tokens](skills/nightfall-art-style/references/tokens.md) · [components](skills/nightfall-art-style/references/components.md) · [illustration](skills/nightfall-art-style/references/illustration.md) · [motion](skills/nightfall-art-style/references/motion.md) · [recipes](skills/nightfall-art-style/references/recipes.md) · [qa-checklist](skills/nightfall-art-style/references/qa-checklist.md) |
| 自检记录（真实运行 / 已知限制） | [skills/nightfall-art-style/QA.md](skills/nightfall-art-style/QA.md) |

- **触发**：`/nightfall-art-style 做一个……`，或直接说「用这个游戏的画风做页面 / 应用 / 游戏」；skill 描述也允许模型自动选用。
- **安装**：已软链到 `~/.dsh/skills/nightfall-art-style`；换机器时在仓库根执行 `ln -s "$PWD/skills/nightfall-art-style" ~/.dsh/skills/nightfall-art-style` 即可（DSH skill 目录会显示）。
- **自检**：1440×900 / 390×844 / 844×390 实拍 + 真实交互；落地页图表 tab 与登记对话框、指挥台 6 视图/重燃/搜索/导出、守夜 60s 自然通关（自动脚本）、胜/负/暂停/重开、触控拖动/聚焦/重燃均通过；控制台 0 error。未验证项见 QA.md §4（仅无头 Chromium、无真实音频、未做真人/低端机/屏幕阅读器审计等）。

---

## 9. 验收与测试

### 9.1 自动化单测/模拟（`./scripts/pnpm test` → 9 文件 / 406 tests 全绿）

> v2.0 验收时为 8 文件 / 399 tests；动作首轮新增 `tests/v2/motion.sim.test.ts` 7 项（见 [docs/v2/MOTION.md](docs/v2/MOTION.md)）。

| 套件 | 数量 | 覆盖 |
|---|---|---|
| `src/v2/game/economy.test.ts` | 120 | 弹药/换弹/切枪/拾取/制作/升级/补给/休息/等待/奖励/结局档位/基地效果/被动 |
| `src/v2/game/progression.test.ts` | 71 | 支线状态机/事件调度/阶段等待/章节末结算/NPC 营救/营地袭击 |
| `src/v2/content/content.test.ts` | 54 | ID/数量/映射/语音 key/事件/结局/儿童安全/16+ 红线/无电影台词/无外链 |
| `src/v2/world/maps.test.ts` | 104 | 三图 validateMap/BFS 可达/间距/缓存经济/T-Rex 路线/anchors/确定性 |
| `tests/v2/maps.check.test.ts` | 3 | 独立复核：必选交互/武器弹药材料覆盖/可达性/电围栏/barrel |
| `tests/v2/engine.sim.test.ts` | 24 | 无头驱动真实引擎：三章主线、支线 9 条、基地、事件、电围栏、爆炸桶、T-Rex 追猎/绕围栏/击杀、死亡/硬核、结局档位 |
| `src/audio/core.test.ts` + `src/v2/audio/mood.test.ts` | 19 + 4 | 12 mood/56 SFX/策略/穷尽/映射 |
| `tests/v2/motion.sim.test.ts`（动作首轮） | 7 | 闪避 ease-out/残影、开火后坐+镜头踢+烟雾/弹壳、弱点命中停顿、T-Rex 击杀慢动作、恐龙转向限速、前摇 0.40s+纯视觉前突、时长常量 |
| **合计** | **406** | `typecheck` 0 error（v2.0 的 399 + 动作 7） |

### 9.2 浏览器 E2E 与独立 QA（verifier）

> 以下为 **v2.0 验收（tag `v2.0`，`182860f`）** 的独立 QA 结果。动作首轮（当前 `main` 比 v2.0 多出的代码动效层）**尚未重跑全量 E2E**；已做 406 单测/模拟 + 桌面/触控实机冒烟（见 [docs/v2/MOTION.md](docs/v2/MOTION.md)）。第二轮合入 4173 前做定向回归。

最终验收源：**4173**（`index-CknsNvWg.js` + `index-DJOkSRBD.css`，16:01 定格；`dist/` 与 `dist-v2/` 同 hash；4174 同源；LAN `http://192.168.31.5:4173/` 200）。完整证据、失败项口径与未验证项见 **[`docs/qa/V2_REPORT.md`](docs/qa/V2_REPORT.md)**；本处为摘要。

| 套件（`tests/v2/`） | 结果（4173） | 覆盖摘要 |
|---|---|---|
| `preview-smoke.mjs` | **39/39** | 4173+4174：hash、真实 Enter 标题→选角→序章→章节卡→HUD、WASD、真实 E 档案→刷新继续持久化、手机开局 Sattler、触控热区 ≥44、触控暂停/继续、暂停地图首开、无外网/404/console error、LAN 200 |
| `endings.mjs` | **87/87** | 8 结局矩阵（4×2）+ 自动朗读/停止/回标题停声 + 失败 3 路径（retry 角色/换角色/标题）+ 读档继续（含档案持久化）+ meta 持久化 + `?reset=1` |
| `combat-systems.mjs` | **45/45** | 武器开火/换弹/干火/切枪、鼠标瞄准与瞄准辅助开/关/纯键盘自动锁定、弱点与 Grant/Muldoon 被动、冲刺/闪避体力、手电/电池/隐藏、4 角色技能、麻醉/电击/霰弹、爆炸桶、电围栏、真实死亡→应急针复活（HP 80/90/95/100）、硬核 0 针真实死亡→失败 |
| `world-systems.mjs` | **52/52** | 暂停 6 tabs/地图首开/档案朗读/设置、安全屋 7 类升级 L1–L3/7 配方/折扣/医疗上限/床铺等待、休息/补给/等待/存档/关闭、支线婉拒/完成/章节末 missed+NPC 离开、8 类事件+营袭、昼夜 |
| `flow-keyboard.mjs` | **55/57** | **真实键鼠 Grant 完整三章**：Ch1 档案/节点/3 支线/2 NPC/T-Rex 追猎+真实鼠标击杀/安全屋升级制作 → Ch2 → Ch3 乱斗 → 登船 `grant:dawn`；9/9 档案、9/9 支线、4/4 NPC、3/3 节点；再玩/换角色/幸存者结局；2 项为 QA 旧断言（结局标题旧文案、replay 后槽位检查顺序），已修正，详见报告 |
| `flow-touch.mjs` | **32/32** | **真实触控 Sattler 完整三章**：左摇杆/右摇杆自动开火/开火键/换弹/切枪/闪避/技能/医疗/手电/触控暂停+恢复+关闭 X/安全屋 base-close/档案/节点/支线 → 登船 `sattler:dawn`（9/9 档案、3/3 节点、3/9 支线、3/4 NPC）；结局自动朗读/停止/重播/回标题停声 |
| `voice.mjs` | **49/49** | 252 条 manifest 全量校验（分组/12 声部/文件/MP3/总字节 19,654,992B/总时长 3,275,832ms/无外链/关键 key）；实播抽检 prologue、chapter、radio 自动切句、NPC、event、node、archive 朗读/停止、4 结局、duck 恢复、开关、`audioDebug` 健康；**实测暴露并修复 2 个真实语音 bug**（V2-11）：节点对话被 HUD 无线电抢声（`updateRadio` 未检查 `modalBusy`）、事件语音被排到 intro 之后；在终构建 `CknsNvWg` 重跑 49/49（首跑 42/49 的其余 5 项为 QA 采样时序/停声口径，已按语义校正） |
| 单测/模拟 | **399/399**（v2.0 验收时）｜当前 `main` **406/406**（+7 动作） | 见 §9.1；`tsc --noEmit` 0 error |

**QA 发现并推动修复的缺陷（交付前全部修复/复验；详见 `V2_REPORT.md` §4）**：

| 编号 | 级别 | 问题 | 修复 |
|---|---|---|---|
| V2-01 | P1 | 失败结算「重新挑战」开出上次结局的角色 | App：retry 使用 `this.run.character/difficulty`；gameover/title/select 清 `endingCharacter` |
| V2-02 | P1 | 安全屋「离开安全屋」按钮无效（触控进基地后无法离开） | UI：`base-close` 补 `data-base-act="close"` |
| V2-03 | P1 | 触控 HUD 暂停键「开了又立刻关」：`touch-pause` 与 `pause-close` 同坐标 + 尾随 click 命中关闭键 | UI：触控按钮 pointerdown 后 420ms 吞合成 click；`pause-close` 300ms 冷却；lead 复核点击可开/可关 |
| V2-04 | P2 | 档案收集未写入 run 存档（刷新/继续回滚，meta 已写） | 引擎：`archive` 交互后 `persist('safehouse')` |
| V2-05 | P2 | 安全屋按 Esc 关闭时同时误开暂停 | App：`if (e.defaultPrevented) return`；UI：`stopImmediatePropagation` |
| V2-06 | P2 | 暂停地图首次打开空白 | UI：构造/挂载后 rAF 绘制地图 |
| V2-07 | P3 | 标题 Enter 无效；选角/结局引号重复；标题 1440 孤字；指南针标签重叠；Boss 文案；移动端 HUD 字幕遮玩家 | UI/lead 修复并复核 |
| V2-11 | P2 | 节点/对话语音被 HUD 无线电抢声；事件语音排到 intro 后 | 引擎：`updateRadio` 在 `modalBusy/paused/baseOpen/UI modal` 时不启动；事件警报可抢占 intro、不打断主线 radio；首次事件 ≥62s；lead 验证 `node:grant:1` 与 `ch1_ev_radio_signal:0` 正常起播 |

**浏览器 E2E 断言合计：359/361**（87+45+52+49+57+32+39；其中 flow-keyboard 2 项为已修正但未在终 hash 重跑的 QA 旧断言，详见报告 §5/§7）。

**QA 的未验证项（如实，详见报告 §7）**：真机 iOS/Android/Safari/Firefox 与低端机；人工听感/专名读音/长素材自然播完；Malcolm/Muldoon 完整真实通关（技能/武器/结局矩阵已覆盖）；8 结局中 2 个真实通关（Grant/Sattler dawn）其余矩阵；全 9 支线真实全量（Grant 真实 9/9；触控 6/9；其余状态机覆盖）；长时性能/内存/音频泄漏；完整无障碍/焦点审计；手柄（设计外）。`artifacts/qa-v2/**` 保存全部 JSON/日志/过程截图。

### 9.3 构建/预览验证

- `./scripts/pnpm typecheck` → 0 error；`./scripts/pnpm build` → `dist/`；`./scripts/pnpm build:v2` → `dist-v2/`；`./scripts/pnpm test` → 406/406（当前 `main`；v2.0 验收时 399/399）。
- 生产构建：JS ≈ 2.13MB（gzip ≈ 607KB）+ CSS ≈ 123KB + 252 条语音（19.65MB）+ `public/` 其余资源；`dist/` 约 33MB；首屏加载 1.3–3s（本机）；加载画面逐阶段提示。
- **v2.0 验收版**：`dist/` = `index-CknsNvWg.js`，4173；QA 全量套件 + `preview-smoke` 39/39（`CknsNvWg`）；tag `v2.0`。
- **动作首轮试玩**：`dist-v2/` = `index-B7fFKg0k.js`，4174；与 v2.0 的差异仅 `src/v2/game/{engine,renderer}.ts` 的代码动效层 + 新增动作测试；`dist/` 与 4173 未重建，仍为 v2.0。
- 当前 `main` 源码比 `dist/` 新（含动作首轮，未打 tag）；`tag v2.0` 的构建仍是已验收版本。

---

## 10. 已知限制与如实说明

- **动作打磨进行中**：首轮只是代码动效层（倾斜/起伏/尘土/后坐力/镜头/前突/命中停顿/慢动作），美术帧尚未补（英雄近战/闪避等仍为 2 帧、多数恐龙 4 帧跑步、瞄准仍为每武器 1 张静态帧）；首轮未经全量 QA/真机复核，第二轮（约 50 帧补帧 + UI 转场 + 2–3 音效 + 调参）待试玩反馈后做；详见 [docs/v2/MOTION.md](docs/v2/MOTION.md)。

1. **“写实”的边界**：v2.0 是**全原创程序化 Canvas 2D 的电影感写实插画 + 2.5D 场景**，不是照片级/3D 渲染；恐龙为侧视 2D 精灵（6 种 × 22 帧），人物为 2D 精灵/插画肖像；T-Rex 以巨大比例、镜头拉远、灯光、雨、雷、震屏与音效营造压迫感。相比 v1.1 剪纸风是显著写实化，但与 3A 写实仍有差距。
2. **配音时长**：252 条、19.65MB 在 220–280 条/15–20MB 硬范围；实测总时长 **54 分 36 秒**，超出早期 35–45 分钟软估算约 21%（主要来自 9 档案/8 结局/12 节点长文本与全量 NPC/事件台词）；单次主线仍约 30–45 分钟。我们选择保留完整文案质量并在 `docs/v2/VOICE.md` 如实披露。
3. **性能/内存**：生物画布约 128.5MB + 世界约 63MB（估算），首屏加载 1.5–3s；未实现画质档/低端机降采样；极低端手机可能卡顿或内存吃紧。建议桌面 Chrome/Edge/Safari 或近 3 年手机横屏。
4. **玩法边界**：武器不可制作/改装/无耐久；无自由建造（仅安全屋 7 类升级 + 7 配方 + 部件）；无跨章资源继承（章节切换保留角色成长/收集，但地图/探索/事件/主线 flags 重置；基地升级按安全屋保留）；无多人/联网；无成就系统（以 meta 图鉴/结局/收集进度替代）；无难度自定义细项；无手柄映射（键鼠/触控/纯键盘）。
5. **AI 配音**：多音字/英文缩写依赖 Edge TTS 读音；仅做 R./J.H. 归一化；无真人听感评审；未做逐句口型/字幕时间轴（字幕按文本分段/自动时长）。
6. **QA 环境**：自动化在 macOS Chromium 1440×900 与 844×390 模拟触控完成；未在真机 iOS/Safari/Firefox 人工长时试玩；无真人多轮平衡性调参（数值来自设计+模拟）。
7. **美术风格差异**：标题/结局/主角肖像为程序化插画，人物五官/姿态偏插画化；T-Rex/恐龙为半写实原创造型；不复制电影演员/Logo/镜头；不同系统字体渲染小字（路牌/笔记）可能略有差异。
8. **`artifacts/**` 不入库**：美术/音频/QA 的预览与报告在工作区 `artifacts/v2-*` 本地保留；`docs/` 与 `src/`、`public/`、`scripts/`、`tests/` 入库。如需归档大图/音频报告，可另行打包。
9. **旧 v1.1 测试**：`tests/e2e/**` 与旧 `tests/unit/voice.test.ts` 针对 v1.1（105 条旧清单），v2 不再运行它们；v2 测试在 `tests/v2/**` 与 `src/v2/**/*.test.ts`。v1.1 可通过 tag `v1.1-classic` 复现。
10. **平衡性**：T-Rex 2600 HP 对初次玩家偏硬；建议利用爆炸桶/电围栏/陷阱/信号枪与弱点射击，或先完成支线获取步枪/霰弹与弹药；纯手枪硬拼不现实。数值可能需后续微调。

---

## 11. 致谢与声明

- 概念/设计/程序/关卡/美术/音乐/文本/配音/QA：Agent Team。
- 本作是**非商业同人致敬作品**，与 Universal Pictures、Amblin Entertainment 及相关权利人无关；Jurassic Park 相关名称与设定归其权利人所有；全部美术、音乐、文本、配音脚本均为原创，请勿用于商业用途。
- 配音为 **AI 合成（Edge TTS）**，非真人配音，不模仿任何演员；运行时不联网。
- 16+ 克制表达；孩子与同伴不会死亡；不含肢解/虐杀/折磨特写。
- 若喜欢 v1.1 的剪纸风：`git checkout v1.1-classic` 查看；v2.0 位于 `main`（或 `v2.0` tag，见 git）。
