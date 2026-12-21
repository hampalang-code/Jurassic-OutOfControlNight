# QA · Nightfall Art Style skill 自检记录

> 日期：2026-12-21 · 环境：macOS arm64 · 无头 Chromium（ego-browser）· 1440×900 / 390×844 / 844×390 · 静态 HTTP server。
> 说明：这是 **skill 的示例与开工 kit** 的自检，不是原游戏 v2.0 的验收报告（后者见仓库 `docs/qa/V2_REPORT.md`）。

## 1. 交付清单

| 路径 | 内容 | 状态 |
|---|---|---|
| `SKILL.md` | 触发描述、三条交付路径、12 条铁律、API 速查、三类起手式、资源地图 | ✅ 已在 `~/.dsh/skills/nightfall-art-style` 安装，并出现在 DSH skill 目录 |
| `assets/nightfall.css` | design tokens + 40+ primitives + 响应式/reduced-motion | ✅ 4 个示例共用 |
| `assets/nightfall-kit.js` | `paintBackdrop/mountBackdrop/paintMap/mountMap/chart/makeGround/rain/initReveal/toast` | ✅ 0 依赖、0 外链 |
| `examples/expedition-landing.html` | A · 北境观测站落地页（hero/notes/situation/kit/CTA/footer + 表单对话框 + 图表 tab） | ✅ |
| `examples/field-console.html` | B · 现场指挥台（6 视图；重燃/搜索/导出/设置/地图/图表） | ✅ |
| `examples/perimeter-night.html` | C · 守夜小游戏（60s；键鼠 + 触控；开始/暂停/胜/负/重开） | ✅ |
| `examples/index.html` | 三种脸索引 | ✅ |
| `references/*.md` | style-dna / tokens / components / illustration / motion / recipes / qa-checklist / gallery | ✅ 7 + gallery |
| `screenshots/*.png` | 21 张实拍（1440 桌面 + 390/844×390 手机） | ✅ |
| `references/gallery/*.jpg` | 原游戏 7 张参考实拍（压缩 JPEG） | ✅ |

自检脚本与过程产物（未入库）：`artifacts/nightfall-skill/**`（截图中间态、探针脚本）。

## 2. 已验证（真实运行）

### A · 落地页
- 1440×900：首屏 / 手册 / 态势 / 装备 / CTA 全部实拍；`scrollWidth=1432 ≤ 1440`（无横向滚动）。
- 390×844：`scrollWidth=390`；修复后标题/导航分两行，hero 高 521，无孤字/溢出；`标题→选角→…` 的导航/按钮可点。
- 交互：图表 tab（能见度/风速/灯标电量）切换并重绘；`领取值班编号` 打开 `<dialog>`（playwright 校验 `open=true`），提交后关闭 + toast；`prefers-reduced-motion` 路径存在（`.nf-reveal` 直接显示、ticker 停）。
- 控制台 0 error / 0 unhandled rejection；无外部请求（系统字体 + 内联数据）。

### B · 指挥台
- 6 个视图逐一截图：`overview / lamps / perimeter / signals / archive / settings`；地图（`mountMap` 扫描）与信号图（`chart`）在切换后正确绘制。
- 重燃：`L4 18% → 100%`；KPI `03 → 04`；侧栏 `3/4 → 4/4`；表格/卡片/维护日志（自动填当前值班时钟 03:42）/feed 均联动；toast 出现；重复点亮受 `>=98` 禁用/阈值限制。
- 搜索：输入「声纹」→ `1 / 6 条`；清空恢复；空状态类存在。
- 导出：`#exportPreview` 449 字符（标题/灯标/围栏/声纹/交班备注），对话框 `open=true`；下载按钮生成 `boreal-duty-log-04.txt`。
- 时间自洽：值班时钟 `03:42:19` 起递增，距天亮 = `06:00 − clock`（`02:17:41`）；KPI/日志/导出用同一时钟；shift bar 80%。
- 390×844：修复后 `iw=sw=390`；侧栏 → 顶部横向导航；KPI 单列；无横向溢出。
- 控制台 0 error。

### C · 守夜
- 1440×900：舞台 `1113×690`（`min(1240, (100svh−210)×1000/620)`），HUD 四角完整在首屏内；开始页、游玩中、胜利、失败、暂停均实拍。
- 键盘：`page.keyboard` 移动 `x 500 → 571 → 651`；`E` 长按 0.55s 重燃（`L2 30% → 100%`，`relit=1`，提示隐藏，toast 正确，继续按住不会重复计数）；`P` 暂停/恢复；`Space` 聚焦（电量下降）。
- 鼠标：移动到暗影 → 聚焦 → `inBeam=1`、`dazzle` 升至 82 → 继续到 100 后退回林线（`repelled+1`）；开火/瞄准/受击均正常。
- 受击：把暗影放到玩家旁 → `hp 3→2`，`invuln≈1.0`，`hurt` 红晕出现，`hitStop` 生效。
- 自然胜利（60s 自动脚本，只用于验证平衡/流程，含取巧传送）：`result=dawn`，`60.0s`，`hp 3/3`，`relit 14`，`repelled 10`，`breach 0`；统计/结局文案正确。
- 失败：`taken`（生命 0）与 `overrun`（围栏失守）都触发过并截图。
- 844×390 触控（整屏舞台 `629×390` 居中）：点击开始；画布拖动移动 `x 500→615, y 478→453`；按住聚焦按钮 `battery 100→82`、`focus=true`；靠近灯标点按提示重燃 `30%→100%`；无滚动溢出（`sw=iw=844`, `sh=390`）；`touch-mode` 下键位条隐藏、聚焦按钮显示。
- 控制台 0 error；无 `createRadialGradient non-finite`（修掉缺 `y` 的错误）；无 `inBeam` 反向（修掉角度符号）。

### D · 索引
- 1440：28 个链接；9 张图全部加载（`missing=[]`）；0 error；`sw=1432 ≤ 1440`。
- 390：`sw=390`（修复 grid `minmax(0,1fr)` 后）；截图正常。

### 共同
- 全部示例仅引用本地 `../assets/nightfall.css`、`../assets/nightfall-kit.js`、`../screenshots/*`；无 CDN / 字体文件 / 图片外链 / 追踪。
- 所有 `.nf-reveal` 在 reduced-motion 下直接显示；动画都用 transform/opacity/time，不破坏布局。
- DSH skill 目录已出现 `nightfall-art-style`（可直接调用）。

## 3. 构建期间发现并修掉的问题（以免复用时再踩）

| 问题 | 根因 | 修法 |
|---|---|---|
| Landing 首屏顶栏挤进标题变成竖排 | `.nf-hero` 是 flex，`.hero-top` 作为兄弟被横向压缩 | `.nf-hero{display:block}` + `.hero-top{position:absolute}`；`.hero-inner` 加顶部 padding；移动端再加 wrap |
| Landing CTA 的 dawn 背景不显示 | `.cta-wide__canvas` 负 z-index 逃到 body 背景后 | `.cta-wide{isolation:isolate}` |
| Landing 移动端品牌/导航挤成竖排、首屏空 300px | 顶栏未换行；hero min-height 100svh | ≤760：顶栏 wrap、nav 独占一行、hero `min-height:auto`、padding-top 136 |
| Console 导出预览空白 | `buildLogText` 忘了 `return lines.join('\n')` | 补 return；校验 449 字符 |
| Console 移动端 `innerWidth=407` 横向溢出 | 网格 `1fr` 的 min-width:auto 被长表格/pre 撑开 | 断点改 `minmax(0,1fr)` + `.app-content .nf-panel{min-width:0}` + `overflow-x:clip` |
| Console 时间线矛盾（倒计时/现在/日志） | 「距天亮 03:42」与「现在 03:42」混用；日志用真实本机时间 | station clock 03:42 起递增；距天亮 = 06:00−clock；日志/导出同用虚拟时钟；shift bar 80% |
| Console 重燃后按住 E 会反复 +1 | 可重燃阈值 99.5%，刚重燃又满足 | 改为 `fuel<60` 才提示/可重燃；重燃后自然隐藏 |
| 游戏一启动满屏 `createRadialGradient non-finite` | `freshState` 的 lamp 少了 `y` 字段（undefined→NaN） | 给每盏灯补 `y:150`；错误监听验证归零 |
| 手电永远照不到暗影（`repelled=0`） | 用「怪→玩家」的朝向角和玩家 aim 比较（反了） | 比较 `atan2(c.y−p.y,c.x−p.x)` 与 aim；bot 从 0 repelled → 10 |
| 玩家不动也输（平衡） | 初期暗影太快/聚焦收益低/近身惩罚重 | 调：灯耗 3.6/s、暗影 36→52、亮灯 ×0.5、聚焦 120/s、电池 20/s↔12/s、近身后逃离 0.85s、无敌 1.45s、首次 2.8s / 间隔 6.6→4.2 / 最多 4；自动脚本可零伤通关 |
| 开始提示在移动端显示桌面+触控两套键位 | `.gp-start__keys span` 优先级压过 `.touch-only` | `.touch-only{display:none!important}` + 更具体选择器；横屏显示触控提示 |
| 手机横屏开始按钮在屏外 | 页头 226px + 舞台 490px | ≤1000×≤540 整屏舞台：隐藏页头/说明/页脚；舞台 `min(100vw, 100svh×1000/620)` 居中 |
| 桌面 900 高时 HUD 底部被切 | 舞台 768 + 页头 178 > 900 | 桌面 `max-width:min(1240px, (100svh−210px)×1000/620)` → 1113×690 |
| 修改后页面没变化（排查） | 浏览器对静态 HTML/CSS 的缓存 | 测试时 `Network.setCacheDisabled` / `?v=timestamp`；真实开发注意缓存 |

## 4. 未验证 / 已知限制（如实）

1. **仅无头 Chromium**（macOS arm64，软件渲染）。未在真实 iOS/Android Safari/Firefox/低端机/高分屏上测试；触控用 CDP 模拟（`Emulation` + `Input.dispatchTouchEvent`），不是真人手指；`hover`/`pointer:coarse` 在个别环境可能不同。
2. **无真实音频**：示例未包含音乐/音效/语音（原游戏的 WebAudio 未打包进 kit）；页面里的「监听」「告警提示音」是视觉交互，不发声。
3. **游戏自动测试用了调试传送/脚本**（为验证灯/胜负/计时）；不是真人 60 秒试玩；难度只经过这一个脚本与少量状态探针，未做多人/多策略平衡测试。
4. **无屏幕阅读器/焦点陷阱完整审计**；只验证了语义标签、键盘可达、focus-visible、原生 dialog、reduced-motion 样式与 media 查询。颜色对比为按 token 估算，未用自动工具逐对计算。
5. **性能**：`paintBackdrop` 1440×900@2x 一次性约几十毫秒（未精确 profile）；未测低端机/长时间内存/音频泄漏；`makeGround` 约 1500×930；游戏每帧有几十个路径与雨线，未在低端机验证 60fps。DPR 已限 2。
6. **字体**依赖系统：macOS 有 Songti SC / Avenir Next Condensed / SF Mono；Windows 会落到 SimSun / Arial Narrow / Consolas；Linux 可能落到 Noto/DejaVu——气质接近但不完全一致。未内嵌字体（为保持 0 外链）。
7. **画风不是所有题材都适合**：明亮、童趣、糖果、医美、快消电商等会违和；只建议在用户明确要求或题材契合（夜、探险、档案、观测、安全、调查、游戏）时使用。
8. **原游戏参考图**仅作 `references/gallery/` 风格校准；示例内容（BOREAL / 北境观测站）为原创虚构，不复刻 Jurassic 名称/角色/恐龙/台词。交付给他人时不要将参考图当作模板素材再分发。
9. **浏览器兼容**：`backdrop-filter`、`isolation`、`aspect-ratio`、`color-scheme` 需要较新浏览器；极旧浏览器会降级（面板变不透明、模糊失效），未做 polyfill。
10. **内容为虚构演示**：BOREAL 站点/人物/数据均为原创虚构；没有真实机构/数据/事实含义；不要把它当事实引用。
11. **索引页**未加 `prefers-reduced-motion` 单独 JS 处理，但 CSS 已关动画；与其它页一致。
12. **`prefers-reduced-motion` 下游戏**：雨变静态/减量、地图雷达静止；仍保留状态变化；未做「完全无动画」逐项回归。

## 5. 复跑方式

```bash
# 在 skills/nightfall-art-style 目录启一个静态 server（或任意静态服务器）
python3 -m http.server 5599 --bind 127.0.0.1 --directory .
# 打开：
#   http://127.0.0.1:5599/examples/index.html
#   http://127.0.0.1:5599/examples/expedition-landing.html
#   http://127.0.0.1:5599/examples/field-console.html
#   http://127.0.0.1:5599/examples/perimeter-night.html
```
自检用 ego-browser 脚本保留在（未入库）`artifacts/nightfall-skill/*.mjs`；截图在 `screenshots/`。
