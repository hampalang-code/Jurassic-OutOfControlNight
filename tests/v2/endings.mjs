/**
 * v2.0 结局矩阵 / 失败结算 / 存档与重置（5174 QA 集成服；桌面 1440×900）。
 *
 * 覆盖：
 *  A. 8 结局矩阵（4 角色 × dawn/survivor）：debug.showEnding 搭建 → 真实读取结局页 + 自动朗读 + 真实点击「返回标题」停声 + meta/codex/槽清空；
 *  B. 失败结算：debug.showGameOver + 真实点击「重新挑战」/「更换角色」/「返回标题」；槽清空、meta 保留；原因文案；真实 0 针死亡路径在 combat-systems.mjs；
 *  C. 读档继续：真实开局→真实 E 推进主线→刷新→标题「继续游戏」→选角继续→章节卡→HUD 恢复 mainStep/档案；无存档时继续按钮禁用；
 *  D. `?reset=1` 清空 meta+槽；普通刷新保留 meta；结局再玩/换角色在 flow-keyboard 中真实通关后验证。
 * 运行：ego-browser nodejs < tests/v2/endings.mjs
 */
const { pathToFileURL } = await import("node:url");
const qa = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/v2/lib/qa.mjs").href);
const play = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/v2/lib/play.mjs").href);

const task = await qa.openSpace();
const page = task.page("p1");
const c = qa.createChecker("v2-endings");
const b = play.makeHelper(page, { mode: "keyboard" });
const sleep = qa.sleep;
const evidence = { at: new Date().toISOString(), endings: [], gameovers: [], screenshots: [], checks: [] };
const st = () => qa.v2State(page);
const shot = async (name, dir = "artifacts/qa-v2/shots") => {
  const p = await qa.shot(page, name, { dir });
  evidence.screenshots.push(p);
  return p;
};
const log = (label, data) => {
  evidence.steps = evidence.steps || [];
  evidence.steps.push({ label, at: new Date().toISOString(), data });
  console.log(`STEP [${label}] ${JSON.stringify(data)}`);
};
const metaOf = () => page.evaluate(() => JSON.parse(localStorage.getItem("jp_v2_meta") || "null"));
const storageKeys = () => page.evaluate(() => Object.keys(localStorage));

let fatal = null;
try {
  await qa.instrument(page);
  await qa.flushEvents(page);
  await qa.applyViewport(page, "desktop");
  await qa.resetStorage(page, { query: "?reset=1" });
  await qa.waitAppReady(page, { timeout: 60000 });
  await qa.flushEvents(page);
  await sleep(600);
  const meta0 = await metaOf();
  const keys0 = await storageKeys();
  const cleanEndings = !meta0 || Object.values(meta0.endings || {}).every((e) => e.dawn === false && e.survivor === false);
  c.check("reset.cleanBoot", cleanEndings && keys0.filter((k) => k.startsWith("jp_v2_run_")).length === 0, `meta=${meta0 ? "present" : "absent(fresh)"}, endings=${JSON.stringify(meta0?.endings?.grant)}, runs=${keys0.filter((k) => k.startsWith("jp_v2_run_")).length}`);
  const tCont0 = await page.evaluate(() => { const el = document.querySelector('[data-testid="title-continue"]'); return el ? { disabled: el.disabled, text: (el.innerText || "").replace(/\s+/g, " ").trim().slice(0, 40) } : null; });
  c.check("reset.titleContinueDisabled", tCont0 && tCont0.disabled === true, JSON.stringify(tCont0));
  // Real user gesture to unlock WebAudio (autoplay policy); a real run always has clicks/keys before any ending.
  await b.click('[data-testid="title-help"]');
  await sleep(650);
  await page.evaluate(() => { const btns = [...document.querySelectorAll("[data-about] [data-about-close]")]; const el = btns[btns.length - 1]; if (el) el.click(); });
  await sleep(700);
  const aUnlock = await qa.audioState(page);
  evidence.audioUnlock = { unlocked: aUnlock.merged.unlocked, ctxState: aUnlock.merged.ctxState };
  c.check("audio.unlockedByGesture", aUnlock.merged.unlocked === true || aUnlock.merged.ctxState === "running", `unlocked=${aUnlock.merged.unlocked}, ctxState=${aUnlock.merged.ctxState}`);

  /* ============================================================ A. 8 结局矩阵 */
  const chars = ["grant", "sattler", "malcolm", "muldoon"];
  const seenHeadings = new Set();
  const seenVoiceKeys = new Set();
  for (const char of chars) {
    for (const tier of ["dawn", "survivor"]) {
      const nodes = tier === "dawn" ? 3 : 2;
      const ok = await qa.debugCall(page, "showEnding", char, tier, { nodes, kills: 5 });
      let shown = ok !== false;
      try {
        await qa.waitScreen(page, "ending", 15000);
        await qa.waitVisible(page, '[data-testid="ending-screen"]', 8000);
      } catch {
        shown = false;
      }
      await sleep(900);
      const expectedStateKey = `${char}:${tier}`;
      const expectedVoiceKey = `ending:${char}:${tier}`;
      // wait for auto-read voice to actually start (first heavy ending clip can take a few seconds to fetch/decode)
      const vWait = await (async () => {
        const deadline = Date.now() + 12000;
        let last = null;
        while (Date.now() < deadline) {
          last = await qa.audioState(page);
          if (last?.merged?.playing === true && (last.merged.key || "").includes(expectedVoiceKey)) return last;
          await sleep(150);
        }
        return last;
      })();
      await sleep(650);
      const s = await st();
      const dom = await page.evaluate(() => {
        const g = (sel) => (document.querySelector(sel)?.innerText || "").replace(/\s+/g, " ").trim();
        const vis = (sel) => { const el = document.querySelector(sel); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
        return {
          heading: g('[data-testid="ending-heading"]'),
          subtitle: g('.v2-ending-sub'),
          tier: g('.v2-ending-tier'),
          body: g('[data-testid="ending-body"]'),
          stats: g('[data-testid="ending-stats"]'),
          epilogue: g('[data-testid="ending-epilogue"]'),
          voiceBtn: g('[data-testid="ending-voice"]'),
          voiceNote: g('[data-testid="ending-voice-note"]'),
          art: (() => { const img = document.querySelector(".v2-art-ending"); return img ? { src: (img.getAttribute("src") || "").slice(0, 30), w: Math.round(img.getBoundingClientRect().width) } : null; })(),
          buttons: ["ending-replay", "ending-select", "ending-title"].map((id) => { const el = document.querySelector(`[data-testid="${id}"]`); if (!el) return { id, visible: false }; const r = el.getBoundingClientRect(); return { id, visible: r.width > 0, rect: [Math.round(r.width), Math.round(r.height)] }; }),
          overflow: { x: document.documentElement.scrollWidth - innerWidth, y: document.documentElement.scrollHeight - innerHeight },
        };
      });
      const a = vWait || (await qa.audioState(page));
      const expectedKey = expectedStateKey;
      const meta = await metaOf();
      const keys = await storageKeys();
      const rec = {
        char, tier, endingKey: s.endingKey, heading: dom.heading, tierLabel: dom.tier, stats: dom.stats.slice(0, 160),
        bodyLen: dom.body.length, epilogueLen: dom.epilogue.length, art: dom.art,
        voice: { playing: a.merged.playing, key: a.merged.key, ducked: a.merged.ducked }, voiceBtn: dom.voiceBtn,
        metaUnlock: meta?.endings?.[char]?.[tier], seen: meta?.codex?.endingsSeen?.includes(`${char}:${tier}`),
        slotCleared: !keys.includes(`jp_v2_run_${char}`), buttons: dom.buttons, overflow: dom.overflow,
      };
      evidence.endings.push(rec);
      log(`ending.${char}.${tier}`, { heading: rec.heading, tier: rec.tierLabel, voice: rec.voice, stats: rec.stats.slice(0, 90) });
      if (dom.heading) seenHeadings.add(dom.heading);
      if (a.merged.key) seenVoiceKeys.add(a.merged.key);
      const tierOk = tier === "dawn" ? /黎明|DAWN/.test(dom.tier + dom.stats) : /幸存|SURVIVOR/.test(dom.tier + dom.stats);
      c.check(`ending.${char}.${tier}`, shown && s.endingKey === expectedKey && dom.heading.length >= 2 && tierOk, `shown=${shown}, endingKey=${s.endingKey}, heading="${dom.heading}", tier="${dom.tier}"`);
      c.check(`ending.${char}.${tier}.voice`, a.merged.playing === true && (a.merged.key || "").includes(expectedKey) && a.merged.ducked === true, `playing=${a.merged.playing}, key=${a.merged.key}, ducked=${a.merged.ducked}, btn="${dom.voiceBtn}"`);
      // debug.showEnding defaults: kills 5, npcs 4/4, quests 3/9, archives 7/9; tier label from tier
      c.check(`ending.${char}.${tier}.stats`, (tier === "dawn" ? /黎明/.test(dom.stats) : /幸存/.test(dom.stats)) && /4\s*\/\s*4/.test(dom.stats) && /7\s*\/\s*9/.test(dom.stats) && /3\s*\/\s*9/.test(dom.stats) && /击杀恐龙\s*5/.test(dom.stats.replace(/\s+/g, " ")), `stats="${dom.stats.replace(/\s+/g, " ").slice(0, 150)}"`);
      c.check(`ending.${char}.${tier}.art`, !!dom.art && dom.art.w > 100, JSON.stringify(dom.art));
      c.check(`ending.${char}.${tier}.meta`, rec.metaUnlock === true && rec.seen === true && rec.slotCleared === true, `metaUnlock=${rec.metaUnlock}, seen=${rec.seen}, slotCleared=${rec.slotCleared}`);
      c.check(`ending.${char}.${tier}.layout`, dom.overflow.x <= 1 && dom.buttons.every((x) => x.visible && x.rect && x.rect[0] >= 80 && x.rect[1] >= 40), `overflow=${JSON.stringify(dom.overflow)}, buttons=${JSON.stringify(dom.buttons.map((x) => `${x.id}:${x.rect?.join("x")}`))}`);
      if (char === "grant" || char === "muldoon" || (char === "sattler" && tier === "dawn")) await shot(`ending-${char}-${tier}.png`);
      // real click footer: 返回标题 → voice stops & title shown
      await b.click('[data-testid="ending-title"]');
      let backOk = true;
      try {
        await qa.waitTitle(page, 12000);
      } catch {
        backOk = false;
      }
      const aAfter = await qa.audioState(page);
      await sleep(350);
      c.check(`ending.${char}.${tier}.footerStop`, backOk && aAfter.merged.playing !== true, `titleBack=${backOk}, playing=${aAfter.merged.playing}, key=${aAfter.merged.key}`);
    }
  }
  evidence.matrix = { headings: [...seenHeadings], voiceKeys: [...seenVoiceKeys] };
  c.check("ending.matrix.8unique", seenHeadings.size === 8 && seenVoiceKeys.size === 8, `headings=${seenHeadings.size}, voiceKeys=${seenVoiceKeys.size}`);

  /* ============================================================ B. 失败结算（3 条按钮路径） */
  const goCases = [
    { char: "grant", reason: "raptor", expectMsg: /迅猛龙群|应急针耗尽/, action: "retry" },
    { char: "sattler", reason: "explosion", expectMsg: /爆炸/, action: "select" },
    { char: "muldoon", reason: "trex", expectMsg: /霸王龙/, action: "title" },
  ];
  for (const gc of goCases) {
    await qa.debugCall(page, "gotoTitle");
    await qa.waitTitle(page, 12000);
    await sleep(500);
    // create a run slot first so we can verify the game-over clears it
    await qa.debugCall(page, "startRun", gc.char, { skipCards: true, skipIntro: true });
    await qa.waitGame(page, { timeout: 30000 });
    await sleep(700);
    const keysBefore = await storageKeys();
    await qa.debugCall(page, "showGameOver", gc.char, gc.reason);
    try {
      await qa.waitScreen(page, "gameover", 15000);
      await qa.waitVisible(page, '[data-testid="gameover-screen"]', 8000);
    } catch {
      /* handled below */
    }
    await sleep(900);
    const s = await st();
    const dom = await page.evaluate(() => {
      const g = (sel) => (document.querySelector(sel)?.innerText || "").replace(/\s+/g, " ").trim();
      const vis = (sel) => { const el = document.querySelector(sel); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      return {
        msg: g('[data-testid="gameover-message"]'),
        text: g('[data-testid="gameover-screen"]').slice(0, 420),
        buttons: ["gameover-retry", "gameover-select", "gameover-title"].map((id) => { const el = document.querySelector(`[data-testid="${id}"]`); if (!el) return { id, visible: false }; const r = el.getBoundingClientRect(); return { id, visible: r.width > 0, rect: [Math.round(r.width), Math.round(r.height)] }; }),
        overflow: { x: document.documentElement.scrollWidth - innerWidth, y: document.documentElement.scrollHeight - innerHeight },
      };
    });
    const keysAfter = await storageKeys();
    const meta = await metaOf();
    const metaMem = await page.evaluate(() => window.__JP_DEBUG__?.getMeta?.() ?? null);
    const anyUnlocked = (m) => !!m && Object.values(m.endings || {}).some((e) => e.dawn || e.survivor);
    const rec = { ...gc, screen: s.appScreen, msg: dom.msg, msgOk: gc.expectMsg.test(dom.msg), slotCleared: !keysAfter.includes(`jp_v2_run_${gc.char}`), hadSlotBefore: keysBefore.includes(`jp_v2_run_${gc.char}`), metaKept: anyUnlocked(meta) || anyUnlocked(metaMem), metaSource: anyUnlocked(meta) ? "storage" : anyUnlocked(metaMem) ? "memory" : "none", buttons: dom.buttons, overflow: dom.overflow, text: dom.text };
    evidence.gameovers.push(rec);
    log(`gameover.${gc.char}`, { msg: rec.msg, slotCleared: rec.slotCleared, hadSlotBefore: rec.hadSlotBefore, buttons: rec.buttons.map((x) => `${x.id}:${x.rect?.join("x")}`) });
    c.check(`gameover.${gc.char}.shown`, s.appScreen === "gameover" && /行动失败/.test(dom.text), `screen=${s.appScreen}, msg="${dom.msg}"`);
    c.check(`gameover.${gc.char}.message`, rec.msgOk, `msg="${dom.msg}" (expect ${gc.expectMsg})`);
    c.check(`gameover.${gc.char}.slotCleared`, rec.hadSlotBefore === true && rec.slotCleared === true && rec.metaKept === true, `hadSlot=${rec.hadSlotBefore}, slotCleared=${rec.slotCleared}, metaKept=${rec.metaKept}`);
    c.check(`gameover.${gc.char}.layout`, dom.overflow.x <= 1 && dom.buttons.every((x) => x.visible && x.rect && x.rect[0] >= 80 && x.rect[1] >= 40), `overflow=${JSON.stringify(dom.overflow)}, buttons=${JSON.stringify(dom.buttons.map((x) => `${x.id}:${x.rect?.join("x")}`))}`);
    if (gc.action === "retry") await shot("gameover-grant-raptor.png");
    // real click on the chosen button
    await b.click(`[data-testid="gameover-${gc.action === "retry" ? "retry" : gc.action === "select" ? "select" : "title"}"]`);
    if (gc.action === "retry") {
      // retry → chapter card → HUD (fresh run)
      const first = await qa.waitAnyVisible(page, ['[data-testid="chapter-screen"]', '[data-testid="hud"]'], 15000);
      if (first === '[data-testid="chapter-screen"]') {
        await sleep(750);
        await b.click('[data-testid="chapter-continue"]');
      }
      await qa.waitGame(page, { timeout: 30000 });
      await sleep(900);
      const sR = await st();
      evidence.gameovers[evidence.gameovers.length - 1].retry = qa.pickState(sR);
      c.check(`gameover.${gc.char}.retry`, sR.appScreen === "game" && sR.chapter === 1 && sR.character === gc.char && sR.player?.hp === 100 && (sR.archives || []).length === 0, `screen=${sR.appScreen}, ch=${sR.chapter}, char=${sR.character}, hp=${sR.player?.hp}, archives=${sR.archives?.length}`);
    } else if (gc.action === "select") {
      try {
        await qa.waitSelect(page, 12000);
      } catch {
        /* handled below */
      }
      await sleep(600);
      c.check(`gameover.${gc.char}.select`, await qa.isVisible(page, '[data-testid="select-screen"]'), "gameover-select → select screen");
      await shot("select-after-gameover.png");
      await b.click('[data-testid="select-back"]');
      await qa.waitTitle(page, 12000);
      c.check(`gameover.${gc.char}.back`, await qa.isVisible(page, '[data-testid="title-start"]'), "select-back → title");
    } else {
      try {
        await qa.waitTitle(page, 12000);
      } catch {
        /* handled below */
      }
      c.check(`gameover.${gc.char}.title`, await qa.isVisible(page, '[data-testid="title-start"]'), "gameover-title → title");
    }
  }

  /* ============================================================ C. 读档继续（真实开局→真实 E→刷新→继续） */
  await qa.resetStorage(page, { query: "?reset=1" });
  await qa.waitAppReady(page, { timeout: 60000 });
  await qa.flushEvents(page);
  await sleep(600);
  await b.startRunUi("grant", { difficulty: "survival", skipPrologue: true, skipChapter: true, timeout: 60000 });
  await sleep(800);
  const contBefore = await st();
  // real E: ranger radio → mainStep 2; collect archive ch1-1; then reload
  const r1 = await b.approachInteract("main:1:ranger-radio", { done: (_b, a) => a.mainStep >= 2, timeout: 12000 });
  const r2 = await b.approachInteract("archive:ch1-1", { done: (_b, a) => (a.archives || []).includes("ch1-1"), timeout: 9000 });
  try {
    await qa.waitVisible(page, '[data-testid="archive-screen"]', 5000);
    await b.click('[data-testid="archive-close"]');
    await sleep(500);
  } catch {
    /* ignore */
  }
  const beforeReload = await st();
  const runBefore = await page.evaluate(() => JSON.parse(JSON.stringify(window.__JP_DEBUG__.getRun())));
  evidence.continue = { beforeReload: qa.pickState(beforeReload), rangerOk: r1.ok, archiveOk: r2.ok };
  c.check("continue.seed", r1.ok && r2.ok && beforeReload.mainStep === 2 && beforeReload.archives.includes("ch1-1"), `step=${beforeReload.mainStep}, archives=${JSON.stringify(beforeReload.archives)}`);
  // reload without reset=1
  await qa.gotoGame(page, { query: "" });
  await qa.waitAppReady(page, { timeout: 60000 });
  await qa.flushEvents(page);
  await sleep(800);
  const tCont = await page.evaluate(() => { const el = document.querySelector('[data-testid="title-continue"]'); return el ? { disabled: el.disabled, text: (el.innerText || "").replace(/\s+/g, " ").trim().slice(0, 50) } : null; });
  c.check("continue.titleEnabled", tCont && tCont.disabled === false && /继续/.test(tCont.text), JSON.stringify(tCont));
  await b.click('[data-testid="title-continue"]');
  await qa.waitSelect(page, 12000);
  await sleep(700);
  const contSel = await page.evaluate(() => ({ mode: document.querySelector('[data-testid="select-mode-continue"]')?.getAttribute("aria-selected"), cards: ["grant", "sattler", "malcolm", "muldoon"].map((id) => { const el = document.querySelector(`[data-testid="char-card-${id}"]`); return { id, pressed: el?.getAttribute("aria-pressed"), hasSave: /存档/.test(el?.innerText || "") }; }), startText: (document.querySelector('[data-testid="select-start"]')?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 40) }));
  evidence.selectContinue = contSel;
  c.check("continue.selectMode", contSel.mode === "true" && contSel.cards.find((x) => x.id === "grant")?.pressed === "true" && contSel.cards.find((x) => x.id === "grant")?.hasSave === true, JSON.stringify(contSel).slice(0, 240));
  await shot("continue-select.png");
  // continue: click select-start (or select-continue-save)
  if (await qa.isVisible(page, '[data-testid="select-continue-save"]')) await b.click('[data-testid="select-continue-save"]');
  else await b.click('[data-testid="select-start"]');
  // continue → chapter card (no prologue) → click → HUD
  const firstC = await qa.waitAnyVisible(page, ['[data-testid="chapter-screen"]', '[data-testid="hud"]'], 20000);
  if (firstC === '[data-testid="chapter-screen"]') {
    await sleep(800);
    await b.click('[data-testid="chapter-continue"]');
  }
  await qa.waitGame(page, { timeout: 30000 });
  await sleep(1000);
  const afterCont = await st();
  const runAfter = await page.evaluate(() => JSON.parse(JSON.stringify(window.__JP_DEBUG__.getRun())));
  evidence.continue.after = qa.pickState(afterCont);
  const metaCont = await metaOf();
  evidence.continue.metaCodexArchives = metaCont?.codex?.archives ?? null;
  log("continue.restored", { step: afterCont.mainStep, archives: afterCont.archives, savedAt: runAfter.savedAt, beforeSavedAt: runBefore.savedAt, nodes: afterCont.nodes, codexArchives: metaCont?.codex?.archives });
  c.check("continue.restored", afterCont.appScreen === "game" && afterCont.chapter === 1 && afterCont.character === "grant" && afterCont.mainStep === 2 && afterCont.archives.includes("ch1-1") && (afterCont.nodes || []).length === 0, `screen=${afterCont.appScreen}, ch=${afterCont.chapter}, step=${afterCont.mainStep}, archives=${JSON.stringify(afterCont.archives)}, savedAt=${runAfter.savedAt}`);

  /* ============================================================ D. 重置与持久化 */
  // unlock an ending, then normal reload keeps meta; ?reset=1 clears meta+slots
  await qa.debugCall(page, "showEnding", "malcolm", "survivor", { nodes: 1 });
  await qa.waitScreen(page, "ending", 12000).catch(() => {});
  await sleep(900);
  const metaUnlocked = await metaOf();
  c.check("persist.metaUnlocked", metaUnlocked?.endings?.malcolm?.survivor === true, `malcolm.survivor=${metaUnlocked?.endings?.malcolm?.survivor}`);
  await qa.gotoGame(page, { query: "" });
  await qa.waitAppReady(page, { timeout: 60000 });
  await qa.flushEvents(page);
  await sleep(700);
  const metaReload = await metaOf();
  c.check("persist.metaAfterReload", metaReload?.endings?.malcolm?.survivor === true && metaReload?.codex?.endingsSeen?.includes("malcolm:survivor") === true, `malcolm.survivor=${metaReload?.endings?.malcolm?.survivor}, seen=${metaReload?.codex?.endingsSeen?.includes("malcolm:survivor")}`);
  // ?reset=1 clears everything
  await qa.resetStorage(page, { query: "?reset=1" });
  await qa.waitAppReady(page, { timeout: 60000 });
  await qa.flushEvents(page);
  await sleep(700);
  const metaReset = await metaOf();
  const keysReset = await storageKeys();
  const tContReset = await page.evaluate(() => { const el = document.querySelector('[data-testid="title-continue"]'); return el ? { disabled: el.disabled } : null; });
  evidence.reset = { metaReset: metaReset ? { endings: metaReset.endings, codex: metaReset.codex, lastCharacter: metaReset.lastCharacter } : null, keys: keysReset, titleContinue: tContReset };
  const resetClean = metaReset ? (metaReset.endings?.malcolm?.survivor !== true && (metaReset.codex?.endingsSeen || []).length === 0) : true;
  c.check("reset.clearsMetaAndRuns", resetClean && keysReset.filter((k) => k.startsWith("jp_v2_run_")).length === 0, `meta=${metaReset ? "present" : "absent(fresh)"}, malcolm.survivor=${metaReset?.endings?.malcolm?.survivor}, seen=${(metaReset?.codex?.endingsSeen || []).length}, runs=${keysReset.filter((k) => k.startsWith("jp_v2_run_")).length}`);
  c.check("reset.titleContinueDisabled", tContReset && tContReset.disabled === true, JSON.stringify(tContReset));

  /* ============================================================ 事件 */
  const drained = await qa.drainEvents(page);
  const analysis = qa.analyzeEvents(drained);
  evidence.events = { requests: drained.requests.length, external: analysis.external, errors: analysis.errors, badStatus: analysis.badStatus.map((x) => `${x.status} ${x.url}`), failed: analysis.failed };
  c.check("endings.noExternal", analysis.external.length === 0, JSON.stringify(analysis.external));
  c.check("endings.noConsoleErrors", analysis.errors.length === 0, JSON.stringify(analysis.errors).slice(0, 500));
  c.check("endings.noBadStatus", analysis.badStatus.length === 0, JSON.stringify(analysis.badStatus.map((x) => `${x.status} ${x.url}`)).slice(0, 300));
} catch (e) {
  fatal = e;
  c.fail("endings.fatal", `${e.message}`);
  evidence.fatal = String(e?.stack || e);
  try {
    await shot("endings-fatal.png");
    evidence.fatalState = qa.pickState(await st());
    const ev = qa.analyzeEvents(await qa.drainEvents(page));
    evidence.fatalEvents = { errors: ev.errors.slice(0, 6), badStatus: ev.badStatus.map((x) => `${x.status} ${x.url}`), external: ev.external };
  } catch {
    /* ignore */
  }
}

const summary = c.summary();
evidence.summary = summary;
const evPath = await qa.saveEvidence("endings.json", evidence);
console.log("evidence:", evPath);
console.log("RESULT", JSON.stringify({ suite: summary.suite, total: summary.total, passed: summary.passed, failed: summary.failed }));
if (summary.failed > 0) process.exitCode = 1;
