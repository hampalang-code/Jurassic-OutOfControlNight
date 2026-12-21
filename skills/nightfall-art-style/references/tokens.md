# Tokens · 设计变量、字阶、间距、状态与断点

> 全部变量在 `assets/nightfall.css` 顶部 `:root`。可整体复制到 Tailwind theme / CSS-in-JS / 设计工具；**不要改语义、不要加纯白/霓虹**。
> 页面根 `html.nf-html` 才会启用基础 reset。组件类 `.nf-*` 可单独用于局部。

## 1. 颜色

### Surfaces & ink
| Token | 值 | 用途 |
|---|---|---|
| `--nf-void` | `#040908` | 最深底、body 外围、舞台底 |
| `--nf-ink` | `#060b09` | 页面主底 |
| `--nf-ink-2` | `#0a1310` | 抬升底 |
| `--nf-panel` | `rgba(10,19,16,.88)` | 玻璃/面板 |
| `--nf-panel-solid` | `#0c1613` | 不透明面板（弹窗、HUD） |
| `--nf-panel-2` | `rgba(16,29,24,.9)` | 次级面板 |
| `--nf-panel-3` | `rgba(20,36,30,.72)` | 轻浮层 / hover |
| `--nf-line` | `rgba(214,203,178,.16)` | 1px 发丝线（默认） |
| `--nf-line-strong` | `rgba(214,203,178,.32)` | 强调线、控件边 |
| `--nf-line-amber` | `rgba(230,169,74,.45)` | 激活/焦点边 |

### Ink & bone
| Token | 值 | 用途 |
|---|---|---|
| `--nf-bone` | `#ece5d3` | 正文、标题的基色（不要用 #fff） |
| `--nf-bone-dim` | `#b9b3a2` | 次级文字、导航、标签 |
| `--nf-bone-faint` | `rgba(236,229,211,.55)` | 注释、表头、小字 |
| `--nf-bone-ghost` | `rgba(236,229,211,.34)` | 禁用、分隔文字、水印 |

### Accent & signal
| Token | 值 | 用途 / 占比 |
|---|---|---|
| `--nf-amber` | `#e6a94a` | 钠灯琥珀：主按钮、Kicker、编号、active、灯（~5%） |
| `--nf-amber-hot` | `#ffc46b` | hover、灯芯、最强读数 |
| `--nf-amber-deep` | `#b77d2d` | 渐变暗端、低亮边缘 |
| `--nf-gold` | `#c9a15a` | 旧金：次级编号、规则、细边框 |
| `--nf-blood` | `#c4432f` | 血红：危险、告警、失败、低燃油 |
| `--nf-blood-hot` | `#ef5b42` | 危险 hover、错误强调 |
| `--nf-moss` | `#2c4a3e` | 苔绿：背景/插画衔接 |
| `--nf-teal` | `#6fb0a0` | 冷青：通信、数据、遥测、链接 |
| `--nf-teal-deep` | `#245552` | 冷青暗面、图表底 |
| `--nf-ok` | `#83bd92` | 成功/在线（不要用荧光绿） |
| `--nf-warn` | `#e0a13e` | 警告（不要与主琥珀混淆：仅用于状态标签/中等级告警） |
| `--nf-danger` | `#d2503b` | 错误、低燃油、失联 |

**语义映射（应用示例）**：在线/完好→`ok`；低燃油/松动→`warn`（或 `danger` 若更紧急）；失联/高告警→`danger`；实时/记录/通信→`teal`；待处理→`mute`。绝不要红绿只靠颜色区分，配文字（在线/低燃油/告警）。

**对比度（深底 `#0c1613` 上）**：bone ≈ 14.7:1；bone-dim ≈ 8.7:1；bone-faint ≈ 5.4:1（仅 ≥11px 标签）；amber ≈ 8.8:1；amber-hot ≈ 11:1；teal ≈ 7.6:1；blood-hot ≈ 5.6:1（仅粗体/大号/图标）；ok ≈ 8.9:1。 正文不要低于 `bone-dim`；`bone-faint` 只用于 11px+ 的标签与页脚；不要用 `amber` 做长正文（可读但刺眼、抢层级）。

**渐变（少量）**：
- 面板：`linear-gradient(155deg, rgba(13,25,21,.92), rgba(7,14,12,.88))`
- 主按钮：`linear-gradient(180deg, #f2bd66, #e3a640 54%, #cb8b2c)`
- 血条：`linear-gradient(90deg, #7d2d21, var(--nf-blood-hot))`
- 成功/青条：`linear-gradient(90deg, #2e5d59, var(--nf-teal))`

## 2. 字体

| Token | 栈 | 备注 |
|---|---|---|
| `--nf-serif` | `"Songti SC","STSong","Noto Serif CJK SC","Source Han Serif SC","Source Han Serif CN","SimSun",Georgia,"Times New Roman",serif` | 中文宋体为主；英文用 Georgia/Times。**不要额外加载网络字体**。 |
| `--nf-sans` | `"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC",-apple-system,"Segoe UI",Roboto,sans-serif` | 正文/UI。 |
| `--nf-cond` | `"Avenir Next Condensed","DIN Condensed","Bahnschrift","Arial Narrow","Helvetica Neue",sans-serif` | 全大写小标签；字距很宽。 |
| `--nf-mono` | `"SF Mono","JetBrains Mono",Menlo,Consolas,"Liberation Mono","Courier New",monospace` | 读数/时刻/编号。 |

### 字阶 & 用法
| 类 | 字号 | 行高 | 字距 | 字重 | 说明 |
|---|---|---|---|---|---|
| `.nf-display` | `clamp(42px,6vw,84px)` | 1.08 | .07em | 700 | 首屏主标题（Serif） |
| `.nf-display--sm` | `clamp(32px,4vw,54px)` | 1.12 | .05em | 700 | 二级/内页大标题 |
| `.nf-display--xs` | `clamp(26px,2.8vw,38px)` | 1.14 | .04em | 700 | 游戏标题、小页 |
| `.nf-h2` | `clamp(28px,3.1vw,42px)` | 1.18 | .05em | 700 | 区块标题 |
| `.nf-h3` | `clamp(20px,1.8vw,25px)` | 1.3 | .04em | 700 | 卡片标题 |
| `.nf-h4` | 17px | 1.4 | .04em | 700 | 小卡标题 |
| `.nf-lede` | `clamp(16px,1.45vw,20px)` | 1.9 | .05em | 400 | 首屏导语/叙事（Serif） |
| `.nf-body` | 14px | 1.85 | 0 | 400 | 正文（Sans） |
| `.nf-small` | 12px | 1.75 | 0 | 400 | 小注（bone-faint） |
| `.nf-kicker` | 11px | 1.4 | .24em | 600 | 琥珀微标签 + 26px 前导线（::before） |
| `.nf-eyebrow` | 10.5px | 1.4 | .22em | 600 | 骨白微标签；`b` 为琥珀 |
| `.nf-en` | `clamp(12px,1.25vw,17px)` | 1.3 | .4em | 600 | 标题下的英文疏排 |
| `.nf-label` | 10.5px | 1.4 | .16em | 600 | 字段/表头标签（bone-dim） |
| `.nf-mono` | 11px | 1.4 | .04em | — | 读数（amber-hot），`--dim`→bone-dim |
| `.nf-index` | 11px | 1.4 | .18em | 700 | 编号（琥珀），tabular-nums |
| `.nf-quote` | 16px | 1.9 | .05em | — | Serif 引语 + 2px 琥珀左线 |
| `.nf-btn` | 12px cond | 1.15 | .14em | 700 | 全大写按钮（中文按钮按中文显示） |
| `.nf-btn--sm` | 10.5px | 1.15 | .12em | 700 | 小按钮 |
| `.nf-btn--lg` | 13px | 1.15 | .16em | 700 | 主 CTA |
| `.nf-tag` | 9.5px cond | 1 | .1em | 700 | 状态标签（含 5px 点） |
| `.nf-keycap` | 10px cond | 1 | .06em | 700 | 键帽 |

**断行**：中文大标题建议手动 `<br>` 成 2 行（上短下长或上长下短），或 `max-width` 控制；`text-wrap: balance` 已开。避免 1 个字孤行（可调 letter-spacing/容器宽）。
**字号上限**：正文不要 <12px；微标签 ≥8.5px 且仅用于大写英文；页脚可 8–9px（低重要信息）。
**数字**：时间/读数/表格小数用 `font-variant-numeric: tabular-nums`。

## 3. 间距与布局

| Token | 值 | 用途 |
|---|---|---|
| `--nf-maxw` | 1440px | `nf-wrap` 最大宽（页面内容） |
| `--nf-gutter` | `clamp(18px,3.2vw,48px)` | 页面左右安全边距 |
| `.nf-wrap` | `min(1440px, 100% − gutter×2)` | 内容容器 |
| `.nf-wrap--narrow` | 1080px | 阅读型内容 |
| `.nf-section` | `clamp(64px, 8vw, 120px) 0` | 区块上下留白 |
| `.nf-section--tight` | `clamp(40px,5vw,72px) 0` | 紧凑区块 |
| gap（网格） | `--gap: 18px`（默认） | `.nf-grid`、`.nf-stack`、`.nf-row` 可用 style 改 |
| 面板内边距 | 16–24px（`--pad` 为 `clamp(16px,2vw,24px)`） | 普通/大面板 |
| 小内边距 | 12–14px（`--tight`） | 紧凑面板 |
| 卡片 art 高 | 160–190px | 档案卡 |
| 表单控件高 | 42px 输入/选择；104px 文本域 | 与 `--nf-btn` 44px 对齐 |
| 按钮高 | 44px；`--sm` 34px；`--lg` 52px | 触控最小 44px（`--sm` 仅桌面密集区） |

**栅格**：`.nf-grid--2/3/4`（等宽）；`.nf-split`（1.15fr / 0.85fr）；`.nf-split--even`；`.nf-split--wide-left`（1.5fr / .9fr）。内容宽度 1440 时，3 卡每卡约 420px；4 卡约 300px。内容型区块标题 42px 以内。
**圆角**：`--nf-radius: 2px`（按钮、输入、标签、chip）；`--nf-radius-md: 4px`（大面板/卡）；`--nf-radius-lg: 6px`（最大）；印章/图标可 50%。**不要更大的圆角**。

## 4. 阴影、描边与 Z 轴

| Token | 值 | 用途 |
|---|---|---|
| `--nf-shadow-1` | `0 8px 26px rgba(0,0,0,.32)` | 面板/卡浮起 |
| `--nf-shadow-2` | `0 18px 60px rgba(0,0,0,.55)` | 对话框/阶段/HUD 重层 |
| `--nf-inset` | `inset 0 1px 0 rgba(255,245,225,.045)` | 面板顶部微高光（「纸的边」） |
| amber glow | 仅 `0 0 24px rgba(230,169,74,.28)` 或更小 | 灯/主按钮 hover，不要大面积 |

**层级建议（页面）**：背景 art 0 → scrim 1 → grain/scan 2–3 → 内容 5 → 顶栏 12–30 → 对话框 100+ → toast 120 → skip link 200。游戏 HUD：canvas 0 → vignette 2 → grain 3 → hurt 4 → HUD 10 → overlays 20 → toast 120。

## 5. 动效 token（UI）

| Token | 值 | 用途 |
|---|---|---|
| `--nf-ease` | `cubic-bezier(.22,.8,.24,1)` | 大多数 hover/按压 |
| `--nf-ease-out` | `cubic-bezier(.16,1,.3,1)` | 入场、进度条、弹层 |
| `--nf-dur-1` | 150ms | hover、颜色、边框 |
| `--nf-dur-2` | 220ms | 弹层、toast、卡片浮起 |
| `--nf-dur-3` | 420ms | 进度条宽度、较大状态变换 |
| reveal | 700ms 位移 14px + 淡入，`--delay` 阶梯 40–80ms | 滚动入场（`.nf-reveal`） |
| ticker | 42s linear 循环（移动端 60s） | 通告条 |
| pulse | 2.4s 点呼吸 | 实时/ON DUTY 指示 |

（完整规范与游戏动效见 `motion.md`。）

## 6. 断点

| 宽度 | 行为 |
|---|---|
| ≥1081px | 桌面全布局：3–4 列；左右 split；侧栏 252px；游戏舞台按高度约束：`max-width: min(1240px, (100svh − 210px) × 1000/620)` |
| ≤1080px | 4 列 → 2 列；split → 单列；`nf-hide-mobile` 隐藏；游戏头部说明换行 |
| ≤900px | 应用侧栏 → 顶部横向滚动导航；`nf-hide-mobile` 隐藏 |
| ≤760px | 2/3/4 列 → 1 列；hero 改竖向 scrim（上/下暗），标题 `clamp(34px,10vw,50px)`；stats 2 列；按钮 ≥46px；ticker 放慢；表头缩小；HUD 卡片缩小；游戏 `gp-start__brief` 隐藏 |
| ≤560px | 应用 KPI 2 列；顶部 tag 隐藏；操作按钮撑满；beacon 1 列 |
| ≤480px | 游戏 HUD 左下 vitals 隐藏、lamp chip 变点；hero 按钮拉满；stats 1 列 |
| ≤1000px **且** 高 ≤540px | 游戏**整屏舞台**：隐藏页头/说明/页脚，舞台 `min(100vw, 100svh×1000/620)` 居中；开始/结局/暂停紧凑版；HUD 缩小；`overflow:hidden` |
| `prefers-reduced-motion` | 全部动画/过渡 ≈0；`.nf-reveal` 直接显示；ticker 停；游戏雨变静态或减量；`html.nf-reduce` 可禁颗粒/扫描线 |

## 7. 状态矩阵（所有交互元素都要有）

| 状态 | 视觉 |
|---|---|
| rest | 墨绿底、线 `line`/`line-strong`、骨白字 |
| hover | 边框 → `--nf-line-amber`；文字 → `--nf-amber-hot`；按钮/卡轻微亮起或上浮 2px（卡片） |
| focus-visible | `outline: 2px solid var(--nf-amber-hot); outline-offset: 3px`（全站已设） |
| active | 按钮下沉 1px；阴影缩短 |
| disabled | opacity .42 / cursor not-allowed；不改变尺寸；文案可说明原因（`title`/提示） |
| loading | 文字/骨架用 `bone-faint`；避免发光转圈；可给 2–3 行「正在读取档案…」 |
| empty | 编号 `NO RECORD FOUND` + 一句说明 + 一个恢复动作（清搜索/返回） |
| error | 左边线 `blood`；文字具体说明「未找到 / 信号中断 / 已重燃」；不要只变色 |
| selected | 左边 2px 琥珀竖线（侧栏）或底边 2px（tab）；背景 `rgba(230,169,74,.06–.12)` |

## 8. 无障碍与可用性常量

- 焦点可见（已全局）；可点击按钮最小 44×44（手机）；表格/滚动区可横向滚动。
- 触控：`touch-action: manipulation`；游戏画布 `touch-action:none`；手机横屏游戏用整屏舞台；避免 hover-only 信息。
- 色弱：状态既用颜色又用文字（在线/低燃油/失联）；图表双序列用颜色 + 线条形状/图例；关键数字不只靠色。
- 动态：`prefers-reduced-motion` 关循环/入场；`visibilitychange` 暂停游戏；`blur` 清按键/焦点。
- 图片/画布：`aria-hidden="true"` 给装饰画布；有信息的 canvas 给 `role="img"` + `aria-label`；图表给文字摘要或表格替代。
- 语言：`<html lang="zh-CN">`；按钮真实 `<button>`/`<a>`；对话框用原生 `<dialog>`（焦点陷阱/ESC 免费）；toast 用 `role="status" aria-live="polite"`。
