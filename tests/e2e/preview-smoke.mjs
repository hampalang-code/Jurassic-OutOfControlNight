/**
 * 静态构建（dist / preview）冒烟：
 *  - 自动探测 preview 4173，占用则尝试 4174（等价静态服务）
 *  - 标题加载、无外部请求、无 console 错误/404、开始→选角→HUD、键盘移动、刷新继续、手机触控 UI
 * 运行（先 ./scripts/pnpm build 并启动 preview）：
 *   ego-browser nodejs < tests/e2e/preview-smoke.mjs
 */
const { pathToFileURL } = await import("node:url");
const qa = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/qa.mjs").href);
const game = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/game.mjs").href);

const task = await qa.openSpace();
const page = task.page("p1");
const c = qa.createChecker("preview-smoke");
const evidence = { at: new Date().toISOString(), screenshots: [], checks: {} };

// Probe preview port: 4173 preferred, 4174 fallback.
async function probeBase(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    return res.ok ? url : null;
  } catch {
    return null;
  }
}
let BASE = null;
for (const candidate of ["http://127.0.0.1:4173", "http://127.0.0.1:4174", "http://127.0.0.1:4175"]) {
  BASE = await probeBase(candidate);
  if (BASE) break;
}
c.check("preview.serverReachable", !!BASE, BASE ? `serving at ${BASE}` : "no preview server on 4173/4174/4175 (run ./scripts/pnpm preview)");
if (!BASE) {
  const summary = c.summary();
  await qa.saveEvidence("preview.json", { ...evidence, summary, base: null });
  process.exitCode = 1;
  throw new Error("preview server not reachable");
}
evidence.base = BASE;

const shot = async (name) => {
  const p = await qa.shot(page, name, { dir: "artifacts/qa/preview" });
  evidence.screenshots.push(p);
  return p;
};

await game.installAudioProbe(page);
await qa.instrument(page);

// ---------------- desktop ----------------
await qa.applyViewport(page, "desktop");
await qa.gotoGame(page, { base: BASE, query: "?reset=1" });
let booted = true;
try {
  await game.waitTitle(page, 15000);
} catch {
  booted = false;
}
const bootState = await qa.pageState(page);
evidence.checks.boot = { visible: bootState.testids.map((t) => t.id), url: bootState.url, debug: bootState.debugKeys };
c.check("preview.title", booted, booted ? "title visible" : `visible=${bootState.testids.map((t) => t.id).join(",")}`);
if (booted) {
  await qa.sleep(500);
  await shot("title-desktop-1440x900.png");
  // Enter → select
  await qa.pressKey(page, "Enter");
  let sel = true;
  try {
    await game.waitSelect(page, 8000);
  } catch {
    sel = false;
  }
  c.check("preview.select", sel, sel ? "select opened" : `visible=${(await game.visibleTestIds(page)).join(",")}`);
  if (sel) {
    await qa.sleep(300);
    await shot("select-desktop-1440x900.png");
    await qa.pressKey(page, "1");
    await qa.sleep(250);
    await qa.pressKey(page, "Enter");
    await qa.sleep(350);
    const hud = await game.advanceToHud(page, { mode: "key", timeout: 60000 });
    c.check("preview.hud", hud, hud ? "HUD reached via keyboard" : `visible=${(await game.visibleTestIds(page)).join(",")}`);
    if (hud) {
      await qa.sleep(900);
      const st = await game.getDebugState(page);
      c.check("preview.state", st?.chapter === 1 && st?.run?.character === "grant" && st?.hp === 100, `state=${JSON.stringify({ chapter: st?.chapter, character: st?.run?.character, hp: st?.hp, phaseId: st?.phaseId })}`);
      const canvas = await page.evaluate(() => [...document.querySelectorAll("canvas")].map((cv) => { const r = cv.getBoundingClientRect(); return [cv.width, cv.height, Math.round(r.width), Math.round(r.height)]; }));
      c.check("preview.canvas", canvas.length >= 1 && canvas.some((x) => x[2] > 800), `canvas=${JSON.stringify(canvas)}`);
      await shot("game-ch1-desktop-1440x900.png");
      // keyboard movement
      const p0 = { x: st?.x, y: st?.y };
      await qa.holdKey(page, "d", 600);
      await qa.sleep(150);
      const st2 = await game.getDebugState(page);
      c.check("preview.keyboardMove", Math.abs((st2?.x ?? 0) - (p0.x ?? 0)) > 5, `dx=${((st2?.x ?? 0) - (p0.x ?? 0)).toFixed(1)}`);
      // reload → continue
      await qa.sleep(700);
      await page.reload({ waitUntil: "load" });
      await game.waitTitle(page, 12000);
      await qa.sleep(500);
      const cont = await game.isVisible(page, game.SEL.titleContinue);
      c.check("preview.reloadContinueShown", cont, `title-continue visible=${cont}`);
      if (cont) {
        await game.mouseClickSelector(page, game.SEL.titleContinue);
        await game.waitSelect(page, 8000);
        await qa.sleep(350);
        const contBtn = await game.isVisible(page, '[data-testid="char-continue-grant"]');
        c.check("preview.continueAction", contBtn, `char-continue-grant visible=${contBtn}`);
        if (contBtn) {
          await game.mouseClickSelector(page, '[data-testid="char-continue-grant"]');
          const hud2 = await game.advanceToHud(page, { mode: "mouse", timeout: 30000 });
          await qa.sleep(700);
          const st3 = await game.getDebugState(page);
          c.check("preview.continueResumes", hud2 && st3?.run?.character === "grant", `hud=${hud2}, char=${st3?.run?.character}`);
          await shot("game-resumed-desktop-1440x900.png");
        }
      }
    }
  }
}

// drain desktop events
let drained = await qa.drainEvents(page);
let analysis = qa.analyzeEvents(drained);
evidence.checks.desktopEvents = { requests: drained.requests.length, urls: [...new Set(drained.requests.map((r) => r.url))], external: analysis.external, errors: analysis.errors, badStatus: analysis.badStatus, failed: analysis.failed };
c.check("preview.noExternal", analysis.external.length === 0, JSON.stringify(analysis.external));
c.check("preview.noConsoleErrors", analysis.errors.length === 0, JSON.stringify(analysis.errors).slice(0, 400));
c.check("preview.noBadStatus", analysis.badStatus.length === 0, JSON.stringify(analysis.badStatus.map((b) => `${b.status} ${b.url}`)).slice(0, 300));
c.check("preview.noFailedRequests", analysis.failed.length === 0, JSON.stringify(analysis.failed).slice(0, 300));

// ---------------- phone touch ----------------
await qa.applyViewport(page, "phone");
await qa.gotoGame(page, { base: BASE, query: "?touch=1" });
let phoneTitle = true;
try {
  await game.waitTitle(page, 12000);
} catch {
  phoneTitle = false;
}
c.check("preview.phoneTitle", phoneTitle, phoneTitle ? "title visible on phone" : `visible=${(await game.visibleTestIds(page)).join(",")}`);
if (phoneTitle) {
  await qa.sleep(450);
  await shot("title-phone-844x390.png");
  await qa.tapSelector(page, game.SEL.titleStart);
  let phoneSel = true;
  try {
    await game.waitSelect(page, 7000);
  } catch {
    phoneSel = false;
  }
  c.check("preview.phoneSelect", phoneSel, phoneSel ? "tap opened select" : `visible=${(await game.visibleTestIds(page)).join(",")}`);
  if (phoneSel) {
    await qa.sleep(350);
    await shot("select-phone-844x390.png");
    const startSel = '[data-testid="char-start-sattler"]';
    if (await game.isVisible(page, startSel)) {
      await qa.tapSelector(page, startSel);
      const hud = await game.advanceToHud(page, { mode: "touch", timeout: 60000 });
      c.check("preview.phoneHud", hud, hud ? "touch reached HUD" : `visible=${(await game.visibleTestIds(page)).join(",")}`);
      if (hud) {
        await qa.sleep(900);
        const st = await game.getDebugState(page);
        const hudSnap = await game.hudSnapshot(page);
        c.check("preview.phoneState", st?.run?.character === "sattler", `character=${st?.run?.character}`);
        c.check("preview.touchControls", hudSnap.touchVisible, `touch-controls visible=${hudSnap.touchVisible}`);
        await shot("game-touch-phone-844x390.png");
        // joystick move
        const p0 = { x: st?.x, y: st?.y };
        await qa.joystick(page, { x: 1, y: 0 }, 700);
        await qa.sleep(200);
        const st2 = await game.getDebugState(page);
        c.check("preview.joystickMove", Math.abs((st2?.x ?? 0) - (p0.x ?? 0)) > 5, `dx=${((st2?.x ?? 0) - (p0.x ?? 0)).toFixed(1)}`);
      }
    }
  }
}

drained = await qa.drainEvents(page);
analysis = qa.analyzeEvents(drained);
evidence.checks.phoneEvents = { requests: drained.requests.length, external: analysis.external, errors: analysis.errors, badStatus: analysis.badStatus };
c.check("preview.phoneNoExternal", analysis.external.length === 0, JSON.stringify(analysis.external));
c.check("preview.phoneNoConsoleErrors", analysis.errors.length === 0, JSON.stringify(analysis.errors).slice(0, 400));
c.check("preview.phoneNoBadStatus", analysis.badStatus.length === 0, JSON.stringify(analysis.badStatus.map((b) => `${b.status} ${b.url}`)).slice(0, 300));

const summary = c.summary();
evidence.summary = summary;
const evPath = await qa.saveEvidence("preview.json", evidence);
console.log("evidence:", evPath);
console.log("RESULT", JSON.stringify({ suite: summary.suite, base: BASE, total: summary.total, passed: summary.passed, failed: summary.failed }));
if (summary.failed > 0) process.exitCode = 1;
