/**
 * 关键系统回归（快速，5174 稳定服）：
 *  - 死亡 → 检查点重试（HP 回满、档案/节点不回退、deaths 递增、后续检查点）
 *  - 刷新 → 标题继续 → 恢复章节/检查点/档案/节点
 *  - 6 种恐龙遭遇（腕龙/似鸡龙/双脊龙/霸王龙/迅猛龙/三角龙）
 *  - 霸王龙不可击败（真实 J 攻击后 hp 不变）
 *  - 终局乱斗（trex + raptors 同场）
 * 运行：ego-browser nodejs < tests/e2e/critical.mjs
 */
const { pathToFileURL } = await import("node:url");
const qa = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/qa.mjs").href);
const game = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/game.mjs").href);

const task = await qa.openSpace();
const page = task.page("p1");
const c = qa.createChecker("critical");
const evidence = { at: new Date().toISOString(), screenshots: [] };
const st = () => game.getDebugState(page);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await qa.instrument(page);
await qa.applyViewport(page, "desktop");
await qa.resetStorage(page, { query: "?reset=1" });
await game.waitAppReady(page, 12000);
await game.waitTitle(page, 10000);

/* ---------- 1. 死亡 → 检查点 ---------- */
try {
  await game.debugStartRun(page, "grant", { chapter: 1, skipCards: true });
  await sleep(500);
  // 真实交互拾取档案 + 完成节点（走 saveProgress 的真实路径）
  const s0 = await st();
  const arch = s0.interactables.find((i) => i.kind === "archive");
  await qa.debugCall(page, "teleport", arch.x, arch.y);
  await sleep(350);
  await qa.pressKey(page, "e");
  await sleep(600);
  await qa.debugCall(page, "completeNode", 0);
  await sleep(700);
  const before = await st();
  evidence.deathBefore = { phase: before.phaseId, checkpoint: before.run.checkpointId, archives: before.run.archives, nodes: before.run.personalNodes, deaths: before.run.deaths, hp: before.hp };
  c.check("crit.death.setup", before.run.archives.length === 1 && before.run.personalNodes[0] === true && before.hp === 100, `archives=${JSON.stringify(before.run.archives)}, nodes=${JSON.stringify(before.run.personalNodes)}, hp=${before.hp}`);

  await qa.debugCall(page, "killPlayer");
  await sleep(400);
  const dead = await st();
  evidence.deathState = { mode: dead.mode, hp: dead.hp, deaths: dead.run.deaths };
  c.check("crit.death.entersDead", dead.mode === "dead" && dead.hp === 0 && dead.run.deaths === 1, `mode=${dead.mode}, hp=${dead.hp}, deaths=${dead.run.deaths}`);
  await qa.shot(page, "death-fade-desktop-1440x900.png", { dir: "artifacts/qa/critical" });
  let respawn = null;
  for (let i = 0; i < 32; i += 1) {
    await sleep(250);
    const s = await st();
    if (s.mode === "playing" && s.hp > 0) {
      respawn = s;
      break;
    }
  }
  evidence.respawn = respawn ? { phase: respawn.phaseId, checkpoint: respawn.run.checkpointId, hp: respawn.hp, archives: respawn.run.archives, nodes: respawn.run.personalNodes, deaths: respawn.run.deaths } : null;
  c.check("crit.death.respawns", !!respawn, respawn ? `mode=playing hp=${respawn.hp}` : "no respawn within 8s");
  if (respawn) {
    c.check("crit.death.hpRefilled", respawn.hp === 100, `hp=${respawn.hp}`);
    c.check("crit.death.archivesKept", JSON.stringify(respawn.run.archives) === JSON.stringify(before.run.archives), `archives=${JSON.stringify(respawn.run.archives)}`);
    c.check("crit.death.nodesKept", JSON.stringify(respawn.run.personalNodes) === JSON.stringify(before.run.personalNodes), `nodes=${JSON.stringify(respawn.run.personalNodes)}`);
    c.check("crit.death.deathsCount", respawn.run.deaths === 1, `deaths=${respawn.run.deaths}`);
    c.check("crit.death.sameCheckpoint", respawn.run.checkpointId === before.run.checkpointId && respawn.phaseId === before.phaseId, `phase=${respawn.phaseId}, cp=${respawn.run.checkpointId}`);
  }
  // 下一个检查点：推进到 paddock（T-Rex 追逐阶段），再死一次
  await sleep(600);
  await qa.debugCall(page, "advancePhase");
  let p2 = null;
  for (let i = 0; i < 30; i += 1) {
    await sleep(250);
    await game.dismissOverlays(page, { mode: "mouse", maxRounds: 3 });
    const s = await st();
    if (s && s.mode === "playing" && s.phaseId === "paddock") {
      p2 = s;
      break;
    }
  }
  c.check("crit.checkpoint.advances", !!p2 && p2.run.checkpointId === "paddock", p2 ? `phase=${p2.phaseId}, checkpoint=${p2.run.checkpointId}` : "paddock not reached");
  if (p2) {
    await qa.debugCall(page, "killPlayer");
    await sleep(400);
    let re2 = null;
    for (let i = 0; i < 32; i += 1) {
      await sleep(250);
      const s = await st();
      if (s.mode === "playing" && s.hp > 0) {
        re2 = s;
        break;
      }
    }
    c.check("crit.checkpoint.respawnAtNew", !!re2 && re2.phaseId === "paddock" && re2.hp === 100 && re2.run.deaths === 2, re2 ? `phase=${re2.phaseId}, hp=${re2.hp}, deaths=${re2.run.deaths}` : "no respawn");
    c.check("crit.checkpoint.archivesStillKept", !!re2 && JSON.stringify(re2.run.archives) === JSON.stringify(before.run.archives) && JSON.stringify(re2.run.personalNodes) === JSON.stringify(before.run.personalNodes), re2 ? `archives=${JSON.stringify(re2.run.archives)}, nodes=${JSON.stringify(re2.run.personalNodes)}` : "n/a");
  }
  await qa.shot(page, "respawn-paddock-desktop-1440x900.png", { dir: "artifacts/qa/critical" });
  await sleep(900);
} catch (e) {
  c.fail("crit.death.flow", `error: ${e.message}`);
}

/* ---------- 2. 刷新 → 标题继续 → 恢复 ---------- */
try {
  const beforeReload = await st();
  await sleep(700);
  await page.reload({ waitUntil: "load" });
  await game.waitAppReady(page, 12000);
  await game.waitTitle(page, 10000);
  await sleep(500);
  const cont = await game.isVisible(page, game.SEL.titleContinue);
  c.check("crit.reload.continueShown", cont, `title-continue visible=${cont}`);
  if (cont) {
    await game.mouseClickSelector(page, game.SEL.titleContinue);
    await game.waitSelect(page, 8000);
    await sleep(500);
    const contBtn = await game.isVisible(page, '[data-testid="char-continue-grant"]');
    c.check("crit.reload.continueAction", contBtn, `char-continue-grant visible=${contBtn} (default selected=lastCharacter grant)`);
    if (contBtn) {
      await game.mouseClickSelector(page, '[data-testid="char-continue-grant"]');
      const hud = await game.advanceToHud(page, { mode: "mouse", timeout: 40000 });
      await sleep(900);
      const after = await st();
      evidence.reloaded = { hp: after?.hp, phase: after?.phaseId, chapter: after?.chapter, archives: after?.run?.archives, nodes: after?.run?.personalNodes, deaths: after?.run?.deaths };
      c.check("crit.reload.resumes", hud && after?.run?.character === "grant" && after?.chapter === 1, `hud=${hud}, char=${after?.run?.character}, chapter=${after?.chapter}`);
      c.check("crit.reload.checkpointRestored", after?.phaseId === beforeReload.phaseId, `phase=${after?.phaseId} (was ${beforeReload.phaseId})`);
      c.check("crit.reload.archivesKept", JSON.stringify(after?.run?.archives) === JSON.stringify(beforeReload.run.archives), `archives=${JSON.stringify(after?.run?.archives)}`);
      c.check("crit.reload.nodesKept", JSON.stringify(after?.run?.personalNodes) === JSON.stringify(beforeReload.run.personalNodes), `nodes=${JSON.stringify(after?.run?.personalNodes)}`);
      c.check("crit.reload.deathsKept", (after?.run?.deaths ?? -1) === (beforeReload.run.deaths ?? -2), `deaths=${after?.run?.deaths} (was ${beforeReload.run.deaths})`);
      c.check("crit.reload.hpRestored", after?.hp === 100, `hp=${after?.hp}`);
    }
  }
} catch (e) {
  c.fail("crit.reload.flow", `error: ${e.message}`);
}

/* ---------- 3. 6 种恐龙 + 霸王龙不可击败 + 终局乱斗 ---------- */
try {
  const species = {};
  await qa.debugCall(page, "resetAll");
  await sleep(300);
  // Ch1 jungle: brachiosaurus + triceratops + dilophosaurus; enter stampede zone → gallimimus
  await game.debugStartRun(page, "grant", { chapter: 1, skipCards: true });
  await sleep(600);
  let s = await st();
  const add = (src) => {
    for (const e of src.enemies || []) species[e.kind] ||= [];
    for (const e of src.enemies || []) {
      if (!species[e.kind].includes(s.chapter + ":" + s.phaseId)) species[e.kind].push(s.chapter + ":" + s.phaseId);
    }
  };
  add(s);
  c.check("crit.dino.jungleAmbient", ["brachiosaurus", "triceratops", "dilophosaurus"].every((k) => species[k]), `seen=${Object.keys(species).join(",")}`);
  // step into the stampede trigger (x 860..1280, y 220..720) → gallimimus herd spawns
  await qa.debugCall(page, "teleport", 1020, 470);
  await sleep(900);
  s = await st();
  add(s);
  c.check("crit.dino.gallimimusStampede", !!species["gallimimus"], `gallimimus in ${JSON.stringify(species["gallimimus"])} (enemies now: ${[...new Set((s.enemies || []).map((e) => e.kind))].join(",")})`);
  // advance to paddock (T-Rex chase)
  await qa.debugCall(page, "advancePhase");
  let trexState = null;
  for (let i = 0; i < 30; i += 1) {
    await sleep(250);
    await game.dismissOverlays(page, { mode: "mouse", maxRounds: 3 });
    const s2 = await st();
    if (s2 && s2.mode === "playing" && s2.phaseId === "paddock") {
      trexState = s2;
      break;
    }
  }
  if (trexState) {
    s = trexState;
    add(s);
    const trex = (s.enemies || []).find((e) => e.kind === "trex" && e.alive);
    c.check("crit.dino.trexChase", !!trex, `trex at ${trex ? trex.x + "," + trex.y : "missing"}`);
    if (trex) {
      await qa.debugCall(page, "setGodMode", true);
      await qa.debugCall(page, "teleport", trex.x - 105, trex.y);
      await sleep(500);
      const hpBefore = (await st()).enemies.find((e) => e.kind === "trex")?.hp;
      for (let i = 0; i < 8; i += 1) {
        await qa.pressKey(page, "j");
        await sleep(170);
      }
      const after = await st();
      const trexAfter = (after.enemies || []).find((e) => e.kind === "trex");
      evidence.trex = { hpBefore, hpAfter: trexAfter?.hp, alive: trexAfter?.alive };
      c.check("crit.dino.trexInvulnerable", !!trexAfter && trexAfter.alive && trexAfter.hp === hpBefore, `trex hp ${hpBefore} → ${trexAfter?.hp}, alive=${trexAfter?.alive} (8 real J attacks)`);
      await qa.debugCall(page, "setGodMode", false);
      await qa.sleep(300);
      await qa.shot(page, "ch1-trex-chase-desktop-1440x900.png", { dir: "artifacts/qa/critical" });
    }
  } else {
    c.fail("crit.dino.trexChase", "paddock phase not reached");
  }
  // Ch2 kitchen: raptor
  await qa.debugCall(page, "resetAll");
  await sleep(250);
  await qa.debugCall(page, "startRun", "grant", { chapter: 2, phaseId: "kitchen", skipCards: true, skipIntro: true });
  await page.waitForFunction(() => { const x = window.__JP_DEBUG__?.getState?.(); return x && x.session?.mode === "playing" && !x.session.busy; }, undefined, { timeout: 12000, polling: 120 }).catch(() => {});
  await sleep(700);
  s = await st();
  add(s);
  c.check("crit.dino.raptorKitchen", (s.enemies || []).some((e) => e.kind === "raptor" && e.alive), `enemies=${[...new Set((s.enemies || []).map((e) => e.kind))].join(",")}`);
  // Ch3 brawl: trex + 3 raptors
  await qa.debugCall(page, "resetAll");
  await sleep(250);
  await qa.debugCall(page, "startRun", "grant", { chapter: 3, phaseId: "brawl", skipCards: true, skipIntro: true });
  await page.waitForFunction(() => { const x = window.__JP_DEBUG__?.getState?.(); return x && x.session?.mode === "playing" && !x.session.busy; }, undefined, { timeout: 12000, polling: 120 }).catch(() => {});
  await sleep(1000);
  await game.dismissOverlays(page, { mode: "mouse", maxRounds: 4 });
  await sleep(500);
  s = await st();
  add(s);
  const brawlKinds = [...new Set((s.enemies || []).map((e) => e.kind))];
  evidence.brawl = { phaseId: s.phaseId, enemies: (s.enemies || []).map((e) => `${e.kind}:${e.state}`), flags: s.flags };
  c.check("crit.dino.brawl", s.phaseId === "brawl" && brawlKinds.includes("trex") && brawlKinds.includes("raptor"), `phase=${s.phaseId}, enemies=${brawlKinds.join(",")}`);
  await sleep(600);
  await qa.shot(page, "ch3-brawl-desktop-1440x900.png", { dir: "artifacts/qa/critical" });
  evidence.species = species;
  const expected = ["trex", "raptor", "dilophosaurus", "gallimimus", "brachiosaurus", "triceratops"];
  c.check("crit.dino.sixSpecies", expected.every((k) => species[k] && species[k].length > 0), `seen=${expected.filter((k) => species[k]).join(",")}; missing=${expected.filter((k) => !species[k]).join(",") || "none"}`);
} catch (e) {
  c.fail("crit.dino.flow", `error: ${e.message}`);
}

/* ---------- events ---------- */
const drained = await qa.drainEvents(page);
const analysis = qa.analyzeEvents(drained);
evidence.events = { requests: drained.requests.length, external: analysis.external, errors: analysis.errors, badStatus: analysis.badStatus };
c.check("crit.noExternal", analysis.external.length === 0, JSON.stringify(analysis.external));
c.check("crit.noConsoleErrors", analysis.errors.length === 0, JSON.stringify(analysis.errors).slice(0, 500));
c.check("crit.noBadStatus", analysis.badStatus.length === 0, JSON.stringify(analysis.badStatus.map((b) => `${b.status} ${b.url}`)).slice(0, 200));

const summary = c.summary();
evidence.summary = summary;
const evPath = await qa.saveEvidence("critical.json", evidence);
console.log("evidence:", evPath);
console.log("RESULT", JSON.stringify({ suite: summary.suite, total: summary.total, passed: summary.passed, failed: summary.failed }));
if (summary.failed > 0) process.exitCode = 1;
