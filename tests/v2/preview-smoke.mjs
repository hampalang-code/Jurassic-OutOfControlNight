/**
 * v2.0 预览构建冒烟（4174 dist-v2 预览 + 4173 最终 dist 预览，LAN 可达性）。
 * 每个构建：加载/标题/键盘开局（Enter）→ 选角 → 序章 → 章节卡 → HUD → 真实 E 收集档案（持久化）→ 刷新继续 → 手机触控开局 → 无外网/404/console error。
 * 运行：ego-browser nodejs < tests/v2/preview-smoke.mjs
 */
const { pathToFileURL } = await import("node:url");
const qa = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/v2/lib/qa.mjs").href);
const play = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/v2/lib/play.mjs").href);

const task = await qa.openSpace();
const page = task.page("p1");
const c = qa.createChecker("v2-preview-smoke");
const sleep = qa.sleep;
const evidence = { at: new Date().toISOString(), builds: {}, screenshots: [] };
const log = (label, data) => {
  evidence.steps = evidence.steps || [];
  evidence.steps.push({ label, at: new Date().toISOString(), data });
  console.log(`STEP [${label}] ${JSON.stringify(data)}`);
};
const shot = async (name) => {
  const p = await qa.shot(page, name, { dir: "artifacts/qa-v2/shots" });
  evidence.screenshots.push(p);
  return p;
};
const fetchText = async (url) => {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(t);
    return { status: res.status, text: await res.text() };
  } catch (e) {
    return { status: 0, text: "", error: String(e?.message || e) };
  }
};
const htmlHashes = async (base) => {
  const r = await fetchText(base + "/");
  const js = [...r.text.matchAll(/index-[A-Za-z0-9_-]+\.js/g)].map((m) => m[0]);
  const css = [...r.text.matchAll(/index-[A-Za-z0-9_-]+\.css/g)].map((m) => m[0]);
  return { status: r.status, js: [...new Set(js)], css: [...new Set(css)] };
};

async function runBuild(base, tag, expectedJs) {
  const rec = { base, tag };
  const server = await fetchText(base + "/");
  const hashes = await htmlHashes(base);
  rec.hash = hashes;
  c.check(`${tag}.hash`, hashes.status === 200 && hashes.js.length === 1 && (!expectedJs || hashes.js[0] === expectedJs), `js=${hashes.js.join(",")}, css=${hashes.css.join(",")} (expected ${expectedJs || "any"})`);
  await qa.instrument(page);
  await qa.flushEvents(page);
  await qa.applyViewport(page, "desktop");
  await qa.resetStorage(page, { base, query: "?reset=1" });
  let booted = true;
  try {
    await qa.waitAppReady(page, { timeout: 60000 });
  } catch {
    booted = false;
  }
  await qa.flushEvents(page);
  if (!booted) {
    const ps = await qa.pageState(page);
    const ev = qa.analyzeEvents(await qa.drainEvents(page));
    rec.bootFail = { url: ps.url, visible: ps.testids.slice(0, 8).map((t) => t.id), errors: ev.errors.slice(0, 5) };
    c.fail(`${tag}.boot`, JSON.stringify(rec.bootFail).slice(0, 400));
    return rec;
  }
  await sleep(600);
  c.check(`${tag}.boot`, true, `title ready on ${base}`);
  // real keyboard start: Enter at title → select → Enter → prologue → Space → chapter → Space → HUD
  await qa.pressKey(page, "Enter");
  let selShown = true;
  try {
    await qa.waitSelect(page, 7000);
  } catch {
    selShown = false;
  }
  if (!selShown) {
    rec.kbFallback = "title Enter did not open select → clicked title-start";
    await qa.mouseClickSelector(page, '[data-testid="title-start"]');
    await qa.waitSelect(page, 12000).catch(() => {});
  }
  await sleep(550);
  c.check(`${tag}.keyboardTitleToSelect`, selShown === true && (await qa.isVisible(page, '[data-testid="select-screen"]')), `real Enter → select=${selShown}, fallback=${rec.kbFallback || "none"}`);
  // select: Enter starts selected (fresh storage → grant survival, no confirm)
  await qa.pressKey(page, "Enter");
  await sleep(900);
  if (await qa.isVisible(page, '[data-testid="select-confirm"]')) {
    await qa.pressKey(page, "Enter");
    await sleep(700);
  }
  let pro = true;
  try {
    await qa.waitVisible(page, '[data-testid="prologue-screen"]', 12000);
  } catch {
    pro = false;
  }
  if (pro) {
    await sleep(700);
    await qa.pressKey(page, "Space");
  }
  let ch = true;
  try {
    await qa.waitVisible(page, '[data-testid="chapter-screen"]', 12000);
  } catch {
    ch = false;
  }
  if (ch) {
    await sleep(700);
    await qa.pressKey(page, "Space");
  }
  let game = true;
  try {
    await qa.waitGame(page, { timeout: 30000 });
  } catch {
    game = false;
  }
  await sleep(900);
  const s0 = await qa.v2State(page);
  rec.startState = qa.pickState(s0);
  c.check(`${tag}.keyboardStartToHud`, game && s0.appScreen === "game" && s0.character === "grant" && s0.chapter === 1 && s0.player?.hp === 100, `prologue=${pro}, chapterCard=${ch}, screen=${s0.appScreen}, char=${s0.character}, step=${s0.mainStep}`);
  await shot(`preview-${tag}-hud.png`);
  // real movement
  const pa = (await qa.v2State(page)).player;
  await qa.holdKey(page, "d", 420);
  await sleep(220);
  const pb = (await qa.v2State(page)).player;
  c.check(`${tag}.keyboardMove`, Math.hypot(pb.x - pa.x, pb.y - pa.y) > 30, `moved ${Math.round(Math.hypot(pb.x - pa.x, pb.y - pa.y))}px`);
  // real E archive ch1-1 (persistence fix) → close → reload → continue → archives kept
  {
    const items = await qa.debugCall(page, "listInteractables");
    const t = items.find((i) => i.id === "archive:ch1-1");
    await qa.debugCall(page, "teleport", t.x, t.y + 26);
    await sleep(350);
    await qa.pressKey(page, "e");
    await qa.waitVisible(page, '[data-testid="archive-screen"]', 7000).catch(() => {});
    await sleep(500);
    await qa.mouseClickSelector(page, '[data-testid="archive-close"]');
    await qa.waitHidden(page, '[data-testid="archive-screen"]', 5000).catch(() => {});
    await sleep(450);
    rec.beforeReload = { archives: (await qa.v2State(page)).archives };
  }
  await qa.gotoGame(page, { base, query: "" });
  await qa.waitAppReady(page, { timeout: 60000 });
  await qa.flushEvents(page);
  await sleep(700);
  const tCont = await page.evaluate(() => { const el = document.querySelector('[data-testid="title-continue"]'); return el ? { disabled: el.disabled, text: (el.innerText || "").replace(/\s+/g, " ").trim().slice(0, 40) } : null; });
  c.check(`${tag}.reloadContinueEnabled`, tCont && tCont.disabled === false, JSON.stringify(tCont));
  await qa.mouseClickSelector(page, '[data-testid="title-continue"]');
  await qa.waitSelect(page, 12000);
  await sleep(600);
  if (await qa.isVisible(page, '[data-testid="select-continue-save"]')) await qa.mouseClickSelector(page, '[data-testid="select-continue-save"]');
  else await qa.mouseClickSelector(page, '[data-testid="select-start"]');
  const first = await qa.waitAnyVisible(page, ['[data-testid="chapter-screen"]', '[data-testid="hud"]'], 15000).catch(() => null);
  if (first === '[data-testid="chapter-screen"]') {
    await sleep(750);
    await qa.mouseClickSelector(page, '[data-testid="chapter-continue"]');
  }
  await qa.waitGame(page, { timeout: 30000 });
  await sleep(900);
  const sC = await qa.v2State(page);
  rec.continueState = { archives: sC.archives, mainStep: sC.mainStep, archivesCount: sC.archives?.length };
  c.check(`${tag}.continueArchivePersisted`, sC.appScreen === "game" && sC.chapter === 1 && sC.character === "grant" && (sC.archives || []).includes("ch1-1"), `archives=${JSON.stringify(sC.archives)}, step=${sC.mainStep}`);
  // collect events (desktop phase)
  {
    const drained = await qa.drainEvents(page);
    const an = qa.analyzeEvents(drained);
    rec.eventsDesktop = { requests: drained.requests.length, external: an.external, errors: an.errors.slice(0, 5), badStatus: an.badStatus.map((x) => `${x.status} ${x.url}`), failed: an.failed };
    c.check(`${tag}.desktopNoExternal`, an.external.length === 0, JSON.stringify(an.external));
    c.check(`${tag}.desktopNoErrors`, an.errors.length === 0, JSON.stringify(an.errors).slice(0, 400));
    c.check(`${tag}.desktopNoBadStatus`, an.badStatus.length === 0, JSON.stringify(an.badStatus.map((x) => `${x.status} ${x.url}`)).slice(0, 300));
  }
  // phone: touch start → HUD → touch controls visible → no overflow
  await qa.applyViewport(page, "phone");
  await qa.gotoGame(page, { base, query: "?touch=1&reset=1" });
  await qa.waitAppReady(page, { timeout: 60000 });
  await qa.flushEvents(page);
  await sleep(800);
  await qa.tapSelector(page, '[data-testid="title-start"]');
  await qa.waitSelect(page, 12000);
  await sleep(600);
  await qa.tapSelector(page, '[data-testid="char-card-sattler"]');
  await sleep(500);
  await qa.tapSelector(page, '[data-testid="select-start"]');
  await sleep(900);
  if (await qa.isVisible(page, '[data-testid="select-confirm"]')) {
    await qa.tapSelector(page, '[data-testid="select-confirm-ok"]');
    await sleep(800);
  }
  const p1 = await qa.waitAnyVisible(page, ['[data-testid="prologue-screen"]', '[data-testid="chapter-screen"]', '[data-testid="hud"]'], 15000).catch(() => null);
  if (p1 === '[data-testid="prologue-screen"]') {
    await sleep(750);
    await qa.tapSelector(page, '[data-testid="prologue-continue"]');
    await qa.waitAnyVisible(page, ['[data-testid="chapter-screen"]', '[data-testid="hud"]'], 12000).catch(() => null);
  }
  if (await qa.isVisible(page, '[data-testid="chapter-screen"]')) {
    await sleep(750);
    await qa.tapSelector(page, '[data-testid="chapter-continue"]');
  }
  let phoneGame = true;
  try {
    await qa.waitGame(page, { timeout: 30000 });
  } catch {
    phoneGame = false;
  }
  await sleep(1000);
  const sP = await qa.v2State(page);
  const phoneDom = await page.evaluate(() => ({
    touchVisible: (() => { const el = document.querySelector('[data-testid="touch-controls"]'); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== "none" && el.getAttribute("hidden") === null; })(),
    touchIds: ["touch-stick-move", "touch-stick-aim", "touch-interact", "touch-fire", "touch-dodge", "touch-skill", "touch-pause"].filter((id) => { const el = document.querySelector(`[data-testid="${id}"]`); if (!el) return false; const r = el.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; }),
    overflow: { x: document.documentElement.scrollWidth - innerWidth, y: document.documentElement.scrollHeight - innerHeight },
  }));
  rec.phone = { screen: sP.appScreen, char: sP.character, phoneDom };
  c.check(`${tag}.phoneStart`, phoneGame && sP.appScreen === "game" && sP.character === "sattler" && phoneDom.touchVisible === true, `screen=${sP.appScreen}, char=${sP.character}, touchVisible=${phoneDom.touchVisible}`);
  c.check(`${tag}.phoneTouchTargets`, phoneDom.touchIds.length >= 7, `>=44px: ${phoneDom.touchIds.join(",")}`);
  c.check(`${tag}.phoneNoOverflow`, phoneDom.overflow.x <= 1, `overflow=${JSON.stringify(phoneDom.overflow)}`);
  await shot(`preview-${tag}-phone.png`);
  // pause on phone & map drawn (first open)
  await qa.tapSelector(page, '[data-testid="touch-pause"]');
  await qa.waitVisible(page, '[data-testid="pause-screen"]', 8000);
  await sleep(900);
  const pausedByTap = await qa.v2State(page);
  c.check(`${tag}.phoneTouchPause`, pausedByTap.paused === true && pausedByTap.modal === "pause", `paused=${pausedByTap.paused}, modal=${pausedByTap.modal}`);
  const mapP = await page.evaluate(() => {
    const cvs = document.querySelector('[data-testid="pause-map"]');
    if (!cvs) return null;
    let nonDark = 0;
    try { const d = cvs.getContext("2d").getImageData(0, 0, cvs.width, cvs.height).data; for (let i = 0; i < d.length; i += 4 * 53) if (d[i] + d[i + 1] + d[i + 2] > 90) nonDark += 1; } catch { /* ignore */ }
    const r = cvs.getBoundingClientRect();
    return { canvas: [cvs.width, cvs.height], css: [Math.round(r.width), Math.round(r.height)], nonDark, overflow: { x: document.documentElement.scrollWidth - innerWidth, y: document.documentElement.scrollHeight - innerHeight } };
  });
  rec.phonePause = mapP;
  c.check(`${tag}.phonePauseMap`, !!mapP && mapP.canvas?.[0] > 300 && mapP.nonDark > 5 && mapP.css[0] > 300, JSON.stringify(mapP));
  await shot(`preview-${tag}-phone-pause.png`);
  // resume via real tap (no trailing-click conflict) and verify back in game
  await qa.tapSelector(page, '[data-testid="pause-resume"]');
  await sleep(900);
  const resumedByTap = await qa.v2State(page);
  c.check(`${tag}.phoneTouchResume`, resumedByTap.paused === false && resumedByTap.modal === "none" && resumedByTap.appScreen === "game", `paused=${resumedByTap.paused}, modal=${resumedByTap.modal}, screen=${resumedByTap.appScreen}`);
  // events phone
  {
    const drained = await qa.drainEvents(page);
    const an = qa.analyzeEvents(drained);
    rec.eventsPhone = { requests: drained.requests.length, external: an.external, errors: an.errors.slice(0, 5), badStatus: an.badStatus.map((x) => `${x.status} ${x.url}`), failed: an.failed };
    c.check(`${tag}.phoneNoExternal`, an.external.length === 0, JSON.stringify(an.external));
    c.check(`${tag}.phoneNoErrors`, an.errors.length === 0, JSON.stringify(an.errors).slice(0, 400));
    c.check(`${tag}.phoneNoBadStatus`, an.badStatus.length === 0, JSON.stringify(an.badStatus.map((x) => `${x.status} ${x.url}`)).slice(0, 300));
  }
  evidence.builds[tag] = rec;
  return rec;
}

let fatal = null;
try {
  const exp = { "4174": null, "4173": "index-CknsNvWg.js" };
  await runBuild("http://127.0.0.1:4174", "4174", exp["4174"]);
  await runBuild("http://127.0.0.1:4173", "4173", exp["4173"]);
  // LAN reachability (design requires LAN preview at :4173)
  const lan = await fetchText("http://192.168.31.5:4173/");
  evidence.lan = { url: "http://192.168.31.5:4173/", status: lan.status, hasHash: /index-[A-Za-z0-9_-]+\.js/.test(lan.text || "") };
  c.check("lan.reachable", lan.status === 200 && /index-[A-Za-z0-9_-]+\.js/.test(lan.text || ""), `status=${lan.status}, hasHash=${/index-[A-Za-z0-9_-]+\.js/.test(lan.text || "")}`);
} catch (e) {
  fatal = e;
  c.fail("preview.fatal", `${e.message}`);
  evidence.fatal = String(e?.stack || e);
  try {
    await shot("preview-fatal.png");
    const ev = qa.analyzeEvents(await qa.drainEvents(page));
    evidence.fatalEvents = { errors: ev.errors.slice(0, 5), badStatus: ev.badStatus.map((x) => `${x.status} ${x.url}`) };
  } catch {
    /* ignore */
  }
}

const summary = c.summary();
evidence.summary = summary;
const evPath = await qa.saveEvidence("preview-smoke.json", evidence);
console.log("evidence:", evPath);
console.log("RESULT", JSON.stringify({ suite: summary.suite, total: summary.total, passed: summary.passed, failed: summary.failed }));
if (summary.failed > 0) process.exitCode = 1;
