/**
 * 玩法系统验收（桌面键盘真实输入 + 调试钩子定位）：
 *  - 移动 WASD/方向键、闪避 Space、技能 K（4 角色冷却 + 萨特勒治疗/解毒）
 *  - 交互 E：档案、专属节点（真实走进范围 + E）、暂停档案阅读器
 *  - 9 份档案跨三章收集 + 章节过渡 + 结局档案统计 9/9
 *  - 死亡 → 检查点重试（HP 回满、档案/节点不回退、deaths 递增、后续检查点）
 *  - 6 种恐龙遭遇、霸王龙不可击败、迅猛龙/双脊龙可击退、终局乱斗
 *  - 毒伤（双脊龙/中毒）
 *  - 无控制台错误/无外部请求
 * 运行：ego-browser nodejs < tests/e2e/systems-game.mjs
 */
const { pathToFileURL } = await import("node:url");
const qa = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/qa.mjs").href);
const game = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/game.mjs").href);

const task = await qa.openSpace();
const page = task.page("p1");
const c = qa.createChecker("systems-game");
const evidence = { at: new Date().toISOString(), screenshots: [], sections: {} };
const content = await game.loadContentExpectations();
const shot = async (name) => {
  const p = await qa.shot(page, name, { dir: "artifacts/qa/systems" });
  evidence.screenshots.push(p);
  return p;
};
const st = () => game.getDebugState(page);
const hudText = (sel) =>
  page.evaluate((s) => (document.querySelector(s)?.innerText || "").trim(), sel);

async function teleport(x, y) {
  await qa.debugCall(page, "teleport", x, y);
  await qa.sleep(160);
}
async function pauseOpen(useKey = true) {
  if (useKey) await qa.pressKey(page, "Escape");
  else await game.mouseClickSelector(page, game.SEL.pauseButton);
  await game.waitAnyVisible(page, [game.SEL.pauseModal], 5000);
  await qa.sleep(350);
}
async function pauseClose() {
  if (await game.isVisible(page, game.SEL.pauseResume)) await game.mouseClickSelector(page, game.SEL.pauseResume);
  else await qa.pressKey(page, "Escape");
  await qa.sleep(400);
}

await qa.instrument(page);
await qa.applyViewport(page, "desktop");
await qa.resetStorage(page, { query: "?reset=1" });
let booted = true;
try {
  await game.waitAppReady(page, 12000);
  await game.waitTitle(page, 10000);
} catch {
  booted = false;
}
if (!booted) {
  const ps = await qa.pageState(page);
  c.fail("game.boot", `app not ready; visible=${ps.testids.map((t) => t.id).join(",") || "(none)"}`);
  const summary = c.summary();
  await qa.saveEvidence("systems-game.json", { ...evidence, summary });
  process.exitCode = 1;
  throw new Error("app not booted");
}
c.pass("game.boot", "title ready");

/* =========================================================== 1. 移动（WASD + 方向键） */
try {
  await game.debugStartRun(page, "grant", { chapter: 1, skipCards: true });
  let s = await game.waitPlaying(page, { timeout: 12000 });
  const spawn = { x: Math.round(s.x), y: Math.round(s.y) };
  evidence.sections.spawn = spawn;
  c.check("game.move.started", !!s && s.mode === "playing" && s.hp === 100, `mode=${s?.mode}, hp=${s?.hp}, phase=${s?.phaseId}`);
  const moves = [
    ["d", "x", 1],
    ["a", "x", -1],
    ["w", "y", 1],
    ["s", "y", -1],
  ];
  const results = {};
  for (const [key, axis, sign] of moves) {
    await teleport(spawn.x, spawn.y);
    await qa.sleep(150);
    const before = await st();
    await qa.holdKey(page, key, 550);
    await qa.sleep(160);
    const after = await st();
    const delta = after[axis] - before[axis];
    results[key] = { axis, delta: Math.round(delta), from: [Math.round(before.x), Math.round(before.y)], to: [Math.round(after.x), Math.round(after.y)] };
    c.check(`game.move.key.${key}`, delta * sign > 15, `delta=${Math.round(delta)} (${axis}, expected sign ${sign > 0 ? "+" : "-"})`);
  }
  evidence.sections.movement = results;
  // 方向键（ArrowRight）
  await teleport(spawn.x, spawn.y);
  await qa.sleep(150);
  const b0 = await st();
  await qa.holdKey(page, "ArrowRight", 500);
  await qa.sleep(160);
  const a0 = await st();
  c.check("game.move.arrowRight", a0.x - b0.x > 15, `dx=${Math.round(a0.x - b0.x)}`);
} catch (e) {
  c.fail("game.move.flow", `error: ${e.message}`);
}

/* =========================================================== 2. 闪避（Space）与 HUD 冷却 */
try {
  const s0 = await game.waitPlaying(page, { timeout: 8000 });
  // 回到出生点附近，等闪避冷却就绪
  await qa.sleep(1400);
  await qa.keyDown(page, "d");
  await qa.sleep(50);
  await qa.pressKey(page, "Space");
  await qa.sleep(250);
  await qa.keyUp(page, "d");
  await qa.sleep(120);
  const s1 = await st();
  const dodgeDx = s1.x - s0.x;
  const dodgeState = await hudText("[data-hud-dodge-state]");
  evidence.sections.dodge = { dx: Math.round(dodgeDx), hudState: dodgeState };
  c.check("game.dodge.moves", dodgeDx > 70, `dx=${Math.round(dodgeDx)} (walk in ~0.3s would be ~70px; dodge 820px/s)`);
  c.check("game.dodge.hudCooldown", /恢复|冷却/.test(dodgeState), `hud dodge state="${dodgeState}"`);
  // 冷却期间再次按 Space 不应产生第二次位移（等待冷却恢复后可用）
  await qa.sleep(150);
  const s2 = await st();
  await qa.pressKey(page, "Space");
  await qa.sleep(220);
  const s3 = await st();
  evidence.sections.dodgeSecond = { dx: Math.round(s3.x - s2.x), state: await hudText("[data-hud-dodge-state]") };
  c.check("game.dodge.cooldownBlocksSecond", Math.abs(s3.x - s2.x) < 30, `moved=${Math.round(s3.x - s2.x)} while on cooldown`);
} catch (e) {
  c.fail("game.dodge.flow", `error: ${e.message}`);
}

/* =========================================================== 3. 技能 K：冷却 HUD + 萨特勒治疗/解毒 */
try {
  // 当前角色 grant：按 K 后技能进入冷却
  await qa.sleep(400);
  await qa.pressKey(page, "k");
  await qa.sleep(450);
  let skillState = await hudText("[data-hud-skill-state]");
  evidence.sections.skillGrant = { state: skillState };
  c.check("game.skill.grantCooldown", /冷却/.test(skillState), `grant skill state="${skillState}"`);

  // sattler：受伤+中毒 → 急救处置回血 40 并解毒
  await game.debugStartRun(page, "sattler", { chapter: 1, skipCards: true });
  await game.waitPlaying(page, { timeout: 12000 });
  await qa.sleep(500);
  await qa.debugCall(page, "damagePlayer", 55);
  await qa.sleep(180);
  await qa.debugCall(page, "damagePlayer", 5, { poison: true });
  await qa.sleep(300);
  const hurt = await st();
  evidence.sections.sattlerBeforeSkill = { hp: hurt.hp, poisoned: hurt.poisoned };
  c.check("game.skill.sattlerHurtPoisoned", hurt.hp === 40 && hurt.poisoned === true, `hp=${hurt.hp}, poisoned=${hurt.poisoned}`);
  await qa.pressKey(page, "k");
  await qa.sleep(500);
  const healed = await st();
  evidence.sections.sattlerAfterSkill = { hp: healed.hp, poisoned: healed.poisoned };
  c.check("game.skill.sattlerHeal", healed.hp === 80, `hp 40 → ${healed.hp} (expected 80)`);
  c.check("game.skill.sattlerCleanse", healed.poisoned === false, `poisoned=${healed.poisoned}`);
  const skillState2 = await hudText("[data-hud-skill-state]");
  c.check("game.skill.sattlerCooldown", /冷却/.test(skillState2), `sattler skill state="${skillState2}"`);

  // malcolm / muldoon：技能可释放并进入冷却
  for (const char of ["malcolm", "muldoon"]) {
    await game.debugStartRun(page, char, { chapter: 1, skipCards: true });
    await game.waitPlaying(page, { timeout: 12000 });
    await qa.sleep(500);
    await qa.pressKey(page, "k");
    await qa.sleep(450);
    const stateText = await hudText("[data-hud-skill-state]");
    c.check(`game.skill.${char}Cooldown`, /冷却/.test(stateText), `${char} skill state="${stateText}"`);
  }
} catch (e) {
  c.fail("game.skill.flow", `error: ${e.message}`);
}

/* =========================================================== 4. 交互 E：档案 + 专属节点 + 暂停档案阅读器 */
try {
  await game.debugStartRun(page, "grant", { chapter: 1, skipCards: true });
  let s = await game.waitPlaying(page, { timeout: 12000 });
  await qa.sleep(500);
  // 档案：走近（真实移动）后按 E
  const arch = s.interactables.find((i) => i.kind === "archive" && i.enabled);
  c.check("game.interact.archiveExists", !!arch, `interactables=${s.interactables.map((i) => i.id).join(",")}`);
  if (arch) {
    await teleport(arch.x - 40, arch.y + 20);
    await qa.sleep(350);
    // 真实走两步进入范围
    await qa.holdKey(page, "d", 260);
    await qa.sleep(350);
    const promptVisible = await game.isVisible(page, game.SEL.interactPrompt);
    const promptText = await page.evaluate(() => (document.querySelector('[data-testid="interact-prompt"]')?.innerText || "").replace(/\s+/g, " ").trim());
    evidence.sections.archivePrompt = { visible: promptVisible, text: promptText };
    c.check("game.interact.prompt", promptVisible && /档案/.test(promptText), `visible=${promptVisible}, text="${promptText}"`);
    await qa.pressKey(page, "e");
    await qa.sleep(600);
    const after = await st();
    c.check("game.interact.archiveCollected", after.run.archives.includes(arch.id.replace(/^archive-/, "")), `archives=${JSON.stringify(after.run.archives)}`);
    const toast = await page.evaluate(() => (document.querySelector('[data-testid="toast"]')?.innerText || "").replace(/\s+/g, " ").trim());
    evidence.sections.archiveToast = toast;
    c.check("game.interact.archiveToast", /档案/.test(toast), `toast="${toast.slice(0, 60)}"`);
    await shot("interact-archive-prompt-desktop-1440x900.png");
    // 暂停 → 档案阅读器
    await pauseOpen(true);
    const pauseInfo = await game.pauseSnapshot(page);
    const archId = arch.id.replace(/^archive-/, "");
    const itemSel = `[data-testid="archive-item-${archId}"]`;
    const itemEnabled = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      return !!el && !el.disabled;
    }, itemSel);
    c.check("game.archive.pauseItemEnabled", itemEnabled, `archive-item-${archId} enabled=${itemEnabled}`);
    if (itemEnabled) {
      await game.mouseClickSelector(page, itemSel);
      await qa.sleep(450);
      const readerVisible = await game.isVisible(page, '[data-testid="pause-archive-reader"]');
      const readerText = await page.evaluate(() => (document.querySelector('[data-testid="pause-archive-reader"]')?.innerText || "").replace(/\s+/g, " ").trim());
      const def = content.archives.find((a) => a.id === archId);
      evidence.sections.archiveReader = { visible: readerVisible, text: readerText.slice(0, 300), expectedTitle: def?.title };
      c.check("game.archive.readerOpens", readerVisible, `pause-archive-reader visible=${readerVisible}`);
      c.check("game.archive.readerTitle", !!def && readerText.includes(def.title), `expected "${def?.title}"; text=${readerText.slice(0, 80)}`);
      c.check("game.archive.readerBody", !!def && readerText.includes(def.body.slice(0, 12)), `body prefix "${def?.body.slice(0, 12)}" present`);
      c.check("game.archive.readerSource", !!def && readerText.includes(def.source), `source "${def?.source}" present`);
      await shot("pause-archive-reader-desktop-1440x900.png");
      if (await game.isVisible(page, '[data-testid="pause-archive-close"]')) await game.mouseClickSelector(page, '[data-testid="pause-archive-close"]');
      await qa.sleep(350);
      c.check("game.archive.readerCloses", !(await game.isVisible(page, '[data-testid="pause-archive-reader"]')), "reader closed");
    }
    await pauseClose();
    await qa.sleep(300);
  }

  // 专属节点：真实走进范围按 E
  s = await st();
  const node = s.interactables.find((i) => i.kind === "node" && i.enabled);
  evidence.sections.nodeInteractable = node || null;
  if (node) {
    await teleport(node.x - 40, node.y + 20);
    await qa.sleep(350);
    const beforeNode = await st();
    c.check("game.node.notDoneBefore", beforeNode.run.personalNodes[0] === false, `nodes=${JSON.stringify(beforeNode.run.personalNodes)}`);
    await qa.holdKey(page, "d", 160);
    await qa.sleep(250);
    await qa.pressKey(page, "e");
    await qa.sleep(650);
    const afterNode = await st();
    evidence.sections.nodeAfter = { nodes: afterNode.run.personalNodes, toast: await page.evaluate(() => (document.querySelector('[data-testid="toast"]')?.innerText || "").replace(/\s+/g, " ").trim()) };
    c.check("game.node.completedByInteract", afterNode.run.personalNodes[0] === true, `nodes=${JSON.stringify(afterNode.run.personalNodes)}`);
    c.check("game.node.toast", /专属节点/.test(evidence.sections.nodeAfter.toast), `toast="${evidence.sections.nodeAfter.toast.slice(0, 60)}"`);
    // 暂停页节点状态
    await pauseOpen(true);
    const nodeText = await page.evaluate(() => (document.querySelector('[data-testid="pause-node-0"]')?.innerText || "").replace(/\s+/g, " ").trim());
    c.check("game.node.pauseShowsDone", /已完成/.test(nodeText), `pause-node-0="${nodeText}"`);
    await pauseClose();
  } else {
    c.fail("game.node.interactable", `no interactable node in ch1 grant; interactables=${s.interactables.map((i) => `${i.id}:${i.kind}`).join(",")}`);
  }
} catch (e) {
  c.fail("game.interact.flow", `error: ${e.message}`);
}

/* =========================================================== 5. 9 份档案跨三章 + 章节过渡 + 结局 9/9 */
try {
  await qa.debugCall(page, "resetAll");
  await qa.sleep(250);
  await game.debugStartRun(page, "grant", { chapter: 1, skipCards: true });
  await game.waitPlaying(page, { timeout: 12000 });
  const journey = [];
  let finalEndingReached = false;
  for (const chapter of [1, 2, 3]) {
    await qa.sleep(500);
    const chapterInfo = { chapter, collected: [], phases: [] };
    // collect every archive interactable in this chapter through teleport + E
    for (let round = 0; round < 6; round += 1) {
      const s = await st();
      const archs = s.interactables.filter((i) => i.kind === "archive" && i.enabled);
      if (!archs.length) break;
      const target = archs[0];
      await teleport(target.x, target.y);
      await qa.sleep(300);
      const prompt = await page.evaluate(() => (document.querySelector('[data-testid="interact-prompt"]')?.innerText || "").trim());
      await qa.pressKey(page, "e");
      await qa.sleep(550);
      const after = await st();
      const id = target.id.replace(/^archive-/, "");
      chapterInfo.collected.push({ id, prompt });
      if (!after.run.archives.includes(id)) {
        // retry once after re-positioning
        await teleport(target.x, target.y);
        await qa.sleep(300);
        await qa.pressKey(page, "e");
        await qa.sleep(550);
      }
    }
    const sNow = await st();
    chapterInfo.archivesAfter = [...sNow.run.archives];
    journey.push(chapterInfo);
    c.check(`game.journey.ch${chapter}.archives`, chapterInfo.collected.length === 3 && sNow.run.archives.length === chapter * 3, `collected=${chapterInfo.collected.map((x) => x.id).join(",")}; total=${sNow.run.archives.length}`);
    // pause archive counter for this chapter
    await pauseOpen(true);
    const archiveCountText = await page.evaluate(() => (document.querySelector('[data-testid="pause-archives"]')?.innerText || "").replace(/\s+/g, " ").trim());
    chapterInfo.pauseArchivesText = archiveCountText.slice(0, 200);
    await pauseClose();
    // finish chapter → transition or ending
    if (chapter < 3) {
      const res = await game.completeChapter(page, { mode: "mouse", timeout: 60000 });
      chapterInfo.finishResult = res.result;
      const after = await st();
      c.check(`game.journey.ch${chapter}To${chapter + 1}`, res.result === "hud" && after?.chapter === chapter + 1, `result=${res.result}, chapter=${after?.chapter}, phase=${after?.phaseId}`);
      if (res.result !== "hud") break;
      await game.waitPlaying(page, { timeout: 12000 });
    } else {
      const res = await game.completeChapter(page, { mode: "mouse", timeout: 60000 });
      chapterInfo.finishResult = res.result;
      if (res.result !== "ending") {
        // fallback: drive to ending
        await game.driveToEnding(page, { mode: "mouse", timeout: 30000 });
      }
      finalEndingReached = await isEnding();
      c.check("game.journey.ch3Ending", finalEndingReached, `result=${res.result}, endingVisible=${finalEndingReached}`);
    }
  }
  evidence.sections.journey = journey;
  async function isEnding() {
    return game.isVisible(page, game.SEL.ending);
  }
  if (finalEndingReached) {
    await qa.sleep(500);
    const snap = await game.endingSnapshot(page);
    evidence.sections.journeyEnding = { heading: snap?.heading, text: snap?.text?.slice(0, 400) };
    c.check("game.journey.endingArchiveStat", !!snap && snap.text.includes("9 / 9"), `ending text should include "9 / 9" (archive stat)`);
    c.check("game.journey.dawnEnding", !!snap && snap.text.includes("黎明结局") || /黎明/.test(snap?.text || ""), `heading=${snap?.heading}`);
    await shot("ending-all-archives-desktop-1440x900.png");
    // return to title
    if (await game.isVisible(page, game.SEL.endingTitle)) await game.mouseClickSelector(page, game.SEL.endingTitle);
    else await qa.debugCall(page, "returnToTitle");
    try {
      await game.waitTitle(page, 9000);
    } catch {
      /* ignore */
    }
  }
} catch (e) {
  c.fail("game.journey.flow", `error: ${e.message}`);
}

/* =========================================================== 6. 死亡 → 检查点重试（档案/节点不回退） */
try {
  await qa.debugCall(page, "resetAll");
  await qa.sleep(250);
  await game.debugStartRun(page, "grant", { chapter: 1, skipCards: true });
  await game.waitPlaying(page, { timeout: 12000 });
  await qa.sleep(500);
  // collect one archive + complete node via debug-complete (interaction already covered above)
  const s0 = await st();
  const arch = s0.interactables.find((i) => i.kind === "archive" && i.enabled);
  if (arch) {
    await teleport(arch.x, arch.y);
    await qa.sleep(300);
    await qa.pressKey(page, "e");
    await qa.sleep(500);
  }
  await qa.debugCall(page, "completeNode", 0);
  await qa.sleep(700);
  const before = await st();
  const cpBefore = { checkpointId: before.run.checkpointId, phaseId: before.phaseId, deaths: before.run.deaths, archives: [...before.run.archives], nodes: [...before.run.personalNodes] };
  evidence.sections.death = { before: cpBefore };
  c.check("game.death.setup", before.run.archives.length === 1 && before.run.personalNodes[0] === true, `archives=${JSON.stringify(before.run.archives)}, nodes=${JSON.stringify(before.run.personalNodes)}`);
  await qa.debugCall(page, "killPlayer");
  await qa.sleep(350);
  const dead = await st();
  evidence.sections.death.deadState = { mode: dead.mode, hp: dead.hp, deaths: dead.run.deaths };
  c.check("game.death.entersDead", dead.mode === "dead" && dead.hp === 0, `mode=${dead.mode}, hp=${dead.hp}`);
  c.check("game.death.deathsIncrement", dead.run.deaths === cpBefore.deaths + 1, `deaths=${dead.run.deaths}`);
  await shot("death-fade-desktop-1440x900.png");
  // wait for respawn
  let respawned = null;
  for (let i = 0; i < 40; i += 1) {
    await qa.sleep(250);
    const s = await st();
    if (s.mode === "playing" && s.hp > 0) {
      respawned = s;
      break;
    }
  }
  c.check("game.death.respawns", !!respawned, respawned ? `mode=playing hp=${respawned.hp}` : "not respawned within 10s");
  if (respawned) {
    evidence.sections.death.respawn = { hp: respawned.hp, phaseId: respawned.phaseId, checkpointId: respawned.run.checkpointId, archives: respawned.run.archives, nodes: respawned.run.personalNodes, deaths: respawned.run.deaths, x: Math.round(respawned.x), y: Math.round(respawned.y) };
    c.check("game.death.hpRefilled", respawned.hp === 100, `hp=${respawned.hp}`);
    c.check("game.death.sameCheckpoint", respawned.phaseId === cpBefore.phaseId && respawned.run.checkpointId === cpBefore.checkpointId, `phase=${respawned.phaseId} (was ${cpBefore.phaseId}), checkpoint=${respawned.run.checkpointId}`);
    c.check("game.death.archivesKept", JSON.stringify(respawned.run.archives) === JSON.stringify(cpBefore.archives), `archives=${JSON.stringify(respawned.run.archives)}`);
    c.check("game.death.nodesKept", JSON.stringify(respawned.run.personalNodes) === JSON.stringify(cpBefore.nodes), `nodes=${JSON.stringify(respawned.run.personalNodes)}`);
    c.check("game.death.deathsKept", respawned.run.deaths === cpBefore.deaths + 1, `deaths=${respawned.run.deaths}`);
    await qa.sleep(500);
    await shot("respawn-checkpoint-desktop-1440x900.png");
  }
  // damagePlayer + 非致命伤害
  await qa.sleep(600);
  const hpBefore = (await st()).hp;
  await qa.debugCall(page, "damagePlayer", 25);
  await qa.sleep(300);
  const hpAfter = (await st()).hp;
  c.check("game.damage.applies", hpAfter === hpBefore - 25, `hp ${hpBefore} → ${hpAfter}`);
  // 继续到后续阶段/检查点：advancePhase → 检查点更新 → 死亡后回到新检查点
  const preAdvance = await st();
  await qa.debugCall(page, "advancePhase");
  let newPhase = null;
  for (let i = 0; i < 40; i += 1) {
    await qa.sleep(250);
    await game.dismissOverlays(page, { mode: "mouse", maxRounds: 3 });
    const s = await st();
    if (s && s.mode === "playing" && s.phaseId !== preAdvance.phaseId) {
      newPhase = s;
      break;
    }
  }
  if (newPhase) {
    evidence.sections.death.newCheckpoint = { phaseId: newPhase.phaseId, checkpointId: newPhase.run.checkpointId, x: Math.round(newPhase.x), y: Math.round(newPhase.y) };
    c.check("game.death.checkpointAdvances", newPhase.run.checkpointId === newPhase.phaseId, `checkpoint=${newPhase.run.checkpointId}, phase=${newPhase.phaseId}`);
    await qa.sleep(400);
    await qa.debugCall(page, "killPlayer");
    await qa.sleep(300);
    let re2 = null;
    for (let i = 0; i < 40; i += 1) {
      await qa.sleep(250);
      const s = await st();
      if (s.mode === "playing" && s.hp > 0) {
        re2 = s;
        break;
      }
    }
    c.check("game.death.secondRespawn", !!re2 && re2.phaseId === newPhase.phaseId && re2.hp === 100, re2 ? `phase=${re2.phaseId}, hp=${re2.hp}` : "no second respawn");
    if (re2) {
      c.check("game.death.secondAtCheckpoint", Math.hypot(re2.x - newPhase.x, re2.y - newPhase.y) < 40, `offset=${Math.hypot(re2.x - newPhase.x, re2.y - newPhase.y).toFixed(1)}px`);
      c.check("game.death.secondDeathsCount", re2.run.deaths === cpBefore.deaths + 2, `deaths=${re2.run.deaths}`);
    }
  } else {
    c.fail("game.death.phaseAdvance", "advancePhase did not enter a new playing phase");
  }
  await qa.debugCall(page, "returnToTitle");
  await game.waitTitle(page, 9000);
  await qa.sleep(300);
} catch (e) {
  c.fail("game.death.flow", `error: ${e.message}`);
}

/* =========================================================== 7. 6 种恐龙 + 霸王龙不可击败 + 可击退敌人 + 终局乱斗 */
try {
  await qa.debugCall(page, "resetAll");
  await qa.sleep(250);
  const species = new Map(); // kind -> { chapter, phaseId, test }
  const brawlShots = [];
  const scanCharacter = "grant";
  for (const chapter of [1, 2, 3]) {
    await game.debugStartRun(page, scanCharacter, { chapter, skipCards: true });
    await game.waitPlaying(page, { timeout: 12000 });
    await qa.sleep(500);
    let prevPhase = null;
    for (let step = 0; step < 14; step += 1) {
      const s = await game.waitPlaying(page, { timeout: 8000 });
      if (!s) break;
      const kindsNow = [...new Set((s.enemies || []).map((e) => e.kind))];
      for (const kind of kindsNow) {
        if (!species.has(kind)) {
          species.set(kind, { chapter, phaseId: s.phaseId, count: s.enemies.filter((e) => e.kind === kind).length });
          await qa.sleep(400);
          await shot(`dino-${kind}-ch${chapter}-desktop-1440x900.png`);
        }
      }
      // Brawl detection: trex + raptors together in chapter 3
      if (chapter === 3 && kindsNow.includes("trex") && kindsNow.includes("raptor")) {
        await qa.sleep(450);
        brawlShots.push(await shot("ch3-dino-brawl-desktop-1440x900.png"));
      }
      // Combat tests: T-Rex invulnerable; raptor/dilophosaurus damageable.
      const trex = s.enemies.find((e) => e.kind === "trex" && e.alive);
      if (trex && !species.get("trex")?.tested) {
        await qa.debugCall(page, "setGodMode", true);
        await teleport(trex.x - 110, trex.y);
        await qa.sleep(500);
        const hpBefore = (await st()).enemies.find((e) => e.kind === "trex")?.hp;
        for (let i = 0; i < 6; i += 1) {
          await qa.pressKey(page, "j");
          await qa.sleep(180);
        }
        const afterTrex = await st();
        const trexAfter = afterTrex.enemies.find((e) => e.kind === "trex");
        const entry = species.get("trex");
        entry.tested = true;
        entry.hpBefore = hpBefore;
        entry.hpAfter = trexAfter?.hp;
        entry.stillAlive = !!trexAfter && trexAfter.alive;
        c.check("game.dino.trexInvulnerable", !!trexAfter && trexAfter.alive && trexAfter.hp === hpBefore, `trex hp ${hpBefore} → ${trexAfter?.hp}, alive=${trexAfter?.alive}`);
        await qa.debugCall(page, "setGodMode", false);
        await qa.sleep(300);
      }
      for (const kind of ["raptor", "dilophosaurus"]) {
        const enemy = (await st()).enemies.find((e) => e.kind === kind && e.alive);
        const entry = species.get(kind);
        if (enemy && entry && !entry.tested) {
          await qa.debugCall(page, "setGodMode", true);
          await teleport(enemy.x - 60, enemy.y);
          await qa.sleep(400);
          const hpBefore = (await st()).enemies.find((e) => e.kind === kind)?.hp;
          for (let i = 0; i < 8; i += 1) {
            await qa.pressKey(page, "j");
            await qa.sleep(200);
          }
          const after = await st();
          const still = after.enemies.find((e) => e.kind === kind);
          entry.tested = true;
          entry.hpBefore = hpBefore;
          entry.hpAfter = still?.hp ?? 0;
          entry.aliveAfter = !!still && still.alive;
          c.check(`game.dino.${kind}Damageable`, !still || still.hp < hpBefore || !still.alive, `hp ${hpBefore} → ${still?.hp ?? "removed"}, alive=${still?.alive ?? false}`);
          await qa.debugCall(page, "setGodMode", false);
          await qa.sleep(300);
        }
      }
      // advance to next phase
      await qa.debugCall(page, "advancePhase");
      let moved = false;
      for (let i = 0; i < 36; i += 1) {
        await qa.sleep(250);
        if (await game.isVisible(page, game.SEL.ending) || await game.isVisible(page, game.SEL.chapterContinue) || await game.isVisible(page, game.SEL.dialogueBox)) {
          // chapter finished or overlay; stop scanning this chapter
          moved = true;
          break;
        }
        const s2 = await st();
        if (s2 && s2.mode === "playing" && s2.phaseId !== s.phaseId) {
          moved = true;
          break;
        }
      }
      if (!moved) break;
      if (await game.isVisible(page, game.SEL.ending) || await game.isVisible(page, game.SEL.chapterContinue)) break;
      if (s.phaseId === prevPhase) break;
      prevPhase = s.phaseId;
    }
    // Clear any overlays/endings before next chapter
    await qa.sleep(300);
    if (await game.isVisible(page, game.SEL.ending)) {
      try {
        await qa.debugCall(page, "returnToTitle");
        await game.waitTitle(page, 8000);
      } catch {
        /* ignore */
      }
    }
  }
  evidence.sections.species = Object.fromEntries(species.entries());
  const expectedSpecies = ["trex", "raptor", "dilophosaurus", "gallimimus", "brachiosaurus", "triceratops"];
  const seen = expectedSpecies.filter((k) => species.has(k));
  evidence.sections.speciesSeen = seen;
  c.check("game.dinos.sixSpecies", seen.length === 6, `seen=${seen.join(",")} (missing: ${expectedSpecies.filter((k) => !species.has(k)).join(",") || "none"})`);
  c.check("game.dinos.brawl", brawlShots.length >= 1, `brawl screenshots=${brawlShots.length}`);
  c.check("game.dinos.trexTested", !!species.get("trex")?.tested, `trex tested=${!!species.get("trex")?.tested}`);
} catch (e) {
  c.fail("game.dinos.flow", `error: ${e.message}`);
}

/* =========================================================== events */
const drained = await qa.drainEvents(page);
const analysis = qa.analyzeEvents(drained);
evidence.events = { requests: drained.requests.length, external: analysis.external, errors: analysis.errors, warnings: analysis.warnings, badStatus: analysis.badStatus, failed: analysis.failed };
c.check("game.noExternal", analysis.external.length === 0, JSON.stringify(analysis.external));
c.check("game.noConsoleErrors", analysis.errors.length === 0, JSON.stringify(analysis.errors).slice(0, 500));
c.check("game.noBadStatus", analysis.badStatus.length === 0, JSON.stringify(analysis.badStatus.map((b) => `${b.status} ${b.url}`)).slice(0, 300));

const summary = c.summary();
evidence.summary = summary;
const evPath = await qa.saveEvidence("systems-game.json", evidence);
console.log("evidence:", evPath);
console.log("RESULT", JSON.stringify({ suite: summary.suite, total: summary.total, passed: summary.passed, failed: summary.failed }));
if (summary.failed > 0) process.exitCode = 1;
