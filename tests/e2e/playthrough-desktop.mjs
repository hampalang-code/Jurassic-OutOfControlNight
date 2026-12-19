/**
 * 桌面纯键盘完整通关（grant，真实 UI 开始 → 三章 → 结局）：
 *  - 标题 Enter → 选角 1 + Enter → 章节卡/对话 Space → HUD（全程不点鼠标）
 *  - 三章流程：真实移动（WASD）、真实 E 交互（档案/节点/电闸/终端/登船）、真实按键推进章节
 *    （长距离仅用调试钩子 teleport 定位；若某阶段无法推进才回退 advancePhase，并记录）
 *  - 校验：三章遍历、3/3 专属节点、9/9 档案、黎明结局、结局页统计与按钮、再玩一次
 *  - 若开发期 Vite HMR 刷新打断，自动从标题重试（记录 attempt）
 * 运行：ego-browser nodejs < tests/e2e/playthrough-desktop.mjs
 */
const { pathToFileURL } = await import("node:url");
const qa = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/qa.mjs").href);
const game = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/game.mjs").href);
const play = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/play.mjs").href);

const task = await qa.openSpace();
const page = task.page("p1");
const c = qa.createChecker("playthrough-desktop");
const evidence = { at: new Date().toISOString(), screenshots: [], chapters: [], attempts: [] };
const content = await game.loadContentExpectations();
const expectedDawn = content.endings.find((e) => e.character === "grant" && e.tier === "dawn");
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

let botResult = null;
let startInfo = null;
let audioInfo = null;
let attemptErrors = [];

for (let attempt = 1; attempt <= 4 && !botResult; attempt += 1) {
  evidence.attempts.push({ attempt, at: new Date().toISOString() });
  try {
    await qa.applyViewport(page, "desktop");
    await qa.resetStorage(page, { query: "?reset=1" });
    await game.waitAppReady(page, 12000);
    await game.waitTitle(page, 10000);
    await qa.sleep(600);

    /* ---------- 纯键盘：标题 → 选角 → 角色 → HUD ---------- */
    await game.keyboardOpenSelect(page, { timeout: 8000 });
    await qa.sleep(350);
    await qa.pressKey(page, "1");
    await qa.sleep(320);
    await qa.pressKey(page, "Enter");
    await qa.sleep(420);
    // verify we left the select screen without mouse
    await page.waitForFunction(
      () => {
        const el = document.querySelector('[data-testid="select-screen"]');
        return !el || el.hidden || getComputedStyle(el).display === "none";
      },
      undefined,
      { timeout: 6000, polling: 100 },
    );
    const hudReached = await game.advanceToHud(page, { mode: "key", timeout: 90000 });
    if (!hudReached) throw new Error("Space did not advance cards/dialogue to HUD");
    await qa.sleep(900);
    const s0 = await game.getDebugState(page);
    if (!(s0?.run?.character === "grant" && s0?.chapter === 1 && s0?.hp === 100)) {
      throw new Error(`unexpected start state: chapter=${s0?.chapter}, char=${s0?.run?.character}, hp=${s0?.hp}, phase=${s0?.phaseId}`);
    }
    startInfo = { character: s0.run.character, chapter: s0.chapter, phaseId: s0.phaseId, hp: s0.hp };
    audioInfo = await game.audioState(page);
    await spawnShot("ch1-start-desktop-1440x900.png");
    await page.evaluate(() => {
      window.__QA_ATTEMPT__ = "desktop";
    });

    /* ---------- 自动通关（真实输入） ---------- */
    const res = await play.playWithBot(page, {
      mode: "key",
      maxMs: 300000,
      onNewPhase: async (s, rec) => {
        evidence.chapters.push({ chapter: s.chapter, phaseId: s.phaseId, label: rec.phaseLabel, enemies: rec.enemies });
        try {
          await spawnShot(`ch${s.chapter}-${s.phaseId}-desktop-1440x900.png`);
        } catch {
          /* ignore screenshot errors */
        }
      },
    });
    const sameDoc = await page.evaluate(() => window.__QA_ATTEMPT__ === "desktop").catch(() => false);
    if (!sameDoc) throw new Error("page reloaded during playthrough (dev HMR)");
    if (res.result !== "ending") throw new Error(`bot result=${res.result}; chapters=${JSON.stringify(res.chapters)}; last=${JSON.stringify(res.lastState)}`);
    botResult = res;
  } catch (e) {
    attemptErrors.push({ attempt, error: e.message });
    evidence.attemptErrors = attemptErrors;
    try {
      await qa.resetStorage(page, { query: "?reset=1" });
    } catch {
      /* ignore */
    }
    await qa.sleep(700);
  }
}

c.check("play.keyboard.startAndHud", !!botResult, botResult ? `attempt ${evidence.attempts.length}: keyboard-only start reached HUD` : `failed: ${JSON.stringify(attemptErrors)}`);
if (startInfo) {
  evidence.start = startInfo;
  c.check("play.startState", startInfo.character === "grant" && startInfo.chapter === 1 && startInfo.hp === 100 && startInfo.phaseId === "jungle", JSON.stringify(startInfo));
  evidence.audio = audioInfo;
  c.check("play.audio.unlocked", !!audioInfo && audioInfo.count > 0 && audioInfo.running, `contexts=${audioInfo?.count}, running=${audioInfo?.running}`);
}

if (botResult) {
  const bs = {
    result: botResult.result,
    chapters: botResult.chapters,
    fallbacks: botResult.fallbacks,
    deaths: botResult.deaths,
    phases: botResult.phases,
    actionSummary: {
      total: botResult.actions.length,
      interactions: botResult.actions.filter((a) => a.type === "interact").length,
      nodeReal: botResult.actions.filter((a) => a.type === "interact" && a.kind === "node" && a.method !== "debug" && a.ok !== false).length,
      archiveReal: uniqueReal(botResult.actions, "archive").size,
      mainReal: uniqueReal(botResult.actions, "main").size,
      nodeChapters: botResult.actions.filter((a) => a.type === "interact" && a.kind === "node" && a.method !== "debug" && a.ok !== false).map((a) => a.id),
      archiveIds: [...uniqueReal(botResult.actions, "archive")],
      mainIds: [...uniqueReal(botResult.actions, "main")],
      debugFallbacks: botResult.actions.filter((a) => a.fallback || a.type === "advancePhaseFallback").length,
      walkActions: botResult.actions.filter((a) => a.type === "walk").length,
    },
    actions: botResult.actions,
  };
  evidence.bot = bs;
  c.check("play.bot.reachedEnding", botResult.result === "ending", `result=${botResult.result}; chapters=${JSON.stringify(botResult.chapters)}; deaths=${botResult.deaths}`);
  c.check("play.bot.threeChapters", [1, 2, 3].every((ch) => botResult.chapters.includes(ch)), `chapters=${JSON.stringify(botResult.chapters)}`);
  c.check("play.bot.noDebugFallback", botResult.fallbacks === 0, `fallbacks=${botResult.fallbacks} (${JSON.stringify(botResult.actions.filter((a) => a.fallback || a.type === "advancePhaseFallback"))})`);
  // Count unique REAL (walk+E) interaction targets. E triggers the nearest enabled interactable, so the
  // action log is attributed to the actual target (see lib/play.mjs approachAndInteract).
  c.check("play.bot.realNodes", bs.actionSummary.nodeReal === 3, `real node interactions=${bs.actionSummary.nodeReal} (${bs.actionSummary.nodeChapters.join(",")})`);
  c.check("play.bot.realArchives", bs.actionSummary.archiveReal === 9, `real archive targets=${bs.actionSummary.archiveReal} (${bs.actionSummary.archiveIds.join(",")})`);
  c.check("play.bot.realMain", bs.actionSummary.mainReal >= 10, `real main targets=${bs.actionSummary.mainReal} (${bs.actionSummary.mainIds.join(",")})`);
  c.check("play.bot.realInteractions", bs.actionSummary.interactions >= 21, `real interactions=${bs.actionSummary.interactions} (expect >= 21: 3 nodes + 9 archives + >= 9 main)`);
} else {
  c.fail("play.bot.reachedEnding", `playthrough failed after attempts: ${JSON.stringify(attemptErrors)}`);
}

/* ---------- 结局校验 ---------- */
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
  c.check("play.ending.title", !!expectedDawn && (snap?.heading === expectedDawn.title || (snap?.text || "").includes(expectedDawn.title)), `heading="${snap?.heading}", expected="${expectedDawn?.title}"`);
  c.check("play.ending.dawn", /黎明/.test(snap?.text || ""), "tier text includes 黎明");
  c.check("play.ending.nodes3of3", /3 \/ 3/.test(snap?.text || ""), `ending text includes "3 / 3"`);
  c.check("play.ending.archives9of9", /9 \/ 9/.test(snap?.text || ""), `ending text includes "9 / 9"`);
  c.check("play.ending.buttons", ["ending-replay", "ending-select", "ending-title"].every((id) => snap?.testids?.includes(id)), `testids=${(snap?.testids || []).filter((t) => t.startsWith("ending-")).join(",")}`);
  const metaRaw = await page.evaluate(() => localStorage.getItem("jp_nightfall_meta_v1"));
  let meta = null;
  try {
    meta = JSON.parse(metaRaw || "null");
  } catch {
    /* ignore */
  }
  evidence.meta = meta;
  c.check("play.ending.metaUnlock", meta?.endings?.grant?.dawn === true, `meta.endings.grant=${JSON.stringify(meta?.endings?.grant)}`);
  await spawnShot("ending-grant-dawn-desktop-1440x900.png");
  await spawnShot("ending-grant-dawn-desktop-1440x900.png", "docs/screenshots");

  // 结局页「再玩一次」→ 新一局
  try {
    await game.mouseClickSelector(page, game.SEL.endingReplay);
    await qa.sleep(700);
    const hud = await game.advanceToHud(page, { mode: "mouse", timeout: 40000 });
    await qa.sleep(900);
    const fresh = await game.getDebugState(page);
    evidence.replay = { hud, chapter: fresh?.chapter, character: fresh?.run?.character, nodes: fresh?.run?.personalNodes, archives: fresh?.run?.archives };
    c.check("play.replay.startsFresh", hud && fresh?.chapter === 1 && fresh?.run?.character === "grant", `hud=${hud}, chapter=${fresh?.chapter}, char=${fresh?.run?.character}`);
    c.check("play.replay.resetProgress", JSON.stringify(fresh?.run?.personalNodes) === JSON.stringify([false, false, false]) && (fresh?.run?.archives || []).length === 0, `nodes=${JSON.stringify(fresh?.run?.personalNodes)}, archives=${JSON.stringify(fresh?.run?.archives)}`);
    c.check("play.replay.keepsUnlocks", (await page.evaluate(() => localStorage.getItem("jp_nightfall_meta_v1") || "")).includes('"dawn":true'), "meta keeps unlocked dawn ending");
    await spawnShot("replay-new-run-desktop-1440x900.png");
  } catch (e) {
    c.fail("play.replay.flow", `error: ${e.message}`);
  }
} else if (botResult) {
  c.fail("play.ending.reached", "ending screen not visible after successful bot run");
}

/* ---------- events ---------- */
const drained = await qa.drainEvents(page);
const analysis = qa.analyzeEvents(drained);
evidence.events = { requests: drained.requests.length, external: analysis.external, errors: analysis.errors, warnings: analysis.warnings, badStatus: analysis.badStatus, failed: analysis.failed };
c.check("play.noExternal", analysis.external.length === 0, JSON.stringify(analysis.external));
c.check("play.noConsoleErrors", analysis.errors.length === 0, JSON.stringify(analysis.errors).slice(0, 600));
c.check("play.noBadStatus", analysis.badStatus.length === 0, JSON.stringify(analysis.badStatus.map((b) => `${b.status} ${b.url}`)).slice(0, 300));

const summary = c.summary();
evidence.summary = summary;
const evPath = await qa.saveEvidence("playthrough-desktop.json", evidence);
console.log("evidence:", evPath);
console.log("RESULT", JSON.stringify({ suite: summary.suite, total: summary.total, passed: summary.passed, failed: summary.failed, attempts: evidence.attempts.length }));
if (summary.failed > 0) process.exitCode = 1;
