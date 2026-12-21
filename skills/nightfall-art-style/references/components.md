# Components · 组件骨架与用法

> 所有类都在 `assets/nightfall.css`；这里给**可用 markup** 与「为什么」。完整效果以 `examples/*.html` 为准。
> 页面根：`<html lang="zh-CN" class="nf-html">`，全局加 `<div class="nf-bg">`、`.nf-grain`、`.nf-vignette`（见 `SKILL.md` 的 bootstrap）。

## 1. 品牌 / 顶栏 / 导航

```html
<a class="nf-brand" href="#top">
  <span class="nf-brand__seal" aria-hidden="true">B</span>
  <span class="nf-brand__text">
    <span class="nf-brand__name">BOREAL FIELD STATION</span>
    <span class="nf-brand__sub">北境观测站 · 63°N · EST. 1987</span>
  </span>
</a>
<nav class="nf-nav" aria-label="主导航">
  <a href="#notes">值班手册</a><a href="#situation">今夜态势</a><a href="#kit">装备</a>
</nav>
```
- 徽记为圆形双环 + 虚线内环 + 单字母；名字 Condensed 宽字距；副标 8.5px。
- 顶栏在 Hero 里用**绝对定位**（`.hero-top { position:absolute; inset:0 0 auto; z-index:12 }`），不要在 `.nf-hero` 的 flex 行里当兄弟——否则会并排挤成竖排（踩过）。
- `.nf-topbar` / `.nf-topbar--sticky` 用于应用/内页；sticky 为 `rgba(5,11,9,.82)` + blur。

## 2. 按钮

```html
<a class="nf-btn nf-btn--primary nf-btn--lg" href="#">
  <span class="nf-btn__ico" aria-hidden="true">…svg 16…</span>
  <span class="nf-btn__text"><b>开始夜巡</b><small>BEGIN NIGHTWATCH</small></span>
</a>
<button class="nf-btn nf-btn--ghost" type="button">阅读值班手册 ↓</button>
<button class="nf-btn nf-btn--sm nf-btn--ghost" type="button">重燃</button>
<button class="nf-btn nf-btn--danger nf-btn--sm" type="button">放弃这一夜</button>
```
- 主按钮：琥珀渐变 + 深墨字 + 顶部内高光；hover 变亮；active 下沉 1px。一个视图只放一个 `.nf-btn--primary` CTA。
- 幽灵按钮：只描边；hover 边框变琥珀、字变亮。
- `.nf-btn--sm` 34px：只用于表格/密集区（手机上尽量 44px）。
- 文字按钮 `.nf-btn-text`：次要链接式（如「制作信息」「操作说明」）。
- 不要：渐变描边、圆角 999px 药丸、图标按钮不写 aria-label、主按钮写两个。
- 图标：内联 SVG，`stroke-width:1.4–1.6`，`currentColor`，16/18/20px；**不用 emoji**。

## 3. 标题块 / Kicker / 引语

```html
<div class="nf-kicker">FIELD NOTES · 值班手册</div>
<h2 class="nf-h2">今晚，只做三件事。</h2>
<p class="nf-body nf-body--dim" style="max-width:44em">…</p>

<div class="nf-eyebrow"><b>01</b> KEEP THE LIGHTS</div>   <!-- b 为琥珀 -->
<p class="nf-quote">「灯灭的那一侧，不要停留。」</p>
```
- `.nf-section-head` + `__main` + `__meta`：左标题/说明，右 `nf-index` + tag。
- `.nf-section-head` 内容：kicker（1）→ h2（1 行，短）→ 1 句正文；右侧只放编号/标签，不放按钮（除非页面需要）。
- 英文编号习惯：`01 / 03`、`NOTE 01`；数字用 tabular-nums。

## 4. 面板

```html
<section class="nf-panel nf-panel--pad nf-panel--accent">
  <div class="nf-panel__head">
    <div class="nf-panel__title"><span>CURRENT OBJECTIVE</span><b>完成第一次完整夜巡</b></div>
    <span class="nf-tag nf-tag--warn">进行中</span>
  </div>
  <div class="nf-panel__body">…</div>
  <div class="nf-panel__foot">…</div>
</section>
```
变体：
- `--pad` 16–24px 内边距；`--tight` 12/14px。
- `--amber`（暖墨底，稀有）、`--teal`（冷青底，通信/数据）。
- `--accent`：左边 2px 琥珀；`--accent-teal`；`--accent-blood`（危险/失败）。**每条左边线 = 一个语义**。
- `--corners`：四角 12px 琥珀角线；只给**主图/重点面板**，不要全站。
- 无边框纯底：`background: rgba(...)`（如电台条）；不要用阴影代替层级。
- `.nf-card`（档案卡）：`__art`（高 160–190，canvas/img + 底暗渐变 + `__num`）→ `__body`（eyebrow → h3 → p → `__meta`：tag + 链接箭头）。hover 上浮 2px + 边线变暖。
- 网格：`.nf-grid--2/3/4`；`.nf-panel` 不要嵌套超过 2 层。

## 5. 数据展示

```html
<div class="nf-stats" style="--cols:4" data-cols="4">
  <div class="nf-stat">
    <span class="nf-stat__label">在线灯标 / BEACONS</span>
    <span class="nf-stat__value">03<small>/ 04</small></span>
    <span class="nf-stat__delta">L4 低燃油 · 18:52</span>
  </div>
  …
</div>
```
- 数字大字用 Serif，单位用 Condensed small；delta 是 10px mono；不要用图标代替数字。
- 进度/读数：`.nf-bar` + `.nf-bar__fill`，`style="--val:66%"` 或直接 `style="width:66%"`；`.nf-bar--ticks` 加 10 等分刻度；`--teal/--blood/--ok` 按语义。
- `.nf-meter`（label + val + bar）用于面板内多条；`.nf-kv` 用于字段/值对照；`.nf-kv__k` 小 caps，`__v` 右对齐。
- 状态标签：`.nf-tag` + `--ok / --warn / --danger / --info / --mute`；点自动加；想不带点加 `--plain`。**标签文字要自己说清楚**（不要只放颜色）。
- 小 chip：`.nf-chip`（带 13px 内置 SVG）；`.nf-chip--amber` 突出。
- `.nf-tick-row i.is-on`：小型 10 段刻度点，用于装饰/进度（记得 aria-hidden）。

## 6. 表格 / 列表 / 时间线

```html
<div class="nf-table-wrap">
  <table class="nf-table">
    <thead><tr><th>灯标</th><th>燃油</th><th>状态</th><th>操作</th></tr></thead>
    <tbody>
      <tr><td><b>L1</b></td><td><div class="nf-bar" style="width:86px"><div class="nf-bar__fill" style="width:86%"></div></div></td>
        <td><span class="nf-tag nf-tag--ok">在线</span></td><td><button class="nf-btn nf-btn--sm nf-btn--ghost">重燃</button></td></tr>
    </tbody>
  </table>
</div>
```
- 表头 9.5px Condensed 大写、bone-faint；行 11px 上下边距；hover 行 `rgba(230,169,74,.04)`；`.num` mono 给时间/编号。
- 手机：外层 `.nf-table-wrap` `overflow-x:auto`；不要强行把所有列压进 390px。
- `.nf-feed__item`：左侧 44px 时间 mono，右侧标题（可带 tag）+ 描述；每行 12px 上下。
- `.nf-list-check li`：菱形勾（`::before`）；`.is-done` 实心。用于目标/步骤/清单。
- 时间线：用 `.nf-feed` 或 `.nf-feed__time`；不要让每条都有独立卡片。

## 7. 导航（应用侧栏 / tabs）

```html
<nav class="nf-side" aria-label="指挥台导航">
  <button class="nf-side__item is-active" type="button" aria-current="page">
    <span class="nf-index">01</span>…14px svg…总览 · OVERVIEW
  </button>
  <button class="nf-side__item" type="button">…灯标 · BEACONS <span class="nf-side__badge">3/4</span></button>
</nav>
```
- 侧栏项：左 2px 琥珀 active 条 + 微渐变底；`nf-index` 9px；`nf-side__badge` 右对齐 mono。
- tabs：`.nf-tabs` > `.nf-tab.is-active`（底边 2px 琥珀 + 半透明底）。
- 面包屑：`.nf-eyebrow` + `b` 当前页（琥珀）。
- 所有导航必须真的切换视图（用 `hidden` 切 `<section class="view">`；更新 `aria-current`、面包屑、滚动到顶、懒绘制隐藏 canvas）。

## 8. 表单

```html
<label class="nf-field">
  <span class="nf-field__label">值班员代号 / CALLSIGN</span>
  <input class="nf-input" name="callsign" required maxlength="18" placeholder="例如：夜鹭-07" autocomplete="off">
  <span class="nf-field__hint">最多 18 个字符。</span>
</label>
<label class="nf-field"><span class="nf-field__label">站点</span>
  <select class="nf-select">…</select></label>
<label class="nf-check"><input type="checkbox" required><span>我确认这只是虚构演练。</span></label>
<label class="nf-switch"><input type="checkbox" checked><span class="nf-sr-only">告警提示</span></label>
```
- 输入 42px 高；墨绿内底；focus：琥珀边 + 3px 柔光环；placeholder `bone-ghost`。
- 表单必须真的有 `label`（`for` 或包裹）；错误用文字 + 边线 blood；成功用 toast/字段提示。
- `dialog`：用原生 `<dialog class="nf-dialog">`；`showModal()`；ESC/backdrop 关闭；关闭按钮 `.nf-icon-btn` 带 aria-label；底栏两个按钮（ghost 取消 + primary 确认）。
- 复选框/单选：`appearance:none` 方形 2px 圆角；选中琥珀实心 + 深色勾。开关：38×20 方形 track（不要药丸）。

## 9. 浮层：toast / 对话框 / 空状态

```js
Nightfall.toast('L4 已重燃，燃油 100%。', { title: 'BEACON L4 · RELIT', ttl: 3600 });
Nightfall.toast('被扑中 · 生命 -1', { kind: 'danger', title: 'HIT' });
```
- 自带 `.nf-toast-stack`（右下、`aria-live=polite`）；左边 2px 琥珀（danger 变血红）；`strong` 是 10px Condensed 标签。
- 空状态：`.nf-index` 「NO RECORD FOUND」+ 一句原因 + 恢复动作；用虚线边容器。
- 加载：不要转圈；用骨架/`正在读取档案…` + 进度刻度。
- 遮罩：`rgba(2,6,5,.78)` + `backdrop-filter: blur(4–5px)`；不要把整个页面做成玻璃。

## 10. 通告条 / 页脚 / 声明

```html
<div class="nf-ticker" role="marquee" aria-label="夜间通告">
  <div class="nf-ticker__track" aria-hidden="true">
    <span><b>STORM ADVISORY</b> 风暴预警 · 18:40 登陆北岭</span> …
  </div>
</div>
```
- `.nf-ticker__track` 内容需要**重复两遍**才无缝；视作 aria-hidden，另给容器 aria-label。
- 页脚：左品牌 + 3–4 行 10.5px 声明；右 `nf-footer__ver`（版本/卷号）；底部一句短句 + 少量链接。不要放大 CTA。
- 声明内容（虚构/原创/无追踪/无外链）是风格的一部分，别省。

## 11. HUD / 游戏组件（`.nf-hudcard`, `.nf-banner`, `.nf-keybar`）

```html
<div class="nf-hudcard nf-hudcard--teal">
  <div class="nf-hudcard__kicker"><b>PERIMETER</b> · 围栏完整度</div>
  <div class="nf-hudcard__value">100<small>%</small></div>
  <div class="nf-bar nf-bar--teal nf-bar--ticks"><div class="nf-bar__fill" style="width:100%"></div></div>
</div>
<div class="nf-banner nf-banner--danger"><span class="nf-dot nf-dot--pulse"></span> 风暴 · 能见度 80 m</div>
<div class="nf-keybar"><span><span class="nf-keycap">E</span> 重燃</span>…</div>
```
- HUD 容器 `position:absolute; inset:0; pointer-events:none`，只把 `button`/`.nf-hudcard` 设回 `pointer-events:auto`（以便点击按钮，但不要挡住 canvas 拖拽/瞄准）。
- 四角布局：TL 时钟/目标，TR 完整度 + 状态 chips，BL 生命/电量，BR 键位/触控钮。中央留给世界与光。
- `.nf-hudcard` 最小可读：kicker 8.5px、value 22px；手机缩小但仍保留 kicker。
- 情境提示（`.gp-prompt` 等）用 `position:absolute; left:50%; bottom:…`；必须可键盘/触控触发，有进度条。
- 触控：`@media (pointer:coarse)` 或 `touch-mode` class 时隐藏键位、显示「按住聚焦」等大按钮；`touch-action:none` 在画布上。按钮 ≥44px。
- 开始/结束/暂停 overlay 单独写在本页 CSS 里（`gp-start`/`gp-end`/`gp-pause`），不必进通用 kit。

## 12. 快速检查（组件层）

- 每个可点元素：hover / focus-visible / active / disabled 都有样式；键盘 Tab 顺序合理；无 `div onclick`。
- 每个数字都有单位/标签/时间；每个告警都有文字；每个空列表都有空状态。
- 每个面板只用一个 accent 色；不要同时 amber + blood + teal 三条左边线。
- 组件不要「默认浏览器外观」：input/select/checkbox/对话框/滚动条都已样式化；`::selection` 是琥珀。
- 首屏 8 秒内能读到：Kicker → 大标题 → 1 句 lede → 一个主 CTA。
