# E2E QA 脚本（ego-browser）

本目录是《侏罗纪公园：失控之夜》的浏览器端验收脚本。**浏览器自动化只使用 ego-browser**（不使用 Playwright、不另起浏览器）。

- 计划与用例清单：`docs/qa/PLAN.md`
- 验收报告：`docs/qa/REPORT.md`（验收完成后产出）
- 截图证据：`artifacts/qa/**`；交付精选图：`docs/screenshots/**`

## 前置条件

1. 开发服务器运行在 `http://127.0.0.1:5173/`（lead 启动的 `./scripts/pnpm dev`；QA 不 kill、不另起 5173）。检查：`curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5173/`。
2. `ego-browser` 可用；脚本由 ego-browser 自带 Node 运行时执行。
3. 脚本共享同一个任务空间 `jp-qa` 的 `p1` 页；round 之间 Page 保留。视口/触控覆盖在每个 round 开头由 `applyViewport()` 重新应用（覆盖不跨 round 持久）。

## 运行方式

```bash
cd /Users/adon/Documents/hampalang-code/恐龙乱斗

# 工具链探针（20 项能力自检，不依赖游戏实现）
ego-browser nodejs < tests/e2e/probe.mjs

# 冒烟 / 流程脚本（随验收阶段落地）
ego-browser nodejs < tests/e2e/smoke.mjs
```

脚本输出 `PASS/FAIL [case.id] — detail` 行，末尾汇总 `== suite: x/y passed ==`；证据 JSON 写入 `artifacts/qa/logs/`。

## 目录结构

| 文件 | 作用 |
| --- | --- |
| `lib/qa.mjs` | 共享 QA 库：视口/触控模拟、键盘、真实触摸/摇杆、命中测试、CDP console/网络/异常捕获、截图、证据落盘、断言汇总、调试钩子封装 |
| `probe.mjs` | 工具链能力自检（桌面 1440×900、手机 844×390/932×430、竖屏 390×844、键盘、触控点击/摇杆、截图、事件捕获） |
| `fixtures/probe.html` | 探针静态页（由 Vite dev 直接提供：`/tests/e2e/fixtures/probe.html`；不参与游戏构建） |
| `smoke.mjs` | 启动冒烟：标题、无控制台错误、无外网、3 视口截图、音频解锁（待游戏可玩后启用） |
| `*.mjs`（后续） | 流程、结局矩阵、系统、视觉、预览构建等脚本 |

## 关键约定（已实测）

### 视口与触控

```js
const task = await qa.openSpace();
const page = task.page("p1");
await qa.applyViewport(page, "desktop"); // 1440×900 DPR1，无触控
await qa.applyViewport(page, "phone");   // 844×390 DPR3，mobile + 5 点触控
await qa.applyViewport(page, "phoneLarge"); // 932×430
await qa.applyViewport(page, "portrait");   // 390×844（竖屏提示）
```

- `applyViewport` 调 `Emulation.setDeviceMetricsOverride` + `Emulation.setTouchEmulationEnabled` + `Emulation.setEmitTouchEventsForMouse`；**每个 round 必须重新调用**（ego round 结束覆盖会失效）。
- 手机视口 `?touch=1` 也可强制 UI 显示触控层；桌面可用 `?touch=1` 单独审查触控 UI。
- 触摸点击：`qa.tapSelector(page, '[data-testid="btn-attack"]')`；按住：`qa.holdSelector(page, sel, 600)`；摇杆：`qa.joystick(page, { x: 1, y: 0 }, 700)`（`+x` 右、`+y` 下；向上为 `-y`）；多点同时按可自行用 `Input.dispatchTouchEvent` 组合或 `touchDownAt/touchUpAt`。
- 真实触摸流会依次触发 `pointerdown → touchstart → pointerup → touchend → mousedown → mouseup → click`，与真实手机一致。

### 键盘

```js
await page.keyboard.down("w"); await qa.sleep(600); await page.keyboard.up("w");
await page.keyboard.press("Space"); // keydown 的 event.key 为 " "
await page.keyboard.press("Escape");
```

- 支持：`w/a/s/d`、`ArrowUp/Down/Left/Right`、`j`、`Space`、`e`、`k`、`Escape`、`Enter`、`Tab`。按住用 `down/up`；`page.keyboard.press` 默认按下即抬起。

### 诊断（console / 异常 / 网络）

```js
await qa.instrument(page); // egoAutomated.disable + Runtime/Network/Log/Page.enable
await qa.gotoGame(page, { query: "?reset=1" });
// ...操作...
const drained = await qa.drainEvents(page); // 读取并清空缓冲事件
const analysis = qa.analyzeEvents(drained);
// analysis.external → 非本地请求；analysis.errors → console.error/exception/log.error
// analysis.badStatus → HTTP >= 400；analysis.failed → loadingFailed
```

- `page.events()` 会读取并清空缓冲；建议在关键时刻 drain（如页面加载后、流程结束后）。
- 允许的本地来源：`127.0.0.1` / `localhost` / `[::1]`，以及 `data:` / `blob:` / `about:` / `file:`；任何其他 host 记为外部请求。
- `egoAutomated.disable` 是收到 `Runtime.consoleAPICalled` 的前提；`instrument()` 已处理。

### 截图与命中测试

```js
await qa.shot(page, "title-desktop-1440x900.png");                    // → artifacts/qa/
await qa.shot(page, "01-title-desktop.png", { dir: "docs/screenshots" }); // → 交付精选
const hit = await qa.hitTest(page, '[data-testid="btn-attack"]');     // 中心点实际命中的元素链
const rect = await qa.getRect(page, '[data-testid="btn-attack"]');    // 触控热区测量
```

- `hitTest` 用于触控遮挡/热区验收：若中心点命中的不是按钮自身/子元素，说明被遮挡或不可点。
- 截图尺寸 = CSS 视口；手机预设输出 844×390 等（DPR 3 的物理像素不放大，便于按 CSS 像素审查）。

### 调试钩子

`window.__JP_DEBUG__` 由引擎提供（接口以 lead 文档为准）。`qa.debugInfo(page)` 返回 `{ keys, state }`；`qa.debugCall(page, method, ...args)` 调用其方法。全量 8 结局矩阵与跳章使用钩子，关键路径仍使用真实输入。

## 清理与状态

- 每个用例开始：`qa.resetStorage(page, { query: "?reset=1" })` 或 `page.evaluate(() => localStorage.clear())` + 重新进入。
- 存档键（`src/game/save.ts`）：`jp_nightfall_meta_v1`、`jp_nightfall_run_v1_<character>`；`?reset=1` 语义以 lead 实现为准。
- 不要调用 `task.finish()`（验收期间保持 `jp-qa` 空间与 `p1` 页存活）；最终验收完成后再统一收尾。

## 已知限制

- 仅 Chromium（ego-lite）+ CDP 触控模拟；未覆盖真实 iOS/Android 与 Safari。
- 音频无法听感验收，仅验证 AudioContext 状态、无异常与静音/音量状态。
- headless 渲染环境的 GPU 表现可能与真机不同；黑屏/花屏需结合代码与截图判断。

## 配音版（voice-over）QA

- 运行：`ego-browser nodejs < tests/e2e/voice.mjs`（默认 5174 无 HMR 服务；manifest 落盘 + 集成完成后运行）。
- 观测：`tests/e2e/lib/voice.mjs` 注入独立音频探针（包装 `fetch` / `decodeAudioData` / `AudioBufferSourceNode` 的起止与时长），并与 `window.__JP_DEBUG__.getState().audio`、`window.__JP_DEBUG__.audioDebug()`、DOM 状态互证。
- 清单单测：`tests/unit/voice.test.ts`（105 key 覆盖、RADIO 72+节点 12 speechVoiceKey、preload 分区、文件存在/大小/MP3 魔数/时长、public↔manifest↔dist、meta.voice 字段、FNV 向量、时长-字数粗检）。
- 证据：`artifacts/qa/logs/voice.json`、`artifacts/qa/voice/**`；交付截图 `docs/screenshots/11-voice-pause.png`、`12-voice-ending.png`、`13-voice-archive.png`、`14-voice-mobile.png`。
- 回归说明：配音开启后过场对白按语音时长自动推进、章节卡不自动推进、HUD 无线电字幕时长 = max(旧公式, clip+0.4s)；`playthrough/systems/endings/critical/preview-smoke` 已适配并在配音版重跑（见 `docs/qa/VOICE_REPORT.md`）。
- 新增辅助：`tests/e2e/touch-targets.mjs`（移动端热区回归）、`tests/e2e/critical.mjs`（死亡/存档/6 恐龙/乱斗快速回归）。
