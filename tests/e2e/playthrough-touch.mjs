/**
 * 手机横屏触控完整通关（sattler，844×390，?touch=1，真实触摸输入）：
 *  - 触摸：标题「开始」→ 选角点卡 + 开始 → 章节卡/对话点按 → HUD
 *  - 触控验证：虚拟摇杆移动、攻击按钮命中敌人、闪避按钮、技能按钮（冷却/治疗）、交互按钮
 *  - 三章流程：真实摇杆移动 + 真实「交互」按钮；长距离仅 teleport 定位；若阶段无法推进才回退（记录）
 *  - 校验：三章遍历、3/3 节点（三角龙→医疗室→码头）、9/9 档案、黎明结局「一个都不能少」
 *  - 结局后再选角色/返回标题路径（触摸）
 * 运行：ego-browser nodejs < tests/e2e/playthrough-touch.mjs
 */
const { pathToFileURL } = await import("node:url");
const qa = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/qa.mjs").href);
const game = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/game.mjs").href);
const play = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/play.mjs").href);

const task = await qa.openSpace();
const page = task.page("p1");
const c = qa.createChecker("playthrough-touch");
const evidence = { at: new Date().toISOString(), screenshots: [], phases: [] };
const content = await game.loadContentExpectations();
const expectedDawn = content.endings.find((e) => e.character === "sattler" && e.tier === "dawn");
const uniqueReal = (actions, kind) =>
  new Set(
    actions
      .filter((a) => a.type === "interact" && a.kind === kind && a.method !== "debug" && a.ok !== false)
      .map((a) => a.id),
  );
const spawnShot = async (name, dir = "artifacts/qa/playthrough") => {
  const p = await qa.shot(page, name, { dir });
  evidence.screenshots.push(p);
  return p;
};

await game.installAudioProbe(page);
await qa.instrument(page);
await qa.applyViewport(page, "phone");
await qa.resetStorage(page, { query: "?touch=1&reset=1" });
let booted = true;
try {
  await game.waitAppReady(page, 12000);
  await game.waitTitle(page, 10000);
} catch {
  booted = false;
}
if (!booted) {
  c.fail("touch.boot", "app not ready");
  const summary = c.summary();
  await qa.saveEvidence("playthrough-touch.json", { ...evidence, summary });
  process.exitCode = 1;
  throw new Error("app not booted");
}
c.pass("touch.boot", "title ready on 844x390");

/* ---------- 1. 触摸：标题 → 选角 → sattler → HUD ---------- */
let hudReached = false;
try {
  await qa.sleep(400);
  const titleStartVisible = await game.isVisible(page, game.SEL.titleStart);
  c.check("touch.title.startVisible", titleStartVisible, `title-start visible=${titleStartVisible}`);
  const hitStart = await qa.hitTest(page, game.SEL.titleStart);
  c.check("touch.title.startHit", !!hitStart.hit && (hitStart.hit.testid === "title-start" || hitStart.hit.chain?.some((n) => n.testid === "title-start")), `top=${JSON.stringify(hitStart.hit?.chain?.slice(0, 2))}`);
  await qa.tapSelector(page, game.SEL.titleStart);
  await game.waitSelect(page, 8000);
  await qa.sleep(500);
  await spawnShot("select-touch-phone-844x390.png");
  // Select sattler by tapping her card, then tap the primary action.
  const cardSel = '[data-testid="char-card-sattler"]';
  const hitCard = await qa.hitTest(page, cardSel);
  c.check("touch.select.cardHit", !!hitCard.hit && (hitCard.hit.testid?.includes("sattler") || hitCard.hit.chain?.some((n) => (n.testid || "").includes("sattler"))), `top=${JSON.stringify(hitCard.hit?.chain?.slice(0, 2))}`);
  await qa.tapSelector(page, cardSel);
  await qa.sleep(600);
  const startSattler = '[data-testid="char-start-sattler"]';
  let chosen = null;
  if (await game.isVisible(page, startSattler)) {
    await qa.tapSelector(page, startSattler);
    chosen = startSattler;
  } else {
    chosen = await game.pickCharacter(page, "sattler", { mode: "touch", dest: "new" });
  }
  evidence.chosenAction = chosen;
  c.check("touch.select.start", !!chosen, `action=${chosen}`);
  hudReached = await game.advanceToHud(page, { mode: "touch", timeout: 90000 });
  c.check("touch.start.toHud", hudReached, hudReached ? "taps through cards/dialogue to HUD" : `visible=${(await game.visibleTestIds(page)).join(",")}`);
  await qa.sleep(900);
  const s0 = await game.getDebugState(page);
  evidence.start = { character: s0?.run?.character, chapter: s0?.chapter, phaseId: s0?.phaseId, hp: s0?.hp };
  c.check("touch.start.state", s0?.run?.character === "sattler" && s0?.chapter === 1 && s0?.hp === 100, JSON.stringify(evidence.start));
  const hudSnap = await game.hudSnapshot(page);
  c.check("touch.controls.visible", hudSnap.touchVisible, `touch-controls visible=${hudSnap.touchVisible}`);
  await spawnShot("ch1-start-touch-phone-844x390.png");
  const audio = await game.audioState(page);
  evidence.audio = audio;
  c.check("touch.audio.unlocked", audio.count > 0 && audio.running, `contexts=${audio.count}, running=${audio.running}`);

  // Touch target sizes + hit tests for the in-game controls
  const targets = {};
  for (const [name, sel] of Object.entries({ attack: game.SEL.btnAttack, dodge: game.SEL.btnDodge, skill: game.SEL.btnSkill, pause: game.SEL.pauseButton, joystick: game.SEL.joystick })) {
    const r = await qa.getRect(page, sel);
    const hit = await qa.hitTest(page, sel);
    targets[name] = {
      w: Math.round(r.w),
      h: Math.round(r.h),
      cx: Math.round(r.cx),
      cy: Math.round(r.cy),
      hitOk: !!hit.hit && (hit.hit.testid === sel.match(/"([^"]+)"/)?.[1] || hit.hit.chain?.some((n) => `[data-testid="${n.testid}"]` === sel || n.testid === sel.match(/"([^"]+)"/)?.[1])),
      top: hit.hit?.chain?.[0] || null,
    };
  }
  evidence.touchTargets = targets;
  for (const [name, t] of Object.entries(targets)) {
    c.check(`touch.target.${name}.size`, t.w >= 44 && t.h >= 44, `${t.w}x${t.h}`);
    c.check(`touch.target.${name}.hit`, t.hitOk, `top=${JSON.stringify(t.top)}`);
  }

  // Joystick: real movement
  const beforeMove = await game.getDebugState(page);
  await qa.joystick(page, { x: 1, y: 0 }, 650);
  await qa.sleep(200);
  const afterMove = await game.getDebugState(page);
  evidence.joystickDx = Math.round(afterMove.x - beforeMove.x);
  c.check("touch.joystick.moves", Math.abs(afterMove.x - beforeMove.x) > 15, `dx=${evidence.joystickDx}`);

  // Skill button: cooldown + (sattler) heal when hurt
  await qa.debugCall(page, "damagePlayer", 50);
  await qa.sleep(250);
  const hurt = await game.getDebugState(page);
  await qa.tapSelector(page, game.SEL.btnSkill);
  await qa.sleep(550);
  const healed = await game.getDebugState(page);
  const skillState = await page.evaluate(() => (document.querySelector("[data-hud-skill-state]")?.innerText || "").trim());
  evidence.touchSkill = { before: hurt.hp, after: healed.hp, hud: skillState };
  c.check("touch.skill.heals", hurt.hp === 50 && healed.hp === 90, `hp ${hurt.hp} → ${healed.hp}`);
  c.check("touch.skill.cooldown", /冷却/.test(skillState), `hud="${skillState}"`);

  // Dodge button: displacement
  await qa.sleep(1400);
  const beforeDodge = await game.getDebugState(page);
  await qa.tapSelector(page, game.SEL.btnDodge);
  await qa.sleep(350);
  const afterDodge = await game.getDebugState(page);
  const dodgeMove = Math.hypot(afterDodge.x - beforeDodge.x, afterDodge.y - beforeDodge.y);
  evidence.touchDodge = { dist: Math.round(dodgeMove) };
  c.check("touch.dodge.moves", dodgeMove > 40, `dist=${Math.round(dodgeMove)}`);

  // Attack button: hit the dilophosaurus with real touch hold
  await qa.sleep(1200);
  const sNow = await game.getDebugState(page);
  const dilo = sNow.enemies.find((e) => e.kind === "dilophosaurus" && e.alive);
  if (dilo) {
    await play.tp(page, dilo.x - 62, dilo.y);
    await qa.sleep(500);
    const beforeAtk = await game.getDebugState(page);
    const diloBefore = beforeAtk.enemies.find((e) => e.kind === "dilophosaurus");
    await qa.holdSelector(page, game.SEL.btnAttack, 900);
    await qa.sleep(350);
    const afterAtk = await game.getDebugState(page);
    const diloAfter = afterAtk.enemies.find((e) => e.kind === "dilophosaurus");
    evidence.touchAttack = { hpBefore: diloBefore?.hp, hpAfter: diloAfter?.hp ?? "removed", alive: diloAfter?.alive ?? false };
    c.check("touch.attack.damages", !diloAfter || diloAfter.hp < diloBefore.hp || !diloAfter.alive, `dilo hp ${diloBefore?.hp} → ${diloAfter?.hp ?? "removed"}`);
    await spawnShot("combat-touch-dilophosaurus-phone-844x390.png");
  } else {
    c.fail("touch.attack.setup", "dilophosaurus not found in ch1 jungle");
  }
} catch (e) {
  c.fail("touch.controls.flow", `error: ${e.message}`);
  try {
    await spawnShot("touch-error-state-phone-844x390.png");
  } catch {
    /* ignore */
  }
}

/* ---------- 2. 触控自动通关（真实摇杆 + 交互按钮） ---------- */
let botResult = null;
try {
  // Ensure we are in a stable playing state before the bot takes over.
  await game.waitPlaying(page, { timeout: 8000 });
  botResult = await play.playWithBot(page, {
    mode: "touch",
    maxMs: 480000,
    onNewPhase: async (s, rec) => {
      evidence.phases.push({ chapter: s.chapter, phaseId: s.phaseId, label: rec.phaseLabel, enemies: rec.enemies });
      try {
        await spawnShot(`ch${s.chapter}-${s.phaseId}-touch-phone-844x390.png`);
      } catch {
        /* ignore */
      }
    },
  });
  evidence.bot = {
    result: botResult.result,
    chapters: botResult.chapters,
    fallbacks: botResult.fallbacks,
    deaths: botResult.deaths,
    actionSummary: {
      total: botResult.actions.length,
      nodeReal: botResult.actions.filter((a) => a.type === "interact" && a.kind === "node" && a.method !== "debug" && a.ok !== false).length,
      archiveReal: uniqueReal(botResult.actions, "archive").size,
      mainReal: uniqueReal(botResult.actions, "main").size,
      nodeChapters: botResult.actions.filter((a) => a.type === "interact" && a.kind === "node" && a.method !== "debug" && a.ok !== false).map((a) => a.id),
      archiveIds: [...uniqueReal(botResult.actions, "archive")],
      mainIds: [...uniqueReal(botResult.actions, "main")],
      debugFallbacks: botResult.actions.filter((a) => a.fallback || a.type === "advancePhaseFallback").length,
    },
    actions: botResult.actions,
  };
  c.check("touch.bot.reachedEnding", botResult.result === "ending", `result=${botResult.result}; chapters=${JSON.stringify(botResult.chapters)}; deaths=${botResult.deaths}`);
  c.check("touch.bot.threeChapters", [1, 2, 3].every((ch) => botResult.chapters.includes(ch)), `chapters=${JSON.stringify(botResult.chapters)}`);
  c.check("touch.bot.noDebugFallback", botResult.fallbacks === 0, `fallbacks=${botResult.fallbacks}`);
  const nodeReal = botResult.actions.filter((a) => a.type === "interact" && a.kind === "node" && a.method !== "debug" && a.ok !== false).length;
  const archiveReal = uniqueReal(botResult.actions, "archive").size;
  c.check("touch.bot.realNodes", nodeReal === 3, `real node interactions=${nodeReal} (${botResult.actions.filter((a) => a.type === "interact" && a.kind === "node" && a.method !== "debug" && a.ok !== false).map((a) => a.id).join(",")})`);
  c.check("touch.bot.realArchives", archiveReal === 9, `real archive targets=${archiveReal} (${[...uniqueReal(botResult.actions, "archive")].join(",")})`);
  c.check("touch.bot.realMain", uniqueReal(botResult.actions, "main").size >= 10, `real main targets=${uniqueReal(botResult.actions, "main").size} (${[...uniqueReal(botResult.actions, "main")].join(",")})`);
  const touchChecks = botResult.actions.filter((a) => a.type === "interact" && a.input === "tap-interact").length;
  c.check("touch.bot.interactTaps", touchChecks >= 21, `touch 交互 taps=${touchChecks} (expect >= 21)`);
} catch (e) {
  c.fail("touch.bot.flow", `error: ${e.message}`);
  try {
    const s = await game.getDebugState(page);
    evidence.botErrorState = { mode: s?.mode, chapter: s?.chapter, phaseId: s?.phaseId, hp: s?.hp, x: s?.x, y: s?.y, interactables: s?.interactables, enemies: s?.enemies };
    await spawnShot("touch-bot-error-state-phone-844x390.png");
  } catch {
    /* ignore */
  }
}

/* ---------- 3. 结局校验 + 触摸导航 ---------- */
if (await game.isVisible(page, game.SEL.ending)) {
  await qa.sleep(700);
  let snap = await game.endingSnapshot(page);
  if (expectedDawn) {
    try {
      await game.waitEndingText(page, expectedDawn.title, 8000);
    } catch {
      /* ignore */
    }
    snap = await game.endingSnapshot(page);
  }
  evidence.ending = { heading: snap?.heading, text: snap?.text?.slice(0, 900), testids: snap?.testids };
  c.check("touch.ending.title", !!expectedDawn && (snap?.heading === expectedDawn.title || (snap?.text || "").includes(expectedDawn.title)), `heading="${snap?.heading}", expected="${expectedDawn?.title}"`);
  c.check("touch.ending.dawn", /黎明/.test(snap?.text || ""), "tier text includes 黎明");
  c.check("touch.ending.nodes3of3", /3 \/ 3/.test(snap?.text || ""), `text includes "3 / 3"`);
  c.check("touch.ending.archives9of9", /9 \/ 9/.test(snap?.text || ""), `text includes "9 / 9"`);
  const overflow = await page.evaluate(() => ({ x: document.documentElement.scrollWidth - document.documentElement.clientWidth, y: document.documentElement.scrollHeight - document.documentElement.clientHeight }));
  evidence.endingOverflow = overflow;
  c.check("touch.ending.noHorizontalOverflow", overflow.x <= 0, `overflowX=${overflow.x}`);
  for (const [name, sel] of Object.entries({ replay: game.SEL.endingReplay, select: game.SEL.endingSelect, title: game.SEL.endingTitle })) {
    const r = await qa.getRect(page, sel);
    const hit = await qa.hitTest(page, sel);
    c.check(`touch.ending.btn.${name}`, r.w >= 44 && r.h >= 44 && !!hit.hit && (hit.hit.chain || []).some((n) => n.testid === sel.match(/"([^"]+)"/)?.[1]), `size=${Math.round(r.w)}x${Math.round(r.h)}, top=${JSON.stringify(hit.hit?.chain?.[0])}`);
  }
  await spawnShot("ending-sattler-dawn-touch-phone-844x390.png");
  await spawnShot("ending-sattler-dawn-touch-phone-844x390.png", "docs/screenshots");
  const metaRaw = await page.evaluate(() => localStorage.getItem("jp_nightfall_meta_v1"));
  let meta = null;
  try {
    meta = JSON.parse(metaRaw || "null");
  } catch {
    /* ignore */
  }
  c.check("touch.ending.metaUnlock", meta?.endings?.sattler?.dawn === true, `meta.endings.sattler=${JSON.stringify(meta?.endings?.sattler)}`);
  // Tap 选择其他角色 → select; then back to title.
  try {
    await qa.tapSelector(page, game.SEL.endingSelect);
    await game.waitSelect(page, 8000);
    await qa.sleep(500);
    c.check("touch.ending.selectOpens", true, "ending-select opened select");
    const selOverflow = await page.evaluate(() => ({ x: document.documentElement.scrollWidth - document.documentElement.clientWidth, y: document.documentElement.scrollHeight - document.documentElement.clientHeight }));
    evidence.selectAfterEndingOverflow = selOverflow;
    await spawnShot("select-after-ending-touch-phone-844x390.png");
    await qa.tapSelector(page, game.SEL.selectBack);
    let backTitle = true;
    try {
      await game.waitTitle(page, 7000);
    } catch {
      backTitle = false;
    }
    c.check("touch.ending.backToTitle", backTitle, "select-back returned to title");
  } catch (e) {
    c.fail("touch.ending.nav", `error: ${e.message}`);
  }
} else if (botResult && botResult.result !== "ending") {
  c.fail("touch.ending.reached", `ending screen not visible (bot result=${botResult.result})`);
}

/* ---------- events ---------- */
const drained = await qa.drainEvents(page);
const analysis = qa.analyzeEvents(drained);
evidence.events = { requests: drained.requests.length, external: analysis.external, errors: analysis.errors, warnings: analysis.warnings, badStatus: analysis.badStatus, failed: analysis.failed };
c.check("touch.noExternal", analysis.external.length === 0, JSON.stringify(analysis.external));
c.check("touch.noConsoleErrors", analysis.errors.length === 0, JSON.stringify(analysis.errors).slice(0, 600));
c.check("touch.noBadStatus", analysis.badStatus.length === 0, JSON.stringify(analysis.badStatus.map((b) => `${b.status} ${b.url}`)).slice(0, 300));

const summary = c.summary();
evidence.summary = summary;
const evPath = await qa.saveEvidence("playthrough-touch.json", evidence);
console.log("evidence:", evPath);
console.log("RESULT", JSON.stringify({ suite: summary.suite, total: summary.total, passed: summary.passed, failed: summary.failed }));
if (summary.failed > 0) process.exitCode = 1;
