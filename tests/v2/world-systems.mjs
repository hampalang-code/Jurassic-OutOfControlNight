/**
 * v2.0 探索/经济/任务/事件/暂停面板专项（桌面 1440×900；5174 QA 集成服）。
 * 真实输入：Esc 暂停、真实点击 6 个 tab、地图（首开绘制）、任务追踪、档案阅读+朗读/停止、设置（音量/静音/配音/辅助瞄准）、
 *   安全屋真实 E 进入 + 真实点击 7 类升级（L1–L3 含部件与折扣）/7 配方制作/休息/补给/存档/等待/离开（含关闭按钮 bug 记录）、
 *   真实 E 收集日志、NPC 对话选择「婉拒」、真实章节结束结算；debug 仅搭建场景/加速（acceptQuest/completeMain/triggerEvent/材料补给）。
 * 运行：ego-browser nodejs < tests/v2/world-systems.mjs
 */
const { pathToFileURL } = await import("node:url");
const qa = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/v2/lib/qa.mjs").href);
const play = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/v2/lib/play.mjs").href);

const task = await qa.openSpace();
const page = task.page("p1");
const c = qa.createChecker("v2-world");
const b = play.makeHelper(page, { mode: "keyboard" });
const sleep = qa.sleep;
const evidence = { at: new Date().toISOString(), sections: {}, screenshots: [], checks: [] };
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
const eng = (fn, arg) => page.evaluate(({ src, arg }) => {
  const e = window.__JP_DEBUG__?.getEngine?.();
  if (!e) return { error: "no engine" };
  try {
    // eslint-disable-next-line no-new-func
    const f = new Function("e", "arg", `return (${src})(e, arg);`);
    return f(e, arg);
  } catch (err) {
    return { error: String(err) };
  }
}, { src: fn.toString(), arg });
const metaOf = () => page.evaluate(() => JSON.parse(localStorage.getItem("jp_v2_meta") || "null"));
const startRun = async (char, opts = {}) => {
  await qa.debugCall(page, "gotoTitle").catch(() => {});
  await qa.waitTitle(page, 12000).catch(() => {});
  await sleep(250);
  await qa.debugCall(page, "startRun", char, { skipCards: true, skipIntro: true, ...opts });
  await qa.waitGame(page, { timeout: 30000 });
  await sleep(800);
  return st();
};
const waitState = async (pred, { timeout = 15000, interval = 120 } = {}) => {
  const deadline = Date.now() + timeout;
  let last = null;
  while (Date.now() < deadline) {
    last = await st();
    try {
      if (last && pred(last)) return { ok: true, state: last };
    } catch {
      /* ignore */
    }
    await sleep(interval);
  }
  return { ok: false, state: last };
};
const voice = () => qa.audioState(page);

let fatal = null;
try {
  await qa.instrument(page);
  await qa.flushEvents(page);
  await qa.applyViewport(page, "desktop");
  await qa.resetStorage(page, { query: "?reset=1" });
  await qa.waitAppReady(page, { timeout: 60000 });
  await qa.flushEvents(page);
  await sleep(600);

  /* ============================================================ 1. 探索：档案/日志/支线接受 → 暂停 6 tabs */
  await startRun("grant", { godMode: true });
  // real E: archive ch1-1, log:ch1:1, NPC zhou accept sq-ch1-01
  const a1 = await b.approachInteract("archive:ch1-1", { done: (_b, a) => (a.archives || []).includes("ch1-1"), timeout: 9000 });
  if (a1.ok) {
    await qa.waitVisible(page, '[data-testid="archive-screen"]', 6000).catch(() => {});
    await sleep(400);
    await b.click('[data-testid="archive-close"]');
    await qa.waitHidden(page, '[data-testid="archive-screen"]', 5000).catch(() => {});
    await sleep(400);
  }
  const lg = await b.approachInteract("log:ch1:1", { done: (_b, a) => (a.logs || []).includes("log:ch1:1"), timeout: 9000 });
  const qAcc = await b.approachInteract("npc:zhou", { choose: "accept", done: (_b, a) => a.sideQuests?.["sq-ch1-01"]?.status === "active", timeout: 16000 });
  let s = await st();
  c.check("explore.archiveLogQuest", a1.ok && lg.ok && qAcc.ok && s.archives.includes("ch1-1") && s.logs.includes("log:ch1:1") && s.sideQuests["sq-ch1-01"]?.status === "active", `archive=${a1.ok}, log=${lg.ok}, quest=${qAcc.ok} (${s.sideQuests?.["sq-ch1-01"]?.status})`);

  // open pause (Esc)
  await qa.pressKey(page, "Escape");
  await qa.waitVisible(page, '[data-testid="pause-screen"]', 6000);
  await sleep(1000);
  // --- map: first open drawn? + explored% + legend ---
  const mapInfo = await page.evaluate(() => {
    const cvs = document.querySelector('[data-testid="pause-map"]');
    const txt = (document.querySelector('[data-testid="pause-content"]')?.innerText || "").replace(/\s+/g, " ");
    if (!cvs) return { exists: false };
    let nonDark = 0;
    try {
      const d = cvs.getContext("2d").getImageData(0, 0, cvs.width, cvs.height).data;
      for (let i = 0; i < d.length; i += 4 * 53) if (d[i] + d[i + 1] + d[i + 2] > 90) nonDark += 1;
    } catch {
      /* ignore */
    }
    return { exists: true, canvas: [cvs.width, cvs.height], nonDark, explored: cvs.dataset.explored ?? null, text: txt.slice(0, 260) };
  });
  evidence.sections.map = mapInfo;
  log("pause.map", { canvas: mapInfo.canvas, nonDark: mapInfo.nonDark, explored: mapInfo.explored, text: mapInfo.text.slice(0, 120) });
  c.check("pause.mapFirstOpenDrawn", !!mapInfo.exists && mapInfo.canvas?.[0] >= 560 && mapInfo.nonDark > 5, `canvas=${JSON.stringify(mapInfo.canvas)}, nonDark=${mapInfo.nonDark}, explored=${mapInfo.explored}`);
  c.check("pause.mapContent", /区域地图|探索地图|雨林/.test(mapInfo.text || "") && !!mapInfo.explored && mapInfo.explored !== "0", `explored=${mapInfo.explored}, text="${(mapInfo.text || "").slice(0, 80)}"`);
  await shot("world-01-pause-map.png");

  // --- quests tab + track toggle ---
  await b.click('[data-testid="pause-tab-quests"]');
  await sleep(500);
  const qTab = await page.evaluate(() => ({ text: (document.querySelector('[data-testid="pause-content"]')?.innerText || "").replace(/\s+/g, " ").slice(0, 320), track: !!document.querySelector('[data-testid="pause-track-sq-ch1-01"]') }));
  const trackBtn0 = await page.evaluate(() => { const el = document.querySelector('[data-testid="pause-track-sq-ch1-01"]'); return el ? { text: (el.innerText || "").trim(), rect: (() => { const r = el.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })() } : null; });
  await b.click('[data-testid="pause-track-sq-ch1-01"]');
  await sleep(650);
  const tracked = await page.evaluate(() => ({ flag: window.__JP_DEBUG__.getState()?.flags?.trackedQuest ?? null, btn: (document.querySelector('[data-testid="pause-track-sq-ch1-01"]')?.innerText || "").trim() }));
  await shot("world-02-pause-quests.png");
  evidence.sections.questsTab = { qTab, trackBtn0, tracked };
  log("pause.quests", { hasQuest: qTab.track, tracked });
  c.check("pause.questsTab", qTab.track === true && /围栏巡检|委托|追踪/.test(qTab.text), `trackBtn=${qTab.track}, text="${qTab.text.slice(0, 100)}"`);
  c.check("pause.trackToggle", tracked.flag === "sq-ch1-01", `trackedQuest=${tracked.flag}, btn="${tracked.btn}"`);

  // --- codex tab + archive reader + read/stop voice + duck restore ---
  await b.click('[data-testid="pause-tab-codex"]');
  await sleep(550);
  const codex = await page.evaluate(() => ({ text: (document.querySelector('[data-testid="pause-content"]')?.innerText || "").replace(/\s+/g, " ").slice(0, 420), openBtn: !!document.querySelector('[data-testid="pause-open-archive-ch1-1"]') }));
  await shot("world-03-pause-codex.png");
  c.check("pause.codexTab", codex.openBtn === true && /图鉴|档案/.test(codex.text), `openBtn=${codex.openBtn}, text="${codex.text.slice(0, 120)}"`);
  await b.click('[data-testid="pause-open-archive-ch1-1"]');
  await qa.waitVisible(page, '[data-testid="archive-screen"]', 7000);
  await sleep(700);
  const archDom = await page.evaluate(() => ({
    text: (document.querySelector('[data-testid="archive-screen"]')?.innerText || "").replace(/\s+/g, " ").slice(0, 300),
    voiceBtn: (document.querySelector('[data-testid="archive-voice"]')?.innerText || "").trim(),
    note: (document.querySelector('[data-testid="archive-voice-note"]')?.innerText || "").trim(),
    state: document.querySelector('[data-testid="archive-screen"]')?.getAttribute("data-voice") ?? null,
  }));
  const v0 = await voice();
  await b.click('[data-testid="archive-voice"]');
  const vPlay = await waitState((x) => x.audio?.voicePlaying === true, { timeout: 8000 });
  await sleep(900);
  const vPlaying = await voice();
  const archPlaying = await page.evaluate(() => ({ btn: (document.querySelector('[data-testid="archive-voice"]')?.innerText || "").trim(), pressed: document.querySelector('[data-testid="archive-voice"]')?.getAttribute("aria-pressed"), note: (document.querySelector('[data-testid="archive-voice-note"]')?.innerText || "").trim() }));
  await shot("world-04-archive-voice.png");
  await b.click('[data-testid="archive-voice"]');
  const stopOk = await waitState((x) => x.audio?.voicePlaying !== true, { timeout: 6000 });
  await sleep(650);
  const vStopped = await voice();
  const archIdle = await page.evaluate(() => ({ btn: (document.querySelector('[data-testid="archive-voice"]')?.innerText || "").trim(), pressed: document.querySelector('[data-testid="archive-voice"]')?.getAttribute("aria-pressed") }));
  evidence.sections.archiveReader = { archDom, v0: v0.merged, vPlaying: vPlaying.merged, archPlaying, vStopped: vStopped.merged, archIdle };
  log("archive.voice", { v0: v0.merged.playing, play: `${vPlaying.merged.playing}:${vPlaying.merged.key}`, ducked: vPlaying.merged.ducked, stopped: vStopped.merged.playing, duckedAfter: vStopped.merged.ducked });
  c.check("archive.readerContent", /吉普|档案|残骸/.test(archDom.text) && archDom.voiceBtn.length > 0, `text="${archDom.text.slice(0, 90)}", btn="${archDom.voiceBtn}"`);
  c.check("archive.voicePlays", vPlaying.merged.playing === true && (vPlaying.merged.key || "").includes("archive:ch1-1") && vPlaying.merged.ducked === true && /停止/.test(archPlaying.btn) && archPlaying.pressed === "true", `key=${vPlaying.merged.key}, ducked=${vPlaying.merged.ducked}, btn="${archPlaying.btn}", pressed=${archPlaying.pressed}, note="${archPlaying.note}"`);
  c.check("archive.voiceStops", stopOk.ok && vStopped.merged.playing !== true && /朗读/.test(archIdle.btn) && !/停止/.test(archIdle.btn), `playing=${vStopped.merged.playing}, btn="${archIdle.btn}", pressed=${archIdle.pressed}`);
  c.check("archive.duckRestored", vStopped.merged.ducked === false, `ducked=${vStopped.merged.ducked}`);
  // close archive → returns to pause (opened from pause)
  await b.click('[data-testid="archive-close"]');
  await qa.waitHidden(page, '[data-testid="archive-screen"]', 6000).catch(() => {});
  await sleep(600);
  const backToPause = (await qa.isVisible(page, '[data-testid="pause-screen"]')) && (await qa.v2State(page)).paused === true;
  c.check("archive.returnsToPause", backToPause, `pauseVisible=${await qa.isVisible(page, '[data-testid="pause-screen"]')}, paused=${(await qa.v2State(page)).paused}`);

  // --- inventory tab ---
  await b.click('[data-testid="pause-tab-inventory"]');
  await sleep(500);
  const invDom = await page.evaluate(() => ({ text: (document.querySelector('[data-testid="pause-content"]')?.innerText || "").replace(/\s+/g, " ").slice(0, 500) }));
  const runInv = await eng((e) => ({ inventory: e.run.inventory, materials: e.run.materials, reserve: e.run.reserve, weapons: e.run.weapons }));
  await shot("world-05-pause-inventory.png");
  evidence.sections.inventoryTab = { invDom, runInv };
  c.check("pause.inventory", /9mm|手枪|弹药|医疗包|材料/.test(invDom.text) && /电子|金属|布料|化学|木材|金属/.test(invDom.text), `text="${invDom.text.slice(0, 140)}"`);

  // --- settings tab: volume / mute / voice / aim assist + persist ---
  await b.click('[data-testid="pause-tab-settings"]');
  await sleep(500);
  await page.evaluate(() => { const el = document.querySelector('[data-testid="pause-setting-volume"]'); if (el) { el.value = "60"; el.dispatchEvent(new Event("input", { bubbles: true })); } });
  await sleep(500);
  await b.click('[data-testid="pause-setting-mute"]');
  await sleep(450);
  await b.click('[data-testid="pause-setting-voice"]');
  await sleep(450);
  await b.click('[data-testid="pause-setting-aimassist"]');
  await sleep(600);
  const metaS = await metaOf();
  const setBtns = await page.evaluate(() => ["mute", "voice", "aimassist"].map((k) => { const el = document.querySelector(`[data-testid="pause-setting-${k}"]`); return { k, pressed: el?.getAttribute("aria-pressed"), text: (el?.innerText || "").trim() }; }));
  const audioSet = await voice();
  await shot("world-06-pause-settings.png");
  evidence.sections.settings = { meta: metaS?.settings, setBtns, audio: audioSet.merged };
  log("pause.settings", { settings: metaS?.settings, setBtns });
  c.check("settings.persist", metaS?.settings?.volume === 0.6 && metaS?.settings?.muted === true && metaS?.settings?.voiceEnabled === false && metaS?.settings?.aimAssist === false, JSON.stringify(metaS?.settings));
  c.check("settings.audioApplied", audioSet.merged.enabled === false, `audio.voice.enabled=${audioSet.merged.enabled}, ctx=${audioSet.merged.ctxState || "-"}`);
  // UI semantics: mute button aria-pressed = muted (true when muted); voice/aimassist pressed = enabled
  const setMap = Object.fromEntries(setBtns.map((x) => [x.k, x.pressed]));
  c.check("settings.buttons", setMap.mute === "true" && setMap.voice === "false" && setMap.aimassist === "false", JSON.stringify(setBtns.map((x) => `${x.k}:${x.pressed}`)));
  // restore defaults via real clicks
  await b.click('[data-testid="pause-setting-mute"]');
  await sleep(400);
  await b.click('[data-testid="pause-setting-voice"]');
  await sleep(400);
  await b.click('[data-testid="pause-setting-aimassist"]');
  await sleep(400);
  await page.evaluate(() => { const el = document.querySelector('[data-testid="pause-setting-volume"]'); if (el) { el.value = "80"; el.dispatchEvent(new Event("input", { bubbles: true })); } });
  await sleep(550);
  const metaRestored = await metaOf();
  c.check("settings.restored", metaRestored?.settings?.volume === 0.8 && metaRestored?.settings?.muted === false && metaRestored?.settings?.voiceEnabled === true && metaRestored?.settings?.aimAssist === true, JSON.stringify(metaRestored?.settings));

  // --- help tab ---
  await b.click('[data-testid="pause-tab-help"]');
  await sleep(500);
  const helpText = await page.evaluate(() => (document.querySelector('[data-testid="pause-content"]')?.innerText || "").replace(/\s+/g, " ").slice(0, 400));
  c.check("pause.helpTab", /WASD|移动|操作/.test(helpText), `text="${helpText.slice(0, 100)}"`);
  // resume
  await b.resumePause();
  await sleep(500);
  c.check("pause.resumed", (await st()).paused === false && (await qa.isVisible(page, '[data-testid="hud"]')), `paused=${(await st()).paused}`);

  /* ============================================================ 2. 安全屋：7 类升级 / 制作 / 折扣 / 休息 / 补给 / 等待 / 存档 / 关闭 */
  {
    for (const m of ["metal", "wood", "electronics", "cloth", "chemicals"]) await qa.debugCall(page, "grantMaterial", m, 99);
    await sleep(300);
    // open safehouse with real E
    const opened = await b.approachInteract("safehouse:ch1-ranger", { done: (_b, a) => a.baseOpen === true, timeout: 9000 });
    await qa.waitVisible(page, '[data-testid="base-screen"]', 6000);
    await sleep(650);
    const base0 = await eng((e) => e.buildBaseModelPublic());
    evidence.sections.baseInitial = { upgrades: base0.upgrades?.map((u) => `${u.id}:L${u.level}`), recipes: base0.recipes?.map((r) => r.id), workbenchLevel: base0.actions?.workbenchLevel };
    await shot("world-07-base-actions.png");

    const upgrade = async (id, expectLevel) => {
      // ensure upgrades tab
      const onUp = await page.evaluate(() => document.querySelector('[data-testid="base-tab-upgrades"]')?.getAttribute("aria-selected") === "true");
      if (!onUp) { await b.click('[data-testid="base-tab-upgrades"]'); await sleep(400); }
      const before = await eng((e, id) => ({ level: e.run.bases?.["ch1-ranger"]?.upgrades?.[id] ?? 0, mats: { ...e.run.materials } }), id);
      const btn = await page.evaluate((id) => { const el = document.querySelector(`[data-testid="base-upgrade-${id}"]`); return el ? { disabled: el.disabled, text: (el.innerText || "").trim(), title: el.getAttribute("title") || "" } : null; }, id);
      await b.click(`[data-testid="base-upgrade-${id}"]`);
      await sleep(650);
      const after = await eng((e, id) => ({ level: e.run.bases?.["ch1-ranger"]?.upgrades?.[id] ?? 0, mats: { ...e.run.materials } }), id);
      return { id, before, btn, after, ok: after.level === expectLevel };
    };
    const craft = async (recipeId, expectDelta = null, field = null) => {
      const onCraft = await page.evaluate(() => document.querySelector('[data-testid="base-tab-craft"]')?.getAttribute("aria-selected") === "true");
      if (!onCraft) { await b.click('[data-testid="base-tab-craft"]'); await sleep(400); }
      const before = await eng((e) => ({ inv: { ...e.run.inventory }, mats: { ...e.run.materials }, syr: e.run.syringes }));
      const btn = await page.evaluate((rid) => { const el = document.querySelector(`[data-testid="base-craft-${rid}"]`); return el ? { disabled: el.disabled, text: (el.innerText || "").trim(), title: el.getAttribute("title") || "" } : null; }, recipeId);
      await b.click(`[data-testid="base-craft-${recipeId}"]`);
      await sleep(700);
      const after = await eng((e) => ({ inv: { ...e.run.inventory }, mats: { ...e.run.materials }, syr: e.run.syringes }));
      let delta = null;
      if (field) delta = (after.inv?.[field] ?? 0) - (before.inv?.[field] ?? 0);
      else delta = Object.fromEntries(Object.keys(after.inv).map((k) => [k, (after.inv[k] ?? 0) - (before.inv[k] ?? 0)]));
      return { recipeId, before, btn, after, delta };
    };

    const ups = [];
    ups.push(await upgrade("workbench", 1));
    ups.push(await upgrade("workbench", 2));
    // craft part_light at L2 (electronics1+metal1+chemicals1)
    const partLightCraft = await craft("recipe:part_light", 1, "part_light");
    ups.push(await upgrade("lights", 1));
    ups.push(await upgrade("lights", 2)); // consumes part_light 1
    // medkit before L3 discount: set medkit 1 (cap 3) and craft → cost cloth2+chemicals1
    await eng((e) => { e.run.inventory.medkit = 1; });
    await sleep(200);
    const medBefore = await craft("recipe:medkit", 1, "medkit");
    ups.push(await upgrade("workbench", 3)); // L3 discount
    const baseL3 = await eng((e) => e.buildBaseModelPublic());
    await eng((e) => { e.run.inventory.medkit = 1; });
    await sleep(200);
    const medAfter = await craft("recipe:medkit", 1, "medkit");
    ups.push(await upgrade("medical", 1));
    ups.push(await upgrade("medical", 2)); // syringe cap 3
    const partBarrCraft = await craft("recipe:part_barricade", 1, "part_barricade");
    ups.push(await upgrade("barricade", 1));
    ups.push(await upgrade("barricade", 2));
    ups.push(await upgrade("storage", 1));
    ups.push(await upgrade("storage", 2));
    ups.push(await upgrade("radio", 1));
    ups.push(await upgrade("radio", 2));
    ups.push(await upgrade("radio", 3));
    ups.push(await upgrade("bed", 1));
    ups.push(await upgrade("bed", 2));
    // advanced recipes: trap / syringe; syringe blocked at cap 3
    const trapCraft = await craft("recipe:trap", 1, "trap");
    // real-world cap flow: at this point syringes=2 & cap=3 (medical L2) → craft 1 (real click) → 3/3 → button disabled + reason
    const syrFirst = await craft("recipe:syringe", 1, "emergency_syringe");
    await sleep(400);
    const syrBtn = await page.evaluate(() => { const el = document.querySelector('[data-testid="base-craft-recipe:syringe"]'); return el ? { disabled: el.disabled, text: (el.innerText || "").trim(), title: el.getAttribute("title") || "" } : null; });
    const syrReason = await eng((e) => e.buildBaseModelPublic().recipes?.find((r) => r.id === "recipe:syringe"));
    const syrCraft = await craft("recipe:syringe", 1, "emergency_syringe");
    ups.push(await upgrade("workbench", 3).catch(() => ({})));
    const baseFinal = await eng((e) => e.buildBaseModelPublic());
    evidence.sections.base = {
      opened: opened.ok,
      ups,
      partLightCraft,
      partBarrCraft,
      trapCraft,
      medBefore: { delta: medBefore.delta, mats: { b: medBefore.before.mats, a: medBefore.after.mats }, btn: medBefore.btn },
      medAfter: { delta: medAfter.delta, mats: { b: medAfter.before.mats, a: medAfter.after.mats }, btn: medAfter.btn },
      baseL3recipes: baseL3.recipes?.map((r) => ({ id: r.id, cost: r.cost, canCraft: r.canCraft, reason: r.reason })),
      syrFirst: { delta: syrFirst.delta, syrAfter: syrFirst.after?.syr, btnBefore: syrFirst.btn },
      syrBtn,
      syrReason: syrReason ? { canCraft: syrReason.canCraft, reason: syrReason.reason } : null,
      syrCraft,
      finalUpgrades: baseFinal.upgrades?.map((u) => `${u.id}:L${u.level}`),
      finalWorkbench: baseFinal.actions?.workbenchLevel,
      finalRecipeCount: baseFinal.recipes?.length,
    };
    log("base.upgrades", { ups: ups.map((u) => `${u.id}:${u.after?.level ?? "?"}${u.ok === false ? "(FAIL)" : ""}`), workbench: baseFinal.actions?.workbenchLevel });
    const upsOk = ups.every((u) => u.ok !== false);
    c.check("base.upgradesAll", upsOk && (baseFinal.upgrades || []).every((u) => u.level >= 1) && baseFinal.actions?.workbenchLevel === 3, `upgrades=${baseFinal.upgrades?.map((u) => `${u.id}:L${u.level}`).join(",")}, wb=${baseFinal.actions?.workbenchLevel}, failed=${ups.filter((u) => u.ok === false).map((u) => u.id).join(",")}`);
    const capAfter = await eng((e) => e.run.syringeCap);
    c.check("base.medicalCap3", capAfter === 3, `run.syringeCap=${capAfter} (medical L2 → 3)`);
    c.check("base.craftParts", partLightCraft.delta === 1 && partBarrCraft.delta === 1, `part_light Δ=${partLightCraft.delta}, part_barricade Δ=${partBarrCraft.delta}`);
    c.check("base.craftTrap", trapCraft.delta === 1, `trap Δ=${trapCraft.delta}, btnBefore=${JSON.stringify(trapCraft.btn)}`);
    // syringes live in run.syringes (not inventory): craft#1 2→3, then button disabled + reason, craft#2 no-op
    const syrDelta1 = (syrFirst.after?.syr ?? 0) - (syrFirst.before?.syr ?? 0);
    const syrDelta2 = (syrCraft.after?.syr ?? 0) - (syrCraft.before?.syr ?? 0);
    c.check("base.workbenchGating", trapCraft.btn && trapCraft.btn.disabled === false && syrDelta1 === 1 && syrBtn && syrBtn.disabled === true && syrReason && syrReason.canCraft === false && /上限/.test(syrReason.reason || "") && syrDelta2 === 0, `trapBtn.disabled=${trapCraft.btn?.disabled}, syringeCraft#1 ${syrFirst.before?.syr}→${syrFirst.after?.syr}, syringeBtn.disabled=${syrBtn?.disabled}, title="${syrBtn?.title}", syrReason=${JSON.stringify(syrReason ? { canCraft: syrReason.canCraft, reason: syrReason.reason } : null)}, syringeCraft#2 ${syrCraft.before?.syr}→${syrCraft.after?.syr}`);
    // discount: medkit cloth cost 2 → 1 at L3
    const medB = medBefore.before.mats, medA = medBefore.after.mats;
    const medB2 = medAfter.before.mats, medA2 = medAfter.after.mats;
    const clothSpendBefore = medB.cloth - medA.cloth;
    const clothSpendAfter = medB2.cloth - medA2.cloth;
    c.check("base.workbenchDiscount", clothSpendBefore === 2 && clothSpendAfter === 1, `medkit craft cloth cost: L1=${clothSpendBefore} (2), L3=${clothSpendAfter} (1); chemicals L1=${medB.chemicals - medA.chemicals}, L3=${medB2.chemicals - medA2.chemicals}`);
    await shot("world-08-base-upgrades.png");

    // actions: rest (hp 40), resupply, wait dusk (bed L2), save, close
    await b.click('[data-testid="base-tab-actions"]');
    await sleep(450);
    await eng((e) => { e.run.player.hp = 40; e.player.hp = 40; });
    await sleep(200);
    const restBtn = await page.evaluate(() => { const el = document.querySelector('[data-testid="base-rest"]'); return el ? { disabled: el.disabled } : null; });
    await b.click('[data-testid="base-rest"]');
    await sleep(950);
    const hpAfterRest = await eng((e) => ({ hp: e.player.hp, phase: e.phase, waitDusk: e.buildBaseModelPublic().actions?.waitOptions }));
    const waitDom = await page.evaluate(() => ["dusk", "dawn"].map((to) => { const el = document.querySelector(`[data-testid="base-wait-${to}"]`); return el ? { to, disabled: el.disabled, text: (el.innerText || "").replace(/\s+/g, " ").trim().slice(0, 40), title: el.getAttribute("title") || "" } : null; }));
    await b.click('[data-testid="base-resupply"]');
    await sleep(750);
    const afterResupply = await eng((e) => ({ resupplyCount: e.run.bases?.["ch1-ranger"]?.resupplyCount, model: { canResupply: e.buildBaseModelPublic().actions?.canResupply, resupplyReason: e.buildBaseModelPublic().actions?.resupplyReason }, inv: { ...e.run.inventory } }));
    // wait to dusk (real click) — bed L2 permits waiting
    let waitRes = null;
    if (waitDom.find((x) => x?.to === "dusk" && x.disabled === false)) {
      await b.click('[data-testid="base-wait-dusk"]');
      await sleep(1300);
      waitRes = await st();
      await sleep(200);
    }
    const waitDomAfterDusk = await page.evaluate(() => ["dusk", "dawn"].map((to) => { const el = document.querySelector(`[data-testid="base-wait-${to}"]`); return el ? { to, disabled: el.disabled, title: el.getAttribute("title") || "" } : null; }));
    const waitResumed = await qa.debugCall(page, "baseAction", { type: "wait", to: "dawn" }).catch(() => null);
    await b.click('[data-testid="base-save"]');
    await sleep(700);
    const runSaved = await page.evaluate(() => JSON.parse(JSON.stringify(window.__JP_DEBUG__.getRun())));
    // close: real click; record if broken & fallback Esc
    await b.click('[data-testid="base-close"]');
    await sleep(750);
    const closeWorked = (await st()).baseOpen === false && !(await qa.isVisible(page, '[data-testid="base-screen"]'));
    let escOpenedPause = false;
    if (!closeWorked) {
      await qa.pressKey(page, "Escape");
      await qa.waitHidden(page, '[data-testid="base-screen"]', 5000).catch(() => {});
      await sleep(500);
      if (await qa.isVisible(page, '[data-testid="pause-screen"]')) {
        escOpenedPause = true;
        await b.resumePause();
      }
    }
    evidence.sections.baseActions = { restBtn, hpAfterRest, waitDom, waitDomAfterDusk, afterResupply, waitRes: waitRes ? { phase: waitRes.phase, time: waitRes.time } : null, savedAt: runSaved.savedAt, closeWorked, escOpenedPause, upgradesSaved: runSaved.bases?.["ch1-ranger"]?.upgrades };
    log("base.actions", { hpAfterRest: hpAfterRest.hp, waitDom: waitDom.map((x) => `${x?.to}:disabled=${x?.disabled}`), resupplyCount: afterResupply.resupplyCount, waitPhase: waitRes?.phase, closeWorked });
    c.check("base.restHeal", restBtn?.disabled === false && hpAfterRest.hp > 60, `hp 40→${hpAfterRest.hp} (bed L1 + medical L1)`);
    // bed L2 unlocks waiting; at daytime 'dusk' is available (dawn may be gated by phase — must show a reason)
    // Bed L2 unlocks waiting; at daytime 'dusk' is available; 'dawn' may be absent/gated by phase (not a failure).
    const waitValid = waitDom.filter(Boolean);
    c.check("base.waitOptions", waitValid.some((x) => x.to === "dusk" && x.disabled === false) && waitValid.every((x) => x.disabled === false || (x.title || "").length > 0), JSON.stringify(waitDom));
    c.check("base.waitDusk", !!waitRes && waitRes.phase !== "day", `phase day→${waitRes?.phase}, clock=${waitRes?.time?.clock}; afterDusk=${JSON.stringify(waitDomAfterDusk)}`);
    c.check("base.resupplyOnce", afterResupply.resupplyCount === 1 && afterResupply.model.canResupply === false, `resupplyCount=${afterResupply.resupplyCount}, canResupply=${afterResupply.model.canResupply}, reason="${afterResupply.model.resupplyReason}"`);
    c.check("base.savePersisted", runSaved.savedAt > 0 && runSaved.bases?.["ch1-ranger"]?.upgrades?.workbench === 3, `savedAt=${runSaved.savedAt}, workbench=${runSaved.bases?.["ch1-ranger"]?.upgrades?.workbench}`);
    c.check("base.closeButton", closeWorked, closeWorked ? "base-close real click closed base" : `base-close click did NOT close base; Esc fallback openedPause=${escOpenedPause}`);
    c.check("base.closed", (await st()).baseOpen === false, `baseOpen=${(await st()).baseOpen}`);

    // persistence: reload → continue → chapter card → HUD; upgrades & settings remain
    await qa.gotoGame(page, { query: "" });
    await qa.waitAppReady(page, { timeout: 60000 });
    await qa.flushEvents(page);
    await sleep(700);
    const tCont = await page.evaluate(() => { const el = document.querySelector('[data-testid="title-continue"]'); return el ? { disabled: el.disabled } : null; });
    await b.click('[data-testid="title-continue"]');
    await qa.waitSelect(page, 12000);
    await sleep(600);
    if (await qa.isVisible(page, '[data-testid="select-continue-save"]')) await b.click('[data-testid="select-continue-save"]');
    else await b.click('[data-testid="select-start"]');
    const first = await qa.waitAnyVisible(page, ['[data-testid="chapter-screen"]', '[data-testid="hud"]'], 18000);
    if (first === '[data-testid="chapter-screen"]') { await sleep(750); await b.click('[data-testid="chapter-continue"]'); }
    await qa.waitGame(page, { timeout: 30000 });
    await sleep(1100);
    const runResumed = await page.evaluate(() => JSON.parse(JSON.stringify(window.__JP_DEBUG__.getRun())));
    const metaResumed = await metaOf();
    evidence.sections.persist = { titleContinue: tCont, upgrades: runResumed.bases?.["ch1-ranger"]?.upgrades, settings: metaResumed?.settings, archives: runResumed.archives, logs: runResumed.logs };
    c.check("persist.baseUpgrades", (runResumed.bases?.["ch1-ranger"]?.upgrades?.workbench ?? 0) === 3 && (runResumed.bases?.["ch1-ranger"]?.upgrades?.radio ?? 0) === 3 && (runResumed.bases?.["ch1-ranger"]?.upgrades?.bed ?? 0) === 2, JSON.stringify(runResumed.bases?.["ch1-ranger"]?.upgrades));
    c.check("persist.collectibles", runResumed.archives?.includes("ch1-1") && runResumed.logs?.includes("log:ch1:1"), `archives=${JSON.stringify(runResumed.archives)}, logs=${JSON.stringify(runResumed.logs)}`);
  }

  /* ============================================================ 3. 支线：婉拒 / 完成奖励 / 章节结束 missed + NPC 离开 */
  {
    // (a) decline via real NPC dialogue + completeQuest reward
    await startRun("grant", { godMode: true });
    const dec = await b.approachInteract("npc:xiaoman", { choose: "decline", done: (_b, a) => a.sideQuests?.["sq-ch1-02"]?.status === "declined" || a.sideQuests?.["sq-ch1-02"]?.status === "offered", timeout: 16000 });
    let s = await st();
    const declineStatus = s.sideQuests?.["sq-ch1-02"]?.status;
    // complete sq-ch1-01 via debug accept+complete (real accept/complete is verified in flow-keyboard)
    await qa.debugCall(page, "acceptQuest", "sq-ch1-01");
    await sleep(300);
    const beforeReward = await eng((e) => ({ mats: { ...e.run.materials }, reserve: { ...e.run.reserve }, inv: { ...e.run.inventory }, st: { ...(e.run.sideQuests?.["sq-ch1-01"] || {}) } }));
    const cq = await qa.debugCall(page, "completeQuest", "sq-ch1-01");
    await sleep(600);
    const afterReward = await eng((e) => ({ mats: { ...e.run.materials }, reserve: { ...e.run.reserve }, inv: { ...e.run.inventory }, st: { ...(e.run.sideQuests?.["sq-ch1-01"] || {}) }, npc: e.run.npcs?.zhou?.status }));
    s = await st();
    evidence.sections.quests = { decline: dec.ok, declineStatus, completeOk: cq, beforeReward, afterReward, zhou: afterReward.npc };
    log("quests.declineComplete", { declineStatus, completeOk: cq, zhou: afterReward.npc, matsBefore: beforeReward.mats, matsAfter: afterReward.mats });
    c.check("quest.decline", dec.ok && declineStatus === "declined", `status=${declineStatus}`);
    c.check("quest.completeReward", cq === true && afterReward.st.status === "done" && afterReward.npc === "rescued", `done=${afterReward.st.status}, zhou=${afterReward.npc}`);
    const rewardChanged = JSON.stringify(beforeReward.mats) !== JSON.stringify(afterReward.mats) || JSON.stringify(beforeReward.reserve) !== JSON.stringify(afterReward.reserve) || JSON.stringify(beforeReward.inv) !== JSON.stringify(afterReward.inv);
    c.check("quest.rewardApplied", rewardChanged, `mats ${JSON.stringify(beforeReward.mats)}→${JSON.stringify(afterReward.mats)}; reserve→${JSON.stringify(afterReward.reserve)}; inv→${JSON.stringify(afterReward.inv)}`);

    // (b) chapter-end missed + NPC left: accept sq-ch1-01, do NOT complete; finish ch1 via debug completeMain; NPC should leave & quest marked missed
    await startRun("grant", { godMode: true });
    await qa.debugCall(page, "acceptQuest", "sq-ch1-01");
    await qa.debugCall(page, "acceptQuest", "sq-ch1-03");
    await sleep(400);
    const preEnd = await eng((e) => ({ q: Object.fromEntries(Object.entries(e.run.sideQuests).map(([k, v]) => [k, v.status])) }));
    for (let i = 0; i < 4; i += 1) {
      await qa.debugCall(page, "completeMain");
      await sleep(700);
    }
    const gotCh2 = await qa.waitScreen(page, "chapter", 40000).then(() => true).catch(() => false);
    if (gotCh2) {
      await qa.waitVisible(page, '[data-testid="chapter-screen"]', 8000);
      await sleep(700);
      await b.click('[data-testid="chapter-continue"]');
      await qa.waitGame(page, { timeout: 30000 });
      await sleep(1000);
    }
    const sEnd = await st();
    const runEnd = await page.evaluate(() => JSON.parse(JSON.stringify(window.__JP_DEBUG__.getRun())));
    evidence.sections.chapterEnd = { preEnd, gotCh2, chapter: sEnd.chapter, quests: sEnd.sideQuests, npcs: sEnd.npcs, stats: runEnd.stats };
    log("chapterEnd.missed", { preEnd: preEnd.q, gotCh2, quests: sEnd.sideQuests, npcs: sEnd.npcs, stats: runEnd.stats });
    c.check("missed.chapterTransition", gotCh2 && sEnd.chapter === 2, `chapterCard=${gotCh2}, chapter=${sEnd.chapter}`);
    c.check("missed.questMarked", (sEnd.sideQuests?.["sq-ch1-01"]?.status === "missed" || sEnd.sideQuests?.["sq-ch1-01"]?.status === "failed") && (sEnd.sideQuests?.["sq-ch1-03"]?.status === "missed" || sEnd.sideQuests?.["sq-ch1-03"]?.status === "failed"), JSON.stringify(Object.fromEntries(Object.entries(sEnd.sideQuests || {}).map(([k, v]) => [k, v.status]))));
    c.check("missed.npcLeft", ["left", "missing"].includes(sEnd.npcs?.zhou?.status), `zhou=${sEnd.npcs?.zhou?.status}, xiaoman=${sEnd.npcs?.xiaoman?.status}, linlan=${sEnd.npcs?.linlan?.status}`);
    c.check("missed.mainUnaffected", sEnd.mainStep === 1 && sEnd.chapter === 2, `mainStep=${sEnd.mainStep}, chapter=${sEnd.chapter}`);
  }

  /* ============================================================ 4. 动态事件（Ch1 8 类 + Ch2 camp_attack + 单活/替换/HUD） */
  {
    await startRun("grant", { godMode: true });
    await sleep(400);
    const evIds = ["ev-ch1-storm-front", "ev-ch1-power-out", "ev-ch1-fence-fault", "ev-ch1-migration", "ev-ch1-pack-hunt", "ev-ch1-distress-call", "ev-ch1-supply-drop", "ev-ch1-radio-signal"];
    const evRes = [];
    for (const id of evIds) {
      const before = await eng((e) => ({ dinos: e.dinos.filter((d) => d.active && !d.dead).length, pickups: e.pickups?.length ?? 0 }));
      const ok = await qa.debugCall(page, "triggerEvent", id);
      await sleep(650);
      const s = await st();
      const after = await eng((e) => ({ dinos: e.dinos.filter((d) => d.active && !d.dead).length, pickups: e.pickups?.length ?? 0 }));
      const hud = await page.evaluate(() => {
        const el = document.querySelector('[data-testid="hud-event"]');
        const r = el?.getBoundingClientRect();
        return { visible: !!el && r.width > 0 && r.height > 0 && getComputedStyle(el).display !== "none", text: (el?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 70) };
      });
      const hostileAggro = (s.dinos || []).filter((d) => !d.dead && (d.species === "raptor" || d.species === "dilophosaurus") && d.aggro >= 1).length;
      evRes.push({ id, ok, active: s.events?.active, done: s.events?.done?.length ?? 0, resolved: s.events?.resolved?.length ?? 0, hud, dinoDelta: after.dinos - before.dinos, pickupDelta: after.pickups - before.pickups, hostileAggro });
      if (id === "ev-ch1-supply-drop") await shot("world-09-event-supply-drop.png");
      await sleep(150);
    }
    const bad = await qa.debugCall(page, "triggerEvent", "ev-does-not-exist");
    const sEv = await st();
    evidence.sections.events = { evRes, unknown: bad, final: { active: sEv.events?.active, done: sEv.events?.done, resolved: sEv.events?.resolved } };
    log("events", { results: evRes.map((x) => `${x.id.replace("ev-ch1-", "")}:ok=${x.ok},active=${x.active},hud=${x.hud.visible},d=${x.dinoDelta},p=${x.pickupDelta}`), unknown: bad });
    c.check("events.allTrigger", evRes.every((x) => x.ok === true && x.active === x.id), evRes.map((x) => `${x.id.replace("ev-ch1-", "")}:${x.ok}/${x.active}`).join(" "));
    c.check("events.hudBanner", evRes.every((x) => x.hud.visible === true && x.hud.text.length > 0), evRes.map((x) => `${x.id.replace("ev-ch1-", "")}:${x.hud.visible}:${x.hud.text.slice(0, 12)}`).join(" | "));
    // one active event at a time: each trigger replaces the previous one (state.events.active === new id; only one active field)
    c.check("events.oneAtATime", evRes.every((x) => x.active === x.id) && evRes.slice(1).every((x) => x.active === x.id), evRes.map((x) => `${x.id.replace("ev-ch1-", "")}:${x.active}`).join(" "));
    // effects: migration spawns gallimimus (dinoDelta>0), supply_drop spawns pickups (pickupDelta>=1), pack_hunt spawns ≥2 aggro raptors
    c.check("events.effects", evRes.find((x) => x.id === "ev-ch1-migration")?.dinoDelta >= 1 && evRes.find((x) => x.id === "ev-ch1-supply-drop")?.pickupDelta >= 1 && evRes.find((x) => x.id === "ev-ch1-pack-hunt")?.hostileAggro >= 2, JSON.stringify(evRes.filter((x) => ["ev-ch1-pack-hunt", "ev-ch1-migration", "ev-ch1-supply-drop"].includes(x.id)).map((x) => ({ id: x.id, d: x.dinoDelta, p: x.pickupDelta, aggro: x.hostileAggro }))));
    c.check("events.unknownRejected", bad === false, `triggerEvent(unknown)=${bad}`);

    // Ch2 camp_attack: base not destroyed; resupply intact
    await startRun("grant", { godMode: true, chapter: 2 });
    await sleep(500);
    const baseBefore = await eng((e) => JSON.parse(JSON.stringify(e.run.bases)));
    const okCa = await qa.debugCall(page, "triggerEvent", "ev-ch2-camp-attack");
    await sleep(1000);
    const sCa = await st();
    const baseAfter = await eng((e) => JSON.parse(JSON.stringify(e.run.bases)));
    evidence.sections.campAttack = { ok: okCa, active: sCa.events?.active, baseIntact: JSON.stringify(baseBefore) === JSON.stringify(baseAfter), bases: baseAfter?.["ch2-lobby"] };
    c.check("events.campAttackSafe", okCa === true && sCa.events?.active === "ev-ch2-camp-attack" && JSON.stringify(baseBefore) === JSON.stringify(baseAfter), `ok=${okCa}, active=${sCa.events?.active}, baseIntact=${JSON.stringify(baseBefore) === JSON.stringify(baseAfter)}`);
    // Ch3 event sample
    await startRun("muldoon", { godMode: true, chapter: 3 });
    await sleep(500);
    const ok3 = await qa.debugCall(page, "triggerEvent", "ev-ch3-supply-drop");
    await sleep(700);
    const s3 = await st();
    evidence.sections.ch3Event = { ok: ok3, active: s3.events?.active };
    c.check("events.ch3Trigger", ok3 === true && s3.events?.active === "ev-ch3-supply-drop", `ok=${ok3}, active=${s3.events?.active}`);
  }

  /* ============================================================ 5. 昼夜/时间阶段（debug setPhase 与 HUD） */
  {
    await startRun("grant", { godMode: true });
    await sleep(400);
    const phases = [];
    for (const ph of ["dusk", "night", "dawn", "day"]) {
      await qa.debugCall(page, "setPhase", ph);
      await sleep(650);
      const s = await st();
      const hud = await page.evaluate(() => ({ clock: (document.querySelector('[data-testid="hud-clock"]')?.innerText || "").trim(), phase: (document.querySelector('[data-testid="hud-phase"]')?.innerText || "").trim() }));
      phases.push({ ph, statePhase: s.phase, hud });
    }
    evidence.sections.dayNight = phases;
    log("dayNight", phases);
    const clockSet = new Set(phases.map((x) => x.hud.clock));
    c.check("dayNight.phases", phases.every((x) => x.statePhase === x.ph && x.hud.phase.length > 0 && x.hud.clock !== "--:--"), phases.map((x) => `${x.ph}:${x.hud.clock}:${x.hud.phase}`).join(" | "));
    c.check("dayNight.clocksDiffer", clockSet.size >= 3, `unique clocks=${clockSet.size} (${[...clockSet].join(",")})`);
  }

  /* ============================================================ 事件 */
  const drained = await qa.drainEvents(page);
  const analysis = qa.analyzeEvents(drained);
  evidence.eventsNet = { requests: drained.requests.length, external: analysis.external, errors: analysis.errors, badStatus: analysis.badStatus.map((x) => `${x.status} ${x.url}`), failed: analysis.failed };
  c.check("world.noExternal", analysis.external.length === 0, JSON.stringify(analysis.external));
  c.check("world.noConsoleErrors", analysis.errors.length === 0, JSON.stringify(analysis.errors).slice(0, 500));
  c.check("world.noBadStatus", analysis.badStatus.length === 0, JSON.stringify(analysis.badStatus.map((x) => `${x.status} ${x.url}`)).slice(0, 300));
} catch (e) {
  fatal = e;
  c.fail("world.fatal", `${e.message}`);
  evidence.fatal = String(e?.stack || e);
  try {
    await shot("world-fatal.png");
    evidence.fatalState = qa.pickState(await st());
    const ev = qa.analyzeEvents(await qa.drainEvents(page));
    evidence.fatalEvents = { errors: ev.errors.slice(0, 6), badStatus: ev.badStatus.map((x) => `${x.status} ${x.url}`), external: ev.external };
  } catch {
    /* ignore */
  }
}

const summary = c.summary();
evidence.summary = summary;
const evPath = await qa.saveEvidence("world-systems.json", evidence);
console.log("evidence:", evPath);
console.log("RESULT", JSON.stringify({ suite: summary.suite, total: summary.total, passed: summary.passed, failed: summary.failed }));
if (summary.failed > 0) process.exitCode = 1;
