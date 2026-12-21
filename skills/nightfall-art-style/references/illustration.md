# Illustration · 程序化电影感主视觉与场景

> 目标：**没有一张外部图片，也能画出「雨夜电影截帧」**；而且每次刷新/换 seed 都有一点点不同，但不会崩。
> 所有实现都在 `assets/nightfall-kit.js`（零依赖 Canvas 2D）。先读 API 速查（`SKILL.md`），再看本页的图层顺序与调色方法。

## 1. 原则

1. **先光，后物。** 先铺冷色天空 → 暖色光池/光晕 → 远脊/雾 → 中景林带 → 主体（塔/兽/灯）→ 前景蕨/枝 → 雨 → 颗粒/暗角。物是剪影，光是主角。
2. **剪影 + 轮廓光 + 一个热点。** 任何主体（塔、恐龙、树、船）用深色底剪影，朝光一侧描 1–2px 暖/冷 rim；再给一个最亮的局部（灯芯、眼睛、窗）。
3. **永远比你想的更暗。** 背景压到 `#040908–#0e1e1b`；高光面积 <5%；靠长渐变、雾与暗角把暗部做出层次，而不是加亮。
4. **所有东西略有噪点。** 云/雾/植被用大量低 alpha 椭圆叠加（`soft`），不要干净的矢量渐变块；最后再加 grain。
5. **留字区。** 主视觉左侧 45–55% 用 scrim 压暗；不要在画面中心放高对比细节抢字。游戏里让 HUD 四角落在暗区。
6. **确定性。** 任何随机都用 `Nightfall.rng(seed)`；换 `seed` 得到不同天气/树林/云形，但同一 seed 必一致（截图可复现、QA 可对比）。

## 2. `paintBackdrop(canvas, opts)` 的图层（从底到顶）

| # | 图层 | 实现要点 |
|---|---|---|
| 1 | 天空 | 5 段线性渐变：近黑蓝 → 深青 → 墨绿 → 地平线暖雾；`variant` 决定色板 |
| 2 | 地平线光 | 右 77% 处 2–3 个巨大 `soft` 椭圆（钠灯暖雾 + 热点）；左 20% 一条冷青雾 |
| 3 | 云 | 20 个深色大椭圆（source-over）+ 12 个亮边薄云（screen），在 y 3%–34% |
| 4 | 闪电 | 1 主 1 副 + 2–5 分支；4 次描边：宽光晕→中→细→亮芯；`screen`；仅在 `storm` 且 `lightning !== false` |
| 5 | 远脊 + 松林带 | 2 条起伏山脊（`drawRidge`）+ 松树剪影带（`drawPine`，远小近大）+ 横向雾带 |
| 6 | 地面 | 从地平线到画面底：`ground0 → ground1`；湿反光条纹（短、暖/冷、低 alpha） |
| 7 | 侧景松树 | 左/右侧 12–16 棵大松剪影，压住画面边缘 |
| 8 | 主体 | `subject:'tower'` 或 `'none'`；塔由 `drawTower` 画：围栏、四腿桁架、平台/小木屋（暖窗）、天线红灯、可转的探照灯、光锥、光池、门牌；也可自定义 |
| 9 | 眼睛（可选） | `eyes:true` 时在 `eyesX/eyesY`（默认 57%,56%）画一对琥珀小眼 + 消光；别放在字下 |
| 10 | 前景植物 | 底部左右各 2 丛大蕨（`drawFernCluster`），右侧树干 + 顶右枝（`drawBranch`）；深色、留一点 rim |
| 11 | 雾 | 地平线/前景 2–3 条低 alpha 大雾团 |
| 12 | 雨 | `addRain`：数量按面积（w×h/4200），斜 0.26，亮/暗两层；细线 + 几根近景亮线 |
| 13 | finish | `addGrain`（tile 160px，overlay）+ `addVignette`（径向 + 底暗）；主视觉返回 `{width,height}` |

实现时用 `ctx.save()/restore()` 隔离 `globalCompositeOperation` 和 `globalAlpha`；每层结束恢复。`soft()` = 一个带椭圆变换的径向渐变（中心 α→0.52 α→0），模式 `screen`（发光）或 `source-over`（暗雾）。

### 调色板（`Nightfall.palettes`）
- `storm`：天 `#02070a→#1d3632`；glow `#d18a44`/`#ffd79a`；松 `#0a1c1e/#071614/#040c0b`；雨 `#bcd9d9`；闪电 `#e3f5f9`。
- `dusk`：地平线更暖（`#6a4a2a`），无闪电；适合「天快亮 / 更旧」的时刻。
- `dawn`：天 `#0a1216→#e8b77c`，glow `#ffd08a`，松变暖褐；CTA / 结局 / 希望。`paintBackdrop` 在 `dawn` 时自动不加闪电、云更少。

**自定义色板**：直接改 `Nightfall.palettes.myTheme = {...}`（复制 `storm` 改 hex）或传 `variant` 之外自己包装。保持结构：sky[]、glow、glowHot、mist、mistWarm、far/mid/near、pine*、fern、fernRim、lamp/lampCore、rain、lightning、ground0/1、sign。

## 3. `subject`：塔 / 无 / 自定义

- `subject:'tower'`（`storm`/`dusk` 默认）：70 行代码的 `drawTower` —— 四脚桁架 + 交叉撑 + 梯子 + 平台/栏杆 + 小木屋（暖窗 + 雨棚）+ 天线红灯 + 左侧探照灯（光锥扫向左下）+ 光池 + 门牌。这就是「有人值守」的视觉锚点。
- `subject:'none'`：纯风景（丘、松、雾、雨、蕨）；用于小卡片/次级区块。
- **自定义主体**：在 `paintBackdrop` 之后、或在同层里自己画（先 `mountBackdrop` 画好场景，再用第二个 canvas 画主体，或直接改 kit）。要遵守：剪影深于背景；光只从某个方向来；边缘 1–2px rim；眼睛/灯芯是唯一亮点；形体可以夸张（大、近、遮住地平线）；留空给字。

### 画「生物」的要点（从原游戏里抽出来的通用语言）
- **先暗后亮**：身体 `#050f0c–#1b2a20`，只在朝光侧用 `rgba(255,210,140,.6–.8)`（暖）或 `rgba(111,176,160,.35)`（冷）描一条不闭合的轮廓；不要全描边。
- **轮廓要有剪影记忆点**：大头/长颈/背棘/张开的颌/角/前肢。远看像剪影，近看有牙/鳞。
- **眼睛**：暖琥珀 `#ffd27a` 核心 1–3px + `softDot` 6–14px 光晕；一只或两只；放在暗部才亮。
- **湿**：高光用短弧线/小点，不要大块塑料反光；雨线可以穿过身体。
- **克制伤口**：只在受伤/死亡帧出现少量暗红（`#8a1512`），不血腥特写。
- 原游戏 `creatures.ts` 是 132 帧逐帧程序化绘制（T-Rex 800×550、4 英雄 80 帧、4 NPC 40 帧）；本 kit 不包含角色骨骼，若做游戏请用**俯视/剪影**或直接按上述规则自绘 sprite。`examples/perimeter-night.html` 展示了俯视「潜行者」的 40 行版本：身体椭圆 + 腿/尾/背棘 + 眼睛 + 眩光弧。

## 4. `paintMap(canvas, opts)`：战略/地形图

- 底：墨绿地形（140 个低 alpha 椭圆斑驳）。
- 等高线：两座山，每座 6–8 圈；用 `rad × (1 + 0.12 sin(3a+seed) + 0.06 sin(5a+…))` 的不规则闭合曲线，每 3–4 圈加粗/提亮（index contour）。
- 河：双三次曲线；宽 16px 冷青底 + 内层深青 + 1px 高光 + 虚线反光；`screen` 叠加。
- 林：围绕四角/边缘的树冠团（每团 50 个大小不一的深绿椭圆 + 高光）；中间留出空地。
- 土路：从南到围栏的贝塞尔，棕 9px + 虚线车辙。
- 围栏：横贯的 1.2px 骨白线 + 2px 短竖柱 + 虚线上层线；`PERIMETER 04` 标签。
- 灯标：4 个琥珀点 + 3 层圈 + `L1..L4` mono 标签。
- 网格 8×5：`rgba(236,229,211,.055)`；边缘 `A–H`、`01–05` mono 小字。
- 指北针（右上）、比例尺（左下）、标注；最后 grain + vignette。
- `mountMap`：把静态底图缓存到离屏 canvas，再用 rAF 画**雷达扫掠**（扇形渐变 + 一条亮线）+ 3 个脉冲点；ResizeObserver 重建；`prefers-reduced-motion` 只画静态；返回 `{stop}`。
- 用法：应用仪表盘主图（`field-console.html#opsMap`）、游戏里的区域地图。

## 5. `makeGround({w,h,scale,seed})`：俯视 2.5D 地面（游戏底图）

`examples/perimeter-night.html` 的底图。逻辑坐标 **1000×620**，按 `scale=1.5` 画到 1500×930 离屏 canvas，再 `drawImage` 到主画布（主画布 setTransform(1.5)）。
图层：
1. 林地底：竖向渐变 `#06110d→#0e1f16→#1a2c1d→#08120e` + 中心 `soft` 提亮。
2. 苔/草斑驳 260 个椭圆 + 130 片落叶点。
3. 土路（`bezier`，棕 76/58/30px 三层 + 车辙虚线 + 石粒）。
4. 水洼 6 个：深青渐变椭圆 + 边高光 + 暖/冷倒影 + 2 圈雨涟漪。
5. 岩石 7 个：不规则多边形 + 暗面/高光/苔；草簇 170 组；倒木/木箱/油桶。
6. 顶部林冠：3 层树冠团（暗→中→高光），边缘树干；顶部压暗渐变。
7. 围栏：底部投影 + 3 条线（带垂度）+ 每 68px 立柱（木色/高光/箭头帽）+ 每 3 根一块黄黑告示牌。
8. 前景蕨（4 丛）+ 近围栏暖光洗 + grain + vignette。

**动态层**（游戏自己画，不放在 ground）：
- 灯：光池（径向琥珀）→ 光锥（线性渐变多边形，`screen`）→ 灯杆/灯罩/灯芯 → 灯芯 bloom → 燃料弧环（amber/red）。
- 手电：从玩家朝 aim 的锥形渐变（外锥 + 内热锥 + 尘粒）；源点 glow。
- 生物/玩家：见下图；先影后体，rim 光；眼睛加 `softDot`。
- 雨（`Nightfall.rain`）、雾（2 个 `soft` 大椭圆）、受击红晕（DOM 层）。
- 所有动态用 `ctx.save/restore`；`globalCompositeOperation='screen'` 只包发光部分。

## 6. 自己画主视觉（不依赖 kit 的 subject）

```js
const cv = document.querySelector('#art');
const ctx = cv.getContext('2d');
// 1) 尺寸与 DPR
function fit(cv, draw) { const dpr = Math.min(2, devicePixelRatio||1); const r = cv.getBoundingClientRect();
  cv.width = Math.round(r.width*dpr); cv.height = Math.round(r.height*dpr);
  const c = cv.getContext('2d'); c.setTransform(dpr,0,0,dpr,0,0); draw(c, r.width, r.height); }
fit(cv, (c, w, h) => {
  // 2) 天空/地面大渐变
  let g = c.createLinearGradient(0,0,0,h); g.addColorStop(0,'#040a0c'); g.addColorStop(.55,'#123033'); g.addColorStop(.7,'#2a3a2c'); g.addColorStop(1,'#050c0a'); c.fillStyle=g; c.fillRect(0,0,w,h);
  // 3) 光源：radial glow（screen）+ 光锥（linear gradient 多边形）
  // 4) 剪影：贝塞尔/多边形 path，深色；朝光侧 1–2px rim
  // 5) 颗粒/暗角：Nightfall.addGrain(c,w,h,.5); Nightfall.addVignette(c,w,h,.82);
});
```
**常用配方**：
- radial glow：`createRadialGradient(x,y,0,x,y,r)`，`rgba(255,196,107,.35)→rgba(...,0)`，`globalCompositeOperation='screen'`。
- 光锥：`createLinearGradient(x0,y0,x1,y1)`，近端 α .24→远端 0；路径 = 灯点 → 远端展开的两角；`screen`。
- 雨：`Nightfall.addRain(ctx,w,h,seed,{color:'#bcd9d9'})`（静态）或 `Nightfall.rain(ctx,w,h,t,{count:115})`（每帧）。
- 蕨：`Nightfall.drawFernCluster(ctx,x,y,size,baseAng,spread,pal,alpha,seed)`；`drawLightning` 也可单独用。
- 水洼/湿地：深青椭圆 + 1px 高光弧 + 暖/冷 `soft` 倒影。
- 告示牌：深底圆角矩形 + 琥珀描边 + Condensed 大字 + 小字 + 锈点。

**性能**：`paintBackdrop` 在 1440×900 ×2 DPR 下是一次性约 30–80ms；**不要每帧重画**。动画只更新动态层（雨、光、粒子、实体）。`mountBackdrop` 用 ResizeObserver 去抖 160ms。`makeGround` 一次性；每帧 `drawImage(ground)` + 动态。避免在 rAF 里 `createRadialGradient` 太多次（可缓存静态光池到离屏，动态只保留小 glow）。DPR 上限 2。
**可复现**：固定 `seed`；不要用 `Math.random()` 画静态美术（动态粒子可以）；`grain tile` 与 `fallback` 必须一致。
**可访问性**：装饰画布 `aria-hidden="true"`；承载信息的 canvas（地图/图表）用 `role="img"` + `aria-label` + 旁边可读文本；雨/闪烁 ≤3Hz（避免光敏）；reduced-motion 时停循环雨/雷达。

## 7. 主视觉检查清单

- [ ] 一眼能看到：**一个光源**、**一个主体剪影**、**一条地平线**、**一点湿反光**、**雨**。
- [ ] 左侧/底部压暗够不够放字？把字放上去读一遍（对比度）。
- [ ] 主体是否只靠剪影+rim+一个亮点成立？去掉细节还好看吗？
- [ ] 有没有一块纯黑/纯亮没层次？加雾/soft/湿条纹/grain。
- [ ] 换 `seed` 几次：天空/树/雨是否仍然成立？（没崩、没穿帮）
- [ ] 1440 与 390：裁切后主体仍在、字仍在。
- [ ] 和 `references/gallery/title.jpg`、`night-trex.jpg` 并排看：冷暖对比、暗部层次、颗粒、构图是否同一家族？
