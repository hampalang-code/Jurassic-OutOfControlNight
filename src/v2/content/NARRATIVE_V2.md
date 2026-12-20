# v2.0 叙事与文案说明（NARRATIVE_V2）

> 负责人：narrative（task-11）  
> 写范围：`src/v2/content/**`（独占）。v1 内容保留在 `src/content/**` 不动。  
> 契约：`docs/V2_DESIGN.md`、`src/v2/content/{types,ids,cast}.ts`、`src/v2/game/{data,types}.ts`、`src/v2/ui/contract.ts`。  
> 验收：`./scripts/pnpm exec vitest run src/v2/content/content.test.ts` → **54/54 通过**；`tsc --noEmit` 中 `src/v2/content/**` **0 error**。

---

## 1. 交付清单与导出

| 文件 | 导出 | 说明 |
| --- | --- | --- |
| `title.ts` | `TITLE_COPY`, `PROLOGUE_COPY` | 标题/同人声明/16+ 提示/AI 配音声明/制作信息；序章（5 段，voiceKey `prologue`） |
| `chapters.ts` | `CHAPTER_COPY`, `MAIN_OBJECTIVES` | 三章卡（voiceKey `chapter:1..3`）+ 主线目标步骤（id 对齐 `MAIN_INTERACTABLES`，Ch3 为 5 步） |
| `characters.ts` | `CHARACTER_COPY` | 4 人 bio + quote（姓名/技能/武器在 `game/data.ts`，未改） |
| `script.ts` | `SCRIPT`, `RADIO` | 219 条台词级文本 + 22 个无线电序列（17 必选 + 5 额外） |
| `archives.ts` | `ARCHIVES` | 9 份核心档案（voiceKey `archive:<id>`） |
| `logs.ts` | `LOGS` | 6 条可选日志（纯文本，不配音） |
| `nodes.ts` | `NODES`（别名 `PERSONAL_NODES`） | 12 个专属节点；`voiceKey === id`（`node:<char>:<ch>`） |
| `endings.ts` | `ENDINGS` | 8 篇结局 + 32 段统计附记（`epilogue.hunt/mercy/rescue/loss`）；voiceKey `ending:<char>:<tier>` |
| `npcs.ts` | `NPCS` | 4 名 NPC（老周/小满/林岚/阿海）全部台词 key、救援支线、驻留增益文案 |
| `sidequests.ts` | `SIDE_QUESTS` | 9 条支线；步骤 target/顺序严格等于 `QUEST_TARGETS` |
| `events.ts` | `EVENTS` | 24 个动态事件（8/章，每章 8 种类型） |
| `tutorial.ts` | `TUTORIAL` | 操作/触控/提示/长文（= UI `HelpModel`，不配音） |
| `index.ts` | `CONTENT: ContentPack` + 全部重导出 + `export type *` | 聚合入口 |
| `content.test.ts` | — | 54 项内容级测试 |
| `NARRATIVE_V2.md` | — | 本文件 |

**导出约定**：`CONTENT` 恰为 `ContentPack` 的 14 个字段；`MAIN_OBJECTIVES` 不在 `ContentPack` 类型内，单独从 `chapters.ts`/`index.ts` 导出。单文件只含 `import type`，Node（strip-types）可按文件直接 import；`index.ts` 为 extensionless 聚合（供 Vite/TS/vitest）。

---

## 2. v2 正典（原创重构）

**时间线（1993-06-11 → 06-12 破晓）**

- **08:30** 开园前最后一次验收（周一 6/14）在即；四名顾问登岛；哈蒙德的外孙/外孙女 **蒂姆、莱克斯** 随行。
- **14:00–16:00** 风暴“海伦”提前转向；15:40 老周开观景吉普带两个孩子去东区观景台；16:05 风暴前锋抵达，似鸡龙群冲过栈道，吉普翻进排水沟（**吉普残骸**）。老周把两个孩子拉出来，让他们沿维护栈道跑向游客中心；自己腿伤回护林站求援。
- **16:40** 玩家角色自雨林入口出发（Ch1 白天）；护林站与老周会合、电台联系码头安全屋的哈蒙德。
- **17:12** 东区围栏切至“**维护旁路**”（工单 **OPS-0611-07**，申请人 **运营经理韦伯**，事由“验收前夜间电压巡检”）；17:14 故障告警静音；17:35 东区失压，备用电源切换因“**演示模式**”被跳过；17:41 围栏破口，**霸王龙出笼**；18:02 迅猛龙区失压；18:07 双脊龙区失压；18:20 游客中心主电源离线（Ch1 入夜）。
- **Ch1 夜间**：维护站合三路主电闸（左→中→右）恢复围栏供电，逼退霸王龙；维修通道前往游客中心。
- **Ch2 整夜**：大厅找 **林岚**；恢复主电源；主控终端打开码头通道并导出数据；3 号机原始记录揭开真相；从车库撤离。
- **Ch3 黎明前→破晓**：诱饵站与 **阿海** 会合；合围栏电闸 → 启动诱饵广播 → 霸王龙撞进迅猛龙群（乱斗）→ 开码头闸门 → 登 **晨星号**（**05:40** 开船）→ 06-12 破晓离港 → 8 结局。
- **去年 8 月 14 日**：同一套“演示模式/旁路”曾让巡逻员 **老秦**（老周的老搭档）在东区失联、没能回来；报告被写成“恶劣天气下的意外”，韦伯压下，哈蒙德默许。今晚的工单、原始采样记录、林岚的备份与马尔科姆的记录仪构成证据链。
- **奈德里不进入 v2 正典**（档案/台词/节点均无此名）；v2 的“真相”是**验收压力下的系统性造假与旧案掩盖**（韦伯签批、哈蒙德默许、林岚/老秦/老周/Malcolm 追查）。

**孩子与同伴安全**：蒂姆、莱克斯全程无伤害（受惊、淋雨、躲藏；被格兰特从储藏室带出，最终登船）；老周/小满/林岚/阿海可获救或留下/失联（无血腥死亡）；老陈为成年夜班保安，受伤后由萨特勒救治并登船；未选三名主角只在无线电/结局出现，默认存活。老秦之死保持克制（“没能回来/失联”，无血腥、无尸体描写）。

**人物线**：Grant 找孩子/脚印（风中的脚印→厨房储藏室→登船名单）；Sattler 救人/医疗（小满→老陈→码头急救点）；Malcolm 记录真相/混沌（记录仪→控制室真相→最后的广播）；Muldoon 守猎场/救赎（围栏电闸→厨房伏击→诱饵与猎场）。

**章节标题（v2 重写）**：Ch1「围栏之外」/ BEYOND THE FENCE；Ch2「闭园之后」/ AFTER HOURS；Ch3「破晓之前」/ BEFORE DAWN。所有下游（UI/语音/QA）应从 `CHAPTER_COPY` 读取，勿硬编码旧标题。

**声线**：12 声部（`cast.ts` 未改）——旁白（序章/章节卡/档案）、哈蒙德（码头安全屋无线电）、四主角、电台、系统广播、老周、小满、林岚、阿海。角色语气：格兰特沉稳略带笨拙；萨特勒务实温暖；马尔科姆机锋自嘲；穆尔多冷峻专业；哈蒙德热情而愧疚；老周倔、重情；小满年轻嘴硬；林岚冷静精确；阿海寡言可靠。

---

## 3. 配音覆盖（252 条）

| 类别 | 条数 | 说明 |
| --- | --- | --- |
| SCRIPT · radio | 107 | 22 个 RADIO 序列的 107 行（含 4 个 char_intro、ch2_kids_other、sq_ch3_03_*） |
| SCRIPT · npc | 88 | 4 名 NPC 的 greeting/idle/offer/active/done |
| SCRIPT · event | 24 | 24 个动态事件各 1 条广播（clean，无英雄声部） |
| 长文本 · 序章 | 1 | `prologue` |
| 长文本 · 章节卡 | 3 | `chapter:1..3` |
| 长文本 · 档案 | 9 | `archive:ch1-1` … `archive:ch3-3` |
| 长文本 · 节点 | 12 | `node:<char>:<1|2|3>`（clean；speaker=该角色） |
| 长文本 · 结局 | 8 | `ending:<char>:<dawn|survivor>`（speaker=该角色） |
| **合计** | **252** | 在 240–280 目标内；约 5,550 + 5,933 = 11,483 汉字，按 4.5–5 字/秒约 38–43 分钟 |

- **不配音**：`LOGS`（6 条）、`epilogue`（32 段统计附记）、`TUTORIAL`、`TITLE_COPY`、`CHARACTER_COPY`、`SIDE_QUESTS`/`EVENTS`/`NPCS` 的纯 UI 字段（标题、摘要、accept/decline 标签、bonus 等）。
- **radio 标记**：`radio:true` + `group:'radio'` 仅用于 RADIO 序列（轻滤波）；NPC = `radio:false, group:'npc'`；事件 = `radio:false, group:'event'`（clean）；长文本按 voice 管线（prologue/cards/archives 旁白；nodes/endings 角色；节点 clean）。
- **SCRIPT key 约定**：全部以 `ch1_`/`ch2_`/`ch3_` 开头（可按前缀归章）；RADIO 序列 key = `<seqId>:<idx>`（`sq_ch3_03_*` 的 key 为 `ch3_sq03_offer:*` / `ch3_sq03_done:*`）；char intro = `ch1_char_<name>:*`；NPC = `ch<N>_<npc>_<kind>[_<quest>]:*`；事件 = `ch<N>_ev_<type>:0`。
- **长文本 voiceKey**：`prologue`、`chapter:1..3`、`archive:<id>`、`node:<char>:<ch>`、`ending:<char>:<tier>`（33 个，与 SCRIPT key 无碰撞；测试锁定）。

---

## 4. RADIO 序列与建议触发点

**17 个必选序列（`RADIO_SEQUENCE_IDS`）**

| 序列 | 行数 | 主要声部 | 内容 / 建议触发点 |
| --- | --- | --- | --- |
| `ch1_intro` | 5 | 电台、哈蒙德 | 风暴预警、验收巡检、护林站/码头安全屋、四人分工；Ch1 开场（切章卡后） |
| `ch1_ranger` | 6 | 老周、哈蒙德 | 护林站电台；东区控制箱复位；吉普翻车、两个孩子往游客中心跑；`main:1:ranger-radio` 完成/与老周对话后 |
| `ch1_storm` | 6 | 电台、系统广播、哈蒙德、穆尔多、马尔科姆 | 风暴登陆、东区失压、演示模式跳过切换、T-Rex 出笼；`main:1:paddock` 触发时（入夜/断电演出） |
| `ch1_trex` | 6 | 穆尔多、哈蒙德、马尔科姆、格兰特、萨特勒 | T-Rex 追猎应对与维护站方向；进入围栏区追逐阶段 |
| `ch1_breaker` | 6 | 哈蒙德、穆尔多、老周、电台 | 三路主电闸顺序、电栅栏逼退；“维护站”主电闸合闸前后（`main:1:breaker`） |
| `ch1_outro` | 5 | 哈蒙德、电台、马尔科姆 | 维修通道开启、孩子往游客中心、找林岚；`main:1:exit`/章节结束 |
| `ch2_intro` | 6 | 电台、哈蒙德、林岚 | 游客中心断电、林岚在大厅、先恢复主电源→主控终端→码头通道；进入 Ch2/`main:2:lobby` |
| `ch2_power` | 6 | 林岚、哈蒙德、系统广播、马尔科姆 | 配电间三路继电器/主闸、主电源恢复、看底层日志；`main:2:power` |
| `ch2_terminal` | 6 | 林岚、系统广播、马尔科姆、哈蒙德 | 码头通道+数据导出、演示模式回执/去年 8 月原始记录；`main:2:terminal` |
| `ch2_outro` | 5 | 哈蒙德、林岚、电台、萨特勒 | 车库/码头通道、往诱饵站找阿海、晨星号 05:40；`main:2:exit`/章节结束 |
| `ch3_intro` | 6 | 电台、哈蒙德、阿海、马尔科姆、穆尔多 | 诱饵站会合、先合电闸再启动诱饵、低频/高频；抵达诱饵站/`main:3:lure` |
| `ch3_lure` | 6 | 哈蒙德、马尔科姆、穆尔多、阿海 | 诱饵启动、霸王龙撞进迅猛龙群、趁乱去码头；`main:3:console` |
| `ch3_brawl` | 6 | 哈蒙德、穆尔多、萨特勒、格兰特、马尔科姆、阿海 | 乱斗区冲向码头、孩子已到码头、伤员在急救点；乱斗开场/`main:3:console` 后 |
| `ch3_gate` | 5 | 阿海、哈蒙德、电台 | 开闸、跳板放下、孩子/伤员先上、离港倒计时；`main:3:gate` |
| `ch3_boat` | 6 | 哈蒙德、阿海、林岚、电台、马尔科姆 | 全员上船、解缆离港、信号中断、天亮；`main:3:boat`/登船 outro（随后进入结局） |
| `sq_ch3_03_offer` | 3 | 林岚 | 无线电发布“最后的证据”：证据核心→上行链路→天线；Ch3 开场后自动触发（仅当 sq-ch3-03 未接/未完成） |
| `sq_ch3_03_done` | 3 | 林岚 | 证据发出、董事会压不住；sq-ch3-03 完成时（同时见 `SIDE_QUESTS['sq-ch3-03'].radioDone`） |

**额外序列（5 个；已写入 `RADIO`，测试校验，非必选但建议接线）**

| 序列 | 行数 | 说明 / 触发条件 |
| --- | --- | --- |
| `char_intro_grant` / `char_intro_sattler` / `char_intro_malcolm` / `char_intro_muldoon` | 各 3 | 所选角色的开场自述；建议在 `ch1_intro` 之后、或与 `ch1_intro` 合并队列（仅播所选角色那一个） |
| `ch2_kids_other` | 3 | **仅 `character !== 'grant'`**：格兰特已从厨房救出两个孩子并送到大厅安全屋（林岚确认孩子平安）；建议进入 Ch2 或进入厨房/控制室前后播放 |

> 触发点为本文件建议；最终由 lead/engine/levels 接线。每条 SCRIPT 均被引用（测试断言无未引用/悬空），因此不接额外序列也不会出现未定义 key。

---

## 5. 节点 / 档案 / 日志埋点

**节点（`NODES`，12）**：`voiceKey === id`；`prompt` 镜像引擎交互提示；`completeText` 为完成反馈（配音、clean）。

| 节点 | 标题 | 交互点（DESIGN） | prompt |
| --- | --- | --- | --- |
| `node:grant:1` | 风中的脚印 | `poi-tracks`（吉普残骸附近） | 检查泥地上的小脚印 |
| `node:grant:2` | 厨房储藏室 | `node-grant:2`（厨房储藏室） | 打开储藏室，找到蒂姆与莱克斯 |
| `node:grant:3` | 登船名单 | `node-grant:3`（码头） | 在码头确认蒂姆与莱克斯登船 |
| `node:sattler:1` | 饲喂站的小姑娘 | `node-sattler:1`（饲喂站小满） | 为小满处理伤口 |
| `node:sattler:2` | 医疗室的伤员 | `node-sattler:2`（医疗室老陈） | 为医疗室的伤员做急救 |
| `node:sattler:3` | 一个都不能少 | `node-sattler:3`（码头急救点） | 在码头急救点为伤员做最后处置并送船 |
| `node:malcolm:1` | 混沌记录仪 | `node-malcolm:1`（吉普残骸） | 取回记录仪与断电前的数据 |
| `node:malcolm:2` | 控制室真相 | `node-malcolm:2`（控制室 3 号机） | 调取控制室底层日志与原始记录 |
| `node:malcolm:3` | 最后的广播 | `node-malcolm:3`（广播塔） | 在广播塔播出真相 |
| `node:muldoon:1` | 围栏电闸 | `node-muldoon:1`（围栏门） | 检查并复位围栏门电闸 |
| `node:muldoon:2` | 厨房伏击 | `node-muldoon:2`（厨房/走廊事件型） | 在厨房设伏，解决那只落单的迅猛龙 |
| `node:muldoon:3` | 诱饵与猎场 | `node-muldoon:3`（诱饵站旁） | 在诱饵站旁布下最后一道陷阱 |

**档案（`ARCHIVES`，9；每篇 195–247 汉字，3–5 段）**

| ID | 标题 | 来源（地图埋点） | 线索 |
| --- | --- | --- | --- |
| `ch1-1` | 吉普残骸 | 围栏区 · 观景吉普残骸 | 孩子行程单、老秦巡检表、演示模式说明、老周便签、录音笔 |
| `ch1-2` | 护林站值班本 | 护林站 · 值班台 | 翻车经过、孩子去向、去年 8/14、老秦照片 |
| `ch1-3` | 维护站日志 | 维护站 · 配电柜旁 | 三路电闸顺序、17:12 旁路工单、红笔批注 |
| `ch2-1` | 访客须知（大厅版） | 游客中心 · 大厅导览架 | 官方须知+红笔批注+孩子涂鸦 |
| `ch2-2` | 实验室研究日志 | 游客中心 · 实验室终端 | 迅猛龙行为、双脊龙毒/血清 V-08、08-14-C、林岚批注 |
| `ch2-3` | 控制室安保记录 | 控制室 · 安保日志终端 | 完整时间线、演示模式、韦伯邮件、8/14 覆盖 |
| `ch3-1` | 围栏维护手册 | 维护场 · 防水手册 | 电闸/诱饵频道/趋声/陷阱基座、穆尔多修订 |
| `ch3-2` | 码头调度单 | 码头 · 调度台 | 05:40、名单、韦伯批注 vs 阿海铅笔字、孩子座位卡 |
| `ch3-3` | 最后的园区广播 | 围栏区 · 广播塔控制室 | 循环录音 137 次、未播稿纸、曲线箭头 |

**日志（`LOGS`，6；纯文本）**：`log:ch1:1` 观察哨记录、`log:ch1:2` 巢穴边的发现、`log:ch2:1` 厨房值班便签、`log:ch2:2` 档案室抽借单、`log:ch3:1` 诱饵站交接条、`log:ch3:2` 码头理货单。

---

## 6. NPC、支线与动态事件

**NPC（`NPCS`）**

| id | 姓名/身份 | 章节 | 救援支线（`rescueQuest`） | 驻留增益（`bonus`，描述性文案） |
| --- | --- | --- | --- | --- |
| `zhou` | 老周 · 护林员 | 1 | `sq-ch1-01` 围栏巡检 | 驻留护林站：工作台制作/升级更省料，安全屋补给多一份（Ch1） |
| `xiaoman` | 小满 · 兽医实习生 | 1 | `sq-ch1-02` 药箱 | 驻留饲喂站/医疗点：医疗包更稳、应急针更耐用（Ch1） |
| `linlan` | 林岚 · 系统工程师 | 2 | `sq-ch2-01` 配电校准 | 地图情报与终端解密支持（Ch2） |
| `ahai` | 阿海 · 码头轮机工 | 3 | `sq-ch3-01` 燃料与保险丝 | 守好晨星号：登船更稳、离港前补给更足（Ch3） |

- 台词：`greeting[3]`、`idle[2]`、`questOffers[].lines[3]`（含 accept/decline 标签）、`questActive[qid][2]`、`questDone[qid][3–4]`；全部 `group:'npc', radio:false`，由对应 NPC 声线发声。
- **未完成救援支线**：章节结束时 NPC 按规则离开/失联（无血腥）；`epilogue.loss` 与结局附记承接；**不阻塞主线/结局档位**。完成救援支线 → 获救/驻留，`epilogue.rescue` 在 ≥3 名 NPC 获救时追加。

**支线（`SIDE_QUESTS`，9）**：步骤 target/顺序严格等于 `QUEST_TARGETS`。

| ID | 标题 | giver / 模式 | 目标（`QUEST_TARGETS`） | 奖励（摘要） | rescueNpc |
| --- | --- | --- | --- | --- | --- |
| `sq-ch1-01` | 围栏巡检 | zhou / npc | `sq:ch1-01:a`（西段）, `b`（东段）, `talk:zhou` | 金属×2、木料×1、手枪弹×12、配方 `recipe:trap` | zhou |
| `sq-ch1-02` | 药箱 | xiaoman / npc | `sq:ch1-02:med`（护林站药柜）, `kit`（小满急救箱）, `talk:xiaoman` | 麻醉枪、麻醉镖×4、医疗包×2、布料×2、化学品×1 | xiaoman |
| `sq-ch1-03` | 巡逻员的遗物 | zhou / npc | `sq:ch1-03:cache`（旧观察哨）, `radio`（无线电塔中继）, `talk:zhou` | 霰弹枪、霰弹×6、电池×1 | — |
| `sq-ch2-01` | 配电校准 | linlan / npc | `sq:ch2-01:relay-a/b/c`, `talk:linlan` | 电子×2、金属×1、照明部件×1、电池×1、配方 `recipe:part_light` | linlan |
| `sq-ch2-02` | 研究日志 | linlan / npc | `sq:ch2-02:log-a`, `log-b`, `talk:linlan` | 化学品×2、配方 `recipe:syringe`、日志 `log:ch2:2` | — |
| `sq-ch2-03` | 冷藏样本 | linlan / npc | `sq:ch2-03:cooler`, `coolant`, `talk:linlan` | 布料×2、化学品×1、路障部件×1、医疗包×1、配方 `recipe:part_barricade` | — |
| `sq-ch3-01` | 燃料与保险丝 | ahai / npc | `sq:ch3-01:fuel`, `fuse`, `talk:ahai` | 化学品×2、金属×2、电池×2、路障部件×1、步枪弹×6 | ahai |
| `sq-ch3-02` | 清出登船通道 | ahai / npc | `sq:ch3-02:rope-a`, `rope-b`, `talk:ahai` | 木料×3、布料×2、医疗包×1、捕兽夹×1、手枪弹×12 | — |
| `sq-ch3-03` | 最后的证据 | linlan / **radio-auto** | `sq:ch3-03:core`, `uplink`, `antenna` | 电子×3、金属×2、医疗包×2、电池×1、信号弹×2 | — |

- `sq-ch3-03`：`radioOffer`/`radioDone` 与 `RADIO.sq_ch3_03_offer/done` 是同一组 key；建议 **只播一次**（接任务时播 offer、完成时播 done），不要同时从 `RADIO` 与 `radioOffer` 各播一遍。
- `sq-ch2-02` 奖励 `logs: ['log:ch2:2']`：`log:ch2:2` 同时被 `requiredMapInteractables` 要求在地图上存在；引擎发奖励/拾取时请对 `logs` 去重（`log:ch2:2` 只记一次）。若希望避免双来源，也可由 engine 忽略该日志奖励（地图仍可取）。
- 接受/拒绝/失败/错过由 progression 管理；`sideQuests` 不参与结局档位判定。
- **Ch1 埋点已按 `src/v2/world/maps.ts` 实际标签对齐**：`sq:ch1-01:a` 西段围栏巡检点（门锁/告警盒）、`b` 东段（电闸/铅封）；`sq:ch1-02:med` 护林站药柜、`kit` 小满的急救箱（饲喂站旁）；`sq:ch1-03:cache` 旧观察哨储物箱、`radio` 无线电塔中继。老周/小满台词与支线步骤文本均已同步（见 §9 修订记录）。

**动态事件（`EVENTS`，24 = 8/章；每章 8 种不同 `EventType`，全部 9 种类型覆盖）**

| 章节 | 事件（id → type / 标题） | 阶段 | 权重/冷却/时长 |
| --- | --- | --- | --- |
| Ch1 | `ev-ch1-storm-front` storm_front 风暴前锋；`ev-ch1-power-out` power_out 东区照明中断；`ev-ch1-fence-fault` fence_fault 围栏电压波动；`ev-ch1-migration` migration 似鸡龙群迁徙；`ev-ch1-pack-hunt` pack_hunt 林间追猎；`ev-ch1-distress-call` distress_call 护林站求援；`ev-ch1-supply-drop` supply_drop 应急补给点；`ev-ch1-radio-signal` radio_signal 异常电台信号 | day/dusk/night | 8–14 / 240–420s / 35–60s |
| Ch2 | `ev-ch2-power-out` 分区跳闸；`ev-ch2-fence-fault` 外围接地异常；`ev-ch2-migration` 庭院惊群；`ev-ch2-pack-hunt` 走廊数人头；`ev-ch2-distress-call` 控制室求援；`ev-ch2-supply-drop` 庭院空投；`ev-ch2-radio-signal` 八月十四日的杂音；`ev-ch2-camp-attack` 安全屋外围警报 | night | 同上 |
| Ch3 | `ev-ch3-storm-front` 风暴尾锋；`ev-ch3-power-out` 诱饵站电压不稳；`ev-ch3-fence-fault` 主干线感应电流；`ev-ch3-migration` 岸线惊群；`ev-ch3-pack-hunt` 猛龙群收拢；`ev-ch3-distress-call` 码头绞盘卡死；`ev-ch3-supply-drop` 码头补给点；`ev-ch3-camp-attack` 诱饵站外围被撞 | predawn/dawn | 同上 |

- 每个事件 `textKey` 指向 1 条 `group:'event', radio:false` 的 SCRIPT（电台/系统广播/哈蒙德/老周/林岚/阿海，**无主角声部**）；建议事件触发时显示 `title` + 播 `textKey` 语音；`anchor` 留空，由引擎按事件类型取玩家/最近安全屋。
- 事件权重/冷却/时长/阶段为叙事侧合理默认值，progression/engine 可调；测试只校验范围与阶段归属。

---

## 7. 结局与附记

- 8 篇：4 角色 × dawn/survivor；3–4 段；标题/副题/引语/正文（194–338 汉字）；`voiceKey = ending:<char>:<tier>`。**dawn**（3/3 节点）收束三条专属线；**survivor**（任一缺失）不点名漏哪步、不断言具体节点、不出现“三件事全做完”，且明确孩子与同伴平安。每篇都出现其他主角或哈蒙德（四线并行）。
- **epilogue**（文本附记，不配音；UI `EndingModel.epilogue: string[]` 按统计拼接）：
  - `hunt`：击杀 ≥3 头恐龙（含“统计栏上写着：击杀三头以上”等，写实克制，可提尸体/枪下/子弹，无肢解虐杀）；
  - `mercy`：0 击杀（麻醉/电击/陷阱/诱饵/围栏，“几乎没让一头恐龙死在枪下”）；
  - `rescue`：≥3 名 NPC 获救（不写“全部/四个”，兼容 3 救 1 失联；以药箱/平板/缆绳意象指代老周/小满/林岚/阿海，不点名具体人以免与 3 人场景矛盾）；
  - `loss`：任一 NPC 留下/失联或支线失败/错过（“留在自己的岗位上/被雨和黑夜隔在后面/没能上船”，**不写死亡/血腥**，可与 `rescue` 同时出现）。
  - 32 段全部唯一；`hunt/mercy/rescue/loss` 各 8 段。`dawn` 与 `survivor` 的附记按角色/档位不同措辞，可同时被引擎按统计追加。

---

## 8. 与引擎 / UI / 关卡的衔接要点

1. **`CONTENT` 字段**：直接映射 `ContentPack`（title/prologue/chapters/characters/script/radio/archives/logs/nodes/endings/npcs/sideQuests/events/tutorial）；UI 的 `HelpModel` 可直接用 `TUTORIAL`；`Characters.bio/quote`、`TitleModel.*`、`ChapterCardModel.*`、`ArchiveModel.*`、`EndingModel.*`、`SelectCharacterModel.bio/quote` 均已对齐 `ui/contract.ts`。
2. **主线目标**：`MAIN_OBJECTIVES[chapter].steps` 与 `MAIN_INTERACTABLES` 一一对应（Ch1 4 步、Ch2 4 步、Ch3 5 步）；`index` 与 `mainStep - 1` 对齐；`id` 即交互物 id。
3. **节点**：`NODES` 顺序为 grant 1-3、sattler 1-3、malcolm 1-3、muldoon 1-3；按 `character`/`chapter` 取用；完成时播 `voiceKey`（= `id`）对应 clip 并显示 `completeText`。
4. **无线电**：17 个必选序列见 §4；额外序列 `char_intro_*`（按角色）与 `ch2_kids_other`（仅非格兰特）建议接线；`sq_ch3_03_offer/done` 与支线 `radioOffer/radioDone` 同 key，避免双播。
5. **事件**：`textKey` 为单条 SCRIPT；`EVENTS` 的权重/冷却/时长/阶段可直接喂给 progression 调度；无需 `anchor`。
6. **档案/日志**：档案 9 份走 `voiceKey` 朗读；日志 6 条纯文本；`sq-ch2-02` 奖励 `log:ch2:2` 时与地图拾取去重。
7. **章节标题**：`围栏之外 / 闭园之后 / 破晓之前`（v2 新标题）；UI/语音/QA 请从 `CHAPTER_COPY` 读取，不硬编码旧标题。
8. **16+ 声明**：`TITLE_COPY.contentWarning` 明示可击杀/血/尸体/角色死亡、不含肢解虐杀、孩子与同伴不会死亡；`aiVoiceNotice` 明示 Edge TTS / AI 合成 / 非真人 / 不模仿演员 / 本地打包；`fanDisclaimer` 为非商业同人原创声明。
9. **未选主角**：四名主角只出现在 `RADIO`（含 char_intro）与 `ENDINGS`（及文本档案的提及）；NPC 台词与事件广播均由 NPC/电台/系统/哈蒙德发声（测试锁定）。

---

## 9. QA 摘要

- `./scripts/pnpm exec vitest run src/v2/content/content.test.ts` → **54/54**：数量/ID、QUEST_TARGETS、救援映射、事件、RADIO/SCRIPT 引用与章节前缀、声部/四线并行、儿童安全、16+ 克制写实、无电影台词/旧版残留、无外链/占位、唯一性、配音总量（SCRIPT 219 + 33 = 252）。
- `./scripts/pnpm exec tsc --noEmit` → `src/v2/content/**` 0 error（仓库其他 error 属于并行施工的 `src/v2/art/**`）。
- 修订记录：Ch1 地图落点对齐（`sq-ch1-01/02/03` 步骤文本 + 老周/小满 13 条 NPC 台词同步为西段/东段、护林站药柜、小满急救箱、无线电塔中继）；其余不变。初版（14:50）后按测试与自查修正 2 处死亡/暴力语义误伤（“卡死了/缠死了”改机械/缠绕表述）、ch2-1 避免与电影台词相近的欢迎语、3 个 pack_hunt 事件改电台声部（主角只在 radio 发声）、补足广播信号事件长度、Grant survivor 引语去“脚印”、Malcolm survivor 补孩子平安句、小满/阿海/林岚死亡语义误报清理。
