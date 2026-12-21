---
name: nightfall-art-style
description: "Nightfall Field Dossier 画风：把页面、应用、游戏做成「雨夜电影感写实野外档案」——墨绿近黑、骨白、钠灯琥珀、血红与苔绿；全幅程序化主视觉、宋体大标题、细线仪表盘、颗粒/暗角与克制有重量的动效。Use when the user asks for this game's art style / 这个游戏的画风 / 夜雨电影感 / 暗绿写实生存档案风, or asks to build a landing page, portfolio, dashboard, app, docs or mini-game with that look. Ships a zero-dependency CSS + Canvas kit, three working examples, and a QA checklist."
---

# Nightfall Art Style · 雨夜电影感 · 野外档案

> 一句话：**把页面/应用/游戏做成一份被雨打湿的现场档案。**
> 冷湿的墨绿黑夜 + 一点钠灯琥珀 + 骨头色的宋体字 + 细到一根头发的仪表线 + 会呼吸的颗粒与暗角。
> 这不是「黑金奢华」，也不是赛博霓虹；它是**风暴夜里的值班室**：克制、沉、湿、准。

本 skill 来自《侏罗纪公园：失控之夜》v2.0 的原创美术与 UI 系统，但**画风是语言，不是故事**：不要复刻 Jurassic 的名称、角色、恐龙设定或官方标识。用它去做**北境观测站、深海研究站、档案馆、安保值班台、探险品牌、游戏 HUD**都可以。

## 先看这里（30 秒决定怎么做）

| 用户要什么 | 用哪张脸 | 直接起手 |
|---|---|---|
| 落地页 / 品牌页 / 作品集 / 文档 / 活动页 / 介绍页 | **A · Field Dossier 野外档案** | 复制 `examples/expedition-landing.html` |
| 后台 / 仪表盘 / 控制台 / 工具 / SaaS / 管理应用 | **B · Operations Console 值班指挥台** | 复制 `examples/field-console.html` |
| 小游戏 / 交互体验 / 可玩演示 / 展示型 H5 | **C · Night Shift 守夜**（俯视 2.5D + HUD） | 复制 `examples/perimeter-night.html` |
| 三个都要看 / 给用户看风格 | 索引与截图 | `examples/index.html`、`screenshots/` |

参考实拍（原游戏，只学**语言**，不要照搬内容）：`references/gallery/*.jpg`。

**开工前必读**：`references/style-dna.md`（审美铁律） + 与目标最接近的 `examples/*.html`。
其余按需查：`references/tokens.md`、`components.md`、`illustration.md`、`motion.md`、`recipes.md`、`qa-checklist.md`。

## 两条交付路径

**1）单文件 / 小页面（最快，推荐先跑通）**
- 从最接近的示例整份复制，改文案、配色明暗、主题与内容；保留它的骨架（art + scrim + 排版 + 面板）。
- 资产引用同目录 `../assets/nightfall.css` 与 `../assets/nightfall-kit.js`；交付时把 `assets/` 一起复制进新项目（或内联成一个文件）。

**2）接入已有项目（React / Vue / Svelte / 原生皆可）**
- 把 `assets/nightfall.css` 引入（全局，前缀只有 `.nf-*` / `--nf-*`，不污染宿主），页面根节点加 `class="nf-html"`（或在局部使用 `.nf-*` 组件）。
- `assets/nightfall-kit.js` 是零依赖 UMD/全局 `window.Nightfall`，不依赖任何框架；React/Vue 里在 `useEffect`/`onMounted` 调 `Nightfall.mountBackdrop(canvasRef.current, {...})`。
- 不要引入 Tailwind/UI 库来「重做」这套视觉；用它的 token 与类即可。需要组件化时，把示例里的 HTML 拆成组件，CSS 保持原样。

## 不可谈判的 12 条（Full version → `references/style-dna.md`）

1. **先有主视觉，再有排版。** 首屏必须有一张全幅、有空气与光源的电影感画面（Canvas 程序化或项目自有插画）。左边/底部留出暗区放字；文字永远压在 Scrim 上，不在花纹里硬怼。
2. **配色纪律 ≈ 80 / 12 / 5 / 3。** 80% 墨绿近黑 + 苔绿；12% 骨白文字；5% 钠灯琥珀/旧金；3% 血红或冷青做信号。禁止纯白、纯黑 `#000`、饱和蓝/紫/青、霓虹、彩虹渐变。
3. **字有三层。** 宋体/衬线做标题（大字、加宽字距、骨白）；Condensed 全大写做 9–11px 微标签（字距 0.18–0.28em）；等宽字做坐标、编号、时间、读数。正文用无衬线，行高 1.75–1.9。
4. **面板是「档案纸」，不是玻璃卡片。** 1px 发丝线、2–4px 小圆角、半透明墨绿底、最多一条 2px 彩色左边线；可加角标/刻度/编号。不要大圆角、不要厚投影、不要 Material/玻璃拟态堆叠。
5. **一个视图里只有一个琥珀主按钮。** 主按钮是钠灯：上亮下暖的琥珀渐变 + 深墨字；其余全是幽灵按钮/文字链。按钮要有按压下沉 1px 的重量。
6. **把信息写成档案。** 编号（`ARC-041` / `S-04` / `01 / 03`）、坐标、时间戳、英文小标签（`NIGHT SHIFT` / `PERIMETER`）、进度刻度、状态标签。不要营销腔、感叹号、emoji、烂大街 icon。
7. **质感三件套：颗粒 + 暗角 + 雨。** 全站固定颗粒/扫描线（很轻），主视觉里有雨线、雾、湿反光；画面上再叠径向暗角。颗粒与暗角永远 `pointer-events:none`，不能挡交互与可读性。
8. **光是主角。** 冷青/墨绿是环境；钠灯琥珀是「人留下的光」；血红只在危险/告警/失去时出现；冷青只做通信/数据。光源要有光池、光束、空气尘与反射，别只画一个圆。
9. **动效克制但重。** UI 150–240ms，ease-out；入场依次浮现 400–700ms；按钮 hover 是边框变暖、按压下沉 1px。游戏/交互才有：预备—前突—回收、后坐力、命中停顿 30–42ms、T-Rex 级慢动作 0.34s、ease-out 闪避、尘土与残影。**输入永远即时**，重量只放在视觉层。`prefers-reduced-motion` 必须全关。
10. **完全离线、可复现。** 不出网、不引 CDN、不引图片/字体文件（系统字体 + Canvas 程序化）；所有随机由 seed 决定。`nightfall-kit.js` 的 `paint*` 不依赖网络。
11. **移动端不是缩小版。** 390×844 / 844×390 必须不横向溢出；面板堆叠；触控目标 ≥44px；手机横屏游戏用「整屏舞台」模式。至少测 390 与 1440 两个宽度。
12. **不要抄 IP。** 不要 Jurassic Park 的 logo、角色、恐龙名、台词、电影构图；不要用电影海报/剧照。画风可以像，内容必须是你自己的主题（探险站/档案馆/实验室/安保/远洋/山区 etc.）。

## 两个文件，够你起一座站

```html
<!-- 1) 把 assets 拷进项目 -->
<link rel="stylesheet" href="assets/nightfall.css">
<script src="assets/nightfall-kit.js"></script>

<!-- 2) 页面根节点挂 nf-html；背景/颗粒/暗角是全局图层 -->
<html lang="zh-CN" class="nf-html">
<body>
  <div class="nf-bg" aria-hidden="true"></div>
  ...
  <div class="nf-grain" aria-hidden="true"></div>
  <div class="nf-vignette" aria-hidden="true"></div>
</body>

<!-- 3) 主视觉：一行搞定；也可以 data-nf-backdrop 自动挂载 -->
<canvas id="heroArt" class="nf-hero__canvas" aria-hidden="true"></canvas>
<script>
  Nightfall.mountBackdrop(document.getElementById('heroArt'), {
    variant: 'storm',            // storm | dusk | dawn
    seed: 1993,                  // 确定性：换 seed 换天气/结构
    subject: 'tower',            // tower | none（也可自己画主体）
    eyes: true,                  // 林线里的一对琥珀眼
    sign: { top: 'BOREAL', bottom: 'FIELD STATION 04 · 北境观测站' }
  });
  Nightfall.initReveal();        // .nf-reveal 随滚动浮现；自动处理 reduced-motion
</script>
```

`nightfall-kit.js` 速查：

| API | 用途 | 关键参数 |
|---|---|---|
| `Nightfall.paintBackdrop(canvas, opts)` | 画一张电影感主视觉（天空/风暴/松林/塔灯/围栏/蕨/雨/颗粒/暗角） | `variant`、`seed`、`subject`、`eyes`、`sign`、`lightning`、`rain`、`width`、`height` |
| `Nightfall.mountBackdrop(canvas, opts)` | 立即绘制 + ResizeObserver 重绘 | 同上 |
| `Nightfall.paintMap(canvas, opts)` | 画一张战略地形图（等高线/河/林/围栏/灯标/网格/罗盘） | `seed`、`lamps`、`lamps[].label` |
| `Nightfall.mountMap(canvas, opts)` | 静态地图 + 雷达扫掠动画；返回 `{stop}` | `animated`、`seed` |
| `Nightfall.chart(canvas, series, opts)` | 折线/面积读数图（多序列） | `colors`、`labels`、`min`、`max`、`fill` |
| `Nightfall.makeGround({w,h,scale,seed})` | 俯视 2.5D 林地/围栏/土路/水洼 → 返回离屏 canvas；游戏底图 | `w`（逻辑 1000）、`h`（620）、`scale`（1.5） |
| `Nightfall.rain(ctx,w,h,t,opts)` | 每帧动态雨线（游戏） | `count`、`color`、`speed`、`alpha` |
| `Nightfall.initReveal(root?)` | IntersectionObserver 入场；自动加 `.nf-js`；reduced-motion 直接显示 | — |
| `Nightfall.toast(msg, {title,kind,ttl})` | 右下角档案式 toasts | `kind: 'danger' | 'teal'` |
| `Nightfall.rng(seed)` | 确定性随机（全站美术可复现） | 数字 |

CSS 速查：`nf-wrap`、`nf-section`、`nf-kicker`、`nf-display`、`nf-en`、`nf-lede`、`nf-panel`（`--pad`、`--corners`、`--accent`/`--accent-teal`/`--accent-blood`、`--amber`、`--teal`）、`nf-btn`（`--primary`、`--ghost`、`--danger`、`--sm`、`--lg`、`--block` + `.nf-btn__text b/small`）、`nf-stats`/`nf-stat`、`nf-bar`（`--teal/--blood/--ok`、`--ticks`、`--val`）、`nf-tag`（`--ok/warn/danger/info/mute`）、`nf-chip`、`nf-table`、`nf-feed`、`nf-tabs`、`nf-tab`、`nf-side`、`nf-field`/`nf-input`/`nf-select`/`nf-textarea`、`nf-check`/`nf-switch`、`nf-dialog`、`nf-toast`、`nf-hudcard`、`nf-banner`、`nf-keybar`、`nf-keycap`、`nf-stamp`、`nf-hazard`、`nf-rule`、`nf-ticker`、`nf-footer`。完整清单与标记见 `references/components.md`。

## 按目标类型的起手式

### A · Field Dossier（页面）
顺序：**Hero（主视觉 + 大标题 + 一个琥珀主按钮）→ 通告 Ticker → 01 现场手册（3 个档案卡）→ 02 实时态势（统计 + 读数图 + 目标面板 + 电台）→ 03 装备/清单 → 宽幅 CTA（换 dawn 变体）→ 声明/页脚**。
详见 `examples/expedition-landing.html` 与 `references/recipes.md`。

### B · Operations Console（应用）
外壳：**左侧栏（品牌 + 夜班时钟 + 6 个带编号的导航 + 系统状态）→ 顶栏（面包屑、状态标签、搜索、通知、值班章）→ 主体（4 个 KPI → 大地图 + 告警流 → 数据表 + 波形）**。视图切换必须是**真的**（至少 4 个可用视图：总览/对象/日志/档案/设置），按钮必须真的改状态（重燃灯标、搜索过滤、导出对话框）。
详见 `examples/field-console.html`。

### C · Night Shift（游戏）
**一屏舞台**（16:10，如 1000×620 逻辑分辨率）：全幅俯视林地 + 3 盏钠灯 + 围栏 + 雨 + 颗粒；HTML HUD 压在 canvas 上：左上时钟/目标，右上灯标与完整度，左下生命/手电，底部按键条/触控按钮，中间出现情境提示；开始/暂停/结局三个 overlay 都要像一张电影海报。玩法必须**真的可玩**（输入、碰撞、胜负、重开）。
详见 `examples/perimeter-night.html`。

## 交付前最后的关卡（→ `references/qa-checklist.md`）

- [ ] 1440×900 与 390×844 **无横向溢出**；手机横屏游戏一屏放得下（`min(100vw, 100svh × 1000/620)`）。
- [ ] 首屏 3 秒内看懂「这是什么、点哪里」；主按钮唯一、可点、键盘可聚焦。
- [ ] 所有交互都是真的（不是假按钮）；状态切换、筛选、弹窗、toast、重开都能用。
- [ ] 没有外链（图片/CSS/字体/請求）；断网仍完整。
- [ ] 颜色与对比：正文 ≥ 7:1、微标签 ≥ 4.5:1；不靠颜色单独传达状态（配文字/形状）。
- [ ] `prefers-reduced-motion` 下无循环动画/无入场隐藏。
- [ ] 截图对照 `references/gallery/`：是否有「冷绿环境 vs 暖灯」、「宋体大标题 + 微标签」、「细线面板」、「颗粒/暗角/雨」四件事。
- [ ] 结论：如果遮住 logo，它仍然像同一部电影里的另一张海报；而不是像另一个模板。

## 资源地图

| 文件 | 内容 |
|---|---|
| `references/style-dna.md` | 审美总纲、配色与光、构图、材质、字体、母题、语气、反模式 |
| `references/tokens.md` | 全部 CSS 变量、字阶、间距、圆角、状态色、对比度、断点、动效 token |
| `references/components.md` | 每个 `.nf-*` 组件的骨架、用法、禁用写法 |
| `references/illustration.md` | 程序化美术：图层顺序、调色、kit API、`paintBackdrop`/`paintMap`/`makeGround` 的用法与扩展 |
| `references/motion.md` | UI 与游戏动效：时间、缓动、预备/前突/回收、后坐力、命中停顿、慢动作、reduced-motion |
| `references/recipes.md` | 三类产品的结构蓝图、内容脚本、跨行业改编、常见坑 |
| `references/qa-checklist.md` | 可执行的验收清单（视觉/响应式/可访问性/性能/离线/截图） |
| `references/gallery/` | 原游戏 7 张参考实拍（学语言，不抄内容） |
| `assets/nightfall.css` | 零依赖设计系统（tokens + 40+ primitives） |
| `assets/nightfall-kit.js` | 零依赖 Canvas 美术工具箱（主视觉/地图/俯视地面/图表/雨/入场/toast） |
| `examples/expedition-landing.html` | 示例 A：北境观测站 · 落地页 |
| `examples/field-console.html` | 示例 B：北境现场指挥台 · 多视图应用 |
| `examples/perimeter-night.html` | 示例 C：LAST LIGHT · 60 秒俯视生存小游戏（键鼠 + 触控） |
| `examples/index.html` | 三张脸的总览索引 |
| `screenshots/` | 三个示例的实拍（1440 桌面 + 844×390 触控） |

## 使用示例（用户怎么说都行）

- 「用 nightfall-art-style 画风做一个山地救援队的官网，要有主视觉和装备清单。」
- 「按这个游戏的画风，把我们的碳排放数据做成一个好看的后台仪表盘。」
- 「做一个能玩 1 分钟的小游戏，画面像这个游戏一样下雨、有灯、有档案感。」
- 「/nightfall-art-style 帮我做一个独立游戏的宣传落地页，主题你来定。」

**默认行为**：用户没说主题 → 用**一个原创、克制的机构/地点**做主题（如 `BOREAL FIELD STATION 04`），不要复刻游戏角色与名称；用户给了品牌/行业 → 保留本 skill 的色彩、光、字体与质感，把内容与「档案」语义换成对方领域（观测日志 → 发布记录；灯标 → 服务节点；围栏完整度 → SLA/健康度；守夜 → 值守/值班）。先问自己「这页的三件大事是什么」，用一张主视觉、三段档案、一组读数、一个主 CTA 把它讲清楚。

> 记住：**冷的环境，暖的一盏灯，骨白的一行字，一根头发那么细的线，和一阵雨。**
> 其他的，都删掉。
