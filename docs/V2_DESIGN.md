# 《侏罗纪公园：失控之夜》v2.0 写实生存重构 — 设计契约

> 状态：用户已确认（Q1–Q29 全部同意，2026-12-20）。本文件是 v2.0 的实现合同；
> 所有团队（美术/关卡/叙事/音频/UI/引擎/配音/QA）以此为准。v1.1 保留在 git tag `v1.1-classic`。
> 与旧版冲突处一律以本文件为准。

## 0. 定位与硬边界

- **v2.0 主版本**：2.5D 等距/俯视 + 写实电影感；4 名可选角色（Grant/Sattler/Malcolm/Muldoon）；三章、8 结局（4×2）、9 核心档案、12 专属节点、4 名新 NPC、9 条支线、每章 6–8 类动态事件、每章 2–3 个可升级安全屋、生存制作。
- **时间线**：约 24–36 小时；单局 30–45 分钟。Ch1 白天→风暴入夜；Ch2 整夜；Ch3 黎明前→破晓。
- **分级**：16+ 写实克制：恐龙可被击毙、有伤口/血迹/尸体与死亡演出；无肢解/虐杀/折磨特写；孩子（Tim/Lex）与同伴安全；NPC 可获救/失败/离开但无血腥死亡。
- **原创边界**：全部美术/音乐/音效/文本原创、程序化生成；无外部图片/模型/贴图/采样/字体文件；配音为构建期 Edge TTS AI 合成 + 本地打包（非真人、不模仿演员）；运行时零外部请求。
- **保留**：4 角色、三章骨架、8 结局档位逻辑（3/3 节点→黎明，否则幸存者）、9 核心档案、12 节点、原 8 声部 + 新增 NPC 声线。未选三名主角只在无线电/结局出现，不登场。
- **不做**：3D 自由镜头、外部素材、自由建造/炮塔、NPC 派系/恋爱、多结局分支、载具、联机、武器/弹药制作改装耐久、跨章基地继承、肢解/儿童伤害。

## 1. 控制与操作

| 动作 | 桌面 | 触控 |
|---|---|---|
| 移动 | WASD / 方向键 | 左摇杆 |
| 瞄准 | 鼠标世界坐标；无鼠标时自动瞄准辅助 | 右摇杆 / 触摸瞄准（默认自动开火） + 辅助瞄准 |
| 开火 | 鼠标左键（或 K） | 右摇杆推离 / 开火键 |
| 交互 | E | 交互键（情境提示） |
| 闪避 | Space | 闪避键 |
| 冲刺 | Shift（耗体力） | 冲刺键（或摇杆推满） |
| 换弹 | R | 换弹键 |
| 切枪 | Q / 1 / 2 / 3（3=工具） | 切枪键 |
| 手电 | F | 手电键 |
| 医疗包 | H | 医疗键 |
| 技能 | X | 技能键 |
| 暂停/菜单 | Esc / P | 暂停键 |
| 地图/日志 | M（也可从暂停进入） | 暂停内进入 |

- 瞄准辅助（默认开，可关）：对最近恐龙小角度吸附；纯键盘无鼠标时自动锁定最近威胁；触控默认开。
- 手柄不专门支持（未在验收范围）。

## 2. 世界与关卡（3 张半开放大地图）

尺寸目标 2.5–3× v1 面积，落在 4600–5000 × 2600–2800；每图 250–400 个道具、120–220 个碰撞体、60–120 个交互/拾取点。区域间章节切换加载。暂停地图显示已探索迷雾、安全屋、主目标、已发现 POI；HUD 指南针指向当前主目标/安全屋/已标记 POI；不显示恐龙实时位置（无雷达）。

### Ch1 雨林与围栏区（`ch1`，5000×2800，日→风暴夜）
- **主线**：
  1. `main:1:ranger-radio` 在护林站与哈蒙德通话（到达护林站后与老周对话/使用电台）；
  2. `main:1:paddock` 检查围栏区控制箱 → **触发风暴、断电、入夜、T-Rex 出笼**；
  3. `main:1:breaker` 在维护站合上主电闸（可先做支线电闸）；
  4. `main:1:exit` 进入通往游客中心的维修通道 → 章节结束。
- **安全屋**：`ch1-ranger` 护林站、`ch1-shed` 维护站。
- **NPC**：`zhou` 老周（护林站）、`xiaoman` 小满（饲喂站，受伤）。
- **支线**：`sq-ch1-01` 围栏巡检（老周；检查 `sq:ch1-01:a`、`sq:ch1-01:b`）；`sq-ch1-02` 药箱（小满；取 `sq:ch1-02:med` 返回）；`sq-ch1-03` 巡逻员的遗物（老周；找 `sq:ch1-03:cache` 返回）。
- **节点**：`node:grant:1` 风中的脚印（`poi-tracks`）；`node:sattler:1` 为小满处理伤口（`node-sattler:1` 在饲喂站）；`node:malcolm:1` 混沌记录仪（`node-malcolm:1` 吉普残骸）；`node:muldoon:1` 围栏电闸（`node-muldoon:1` 围栏门）。
- **档案**：`ch1-1` 吉普残骸；`ch1-2` 护林站；`ch1-3` 维护站。可选日志：`log:ch1:1`（观察哨）、`log:ch1:2`（巢穴）。
- **巢穴/危险**：迅猛龙巢 `nest:ch1:raptor`（东南观察哨）；双脊龙 `nest:ch1:dilo`（溪谷）；腕龙/似鸡龙在开阔地（日间可见）；T-Rex 夜间在围栏区/维护站一带巡猎（Boss，可击杀）。
- **出口**：`main:1:exit` 维修通道（东北）。

### Ch2 游客中心（`ch2`，4800×2700，整夜）
- **主线**：
  1. `main:2:lobby` 进入游客中心大厅并找到林岚（`ch2-lobby` 安全屋）；
  2. `main:2:power` 在配电间/控制室恢复主电源（`main:2:power`，需从厨房/保安室取得保险丝或直接合闸；由关卡放置）；
  3. `main:2:terminal` 在主控终端打开码头通道并取得数据（`main:2:terminal`）；
  4. `main:2:exit` 从车库/维修通道离开 → 章节结束。
- **安全屋**：`ch2-lobby` 大厅临时安全屋、`ch2-security` 保安室。
- **NPC**：`linlan` 林岚（控制室/大厅）。
- **支线**：`sq-ch2-01` 配电校准（林岚；3 个 `sq:ch2-01:relay-a/b/c`）；`sq-ch2-02` 研究日志（林岚；`sq:ch2-02:log-a`、`sq:ch2-02:log-b`，得可选日志/档案）；`sq-ch2-03` 冷藏样本（林岚；取厨房 `sq:ch2-03:cooler` 返回）。
- **节点**：`node:grant:2` 厨房储藏室（`node-grant:2`）；`node:sattler:2` 医疗室伤员（`node-sattler:2`）；`node:malcolm:2` 控制室真相（`node-malcolm:2`）；`node:muldoon:2` 厨房伏击（`node-muldoon:2`）。
- **档案**：`ch2-1` 大厅访客须知；`ch2-2` 实验室研究日志；`ch2-3` 控制室安保记录。可选日志 `log:ch2:1`（厨房）、`log:ch2:2`（档案室）。
- **巢穴/危险**：厨房迅猛龙群 `nest:ch2:raptor`；实验室双脊龙 `nest:ch2:dilo`；室外/大厅 T-Rex 游荡（可击杀）；似鸡龙在庭院（可选）。
- **出口**：`main:2:exit` 车库（南/东）。

### Ch3 诱饵站与码头（`ch3`，5000×2800，黎明前→破晓）
- **主线**：
  1. `main:3:lure` 到达诱饵站并与阿海会合（`ch3-lure` 安全屋）；
  2. `main:3:breaker` 合上围栏电闸 → `main:3:console` 启动诱饵广播（开始乱斗、破晓、T-Rex/猛龙被引来）；
  3. `main:3:gate` 打开码头闸门；4. `main:3:boat` 登船 → 结局。
- **安全屋**：`ch3-lure` 诱饵站、`ch3-dock` 码头调度室。
- **NPC**：`ahai` 阿海（诱饵站/码头）。
- **支线**：`sq-ch3-01` 燃料与保险丝（阿海；`sq:ch3-01:fuel`、`sq:ch3-01:fuse` 返回）；`sq-ch3-02` 清出登船通道（阿海；`sq:ch3-02:rope-a`、`sq:ch3-02:rope-b`）；`sq-ch3-03` 最后的证据（林岚无线电；`sq:ch3-03:core` 返回/拾取）。
- **节点**：`node:grant:3` 登船名单（`node-grant:3` 码头）；`node:sattler:3` 最后处置（`node-sattler:3` 码头急救点）；`node:malcolm:3` 最后的广播（`node-malcolm:3` 广播塔）；`node:muldoon:3` 诱饵与猎场（`node-muldoon:3` 诱饵站旁）。
- **档案**：`ch3-1` 围栏维护手册（维护场）；`ch3-2` 码头调度单（码头）；`ch3-3` 最后的园区广播（广播塔）。可选日志 `log:ch3:1`、`log:ch3:2`。
- **巢穴/危险**：乱斗区猛龙群 `nest:ch3:raptor`；T-Rex 被诱饵引来（Boss，可击杀）；腕龙/三角龙在岸线/围场；双脊龙在维护场。
- **出口**：`main:3:boat` 登船 → 结局。

### 安全屋与基地升级（每章 2 个，独立、不跨章继承；7 类，等级 1–3，按需）
`lights`（照明/夜间可视）、`barricade`（围栏/路障）、`medical`（医疗台）、`workbench`（工作台/解锁配方/折扣）、`storage`（储物/补给）、`radio`（无线电情报）、`bed`（床铺/休息等待）。
- 交互安全屋 → 面板：存档、休息/等待、补给（有限）、应急针补至上限、制作（需 workbench L1）、升级、区域地图。
- 升级消耗 5 种材料（`electronics/metal/cloth/chemicals/wood`）+ 部分等级需要制作部件（`part_light`/`part_barricade`）；工作台 L3 提供 15% 材料折扣。
- 效果（可调，写入 DATA）：`bed` L1 存档/休息回血，L2 可等待至黄昏/天亮；`medical` L1 补给医疗包，L2 应急针上限+1（3）；`workbench` L1 解锁基础制作，L2 解锁高级配方（陷阱/部件/应急针），L3 折扣；`lights` L1 夜间安全屋周围照明，L2 地图标记附近巢穴，L3 夜间可视半径+15%；`barricade` L1 营地袭击减损，L2 营地附近减速恐龙，L3 补给+1；`storage` L1 弹药补给+，L2 材料补给+；`radio` L1 事件预警，L2 地图显示补给点/巢穴，L3 指南针显示 T-Rex 方位。
- 被救 NPC 驻留（`zhou`→Ch1 工作台折扣/补给；`xiaoman`→医疗/应急针；`linlan`→地图情报/终端；`ahai`→码头/船）作为小型增益，不替代升级。

## 3. 战斗、死亡、武器与追猎

- **生命/死亡**：HP 100；应急针初始 2、上限 3（医疗台 L2 可到 3）；HP≤0 自动消耗 1 支，在最近安全屋复活（HP 满、保留弹药/物品/探索/档案/节点；恐龙回位、追猎解除）；耗尽→本局失败结算→回标题/重选；清空该角色槽，保留图鉴/结局/日志。**硬核单命**：0 应急针，死亡即失败。取消无限检查点。
- **存档**：4 角色槽 + meta（`jp_v2_run_<char>`、`jp_v2_meta`）；自动存档 = 章节开始、进入/操作安全屋、章节结束；退出/刷新从最近存档恢复；死亡不读档回滚；失败清空槽、保留 meta。硬核可从章节/安全屋存档继续，但死亡即结束。
- **武器（6 种 + 工具锤）**：`pistol`（12 发弹匣，伤害 16，弱点点 ×2，射程 420，射速 0.32s，换弹 1.4s，噪音 260）、`shotgun`（5 弹丸×12，近距扇形，射程 220，射速 0.8s，换弹 1.8s，噪音 520）、`rifle`（伤害 52，弱点点 ×2.5，射程 700，射速 0.72s，换弹 2.0s，噪音 650）、`tranq`（麻醉 34/发，累积 100 制服 8–20s，伤害 2，射程 380，噪音 180）、`flare`（照明 12s、引燃/吸引、范围灼烧，射程 500，噪音 300）、`stun`（近战电击，范围 90，伤害 10+硬直 40，电击 1.2s，冷却 0.9s）、`hammer`（基础近战，伤害 22，范围 88，冷却 0.6s）。携带 `primary1/primary2/tool`；初始：Grant 手枪+锤；Sattler 手枪+电击器；Malcolm 信号枪+手枪+锤；Muldoon 步枪+手枪+锤。弹药：`ammo_pistol/shotgun/rifle/tranq/flare`，稀缺，拾取/补给/奖励；武器/弹药不可制作/改装、无耐久。
- **恐龙**：6 种全部可击毙（含霸王龙）。T-Rex Boss：HP 2600，弱点头/眼/心脏（`weak` 倍率）；重武器 + 环境（电围栏/陷阱/诱饵/信号弹/爆炸桶）削弱；击杀演出+尸体。其他恐龙有部位/武器克制；麻醉/电击/陷阱可非致命制服；受伤会跛行/逃窜/狂暴；尸体保留（章节切换清除）。
- **追猎**：冲刺 6–8s 体力、慢跑/行走无限、闪避耗体力；T-Rex/猛龙撞断灌木/木栏/货箱/部分围栏（`destructible` 障碍）、撞树；感知=视线（夜间缩短/手电增加被发现）+ 声音（脚步/枪声/警报/爆炸）+ 气味/足迹（T-Rex 追踪受伤/血迹/信号弹；雨天减半）；草丛/阴影/关灯潜行；诱饵/陷阱/电围栏/爆炸桶/信号弹；动态音乐、心跳/呼吸、镜头震动、HUD 危险方向；Ch1 T-Rex 夜追与 Ch3 乱斗/码头为电影化高潮。
- **技能/被动**：
  - Grant：`足迹直觉`（标记 18m 内恐龙/巢穴/足迹 6s；CD 18s）；被动 `古生物学家的眼睛`（弱点伤害 +15%）。
  - Sattler：`战地急救`（回复 35 HP，清除中毒/流血，短暂加速；CD 25s）；被动 `急救训练`（医疗包 +10 效果，应急针复活额外 +10 HP）。
  - Malcolm：`混沌诱饵`（丢出诱饵吸引恐龙 6s；CD 20s）；被动 `混沌理论`（15% 概率闪避伤害/制作省 1 材料）。
  - Muldoon：`猎场陷阱`（放置陷阱，触发伤害 60+禁锢 3s；CD 20s）；被动 `猎场看守`（对恐龙伤害 +15%，换弹 -15%）。
- **环境交互**：`explosive_barrel`（可射击引爆，范围 170，对恐龙 120，对玩家 80）；`fence_switch`/`env:shock`（电围栏/电闸，对范围内恐龙持续/一次电击伤害）；陷阱；诱饵；信号弹；可破坏掩体；可修复电闸（支线）。

## 4. 探索、NPC、支线、动态事件、经济

- **探索**：补给箱（武器/弹药/医疗/电池/材料）、巢穴/领地、安全屋、可选 NPC/日志/档案、环境解谜（发电机/闸门/无线电塔/围栏电闸）、隐藏路线；POI 发现（接近/无线电/升级）与区域迷雾地图；指南针与主目标。
- **NPC（4）**：`zhou` 老周（护林员，Ch1 护林站）、`xiaoman` 小满（兽医实习生，Ch1 饲喂站，受伤）、`linlan` 林岚（系统工程师，Ch2 控制室）、`ahai` 阿海（船工，Ch3 码头/诱饵站）。对话/肖像/支线/营地驻留增益；可获救/失败/离开（无血腥）；未选三名主角不登场。
- **支线（9）**：见 §2；每章 3 条（Ch3 第 3 条由林岚无线电发布）；3–5 步；可接受/拒绝/失败/错过；奖励武器/弹药/材料/配方/基地升级/日志；NPC 结局与结局附记；不影响 8 结局档位、不卡主线。NPC 结果规则：完成其关键支线→获救/驻留；未完成→在章节结束时离开/失联（无血腥）。
- **动态事件（每章 6–8 类）**：`storm_front`、`power_out`、`fence_fault`、`migration`、`pack_hunt`、`distress_call`、`supply_drop`、`radio_signal`；按阶段/时间/位置/随机权重触发，有冷却与安全阀；一次一个；不永久毁基地、不强制必死；可避险/利用；存读档一致。事件文案/广播全量配音（关键广播）。
- **制作（工作台）**：`medkit`（cloth2+chemicals1）、`battery`（electronics1+metal1）、`decoy`（cloth1+chemicals1）、`trap`（metal2+wood1+cloth1）、`emergency_syringe`（chemicals2+metal1+cloth1，仅未满）、`part_barricade`（wood2+metal1）、`part_light`（electronics1+metal1+chemicals1）；无武器/弹药制作。
- **材料/物品**：5 材料；消耗品 `medkit`（+45HP，上限 3）、`battery`（手电 +60%）、`decoy`、`trap`、`emergency_syringe`（自动消耗，不可手动使用）；部件 `part_barricade`、`part_light`；拾取自动入包，材料自动拾取；无负重。
- **失败/错过结算**：章节结束时，未完成且未失败的支线可标记 `missed`，NPC 按规则离开/失联；已接受但关键步骤失败则 `failed`；主线不受阻。

## 5. 叙事与配音

- **主线**：1993-06-11 白天登岛（暴风雨前），傍晚风暴登陆、东区围栏断电、恐龙出笼；玩家角色设法穿过雨林/围栏区到游客中心，夜间在游客中心恢复主控并打开码头通道，黎明前到诱饵站启动诱饵广播、穿过乱斗、开闸登船；6-12 黎明撤离。原版四条人物线核心主题保留：Grant 找孩子/脚印；Sattler 救人/医疗；Malcolm 记录真相/混沌；Muldoon 守猎场/救赎。Hammond 在码头安全屋无线电指挥。
- **8 结局**：`dawn`（3/3 节点）与 `survivor`（任一缺失），按 4 角色 × 2；文本重写；结局页显示行动记录（击杀、获救 NPC、支线、档案、难度、用时、基地升级）与按击杀/NPC 变化的附记；档位不变。全量配音。
- **文本/配音**：`SCRIPT`（全部台词级文本，含 radio 标记）→ 全量配音；长文本（序章、章节卡、9 档案、12 节点反馈、8 结局）各自生成 1 条；选项 UI 文本不配音（NPC 提示句配音）。目标 **240–280 条、约 35–45 分钟、15–20MB**；声部：原 8 + 新 4（老周=Yunyang 低沉稳重变体；小满=Xiaobei 年轻女声；林岚=HsiaoYu 冷静女声；阿海=Yunjian 低沉变体）；全部 Edge TTS、构建期生成、本地打包、AI 声明。新增 4 声部 = 2 个新模型（Xiaobei、HsiaoYu）+ 2 个新变体（Yunyang 低音、Yunjian 低音）。核心 9 档案 + 长文本全配音；可选日志 `log:*` 仅文本。
- **可选日志**：`log:ch1:1/2`、`log:ch2:1/2`、`log:ch3:1/2` 共 6 条文本收集（不计入配音；用于探索叙事）。
- **游戏内文字**：制作信息/同人声明/16+ 提示/AI 配音声明；操作说明；档案与日志；NPC 对话/支线；事件提示；教程提示；结算/失败/结局。

## 6. 美术方向（全原创程序化 Canvas，无外部素材）

- **总风格**：写实电影感 2.5D；湿润雨林、暴风雨、钠灯暖光 vs 冷青夜雨、血红应急灯、枪口/信号弹暖光；电影颗粒/暗角/景深雾；高细节材质；UI 深色克制（墨绿/炭黑/骨白/琥珀/血红），衬线大标题 + 无衬线正文。
- **恐龙（6）**：电影式写实（非羽毛为主）：霸王龙（巨大、暗橄榄/褐、疤痕、湿鳞、琥珀眼）、迅猛龙（修长、褐/赭带深纹、黄眼、群猎）、双脊龙（细长、绿褐、双冠、展开颈伞）、似鸡龙（鸵鸟型、沙褐、高速）、腕龙（巨型、灰绿、长颈）、三角龙（粗壮、灰褐、角盾）。每物种至少：idle/walk/run/attack/hurt/roar/limp/death 帧；T-Rex 更高细节与体格；死亡帧带伤口/血（克制）。锚点脚底中心；程序化 rig 可参数化。  
- **角色（4）**：Grant（40+，卡其野外衬衫、皮质马甲/背带、宽檐帽、胡茬、地质锤/手枪）；Sattler（30+，野外背心、卷袖、束发、医疗包、电击器/手枪）；Malcolm（40+，深色皮夹克、黑衬衫、墨镜/胡茬、信号枪）；Muldoon（50+，卡其护林服、奔尼帽、胡须、步枪/霰弹枪、弹带）。写实比例/面部/衣褶/雨湿；idle/run/dodge/melee/hurt/dead + 各武器瞄准帧；肖像（选角/对话）。  
- **NPC（4）**：老周（50+ 护林员，旧雨衣、帽、胡茬）；小满（20+ 兽医实习生，马尾、雨衣、急救包）；林岚（30+ 系统工程师，眼镜、访客中心制服外套、平板）；阿海（40+ 码头轮机工，油污工装、毛线帽、络腮胡）。肖像 + 世界帧。  
- **世界**：三张手绘质感全图地面（雨林、游客中心室内/庭院、码头/岸线） + 60–80 个写实道具/建筑/植被/设施（见 `src/v2/world/props.ts` 清单）；写实光照（日光/暮色/夜/黎明、闪电、钠灯、应急灯、手电、信号弹、爆炸、枪口）；雨/雾/风/落叶/水花/血/弹壳/硝烟。  
- **屏幕美术**：标题主视觉（暴风雨丛林/围栏/霸王龙剪影与车灯，原创）、选角背景、3 张章节卡、8 张结局卡（4 角色×2 档）、序章插画、档案/地图质感、图标集（武器/弹药/材料/消耗品/升级/技能/UI）。  
- **UI**：全写实电影感（不沿用旧剪纸/丝网风）；1440×900 + 844×390；触控热区 ≥44px；文本清晰；无溢出。

## 7. 音频方向（全程序化 WebAudio，无外部采样）

- 保留并扩展原创 “Nightfall” 主题；新增 mood：`day`、`night`、`safehouse`、`boss`、`dawn`；既有 title/select/jungle/chase/interior/climax/ending 继续用于对应场景（映射见引擎）。
- 新增写实向 SFX：枪械（pistol/shotgun/rifle/tranq/flare）、reload、dryfire、弹壳、命中肉体、恐龙受伤/死亡/跛行、脚步变体、爆炸、拾取武器/弹药/物品、制作、升级、存档、任务完成、事件警报、空投、木/灌木破坏等（在现有 31 个基础上扩展）。
- 环境：昼夜雨林/室内/码头/风暴/海浪；手电开关、心跳/呼吸、体力；音乐随追猎/安全屋/昼夜动态切换。
- 语音全面接入现有 `AudioEngine`（duck、radio 滤镜、静音/音量/开关、暂停/死亡/切章停声）；新 NP 配音使用同管线。

## 8. 技术与目录

- 新 v2 入口 `src/v2/main.ts`；旧 v1 源码在最终清理前保留（v1.1 tag 可回退）。开发/QA 用 `5174`（无 HMR）或 `5175` dev；M1/M2 预览 `4174`（`dist-v2`）；最终 v2 构建到 `dist`，接管 LAN `:4173`。
- 目录：
  - `src/v2/art/**`：`contract.ts`（类型）、`tokens.ts`、`creatures.ts`、`world.ts`、`screens.ts`、`icons.ts`、`cache.ts`。
  - `src/v2/world/**`：`types.ts`、`props.ts`（道具键清单）、`maps.ts`（3 张地图）、`validate.ts`。
  - `src/v2/content/**`：`types.ts`、`ids.ts`、`title.ts`、`characters.ts`、`chapters.ts`、`script.ts`、`archives.ts`、`logs.ts`、`nodes.ts`、`endings.ts`、`npcs.ts`、`sidequests.ts`、`events.ts`、`tutorial.ts`、`index.ts`。
  - `src/v2/game/**`：`types.ts`、`data.ts`（武器/物品/配方/升级数值）、`inventory.ts`、`progression.ts`（支线/事件/基地）、`save.ts`、`input.ts`、`ai.ts`、`engine.ts`、`chapters.ts`、`mapdraw.ts`。
  - `src/v2/ui/**`：`contract.ts`、`index.ts`、`ui.css`、`touch.ts`、组件文件；预览页 `artifacts/v2-ui/preview.html`。
  - `src/v2/audio/**`（可选包装）：复用 `src/audio`；新增 SFX/moods 直接扩展 `src/audio`。
  - `scripts/voice-v2/**`：`export-spec.mjs`、`synthesize.py`、`build-manifest.mjs`、`validate.mjs`、`report.mjs`、`run-all.sh`；生成 `src/audio/voice-manifest.ts`、`public/voice-v2/**`。
  - `tests/v2/**`：单元、内容、地图、经济/任务、E2E；`docs/qa/V2_REPORT.md`、`docs/screenshots/v2-*.png`。
- 存档：`localStorage` 键 `jp_v2_meta`、`jp_v2_run_<character>`；`?reset=1` 清空；`?touch=1` 强制触控；`?hardcore=1` 可选；`window.__JP_DEBUG__` v2 API（见 §9）。
- 发布：`./scripts/pnpm build`（最终 v2）→ dist；`scripts/verify.sh` 更新为 v2 校验；M1/M2 用 `build:v2` → dist-v2。

## 9. 调试与 QA 接口（v2）

`window.__JP_DEBUG__`：
- `getState()`：`{ screen, character, difficulty, chapter, region, phase, timeOfDay, player:{x,y,hp,stamina,syringes,weapon,ammo,hidden}, dinosaurs:[{id,species,x,y,hp,state,dead}], objectives:{id,text,index}, archives, nodes, sideQuests, npcs, base, events, kills, stats, paused, dialogue }`。
- `startRun(character, {difficulty, chapter, step?, skipCards?, skipIntro?, godMode?})`。
- `teleport(x,y)`、`setGodMode(bool)`、`interact(id)`（真实交互语义：需在范围内；或 `forceInteract` 用于 QA）、`damageDino(id, amount)`、`spawnDino(species, x, y, opts)`、`killAll()`、`setTime(phase)`、`completeObjective(id)`、`openSafehouse(id)`、`grantWeapon(id)`、`grantItem(id,n)`、`grantMaterial(id,n)`、`acceptQuest(id)`、`completeQuest(id)`、`triggerEvent(id)`、`showEnding(char,tier)`、`killPlayer()`、`setVoiceEnabled(bool)`、`audioDebug()`、`mapDebug()`。
- 真实输入优先：键盘/鼠标/触控 E2E；debug 仅用于加速与覆盖。

## 10. 里程碑与 QA 门禁

- **M1**：v2 引擎/写实美术方向/Ch1 日→夜完整流程、武器/击杀/死亡/应急针/硬核、追猎/T-Rex Boss、基础安全屋（存档/复活/等待）+基础制作、桌面+触控核心操作；LAN `:4174`；核心单测 + E2E 冒烟 + 截图。用户可试玩。
- **M2**：Ch2/Ch3、4 角色、6 恐龙、3 大图、探索/地图/日志、4 NPC/9 支线/动态事件/基地升级/完整制作、全剧情/9 档案/12 节点/8 结局、全量配音、全套 UI/屏幕美术、全套音频。LAN `:4174`。
- **M3**：全量 QA（单测/内容/地图/经济任务/E2E/桌面真实键盘/手机真实触控/结局/配音/新系统/preview）、平衡/性能/移动端、文档/截图/报告、最终构建 v2.0 到 `dist`、LAN `:4173`、tag `v2.0`、保留 `v1.1-classic`。
- 验收门禁：每阶段 typecheck 0；v2 单测/内容/地图校验通过；真实输入主流程不依赖 debug；无 console error / 404 / 外网；语音/音频状态正确；手机 844×390 无溢出；LAN 可达。

## 11. 必须避免的旧版残留

- 不再出现“恐龙不会死亡/全程非致命/无血腥/PG-13/单夜/无限检查点/旧剪纸 UI/旧 105 条配音/旧 8 结局文本/旧 9 档案/旧 12 节点”作为当前版本表述；v1.1 文档保留在 tag 与历史中。README/DESIGN/QA 最终以 v2.0 为准。
