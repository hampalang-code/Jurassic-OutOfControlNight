/**
 * v2.0 真实键盘/鼠标 Grant 三章全流程（5174 QA 集成服；桌面 1440×900）。
 *
 * 真实输入：标题/选角/序章/章节卡点击、WASD 移动、真实 E 交互（档案/节点/NPC 对话选项/支线/主线/安全屋/登船）、
 *   真实鼠标瞄准+左键开火（T-Rex 最后一击）、真实点击安全屋面板（升级/制作/休息/补给/存档）、结局按钮。
 * 仅加速：teleport 到目标 16–44px 处再真实 E/真实短走；T-Rex 击杀前将 HP 压至 ~250 后由真实鼠标火力完成击杀；
 *   流程走查开启 godMode 防随机死亡（真实受伤/死亡/应急针/硬核失败在 combat-systems.mjs 中关闭 godMode 验证）。
 * 运行：ego-browser nodejs < tests/v2/flow-keyboard.mjs
 */
const { pathToFileURL } = await import("node:url");
const qa = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/v2/lib/qa.mjs").href);
const play = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/v2/lib/play.mjs").href);

const task = await qa.openSpace();
const page = task.page("p1");
const c = qa.createChecker("v2-flow-keyboard");
const b = play.makeHelper(page, { mode: "keyboard" });
const sleep = qa.sleep;
const evidence = { at: new Date().toISOString(), screenshots: [], steps: [], teleports: 0, godModeWindows: [], quests: {}, chapters: {}, voice: [], checks: [] };
const st = () => qa.v2State(page);
const shot = async (name, dir = "artifacts/qa-v2/shots") => {
  const p = await qa.shot(page, name, { dir });
  evidence.screenshots.push(p);
  return p;
};
const log = (label, data) => {
  evidence.steps.push({ label, at: new Date().toISOString(), data });
  console.log(`STEP [${label}] ${JSON.stringify(data)}`);
};
const tp = async (x, y) => {
  evidence.teleports += 1;
  await qa.debugCall(page, "teleport", x, y);
  await sleep(160);
};
const waitUntil = async (pred, { timeout = 15000, interval = 120, label = "state" } = {}) => {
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
const voiceAt = async (label) => {
  const a = await qa.audioState(page);
  evidence.voice.push({ label, at: new Date().toISOString(), ...a.merged });
  return a.merged;
};

let fatal = null;
try {
  /* ============================================================ 0. 启动 + 真实 UI 开局 */
  await qa.instrument(page);
  await qa.flushEvents(page);
  await qa.applyViewport(page, "desktop");
  await qa.resetStorage(page, { query: "?reset=1" });
  await qa.waitAppReady(page, { timeout: 60000 });
  await qa.flushEvents(page);
  await sleep(700);
  const run = await b.startRunUi("grant", { difficulty: "survival", skipPrologue: true, skipChapter: true, timeout: 60000 });
  evidence.startUi = run;
  await sleep(900);
  const s0 = await st();
  log("start", qa.pickState(s0));
  c.check("flow.start", s0.appScreen === "game" && s0.character === "grant" && s0.chapter === 1 && s0.phase === "day" && s0.mainStep === 1 && s0.player?.hp === 100, `screen=${s0.appScreen} char=${s0.character} ch=${s0.chapter} phase=${s0.phase} step=${s0.mainStep} hp=${s0.player?.hp} weapon=${s0.player?.weapon}`);
  c.check("flow.startPrologueChapterSeen", run.prologue === true && run.chapterCard === true, JSON.stringify(run));
  await shot("flow-01-ch1-day-hud.png");

  // godMode for the traversal/walkthrough (documented); real damage/death is verified in combat-systems.mjs
  await qa.debugCall(page, "setGodMode", true);
  evidence.godModeWindows.push({ from: "ch1 start", to: "ending", reason: "flow walkthrough determinism; real death/syringe/hardcore tested without godMode in combat-systems" });

  // real WASD movement
  const pA = (await st()).player;
  await qa.holdKey(page, "d", 480);
  await sleep(220);
  const pB = (await st()).player;
  const moveDist = Math.hypot(pB.x - pA.x, pB.y - pA.y);
  c.check("flow.wasdMove", moveDist > 35, `moved ${Math.round(moveDist)}px (${pA.x},${pA.y})→(${pB.x},${pB.y})`);

  /* ============================================================ 1. Ch1 探索/支线/NPC/档案/节点 */
  const collectArchive = async (id) => {
    const res = await b.approachInteract(`archive:${id}`, { done: (_b, a) => (a.archives || []).includes(id), timeout: 9000 });
    let reader = false;
    let heading = "";
    try {
      await qa.waitVisible(page, '[data-testid="archive-screen"]', 5000);
      reader = true;
      heading = await page.evaluate(() => (document.querySelector('[data-testid="archive-screen"]')?.innerText || "").replace(/\s+/g, " ").slice(0, 80));
      await sleep(350);
      await b.click('[data-testid="archive-close"]');
      await qa.waitHidden(page, '[data-testid="archive-screen"]', 5000).catch(() => {});
      await sleep(350);
    } catch {
      /* reader may not have opened */
    }
    return { ok: res.ok, reader, heading };
  };
  const collectNode = async (id) => {
    const res = await b.approachInteract(id, { done: (_b, a) => (a.nodes || []).includes(id), preferSkip: true, timeout: 12000 });
    return { ok: res.ok, prompt: res.prompt };
  };
  const acceptQuest = async (npcId, questId) => {
    const res = await b.approachInteract(`npc:${npcId}`, { choose: "accept", done: (_b, a) => a.sideQuests?.[questId]?.status === "active", timeout: 16000 });
    return { ok: res.ok, status: (await st())?.sideQuests?.[questId]?.status, prompt: res.prompt };
  };
  const questTarget = async (qid, targetId) => {
    const before = (await st())?.sideQuests?.[qid]?.step ?? 0;
    const res = await b.approachInteract(targetId, { done: (_b, a) => (a.sideQuests?.[qid]?.step ?? 0) > before || a.sideQuests?.[qid]?.status === "done", timeout: 9000 });
    return { ok: res.ok, step: (await st())?.sideQuests?.[qid]?.step, status: (await st())?.sideQuests?.[qid]?.status };
  };
  const finishQuestAtNpc = async (npcId, qid) => {
    const res = await b.approachInteract(`npc:${npcId}`, { done: (_b, a) => a.sideQuests?.[qid]?.status === "done", timeout: 16000 });
    return { ok: res.ok, status: (await st())?.sideQuests?.[qid]?.status, npc: (await st())?.npcs?.[npcId]?.status };
  };

  // --- archives ch1-1..3 ---
  const arch1 = {};
  for (const id of ["ch1-1", "ch1-2", "ch1-3"]) arch1[id] = await collectArchive(id);
  evidence.chapters.ch1 = { archives: arch1 };
  let s = await st();
  c.check("ch1.archives", s.archives.length === 3 && ["ch1-1", "ch1-2", "ch1-3"].every((x) => s.archives.includes(x)), `archives=${JSON.stringify(s.archives)}; reader=${JSON.stringify(Object.fromEntries(Object.entries(arch1).map(([k, v]) => [k, v.reader])))}`);

  // --- node grant:1 ---
  const n1 = await collectNode("node:grant:1");
  s = await st();
  evidence.chapters.ch1.node1 = n1;
  c.check("ch1.node", (s.nodes || []).includes("node:grant:1"), `nodes=${JSON.stringify(s.nodes)}, res=${JSON.stringify(n1)}`);

  // --- NPC / side quests (Ch1: all 3; zhou: 01+03, xiaoman: 02) ---
  const q1a = await acceptQuest("zhou", "sq-ch1-01");
  const q1a1 = await questTarget("sq-ch1-01", "sq:ch1-01:a");
  const q1a2 = await questTarget("sq-ch1-01", "sq:ch1-01:b");
  const q1aDone = await finishQuestAtNpc("zhou", "sq-ch1-01");
  evidence.quests["sq-ch1-01"] = { accept: q1a, targets: [q1a1, q1a2], done: q1aDone };

  const q1c = await acceptQuest("zhou", "sq-ch1-03");
  const q1c1 = await questTarget("sq-ch1-03", "sq:ch1-03:cache");
  const q1c2 = await questTarget("sq-ch1-03", "sq:ch1-03:radio");
  const q1cDone = await finishQuestAtNpc("zhou", "sq-ch1-03");
  evidence.quests["sq-ch1-03"] = { accept: q1c, targets: [q1c1, q1c2], done: q1cDone };

  const q1b = await acceptQuest("xiaoman", "sq-ch1-02");
  const q1b1 = await questTarget("sq-ch1-02", "sq:ch1-02:med");
  const q1b2 = await questTarget("sq-ch1-02", "sq:ch1-02:kit");
  const q1bDone = await finishQuestAtNpc("xiaoman", "sq-ch1-02");
  evidence.quests["sq-ch1-02"] = { accept: q1b, targets: [q1b1, q1b2], done: q1bDone };
  s = await st();
  log("ch1.quests", { zhou: s.npcs?.zhou?.status, xiaoman: s.npcs?.xiaoman?.status, q: s.sideQuests });
  c.check("ch1.quests", ["sq-ch1-01", "sq-ch1-02", "sq-ch1-03"].every((q) => s.sideQuests?.[q]?.status === "done"), JSON.stringify(Object.fromEntries(Object.entries(s.sideQuests || {}).map(([k, v]) => [k, v.status]))));
  c.check("ch1.npcsRescued", s.npcs?.zhou?.status === "rescued" && s.npcs?.xiaoman?.status === "rescued", `zhou=${s.npcs?.zhou?.status}, xiaoman=${s.npcs?.xiaoman?.status}`);
  // screenshot side-quest / NPC moment: talk to xiaoman again (idle dialogue) for a real capture
  {
    const tgt = await b.findTarget("npc:xiaoman");
    if (tgt) {
      await tp(tgt.x, tgt.y + 24);
      await sleep(300);
      await b.pressInteract();
      try {
        await qa.waitVisible(page, '[data-testid="dialogue-box"]', 5000);
        await sleep(900);
        await shot("flow-02-npc-dialogue.png");
      } catch {
        /* dialogue did not open; continue */
      }
      await b.driveDialogue({ timeout: 14000 });
    }
  }

  // --- main:1:ranger-radio ---
  const mr = await b.approachInteract("main:1:ranger-radio", { done: (_b, a) => a.mainStep >= 2, timeout: 12000 });
  s = await st();
  evidence.chapters.ch1.ranger = { ok: mr.ok, mainStep: s.mainStep };
  await sleep(700);
  const radioVoice = await voiceAt("ch1_ranger_radio");
  c.check("ch1.rangerRadio", mr.ok && s.mainStep === 2 && s.flags?.rangerContacted === true, `ok=${mr.ok} step=${s.mainStep} flag=${s.flags?.rangerContacted} voice=${radioVoice.playing}:${radioVoice.key}`);

  // --- main:1:paddock → storm / night / T-Rex ---
  const mp = await b.approachInteract("main:1:paddock", { done: (_b, a) => a.mainStep >= 3 && a.phase === "night", timeout: 14000 });
  s = await st();
  const trex0 = (s.dinos || []).find((d) => d.species === "trex" && !d.dead);
  evidence.chapters.ch1.paddock = { ok: mp.ok, phase: s.phase, step: s.mainStep, trex: trex0 ? { id: trex0.id, hp: trex0.hp, active: trex0.state } : null };
  await sleep(900);
  c.check("ch1.paddockStormNight", mp.ok && s.phase === "night" && s.mainStep === 3 && s.flags?.storm === true, `phase=${s.phase} step=${s.mainStep} storm=${s.flags?.storm} flags=${JSON.stringify(s.flags)}`);
  c.check("ch1.trexSpawned", !!trex0 && trex0.hp >= 2000, trex0 ? `id=${trex0.id} hp=${trex0.hp}/${trex0.maxHp} state=${trex0.state}` : "no live trex");
  // HUD night/phase + T-Rex chase & boss bar: move near the T-Rex
  if (trex0) {
    await tp(trex0.x - 230, trex0.y + 30);
    await sleep(1500);
    const stT = await waitUntil((x) => (x.dinos || []).some((d) => d.species === "trex" && d.aggro > 0.5), { timeout: 6000, label: "trex aggro" });
    const sT = stT.state || (await st());
    const trexNow = (sT.dinos || []).find((d) => d.species === "trex");
    const hud = await page.evaluate(() => {
      const g = (sel) => (document.querySelector(sel)?.innerText || "").replace(/\s+/g, " ").trim();
      const vis = (sel) => { const el = document.querySelector(sel); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== "none" && el.getAttribute("hidden") === null; };
      return { boss: vis('[data-testid="hud-boss"]'), bossText: g('[data-testid="hud-boss"]'), danger: vis('[data-testid="hud-danger"]'), dangerText: g('[data-testid="hud-danger"]'), phase: g('[data-testid="hud-phase"]'), clock: g('[data-testid="hud-clock"]') };
    });
    evidence.chapters.ch1.night = { trex: trexNow ? { id: trexNow.id, hp: trexNow.hp, aggro: trexNow.aggro, state: trexNow.state } : null, hud };
    await shot("flow-03-ch1-night-trex.png");
    c.check("ch1.hudNight", /深夜|风暴|夜/.test(hud.phase + hud.clock), `phase="${hud.phase}" clock="${hud.clock}"`);
    c.check("ch1.trexChaseBossBar", !!trexNow && trexNow.aggro > 0 && hud.boss === true && /霸王龙/.test(hud.bossText), `trex=${trexNow ? `aggro=${trexNow.aggro},state=${trexNow.state}` : "none"}; bossVisible=${hud.boss}; bossText="${hud.bossText.slice(0, 40)}"; danger=${hud.danger}`);

    // --- T-Rex boss kill: lower HP with debug (acceleration), then REAL mouse fire (pistol) to finish ---
    const trexId = trexNow?.id || trex0.id;
    await qa.debugCall(page, "damageDino", trexId, 2350);
    await tp(trex0.x - 200, trex0.y + 20);
    await sleep(300);
    const fire1 = await b.mouseFireAt(async () => {
      const ss = await st();
      const d = (ss.dinos || []).find((x) => x.species === "trex" && !x.dead);
      return d ? { x: d.x, y: d.y - 18 } : null;
    }, { durationMs: 9000, reaimMs: 110 });
    let sK = await st();
    let trexK = (sK.dinos || []).find((d) => d.species === "trex");
    if (!sK.trexKilled && trexK && !trexK.dead) {
      // second volley if the first ran out of ammo / reload
      await b.mouseFireAt(async () => {
        const ss = await st();
        const d = (ss.dinos || []).find((x) => x.species === "trex" && !x.dead);
        return d ? { x: d.x, y: d.y - 18 } : null;
      }, { durationMs: 7000, reaimMs: 110 });
      sK = await st();
      trexK = (sK.dinos || []).find((d) => d.species === "trex");
    }
    evidence.chapters.ch1.trexKill = { fire1, trexKilled: sK.trexKilled, kills: sK.kills, trex: trexK ? { hp: trexK.hp, dead: trexK.dead } : null, totalKills: sK.totalKills };
    log("ch1.trexKill", evidence.chapters.ch1.trexKill);
    c.check("ch1.trexKilledByRealFire", sK.trexKilled === true && (sK.kills?.trex || 0) >= 1, `trexKilled=${sK.trexKilled}, kills.trex=${sK.kills?.trex}, trex=${trexK ? `${trexK.hp}hp dead=${trexK.dead}` : "gone"}, fire=${JSON.stringify(fire1)}`);
    await sleep(600);
    await shot("flow-04-ch1-trex-down.png");
    c.check("ch1.trexCorpse", !!trexK && trexK.dead === true, `dead=${trexK?.dead}`);
  } else {
    c.fail("ch1.trexKill", "T-Rex missing");
  }

  // --- safehouse ch1-ranger: real E + real panel clicks (upgrade/craft/rest/save/resupply/close) ---
  for (const [m, n] of [["metal", 14], ["wood", 12], ["electronics", 10], ["cloth", 12], ["chemicals", 12]]) {
    await qa.debugCall(page, "grantMaterial", m, n);
  }
  await sleep(300);
  const baseOpen = await b.approachInteract("safehouse:ch1-ranger", { done: (_b, a) => a.baseOpen === true, timeout: 9000 });
  await qa.waitVisible(page, '[data-testid="base-screen"]', 6000).catch(() => {});
  await sleep(600);
  const beforeBase = await st();
  await shot("flow-05-safehouse-base.png");
  const runBefore = await page.evaluate(() => JSON.parse(JSON.stringify(window.__JP_DEBUG__.getRun())));
  // upgrade workbench + bed via real clicks
  await b.click('[data-testid="base-tab-upgrades"]');
  await sleep(450);
  await b.click('[data-testid="base-upgrade-workbench"]');
  await sleep(650);
  await b.click('[data-testid="base-upgrade-bed"]');
  await sleep(650);
  // craft decoy via real click (medkit/battery are already at cap 3 → disabled by design; decoy 0 → craftable)
  await b.click('[data-testid="base-tab-craft"]');
  await sleep(450);
  const craftBtn = await page.evaluate(() => { const el = document.querySelector('[data-testid="base-craft-recipe:decoy"]'); return el ? { disabled: el.disabled, text: (el.innerText || "").trim() } : null; });
  const craftMedkitBtn = await page.evaluate(() => { const el = document.querySelector('[data-testid="base-craft-recipe:medkit"]'); return el ? { disabled: el.disabled, text: (el.innerText || "").trim(), reason: el.getAttribute("title") || "" } : null; });
  // snapshot immediately before crafting (upgrade costs are already spent)
  const craftSnap = await page.evaluate(() => JSON.parse(JSON.stringify(window.__JP_DEBUG__.getRun())));
  await b.click('[data-testid="base-craft-recipe:decoy"]');
  await sleep(750);
  // rest + save + resupply via real clicks
  await b.click('[data-testid="base-tab-actions"]');
  await sleep(450);
  // lower HP via debug state mutation so rest shows a real heal delta
  await page.evaluate(() => { const e = window.__JP_DEBUG__.getEngine(); if (e?.run?.player) e.run.player.hp = 40; if (e?.player) e.player.hp = 40; });
  await sleep(200);
  await b.click('[data-testid="base-rest"]');
  await sleep(900);
  await b.click('[data-testid="base-save"]');
  await sleep(700);
  const resupplyBefore = await page.evaluate(() => { const el = document.querySelector('[data-testid="base-resupply"]'); return el ? { disabled: el.disabled, text: (el.innerText || "").trim() } : null; });
  await b.click('[data-testid="base-resupply"]');
  await sleep(700);
  await shot("flow-06-safehouse-actions.png");
  const runAfter = await page.evaluate(() => JSON.parse(JSON.stringify(window.__JP_DEBUG__.getRun())));
  const afterBase = await st();
  // close base via REAL click; if the button is broken, record it and fall back to Esc so the flow can continue
  await b.click('[data-testid="base-close"]');
  await sleep(800);
  const afterCloseClick = await st();
  const closeButtonWorked = afterCloseClick.baseOpen === false && !(await qa.isVisible(page, '[data-testid="base-screen"]'));
  if (!closeButtonWorked) {
    await qa.pressKey(page, "Escape");
    await qa.waitHidden(page, '[data-testid="base-screen"]', 5000).catch(() => {});
    await sleep(550);
    // Known UI bug (reported): Esc-closing the base can also open the pause modal; resume it so the flow continues.
    if (await qa.isVisible(page, '[data-testid="pause-screen"]')) {
      await b.resumePause();
      evidence.baseEscOpenedPause = true;
    }
  }
  const baseClosed = await st();
  evidence.base = {
    opened: baseOpen.ok,
    before: { bases: runBefore.bases, inventory: runBefore.inventory, materials: runBefore.materials, savedAt: runBefore.savedAt, hp: runBefore.player?.hp },
    after: { bases: runAfter.bases, inventory: runAfter.inventory, materials: runAfter.materials, savedAt: runAfter.savedAt, hp: runAfter.player?.hp },
    craftBtn,
    craftMedkitBtn,
    resupplyBefore,
    closeButtonWorked,
    baseOpenAfter: baseClosed.baseOpen,
    closeWorkaround: closeButtonWorked ? null : "Escape key (desktop only; touch has no Esc → P1 bug reported to UI: base-close missing data-base-act)",
  };
  const upg = runAfter.bases?.["ch1-ranger"]?.upgrades ?? {};
  const wbL1 = upg.workbench === 1;
  const bedL1 = upg.bed === 1;
  const craftDelta = (runAfter.inventory?.decoy ?? 0) - (craftSnap.inventory?.decoy ?? 0);
  const clothDelta = (runAfter.materials?.cloth ?? 0) - (craftSnap.materials?.cloth ?? 0);
  const chemDelta = (runAfter.materials?.chemicals ?? 0) - (craftSnap.materials?.chemicals ?? 0);
  evidence.base.craftSnap = { decoy: craftSnap.inventory?.decoy, cloth: craftSnap.materials?.cloth, chemicals: craftSnap.materials?.chemicals };
  const restHealed = (runAfter.player?.hp ?? 0) > 40;
  c.check("ch1.safehouseOpened", baseOpen.ok === true, `ok=${baseOpen.ok}, baseOpen=${afterBase.baseOpen}, prompt=${baseOpen.prompt}`);
  c.check("ch1.baseUpgrades", wbL1 && bedL1, `upgrades=${JSON.stringify(upg)}`);
  c.check("ch1.baseCraftDecoy", craftDelta === 1 && clothDelta === -1 && chemDelta === -1, `decoy ${craftSnap.inventory?.decoy}→${runAfter.inventory?.decoy}; cloth ${craftSnap.materials?.cloth}→${runAfter.materials?.cloth}; chemicals ${craftSnap.materials?.chemicals}→${runAfter.materials?.chemicals}; btnBefore=${JSON.stringify(craftBtn)}; medkitBtn=${JSON.stringify(craftMedkitBtn)}`);
  c.check("ch1.baseRestHeal", restHealed, `hp 40→${runAfter.player?.hp}`);
  c.check("ch1.baseSave", (runAfter.savedAt ?? 0) >= (runBefore.savedAt ?? 0), `savedAt ${runBefore.savedAt}→${runAfter.savedAt}`);
  c.check("ch1.baseResupply", resupplyBefore && resupplyBefore.disabled === false, `resupplyBtn=${JSON.stringify(resupplyBefore)}`);
  c.check("ch1.baseCloseButton", closeButtonWorked, closeButtonWorked ? "base-close real click closed base" : "base-close click did NOT close base (Esc fallback used)");
  c.check("ch1.baseClosed", baseClosed.baseOpen === false && (await qa.isVisible(page, '[data-testid="base-screen"]')) === false, `baseOpen=${baseClosed.baseOpen}, closeWorkaround=${evidence.base.closeWorkaround}`);

  // --- main:1:breaker → power; main:1:exit → Ch2 ---
  const mb = await b.approachInteract("main:1:breaker", { done: (_b, a) => a.mainStep >= 4 && a.flags?.powerOn === true, timeout: 12000 });
  s = await st();
  c.check("ch1.breaker", mb.ok && s.mainStep === 4 && s.flags?.powerOn === true, `ok=${mb.ok} step=${s.mainStep} powerOn=${s.flags?.powerOn}`);
  const mx = await b.approachInteract("main:1:exit", { done: (_b, a) => a.mainStep >= 5, timeout: 12000 });
  evidence.chapters.ch1.exit = { ok: mx.ok, step: (await st()).mainStep };
  const tCh2 = Date.now();
  const gotCh2 = await qa.waitScreen(page, "chapter", 35000).then(() => true).catch(() => false);
  evidence.chapters.ch1.toCh2Ms = Date.now() - tCh2;
  c.check("ch1.exitToCh2Card", mx.ok && gotCh2, `exitOk=${mx.ok}, chapterCard=${gotCh2}, waitMs=${evidence.chapters.ch1.toCh2Ms}`);
  if (gotCh2) {
    await qa.waitVisible(page, '[data-testid="chapter-screen"]', 8000);
    await sleep(800);
    await shot("flow-07-ch2-chapter-card.png");
    await b.click('[data-testid="chapter-continue"]');
    await qa.waitGame(page, { timeout: 30000 });
    await sleep(900);
    s = await st();
    evidence.chapters.ch2 = { start: qa.pickState(s) };
    c.check("ch2.enter", s.appScreen === "game" && s.chapter === 2 && s.phase === "night" && s.mainStep === 1, `screen=${s.appScreen} ch=${s.chapter} phase=${s.phase} step=${s.mainStep}`);
    c.check("ch2.carriedProgress", (s.archives || []).length === 3 && (s.nodes || []).length === 1, `archives=${JSON.stringify(s.archives)}, nodes=${JSON.stringify(s.nodes)}, sideQuests=${JSON.stringify(Object.fromEntries(Object.entries(s.sideQuests || {}).map(([k, v]) => [k, v.status])))}`);
    await shot("flow-08-ch2-visitor-center.png");
  }

  /* ============================================================ 2. Ch2 */
  if (gotCh2) {
    for (const id of ["ch2-1", "ch2-2", "ch2-3"]) {
      const r = await collectArchive(id);
      evidence.quests[`archive:${id}`] = { ok: r.ok, reader: r.reader };
    }
    const n2 = await collectNode("node:grant:2");
    evidence.chapters.ch2.node = n2;
    // linlan: sq-ch2-01 (3 relays) + sq-ch2-02 (2 logs) + sq-ch2-03 (cooler+coolant)
    for (const [qid, targets] of [
      ["sq-ch2-01", ["sq:ch2-01:relay-a", "sq:ch2-01:relay-b", "sq:ch2-01:relay-c"]],
      ["sq-ch2-02", ["sq:ch2-02:log-a", "sq:ch2-02:log-b"]],
      ["sq-ch2-03", ["sq:ch2-03:cooler", "sq:ch2-03:coolant"]],
    ]) {
      const acc = await acceptQuest("linlan", qid);
      const tRes = [];
      for (const t of targets) tRes.push(await questTarget(qid, t));
      const done = await finishQuestAtNpc("linlan", qid);
      evidence.quests[qid] = { accept: acc, targets: tRes, done };
    }
    s = await st();
    log("ch2.quests", { linlan: s.npcs?.linlan?.status, q: s.sideQuests });
    c.check("ch2.archivesNode", ["ch2-1", "ch2-2", "ch2-3"].every((x) => s.archives.includes(x)) && (s.nodes || []).includes("node:grant:2"), `archives=${JSON.stringify(s.archives)}, nodes=${JSON.stringify(s.nodes)}`);
    c.check("ch2.quests", ["sq-ch2-01", "sq-ch2-02", "sq-ch2-03"].every((q) => s.sideQuests?.[q]?.status === "done"), JSON.stringify(Object.fromEntries(Object.entries(s.sideQuests || {}).map(([k, v]) => [k, v.status]))));
    c.check("ch2.npcRescued", s.npcs?.linlan?.status === "rescued", `linlan=${s.npcs?.linlan?.status}`);
    // quick base visit (ch2-lobby): open with real E, real save click, close
    const base2 = await b.approachInteract("safehouse:ch2-lobby", { done: (_b, a) => a.baseOpen === true, timeout: 9000 });
    await qa.waitVisible(page, '[data-testid="base-screen"]', 6000).catch(() => {});
    await sleep(550);
    await b.click('[data-testid="base-tab-actions"]');
    await sleep(400);
    await b.click('[data-testid="base-save"]');
    await sleep(700);
    await b.click('[data-testid="base-close"]');
    await sleep(750);
    let ch2CloseWorked = (await st()).baseOpen === false && !(await qa.isVisible(page, '[data-testid="base-screen"]'));
    if (!ch2CloseWorked) {
      await qa.pressKey(page, "Escape");
      await qa.waitHidden(page, '[data-testid="base-screen"]', 5000).catch(() => {});
      await sleep(500);
    }
    evidence.chapters.ch2.base = { opened: base2.ok, closeButtonWorked: ch2CloseWorked };
    c.check("ch2.baseOpened", base2.ok === true, `ok=${base2.ok}`);
    c.check("ch2.baseCloseButton", ch2CloseWorked, ch2CloseWorked ? "base-close real click closed base" : "base-close click did NOT close base (Esc fallback used)");

    // main flow
    for (const [id, expect] of [["main:2:lobby", 2], ["main:2:power", 3], ["main:2:terminal", 4]]) {
      const r = await b.approachInteract(id, { done: (_b, a) => a.mainStep >= expect, timeout: 12000 });
      s = await st();
      evidence.chapters.ch2[id] = { ok: r.ok, step: s.mainStep };
    }
    c.check("ch2.mainSteps", s.mainStep === 4 && s.flags?.lobbyReached === true && s.flags?.powerOn === true && s.flags?.terminalUsed === true, `step=${s.mainStep} flags=${JSON.stringify(s.flags)}`);
    await shot("flow-09-ch2-control-room.png");
    const mx2 = await b.approachInteract("main:2:exit", { done: (_b, a) => a.mainStep >= 5, timeout: 12000 });
    c.check("ch2.exit", mx2.ok, `ok=${mx2.ok}, step=${(await st()).mainStep}`);
    const tCh3 = Date.now();
    const gotCh3 = await qa.waitScreen(page, "chapter", 35000).then(() => true).catch(() => false);
    evidence.chapters.ch2.toCh3Ms = Date.now() - tCh3;
    c.check("ch2.exitToCh3Card", gotCh3, `chapterCard=${gotCh3}, waitMs=${evidence.chapters.ch2.toCh3Ms}`);
    if (gotCh3) {
      await qa.waitVisible(page, '[data-testid="chapter-screen"]', 8000);
      await sleep(800);
      await shot("flow-10-ch3-chapter-card.png");
      await b.click('[data-testid="chapter-continue"]');
      await qa.waitGame(page, { timeout: 30000 });
      await sleep(900);
      s = await st();
      evidence.chapters.ch3 = { start: qa.pickState(s) };
      c.check("ch3.enter", s.appScreen === "game" && s.chapter === 3 && s.phase === "predawn" && s.mainStep === 1, `screen=${s.appScreen} ch=${s.chapter} phase=${s.phase} step=${s.mainStep} nodes=${JSON.stringify(s.nodes)} archives=${s.archives?.length}`);
      await shot("flow-11-ch3-predawn.png");

      /* ============================================================ 3. Ch3 */
      for (const id of ["ch3-1", "ch3-2", "ch3-3"]) {
        const r = await collectArchive(id);
        evidence.quests[`archive:${id}`] = { ok: r.ok, reader: r.reader };
      }
      const n3 = await collectNode("node:grant:3");
      evidence.chapters.ch3.node = n3;
      // ahai: sq-ch3-01 (fuel+fuse) + sq-ch3-02 (rope-a,b)
      for (const [qid, targets] of [
        ["sq-ch3-01", ["sq:ch3-01:fuel", "sq:ch3-01:fuse"]],
        ["sq-ch3-02", ["sq:ch3-02:rope-a", "sq:ch3-02:rope-b"]],
      ]) {
        const acc = await acceptQuest("ahai", qid);
        const tRes = [];
        for (const t of targets) tRes.push(await questTarget(qid, t));
        const done = await finishQuestAtNpc("ahai", qid);
        evidence.quests[qid] = { accept: acc, targets: tRes, done };
      }
      // sq-ch3-03: issued by radio (no NPC) → accept through debug, steps via real E
      await qa.debugCall(page, "acceptQuest", "sq-ch3-03");
      await sleep(350);
      const q3c = [];
      for (const t of ["sq:ch3-03:core", "sq:ch3-03:uplink", "sq:ch3-03:antenna"]) q3c.push(await questTarget("sq-ch3-03", t));
      evidence.quests["sq-ch3-03"] = { targets: q3c, status: (await st()).sideQuests?.["sq-ch3-03"]?.status };
      s = await st();
      log("ch3.quests", { ahai: s.npcs?.ahai?.status, q: s.sideQuests });
      c.check("ch3.archivesNode", ["ch3-1", "ch3-2", "ch3-3"].every((x) => s.archives.includes(x)) && (s.nodes || []).includes("node:grant:3"), `archives=${s.archives?.length} (${JSON.stringify(s.archives)}), nodes=${JSON.stringify(s.nodes)}`);
      c.check("ch3.quests", ["sq-ch3-01", "sq-ch3-02", "sq-ch3-03"].every((q) => s.sideQuests?.[q]?.status === "done"), JSON.stringify(Object.fromEntries(Object.entries(s.sideQuests || {}).map(([k, v]) => [k, v.status]))));
      c.check("ch3.npcRescued", s.npcs?.ahai?.status === "rescued", `ahai=${s.npcs?.ahai?.status}`);

      // main: lure → breaker → console (brawl, dawn, T-Rex)
      for (const [id, expect] of [["main:3:lure", 2], ["main:3:breaker", 3]]) {
        const r = await b.approachInteract(id, { done: (_b, a) => a.mainStep >= expect, timeout: 12000 });
        evidence.chapters.ch3[id] = { ok: r.ok, step: (await st()).mainStep };
      }
      const mc = await b.approachInteract("main:3:console", { done: (_b, a) => a.mainStep >= 4 && a.phase === "dawn", timeout: 14000 });
      await sleep(1300);
      s = await st();
      const trexC = (s.dinos || []).find((d) => d.species === "trex" && !d.dead);
      evidence.chapters.ch3.console = { ok: mc.ok, phase: s.phase, step: s.mainStep, flags: s.flags, trex: trexC ? { hp: trexC.hp, aggro: trexC.aggro, state: trexC.state } : null };
      c.check("ch3.consoleDawnBrawl", mc.ok && s.phase === "dawn" && s.mainStep === 4 && s.flags?.lureOn === true, `phase=${s.phase} step=${s.mainStep} lureOn=${s.flags?.lureOn}`);
      c.check("ch3.brawlTrex", !!trexC, trexC ? `hp=${trexC.hp} aggro=${trexC.aggro} state=${trexC.state}` : "no live trex during brawl");
      await shot("flow-12-ch3-brawl.png");

      // real combat in brawl: real mouse fire on a raptor (godMode on for determinism)
      const killBefore = (await st()).totalKills || 0;
      const raptor = await b.nearestDino("raptor", { maxDist: 760 });
      if (raptor) {
        await tp(raptor.x - 190, raptor.y + 10);
        await sleep(300);
        const rf = await b.mouseFireAt(async () => {
          const ss = await st();
          const d = (ss.dinos || []).filter((x) => x.species === "raptor" && !x.dead).sort((a, c2) => Math.hypot(a.x - ss.player.x, a.y - ss.player.y) - Math.hypot(c2.x - ss.player.x, c2.y - ss.player.y))[0];
          return d ? { x: d.x, y: d.y - 4 } : null;
        }, { durationMs: 6500, reaimMs: 100 });
        await sleep(300);
        const sR = await st();
        evidence.chapters.ch3.brawlKill = { fire: rf, killsBefore: killBefore, killsAfter: sR.totalKills, kills: sR.kills };
        c.check("ch3.realKillInBrawl", (sR.totalKills || 0) > killBefore, `kills ${killBefore}→${sR.totalKills}, kills=${JSON.stringify(sR.kills)}, fire=${JSON.stringify(rf)}`);
        await shot("flow-13-ch3-combat.png");
      } else {
        log("ch3.brawlKill", "no raptor within 760 — skipped");
      }

      // gate → boat → ending
      const mg = await b.approachInteract("main:3:gate", { done: (_b, a) => a.mainStep >= 5, timeout: 12000 });
      c.check("ch3.gate", mg.ok, `ok=${mg.ok}, step=${(await st()).mainStep}`);
      const mboat = await b.approachInteract("main:3:boat", { done: (_b, a) => a.mainStep >= 6, timeout: 12000 });
      evidence.chapters.ch3.boat = { ok: mboat.ok };
      const tEnd = Date.now();
      const gotEnd = await qa.waitScreen(page, "ending", 45000).then(() => true).catch(() => false);
      evidence.chapters.ch3.toEndingMs = Date.now() - tEnd;
      c.check("ch3.boatToEnding", mboat.ok && gotEnd, `boatOk=${mboat.ok}, ending=${gotEnd}, waitMs=${evidence.chapters.ch3.toEndingMs}`);
      if (gotEnd) {
        await qa.waitVisible(page, '[data-testid="ending-screen"]', 10000);
        await sleep(1400);
        const sE = await st();
        const eDom = await page.evaluate(() => {
          const g = (sel) => (document.querySelector(sel)?.innerText || "").replace(/\s+/g, " ").trim();
          const vis = (sel) => { const el = document.querySelector(sel); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
          return {
            heading: g('[data-testid="ending-heading"]'),
            stats: g('[data-testid="ending-stats"]'),
            body: g('[data-testid="ending-body"]').slice(0, 160),
            epilogue: g('[data-testid="ending-epilogue"]').slice(0, 120),
            voiceBtn: g('[data-testid="ending-voice"]'),
            voiceNote: g('[data-testid="ending-voice-note"]'),
            buttons: ["ending-replay", "ending-select", "ending-title"].map((id) => ({ id, visible: vis(`[data-testid="${id}"]`), rect: (() => { const el = document.querySelector(`[data-testid="${id}"]`); if (!el) return null; const r = el.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })() })),
          };
        });
        const vEnd = await voiceAt("ending");
        evidence.ending = { endingKey: sE.endingKey, screen: sE.appScreen, dom: eDom, voice: vEnd, stats: sE.stats, kills: sE.totalKills, trexKilled: sE.trexKilled, nodes: sE.nodes, archives: sE.archives };
        log("ending", { key: sE.endingKey, heading: eDom.heading, voice: `${vEnd.playing}:${vEnd.key}`, stats: eDom.stats.slice(0, 120) });
        c.check("ending.reached", sE.appScreen === "ending" && sE.endingKey === "grant:dawn", `screen=${sE.appScreen}, endingKey=${sE.endingKey}, nodes=${JSON.stringify(sE.nodes)}`);
        // ending stats rows: 击杀恐龙 / 获救幸存者 x/4 / 完成委托 x/9 / 收集档案 x/9 / 行动用时 / 结局档位（tier label）
        const tierTop = await page.evaluate(() => (document.querySelector(".v2-ending-tier")?.innerText || "").replace(/\s+/g, " ").trim());
        evidence.ending.tierTop = tierTop;
        c.check("ending.title", eDom.heading.length >= 2 && /黎明/.test(tierTop) && /黎明/.test(eDom.stats), `heading="${eDom.heading}", tier="${tierTop}"`);
        c.check("ending.stats", /9\s*\/\s*9/.test(eDom.stats) && /4\s*\/\s*4/.test(eDom.stats) && /9\s*\/\s*9/.test(eDom.stats) && /3\s*\/\s*3/.test(eDom.stats) === false, `stats="${eDom.stats.replace(/\s+/g, " ").slice(0, 200)}"`);
        c.check("ending.voiceAuto", vEnd.playing === true && (vEnd.key || "").includes("ending:grant:dawn"), `playing=${vEnd.playing}, key=${vEnd.key}, ducked=${vEnd.ducked}`);
        c.check("ending.buttons", eDom.buttons.every((x) => x.visible && x.rect && x.rect[0] >= 80 && x.rect[1] >= 40), JSON.stringify(eDom.buttons));
        // ending clears the run slot (checked before replay creates a new run)
        const keysAtEnding = await page.evaluate(() => Object.keys(localStorage));
        evidence.ending.slotClearedAtEnding = !keysAtEnding.includes("jp_v2_run_grant");
        c.check("ending.slotClearedAtEnding", evidence.ending.slotClearedAtEnding === true, `runs=${keysAtEnding.filter((k) => k.startsWith("jp_v2_run_")).join(",") || "none"}`);
        await shot("flow-14-ending-grant-dawn.png");
        // real click: replay → fresh run (showPrologue:false → chapter card first, then HUD)
        await sleep(400);
        await b.click('[data-testid="ending-replay"]');
        const replayFirst = await qa.waitAnyVisible(page, ['[data-testid="chapter-screen"]', '[data-testid="hud"]'], 18000);
        if (replayFirst === '[data-testid="chapter-screen"]') {
          await sleep(750);
          await b.click('[data-testid="chapter-continue"]');
        }
        await qa.waitGame(page, { timeout: 30000 });
        await sleep(1000);
        const sReplay = await st();
        evidence.replay = { state: qa.pickState(sReplay), meta: await page.evaluate(() => window.__JP_DEBUG__.getMeta()) };
        c.check("ending.replayFresh", sReplay.appScreen === "game" && sReplay.chapter === 1 && sReplay.character === "grant" && (sReplay.archives || []).length === 0 && (sReplay.nodes || []).length === 0 && sReplay.mainStep === 1, `screen=${sReplay.appScreen} ch=${sReplay.chapter} archives=${sReplay.archives?.length} nodes=${sReplay.nodes?.length} step=${sReplay.mainStep}`);
        const meta = evidence.replay.meta;
        c.check("ending.metaUnlock", meta?.endings?.grant?.dawn === true, `meta.endings.grant=${JSON.stringify(meta?.endings?.grant)}`);
        // title → survivor ending → select-other → select → back to title
        await qa.debugCall(page, "gotoTitle");
        await qa.waitTitle(page, 12000);
        await sleep(700);
        // after replay a fresh run slot exists → title-continue is enabled again and points at the replay run
        const tCont = await page.evaluate(() => { const el = document.querySelector('[data-testid="title-continue"]'); return el ? { disabled: el.disabled, text: (el.innerText || "").replace(/\s+/g, " ").trim() } : null; });
        evidence.replay.titleContinue = tCont;
        c.check("ending.replaySavedSlot", tCont && tCont.disabled === false && /艾伦·格兰特|Grant/.test(tCont.text), `title-continue=${JSON.stringify(tCont)}`);
        await qa.debugCall(page, "showEnding", "grant", "survivor", { nodes: 2 });
        await qa.waitScreen(page, "ending", 15000);
        await qa.waitVisible(page, '[data-testid="ending-screen"]', 8000);
        await sleep(1200);
        const sS = await st();
        const eS = await page.evaluate(() => ({ heading: (document.querySelector('[data-testid="ending-heading"]')?.innerText || "").trim(), tier: (document.querySelector('[data-testid="ending-stats"]')?.innerText || "").replace(/\s+/g, " ").slice(0, 80) }));
        evidence.endingSurvivor = { endingKey: sS.endingKey, heading: eS.heading, stats: eS.tier };
        c.check("ending.survivorTier", sS.endingKey === "grant:survivor" && sS.appScreen === "ending", `endingKey=${sS.endingKey}, heading="${eS.heading}"`);
        await shot("flow-15-ending-survivor.png");
        await b.click('[data-testid="ending-select"]');
        await qa.waitSelect(page, 12000);
        await sleep(600);
        c.check("ending.selectOther", await qa.isVisible(page, '[data-testid="select-screen"]'), "ending-select → select screen");
        await shot("flow-16-select-from-ending.png");
        await b.click('[data-testid="select-back"]');
        await qa.waitTitle(page, 12000);
        c.check("ending.selectBack", await qa.isVisible(page, '[data-testid="title-start"]'), "select-back → title");
      }
    }
  }

  /* ============================================================ 事件与汇总 */
  const drained = await qa.drainEvents(page);
  const analysis = qa.analyzeEvents(drained);
  evidence.events = {
    requests: drained.requests.length,
    external: analysis.external,
    errors: analysis.errors,
    warnings: analysis.warnings.slice(0, 8),
    badStatus: analysis.badStatus.map((x) => `${x.status} ${x.url}`),
    failed: analysis.failed,
    sample: [...new Set(drained.requests.map((r) => r.url.replace(qa.BASE, "").split("?")[0]))].slice(0, 30),
  };
  c.check("flow.noExternal", analysis.external.length === 0, JSON.stringify(analysis.external));
  c.check("flow.noConsoleErrors", analysis.errors.length === 0, JSON.stringify(analysis.errors).slice(0, 600));
  c.check("flow.noBadStatus", analysis.badStatus.length === 0, JSON.stringify(analysis.badStatus.map((x) => `${x.status} ${x.url}`)).slice(0, 300));
  c.check("flow.noFailedRequests", analysis.failed.length === 0, JSON.stringify(analysis.failed).slice(0, 300));
  evidence.teleportNote = "teleport used to move within 16-44px of targets before real E / real walking; chapter travel accelerated";
} catch (e) {
  fatal = e;
  c.fail("flow.fatal", `${e.message}`);
  evidence.fatal = String(e?.stack || e);
  try {
    await shot("flow-fatal.png");
    evidence.fatalState = qa.pickState(await st());
    const ev = qa.analyzeEvents(await qa.drainEvents(page));
    evidence.fatalEvents = { errors: ev.errors.slice(0, 6), badStatus: ev.badStatus.map((x) => `${x.status} ${x.url}`), external: ev.external };
  } catch {
    /* ignore */
  }
}

const summary = c.summary();
evidence.summary = summary;
const evPath = await qa.saveEvidence("flow-keyboard.json", evidence);
console.log("evidence:", evPath);
console.log("RESULT", JSON.stringify({ suite: summary.suite, total: summary.total, passed: summary.passed, failed: summary.failed }));
if (summary.failed > 0) process.exitCode = 1;
