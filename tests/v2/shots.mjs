/**
 * v2.0 终构建交付截图采集（4173，单页干净源；桌面 1440×900）：
 * 标题/制作信息/选角/序章/章节卡/Ch1 日间 HUD/暂停-地图/暂停-图鉴。
 * 运行：ego-browser nodejs < tests/v2/shots.mjs
 */
const { pathToFileURL } = await import("node:url");
const qa = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/v2/lib/qa.mjs").href);
const task = await qa.openSpace();
const page = task.page("p1");
const sleep = qa.sleep;
const out = { at: new Date().toISOString(), shots: [], base: qa.BASE };
const shot = async (name) => {
  const p = await qa.shot(page, name, { dir: "artifacts/qa-v2/shots" });
  out.shots.push(p);
  return p;
};
try {
  await qa.instrument(page);
  await qa.flushEvents(page);
  await qa.applyViewport(page, "desktop");
  await qa.resetStorage(page, { query: "?reset=1" });
  await qa.waitAppReady(page, { timeout: 60000 });
  await qa.flushEvents(page);
  await sleep(900);
  await shot("final-01-title.png");
  await qa.mouseClickSelector(page, '[data-testid="title-about"]');
  await sleep(750);
  await shot("final-02-about.png");
  await page.evaluate(() => { const b = [...document.querySelectorAll("[data-about] [data-about-close]")]; b[b.length - 1]?.click(); });
  await sleep(600);
  await qa.mouseClickSelector(page, '[data-testid="title-start"]');
  await qa.waitSelect(page, 15000);
  await sleep(900);
  // select Sattler for a different portrait (still no save → no confirm)
  await qa.mouseClickSelector(page, '[data-testid="char-card-sattler"]');
  await sleep(700);
  await shot("final-03-select.png");
  await qa.mouseClickSelector(page, '[data-testid="select-start"]');
  await qa.waitVisible(page, '[data-testid="prologue-screen"]', 15000);
  await sleep(1400);
  await shot("final-04-prologue.png");
  await qa.mouseClickSelector(page, '[data-testid="prologue-continue"]');
  await qa.waitVisible(page, '[data-testid="chapter-screen"]', 12000);
  await sleep(1100);
  await shot("final-05-chapter-card.png");
  await qa.mouseClickSelector(page, '[data-testid="chapter-continue"]');
  await qa.waitGame(page, { timeout: 30000 });
  await sleep(1600);
  await shot("final-06-hud-ch1.png");
  // pause map + codex
  await qa.pressKey(page, "Escape");
  await qa.waitVisible(page, '[data-testid="pause-screen"]', 7000);
  await sleep(1000);
  await shot("final-07-pause-map.png");
  await qa.mouseClickSelector(page, '[data-testid="pause-tab-codex"]');
  await sleep(750);
  await shot("final-08-pause-codex.png");
  await qa.mouseClickSelector(page, '[data-testid="pause-resume"]');
  await sleep(700);
  const s = await qa.v2State(page);
  out.state = { screen: s?.appScreen, char: s?.character, chapter: s?.chapter, hash: (await (async () => { try { const r = await fetch(qa.BASE + "/"); const t = await r.text(); return [...t.matchAll(/index-[A-Za-z0-9_-]+\.js/g)].map((m) => m[0]); } catch { return []; } })()) };
  console.log("SHOTS_OK", JSON.stringify(out));
} catch (e) {
  out.error = String(e?.message || e);
  console.log("SHOTS_FAIL", JSON.stringify(out));
  try {
    out.pageState = await qa.pageState(page);
  } catch {
    /* ignore */
  }
}
await qa.saveEvidence("shots.json", out);
