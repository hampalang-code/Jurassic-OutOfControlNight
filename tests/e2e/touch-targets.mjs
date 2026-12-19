/**
 * 移动端触控热区回归（最新版）：HUD 暂停按钮 + 结局底栏三按钮尺寸/命中/溢出。
 * 运行：ego-browser nodejs < tests/e2e/touch-targets.mjs
 */
const { pathToFileURL } = await import("node:url");
const qa = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/qa.mjs").href);
const game = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/game.mjs").href);

const task = await qa.openSpace();
const page = task.page("p1");
const c = qa.createChecker("touch-targets");
const evidence = { at: new Date().toISOString() };
await qa.instrument(page);
await qa.applyViewport(page, "phone");
await qa.gotoGame(page, { query: "?touch=1&reset=1" });
await game.waitAppReady(page, 12000);
await game.waitTitle(page, 10000);
await qa.debugCall(page, "startRun", "sattler", { chapter: 1, skipCards: true, skipIntro: true });
await page.waitForFunction(() => { const s = window.__JP_DEBUG__?.getState?.(); return s && s.session?.mode === "playing" && !s.session.busy; }, undefined, { timeout: 15000, polling: 120 });
await qa.sleep(1000);
const pause = await qa.getRect(page, game.SEL.pauseButton);
evidence.pause = { w: Math.round(pause.w), h: Math.round(pause.h), x: Math.round(pause.x), y: Math.round(pause.y) };
c.check("tt.pause.size46", pause.w >= 44 && pause.h >= 44, `${evidence.pause.w}x${evidence.pause.h} at (${evidence.pause.x},${evidence.pause.y})`);
const hitPause = await qa.hitTest(page, game.SEL.pauseButton);
c.check("tt.pause.hit", !!hitPause.hit, `top=${JSON.stringify(hitPause.hit?.chain?.[0])}`);
await qa.tapSelector(page, game.SEL.pauseButton);
await qa.sleep(700);
c.check("tt.pause.tapOpens", await game.isVisible(page, game.SEL.pauseModal), "tap pause opened pause-modal");
if (await game.isVisible(page, game.SEL.pauseResume)) await qa.tapSelector(page, game.SEL.pauseResume);
await qa.sleep(600);

await qa.debugCall(page, "showEnding", "sattler", "dawn");
await game.waitEnding(page, 10000);
await qa.sleep(900);
const endSnap = await game.endingSnapshot(page);
evidence.endingButtons = {};
for (const [name, sel] of Object.entries({ replay: game.SEL.endingReplay, select: game.SEL.endingSelect, title: game.SEL.endingTitle })) {
  const r = await qa.getRect(page, sel);
  const hit = await qa.hitTest(page, sel);
  const btnHit = !!hit.hit && (hit.hit.testid === sel.match(/"([^"]+)"/)[1] || (hit.hit.chain || []).some((n) => n.testid === sel.match(/"([^"]+)"/)[1]));
  evidence.endingButtons[name] = { w: Math.round(r.w), h: Math.round(r.h), hit: btnHit, top: hit.hit?.chain?.[0] };
  c.check(`tt.ending.${name}.size44`, r.w >= 44 && r.h >= 44, `${Math.round(r.w)}x${Math.round(r.h)}`);
  c.check(`tt.ending.${name}.hit`, btnHit, `top=${JSON.stringify(hit.hit?.chain?.[0])}`);
}
const overflow = await page.evaluate(() => ({ x: document.documentElement.scrollWidth - innerWidth, y: document.documentElement.scrollHeight - innerHeight }));
evidence.endingOverflow = overflow;
c.check("tt.ending.noOverflow", overflow.x <= 1, `overflow=${JSON.stringify(overflow)}`);
c.check("tt.ending.heading", endSnap?.heading === "一个都不能少", `heading="${endSnap?.heading}"`);
await qa.shot(page, "ending-mobile-844x390-latest.png", { dir: "artifacts/qa/final" });
await qa.shot(page, "ending-mobile-844x390-latest.png", { dir: "docs/screenshots" });

const drained = await qa.drainEvents(page);
const analysis = qa.analyzeEvents(drained);
c.check("tt.noConsoleErrors", analysis.errors.length === 0, JSON.stringify(analysis.errors).slice(0, 300));
c.check("tt.noExternal", analysis.external.length === 0, JSON.stringify(analysis.external));
const summary = c.summary();
evidence.summary = summary;
const evPath = await qa.saveEvidence("touch-targets.json", evidence);
console.log("evidence:", evPath);
console.log("RESULT", JSON.stringify({ suite: summary.suite, total: summary.total, passed: summary.passed, failed: summary.failed }));
if (summary.failed > 0) process.exitCode = 1;
