/**
 * 系统与 UI 流程验收（桌面键盘为主）：
 *  - 纯键盘：标题→选角→章节卡/对话→HUD（不借助鼠标）
 *  - 暂停/继续（Esc 与按钮）、暂停时世界冻结、操作说明
 *  - 重开本章（保留档案/节点）、返回标题、标题继续
 *  - 存档刷新继续、4 角色槽位隔离、重新开始确认（保留结局解锁）
 *  - 静音/音量持久化、?reset=1
 *  - 游戏内竖屏提示与恢复
 *  - 无控制台错误/无外部请求
 * 运行：ego-browser nodejs < tests/e2e/systems-ui.mjs
 */
const { pathToFileURL } = await import("node:url");
const qa = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/qa.mjs").href);
const game = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/game.mjs").href);

const task = await qa.openSpace();
const page = task.page("p1");
const c = qa.createChecker("systems-ui");
const evidence = { at: new Date().toISOString(), screenshots: [], states: {} };
const shot = async (name) => {
  const p = await qa.shot(page, name, { dir: "artifacts/qa/systems" });
  evidence.screenshots.push(p);
  return p;
};
const metaOf = async () => {
  const raw = await page.evaluate(() => localStorage.getItem("jp_nightfall_meta_v1"));
  try {
    return JSON.parse(raw || "null");
  } catch {
    return null;
  }
};
const runsOf = async () => {
  return page.evaluate(() => {
    const out = {};
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith("jp_nightfall_run_v1_")) {
        try {
          out[k] = JSON.parse(localStorage.getItem(k));
        } catch {
          out[k] = localStorage.getItem(k);
        }
      }
    }
    return out;
  });
};

/** Open pause with Esc; if that fails, capture diagnostics and retry via the HUD pause button. */
async function openPauseFor(label) {
  await qa.pressKey(page, "Escape");
  await qa.sleep(900);
  let open = await game.isVisible(page, game.SEL.pauseModal);
  let diag = null;
  if (!open) {
    diag = await page.evaluate(() => {
      const s = window.__JP_DEBUG__?.getState?.();
      const vis = [...document.querySelectorAll("[data-testid]")]
        .filter((e) => {
          const r = e.getBoundingClientRect();
          const cs = getComputedStyle(e);
          return r.width > 0 && r.height > 0 && cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.01;
        })
        .map((e) => e.getAttribute("data-testid"));
      return { paused: s?.paused, mode: s?.session?.mode, busy: s?.session?.busy, screen: s?.screen, active: document.activeElement?.getAttribute?.("data-testid") || document.activeElement?.tagName, vis };
    });
    if (await game.isVisible(page, game.SEL.pauseButton)) {
      await game.mouseClickSelector(page, game.SEL.pauseButton);
      await qa.sleep(900);
      open = await game.isVisible(page, game.SEL.pauseModal);
    }
  }
  return { label, open, diag };
}

await game.installAudioProbe(page);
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
  const st = await qa.pageState(page);
  c.fail("ui.boot", `app not ready; visible=${st.testids.map((t) => t.id).join(",") || "(none)"}`);
  const summary = c.summary();
  await qa.saveEvidence("systems-ui.json", { ...evidence, summary });
  process.exitCode = 1;
  throw new Error("app not booted");
}
c.pass("ui.boot", "title ready");

/* =========================================================== 1. 纯键盘开始 */
let selectOk = true;
let kbErr = "";
try {
  await game.keyboardOpenSelect(page, { timeout: 8000 });
} catch (e) {
  selectOk = false;
  kbErr = e.message;
}
c.check("ui.keyboard.titleEnterToSelect", selectOk, selectOk ? "Enter opened select" : `failed: ${kbErr}`);
if (selectOk) {
  await qa.pressKey(page, "1");
  await qa.sleep(250);
  await qa.pressKey(page, "Enter");
  await qa.sleep(300);
  // If still on select, keyboard path failed (do NOT silently click; report the failure).
  let leftSelect = true;
  try {
    await page.waitForFunction(
      () => !document.querySelector('[data-testid="select-screen"]') || document.querySelector('[data-testid="select-screen"]')?.hidden === true,
      undefined,
      { timeout: 6000, polling: 100 },
    );
  } catch {
    leftSelect = false;
  }
  c.check("ui.keyboard.selectStart", leftSelect, leftSelect ? "digit 1 + Enter started grant run" : `still on select; visible=${(await game.visibleTestIds(page)).join(",")}`);
  if (!leftSelect) {
    // fallback so subsequent checks still run; the failed check above records the keyboard issue
    if (await game.isVisible(page, '[data-testid="char-start-grant"]')) {
      await game.mouseClickSelector(page, '[data-testid="char-start-grant"]');
    }
  }
  const hudOk = await game.advanceToHud(page, { mode: "key", timeout: 60000 });
  c.check("ui.keyboard.cardsDialogueToHud", hudOk, hudOk ? "Space advanced cards/dialogue to HUD" : `visible=${(await game.visibleTestIds(page)).join(",")}`);
}

await qa.sleep(700);
let st = await game.getDebugState(page);
evidence.states.start = st;
c.check("ui.game.started", !!st && st.chapter === 1 && st.run?.character === "grant", `state=${JSON.stringify({ screen: st?.screen, chapter: st?.chapter, character: st?.run?.character, hp: st?.hp, phaseId: st?.phaseId })}`);
c.check("ui.game.hpFull", st?.hp === 100, `hp=${st?.hp}`);
const hudSnap0 = await game.hudSnapshot(page);
evidence.states.hud0 = hudSnap0;
c.check("ui.hud.visible", await game.isVisible(page, game.SEL.hud), "hud visible");
c.check("ui.hud.objective", hudSnap0.objective.length > 0, `objective="${hudSnap0.objective.slice(0, 60)}"`);
c.check("ui.hud.pauseBtn", await game.isVisible(page, game.SEL.pauseButton), "pause-button visible");
c.check("ui.desktop.noTouchControls", !hudSnap0.touchVisible, `touch-controls visible=${hudSnap0.touchVisible}`);
const canvasInfo = await page.evaluate(() => {
  const cvs = [...document.querySelectorAll("canvas")];
  return cvs.map((cv) => {
    const r = cv.getBoundingClientRect();
    return { w: cv.width, h: cv.height, cssW: Math.round(r.width), cssH: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y) };
  });
});
evidence.states.canvas = canvasInfo;
c.check("ui.game.canvas", canvasInfo.length >= 1 && canvasInfo.some((cv) => cv.cssW > 800 && cv.cssH > 400), `canvases=${JSON.stringify(canvasInfo)}`);
await shot("game-ch1-start-desktop-1440x900.png");

/* =========================================================== 2. 暂停/继续 + 冻结 */
const posA = await game.getDebugState(page);
await qa.pressKey(page, "Escape");
let pauseOpened = true;
try {
  await game.waitAnyVisible(page, [game.SEL.pauseModal], 5000);
} catch {
  pauseOpened = false;
}
c.check("ui.pause.escOpens", pauseOpened, pauseOpened ? "Esc opened pause-modal" : `visible=${(await game.visibleTestIds(page)).join(",")}`);
if (pauseOpened) {
  await qa.sleep(350);
  const stPaused = await game.getDebugState(page);
  evidence.states.paused = stPaused;
  const pauseSnap = await game.pauseSnapshot(page);
  evidence.states.pauseSnap = pauseSnap;
  c.check("ui.pause.statePaused", stPaused?.paused === true, `state.paused=${stPaused?.paused}`);
  c.check("ui.pause.buttons", ["pause-resume", "pause-restart", "pause-quit", "pause-archives", "pause-volume", "pause-mute"].every((id) => pauseSnap?.testids?.includes(id)), `testids=${(pauseSnap?.testids || []).join(",")}`);
  c.check("ui.pause.nodeList", (pauseSnap?.nodeItems || []).length === 3, `pause-node items=${(pauseSnap?.nodeItems || []).length}`);
  c.check("ui.pause.archiveList", (pauseSnap?.archiveItems || []).length >= 1, `archive-item count=${(pauseSnap?.archiveItems || []).length}`);
  c.check("ui.pause.volumeControl", pauseSnap?.volumeValue !== null && pauseSnap?.volumeValue !== undefined, `volume=${pauseSnap?.volumeValue}`);
  await shot("pause-desktop-1440x900.png");

  // freeze check: holding movement while paused must not move the player
  const beforeFreeze = { x: posA?.x, y: posA?.y };
  await qa.holdKey(page, "d", 600);
  await qa.sleep(200);
  const afterFreeze = await game.getDebugState(page);
  evidence.states.freeze = { before: beforeFreeze, after: { x: afterFreeze?.x, y: afterFreeze?.y }, paused: afterFreeze?.paused };
  c.check("ui.pause.worldFrozen", Math.hypot((afterFreeze?.x ?? 0) - (beforeFreeze.x ?? 0), (afterFreeze?.y ?? 0) - (beforeFreeze.y ?? 0)) < 2, `moved=${Math.hypot((afterFreeze?.x ?? 0) - (beforeFreeze.x ?? 0), (afterFreeze?.y ?? 0) - (beforeFreeze.y ?? 0)).toFixed(2)}`);

  // resume with Esc
  await qa.pressKey(page, "Escape");
  let resumed = true;
  try {
    await game.waitHidden(page, game.SEL.pauseModal, 5000);
  } catch {
    resumed = false;
  }
  await qa.sleep(300);
  const stResumed = await game.getDebugState(page);
  c.check("ui.pause.escResumes", resumed && stResumed?.paused !== true, `modalHidden=${resumed}, paused=${stResumed?.paused}`);
  // movement should work again
  const beforeMove = { x: stResumed?.x, y: stResumed?.y };
  await qa.holdKey(page, "d", 600);
  await qa.sleep(200);
  const afterMove = await game.getDebugState(page);
  const moved = Math.hypot((afterMove?.x ?? 0) - (beforeMove.x ?? 0), (afterMove?.y ?? 0) - (beforeMove.y ?? 0));
  evidence.states.resumeMove = { before: beforeMove, after: { x: afterMove?.x, y: afterMove?.y }, moved };
  c.check("ui.resume.movementWorks", moved > 5, `moved=${moved.toFixed(1)}px`);
}

/* =========================================================== 3. 暂停按钮 + 操作说明 + 继续按钮 */
if (await game.isVisible(page, game.SEL.pauseButton)) {
  await game.mouseClickSelector(page, game.SEL.pauseButton);
  await qa.sleep(400);
  c.check("ui.pause.buttonOpens", await game.isVisible(page, game.SEL.pauseModal), "pause-button opened pause-modal");
  // Help: pause-help button opens the shared 操作说明 modal
  const helpBtn = '[data-testid="pause-help"]';
  let helpClicked = null;
  if (await game.isVisible(page, helpBtn)) {
    await game.mouseClickSelector(page, helpBtn);
    helpClicked = "pause-help";
  }
  evidence.states.helpTrigger = helpClicked;
  if (helpClicked) {
    await qa.sleep(450);
    const helpVisible = await game.isVisible(page, game.SEL.helpModal);
    c.check("ui.help.opens", helpVisible, `help-modal visible=${helpVisible} (trigger=${helpClicked})`);
    if (helpVisible) {
      const helpText = await page.evaluate(() => (document.querySelector('[data-testid="help-modal"]')?.innerText || "").replace(/\s+/g, " ").trim());
      c.check("ui.help.controls", /WASD|移动/.test(helpText) && /J|攻击/.test(helpText) && /Space|闪避/.test(helpText) && /K|技能/.test(helpText) && /E|交互/.test(helpText), `text=${helpText.slice(0, 100)}`);
      await shot("help-desktop-1440x900.png");
      if (await game.isVisible(page, game.SEL.helpClose)) await game.mouseClickSelector(page, game.SEL.helpClose);
      else await qa.pressKey(page, "Escape");
      await qa.sleep(350);
      c.check("ui.help.closes", !(await game.isVisible(page, game.SEL.helpModal)), "help modal hidden after close");
    }
  } else {
    c.fail("ui.help.button", "no 操作说明/help button found in pause modal");
  }
  // resume via button
  if (await game.isVisible(page, game.SEL.pauseResume)) {
    await game.mouseClickSelector(page, game.SEL.pauseResume);
    await qa.sleep(450);
    c.check("ui.pause.resumeButton", !(await game.isVisible(page, game.SEL.pauseModal)), "pause-resume closed pause modal");
  } else {
    c.fail("ui.pause.resumeButton", "pause-resume not visible");
  }
}

/* =========================================================== 4. 重开本章（保留档案/节点） */
// Set some state through debug hooks, wait for autosave, then restart chapter from pause.
await qa.debugCall(page, "setNodes", [true, false, false]);
await qa.debugCall(page, "setArchives", ["ch1-1", "ch1-2"]);
await qa.sleep(900);
const preRestart = await game.getDebugState(page);
evidence.states.preRestart = { chapter: preRestart?.chapter, nodes: preRestart?.run?.personalNodes, archives: preRestart?.run?.archives };
const pauseForRestart = await openPauseFor("restart");
evidence.states.pauseForRestart = pauseForRestart;
c.check("ui.pause.reopenForRestart", pauseForRestart.open, pauseForRestart.open ? "Esc reopened pause" : `Esc failed to reopen pause; diag=${JSON.stringify(pauseForRestart.diag).slice(0, 300)}`);
if (pauseForRestart.open && (await game.isVisible(page, game.SEL.pauseRestart))) {
  await game.mouseClickSelector(page, game.SEL.pauseRestart);
  await qa.sleep(400);
  // pause-restart opens pause-confirm (确认重开本章)
  const restartConfirm = await game.isVisible(page, '[data-testid="pause-confirm"]');
  evidence.states.restartConfirm = restartConfirm;
  if (restartConfirm) {
    await game.confirmIfOpen(page, { accept: true });
    await qa.sleep(400);
  }
  // may show chapter card again
  await game.advanceToHud(page, { mode: "mouse", timeout: 30000 });
  await qa.sleep(900);
  const afterRestart = await game.getDebugState(page);
  evidence.states.afterRestart = { chapter: afterRestart?.chapter, hp: afterRestart?.hp, phaseId: afterRestart?.phaseId, nodes: afterRestart?.run?.personalNodes, archives: afterRestart?.run?.archives, x: afterRestart?.x, y: afterRestart?.y };
  c.check("ui.restart.sameChapter", afterRestart?.chapter === 1, `chapter=${afterRestart?.chapter}`);
  c.check("ui.restart.hpFull", afterRestart?.hp === 100, `hp=${afterRestart?.hp}`);
  c.check("ui.restart.nodesKept", JSON.stringify(afterRestart?.run?.personalNodes) === JSON.stringify([true, false, false]), `nodes=${JSON.stringify(afterRestart?.run?.personalNodes)}`);
  c.check("ui.restart.archivesKept", JSON.stringify((afterRestart?.run?.archives || []).slice().sort()) === JSON.stringify(["ch1-1", "ch1-2"]), `archives=${JSON.stringify(afterRestart?.run?.archives)}`);
  c.check("ui.restart.backAtStart", afterRestart?.phaseId !== undefined, `phaseId=${afterRestart?.phaseId}`);
  c.check("ui.restart.hudVisible", await game.isVisible(page, game.SEL.hud), "HUD visible after restart");
} else {
  c.fail("ui.restart.button", "pause-restart not visible");
}

/* =========================================================== 5. 返回标题 + 标题继续 + 刷新继续 */
const pauseForQuit = await openPauseFor("quit");
evidence.states.pauseForQuit = pauseForQuit;
c.check("ui.pause.reopenForQuit", pauseForQuit.open, pauseForQuit.open ? "Esc reopened pause" : `Esc failed to reopen pause; diag=${JSON.stringify(pauseForQuit.diag).slice(0, 300)}`);
if (pauseForQuit.open && (await game.isVisible(page, game.SEL.pauseQuit))) {
  await game.mouseClickSelector(page, game.SEL.pauseQuit);
  await qa.sleep(400);
  // pause-quit opens pause-confirm (确认返回标题)
  if (await game.isVisible(page, '[data-testid="pause-confirm"]')) {
    await game.confirmIfOpen(page, { accept: true });
    await qa.sleep(400);
  }
  let toTitle = true;
  try {
    await game.waitTitle(page, 8000);
  } catch {
    toTitle = false;
  }
  await qa.sleep(300);
  c.check("ui.quit.toTitle", toTitle, toTitle ? "pause-quit returned to title" : `visible=${(await game.visibleTestIds(page)).join(",")}`);
  const contVisible = await game.isVisible(page, game.SEL.titleContinue);
  c.check("ui.quit.titleContinueShown", contVisible, `title-continue visible=${contVisible}`);
  if (contVisible) {
    await game.mouseClickSelector(page, game.SEL.titleContinue);
    let selOk = true;
    try {
      await game.waitSelect(page, 7000);
    } catch {
      selOk = false;
    }
    c.check("ui.continue.opensSelect", selOk, selOk ? "title continue opened select" : `visible=${(await game.visibleTestIds(page)).join(",")}`);
    if (selOk) {
      const contGrant = await game.isVisible(page, '[data-testid="char-continue-grant"]');
      c.check("ui.continue.slotAction", contGrant, `char-continue-grant visible=${contGrant}`);
      if (contGrant) {
        await game.mouseClickSelector(page, '[data-testid="char-continue-grant"]');
        const hud = await game.advanceToHud(page, { mode: "mouse", timeout: 30000 });
        await qa.sleep(700);
        const resumed = await game.getDebugState(page);
        evidence.states.continued = { chapter: resumed?.chapter, nodes: resumed?.run?.personalNodes, archives: resumed?.run?.archives, phaseId: resumed?.phaseId };
        c.check("ui.continue.resumes", hud && resumed?.run?.character === "grant", `hud=${hud}, character=${resumed?.run?.character}`);
        c.check("ui.continue.nodesKept", JSON.stringify(resumed?.run?.personalNodes) === JSON.stringify([true, false, false]), `nodes=${JSON.stringify(resumed?.run?.personalNodes)}`);
        c.check("ui.continue.archivesKept", JSON.stringify((resumed?.run?.archives || []).slice().sort()) === JSON.stringify(["ch1-1", "ch1-2"]), `archives=${JSON.stringify(resumed?.run?.archives)}`);
      }
    }
  }

  // reload → title continue → resume again
  if (toTitle) {
    await page.reload({ waitUntil: "load" });
    await game.waitTitle(page, 12000);
    await qa.sleep(400);
    const cont2 = await game.isVisible(page, game.SEL.titleContinue);
    c.check("ui.reload.titleContinuePersists", cont2, `title-continue visible=${cont2}`);
    if (cont2) {
      await game.mouseClickSelector(page, game.SEL.titleContinue);
      await game.waitSelect(page, 7000);
      await qa.sleep(300);
      const runs = await runsOf();
      evidence.states.runsBeforeContinue = runs;
      if (await game.isVisible(page, '[data-testid="char-continue-grant"]')) {
        await game.mouseClickSelector(page, '[data-testid="char-continue-grant"]');
        const hud = await game.advanceToHud(page, { mode: "mouse", timeout: 30000 });
        await qa.sleep(700);
        const resumed = await game.getDebugState(page);
        c.check("ui.reload.resumes", hud && resumed?.run?.character === "grant", `hud=${hud}, character=${resumed?.run?.character}`);
        c.check("ui.reload.nodesKept", JSON.stringify(resumed?.run?.personalNodes) === JSON.stringify([true, false, false]), `nodes=${JSON.stringify(resumed?.run?.personalNodes)}`);
        c.check("ui.reload.archivesKept", JSON.stringify((resumed?.run?.archives || []).slice().sort()) === JSON.stringify(["ch1-1", "ch1-2"]), `archives=${JSON.stringify(resumed?.run?.archives)}`);
      }
      await shot("game-resumed-after-reload-desktop-1440x900.png");
    }
  }
} else {
  c.fail("ui.quit.button", "pause-quit not visible");
}

/* =========================================================== 6. 槽位隔离 + 重新开始确认（保留结局解锁） */
// Create a sattler run in chapter 2 via debug hook; keep grant slot intact.
try {
  await qa.debugCall(page, "returnToTitle");
  await game.waitTitle(page, 8000);
  await qa.sleep(300);
  await game.debugStartRun(page, "sattler", { chapter: 2, personalNodes: [true, false, false], archives: ["ch1-1", "ch2-1"], skipCards: true });
  await qa.sleep(800);
  const sat = await game.getDebugState(page);
  c.check("ui.slots.sattlerStarted", sat?.chapter === 2 && sat?.run?.character === "sattler", `chapter=${sat?.chapter}, char=${sat?.run?.character}`);
  // Unlock a card for display, then quit to title and verify both slots in select
  await qa.debugCall(page, "returnToTitle");
  await game.waitTitle(page, 8000);
  await qa.sleep(400);
  const runs = await runsOf();
  evidence.states.twoSlots = runs;
  c.check("ui.slots.twoRunsStored", Object.keys(runs).length === 2 && !!runs["jp_nightfall_run_v1_grant"] && !!runs["jp_nightfall_run_v1_sattler"], `keys=${Object.keys(runs).join(",")}`);
  await game.mouseClickSelector(page, game.SEL.titleContinue);
  await game.waitSelect(page, 7000);
  await qa.sleep(500);
  // Actions live in the detail panel of the selected character: verify each saved slot exposes 继续/重新开始.
  const contSattlerDefault = await game.isVisible(page, '[data-testid="char-continue-sattler"]');
  const restartSattler = await game.isVisible(page, '[data-testid="char-restart-sattler"]');
  await game.mouseClickSelector(page, '[data-testid="char-card-grant"]');
  await qa.sleep(600);
  const contGrant = await game.isVisible(page, '[data-testid="char-continue-grant"]');
  const restartGrant = await game.isVisible(page, '[data-testid="char-restart-grant"]');
  await shot("select-continue-two-slots-desktop-1440x900.png");
  c.check("ui.slots.grantContinueAction", contGrant && restartGrant, `grant continue=${contGrant}, restart=${restartGrant}`);
  c.check("ui.slots.sattlerContinueAction", contSattlerDefault && restartSattler, `sattler continue=${contSattlerDefault}, restart=${restartSattler}`);
  // Select sattler again, then continue sattler → chapter 2 state
  await game.mouseClickSelector(page, '[data-testid="char-card-sattler"]');
  await qa.sleep(600);
  const contSattler = await game.isVisible(page, '[data-testid="char-continue-sattler"]');
  if (contSattler) {
    await game.mouseClickSelector(page, '[data-testid="char-continue-sattler"]');
    await game.advanceToHud(page, { mode: "mouse", timeout: 30000 });
    await qa.sleep(700);
    const s = await game.getDebugState(page);
    c.check("ui.slots.sattlerContinue", s?.run?.character === "sattler" && s?.chapter === 2, `char=${s?.run?.character}, chapter=${s?.chapter}`);
    c.check("ui.slots.sattlerArchives", JSON.stringify((s?.run?.archives || []).slice().sort()) === JSON.stringify(["ch1-1", "ch2-1"]), `archives=${JSON.stringify(s?.run?.archives)}`);
  }
  // Back to title, open select, restart grant: confirm cancel then confirm ok
  await qa.debugCall(page, "returnToTitle");
  await game.waitTitle(page, 8000);
  await qa.sleep(300);
  // Ensure ending unlock exists to prove restart keeps meta
  await qa.debugCall(page, "showEnding", "grant", "dawn");
  await game.waitEnding(page, 10000);
  await qa.sleep(400);
  await qa.debugCall(page, "returnToTitle");
  await game.waitTitle(page, 8000);
  await qa.sleep(400);
  await game.mouseClickSelector(page, game.SEL.titleContinue);
  await game.waitSelect(page, 7000);
  await qa.sleep(400);
  if (await game.isVisible(page, '[data-testid="char-restart-grant"]')) {
    await game.mouseClickSelector(page, '[data-testid="char-restart-grant"]');
    await qa.sleep(400);
    const confirmVisible = await game.isVisible(page, '[data-testid="select-confirm"]');
    c.check("ui.restartConfirm.opens", confirmVisible, `select-confirm visible=${confirmVisible}`);
    if (confirmVisible) {
      await shot("select-restart-confirm-desktop-1440x900.png");
      // cancel first
      if (await game.isVisible(page, '[data-testid="select-confirm-cancel"]')) await game.mouseClickSelector(page, '[data-testid="select-confirm-cancel"]');
      await qa.sleep(400);
      c.check("ui.restartConfirm.cancel", !(await game.isVisible(page, '[data-testid="select-confirm"]')), "cancel closed confirm");
      // reopen and confirm
      await game.mouseClickSelector(page, '[data-testid="char-restart-grant"]');
      await qa.sleep(400);
      if (await game.isVisible(page, '[data-testid="select-confirm-ok"]')) await game.mouseClickSelector(page, '[data-testid="select-confirm-ok"]');
      await qa.sleep(500);
      const hud = await game.advanceToHud(page, { mode: "mouse", timeout: 30000 });
      await qa.sleep(800);
      const fresh = await game.getDebugState(page);
      evidence.states.afterConfirmRestart = { chapter: fresh?.chapter, nodes: fresh?.run?.personalNodes, archives: fresh?.run?.archives, hp: fresh?.hp };
      c.check("ui.restartConfirm.startsFresh", hud && fresh?.chapter === 1 && JSON.stringify(fresh?.run?.personalNodes) === JSON.stringify([false, false, false]) && (fresh?.run?.archives || []).length === 0, `chapter=${fresh?.chapter}, nodes=${JSON.stringify(fresh?.run?.personalNodes)}, archives=${JSON.stringify(fresh?.run?.archives)}`);
      const meta = await metaOf();
      c.check("ui.restartConfirm.keepsUnlocks", meta?.endings?.grant?.dawn === true, `meta.endings.grant=${JSON.stringify(meta?.endings?.grant)}`);
      // sattler slot must remain untouched
      const runsAfter = await runsOf();
      c.check("ui.restartConfirm.otherSlotIntact", !!runsAfter["jp_nightfall_run_v1_sattler"] && runsAfter["jp_nightfall_run_v1_sattler"].chapter === 2, `sattler=${JSON.stringify(runsAfter["jp_nightfall_run_v1_sattler"]?.chapter)}`);
    }
  } else {
    c.fail("ui.restartConfirm.button", "char-restart-grant not visible");
  }
} catch (e) {
  c.fail("ui.slots.flow", `error: ${e.message}`);
}

/* =========================================================== 7. 静音/音量持久化 */
try {
  await qa.debugCall(page, "returnToTitle");
  await game.waitTitle(page, 8000);
  await qa.sleep(350);
  // mute via title sound button
  const pressedBefore = await page.evaluate(() => document.querySelector('[data-testid="title-sound"]')?.getAttribute("aria-pressed"));
  await game.mouseClickSelector(page, game.SEL.titleSound);
  await qa.sleep(400);
  const metaMuted = await metaOf();
  c.check("ui.mute.titleToggle", (await page.evaluate(() => document.querySelector('[data-testid="title-sound"]')?.getAttribute("aria-pressed"))) !== pressedBefore, `pressed ${pressedBefore} → ${await page.evaluate(() => document.querySelector('[data-testid="title-sound"]')?.getAttribute("aria-pressed"))}`);
  c.check("ui.mute.metaPersisted", metaMuted?.muted === true, `meta.muted=${metaMuted?.muted}`);
  await page.reload({ waitUntil: "load" });
  await game.waitTitle(page, 12000);
  await qa.sleep(500);
  const afterReload = await page.evaluate(() => ({ pressed: document.querySelector('[data-testid="title-sound"]')?.getAttribute("aria-pressed"), label: document.querySelector('[data-testid="title-sound"]')?.innerText?.trim() }));
  c.check("ui.mute.persistsAfterReload", afterReload.pressed === "true", `pressed=${afterReload.pressed}, label=${afterReload.label}`);
  // volume via pause slider
  await game.mouseClickSelector(page, game.SEL.titleSound); // unmute first
  await qa.sleep(350);
  await game.debugStartRun(page, "grant", { chapter: 1, skipCards: true });
  await qa.sleep(600);
  await qa.pressKey(page, "Escape");
  await game.waitAnyVisible(page, [game.SEL.pauseModal], 5000);
  await qa.sleep(400);
  const volSet = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="pause-volume"]');
    if (!el) return null;
    // Slider is 0–100 in the UI; main.setVolume maps it to 0..1 in meta.
    const next = 35;
    const proto = Object.getPrototypeOf(el);
    const desc = Object.getOwnPropertyDescriptor(proto, "value");
    if (desc?.set) desc.set.call(el, String(next));
    else el.value = String(next);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return el.value;
  });
  await qa.sleep(500);
  const metaVol = await metaOf();
  evidence.states.volume = { sliderValue: volSet, metaVolume: metaVol?.volume };
  c.check("ui.volume.sliderUpdatesMeta", volSet === "35" && metaVol?.volume !== undefined && Math.abs(metaVol.volume - 0.35) < 0.02, `slider=${volSet}, meta.volume=${metaVol?.volume}`);
  // resume and reload; volume persists
  if (await game.isVisible(page, game.SEL.pauseResume)) await game.mouseClickSelector(page, game.SEL.pauseResume);
  await qa.sleep(400);
  await page.reload({ waitUntil: "load" });
  await game.waitTitle(page, 12000);
  await qa.sleep(400);
  const metaVol2 = await metaOf();
  c.check("ui.volume.persistsAfterReload", metaVol2?.volume !== undefined && Math.abs(metaVol2.volume - 0.35) < 0.02, `meta.volume=${metaVol2?.volume}`);
  // restore default volume 0.8 for later tests
  await page.evaluate(() => {
    const m = JSON.parse(localStorage.getItem("jp_nightfall_meta_v1") || "{}");
    m.volume = 0.8;
    localStorage.setItem("jp_nightfall_meta_v1", JSON.stringify(m));
  });
} catch (e) {
  c.fail("ui.mute.flow", `error: ${e.message}`);
}

/* =========================================================== 8. ?reset=1 清空全部 */
try {
  await qa.gotoGame(page, { query: "?reset=1" });
  await game.waitTitle(page, 12000);
  await qa.sleep(500);
  const keys = await page.evaluate(() => Object.keys(localStorage));
  const runs = await runsOf();
  const meta = await metaOf();
  evidence.states.afterReset = { keys, runs: Object.keys(runs), meta };
  c.check("ui.reset.clearsRuns", Object.keys(runs).length === 0, `run keys=${Object.keys(runs).join(",") || "(none)"}`);
  c.check("ui.reset.clearsMeta", meta === null || (meta?.muted === false && meta?.volume === 0.8 && !meta?.endings?.grant?.dawn), `meta=${JSON.stringify(meta)}`);
  c.check("ui.reset.titleNoContinue", !(await game.isVisible(page, game.SEL.titleContinue)), "title-continue hidden after reset");
  c.check("ui.reset.urlClean", !(await page.url()).includes("reset=1"), `url=${await page.url()}`);
  // fresh start available
  await qa.pressKey(page, "Enter");
  await game.waitSelect(page, 7000);
  await qa.sleep(300);
  c.check("ui.reset.canStartFresh", await game.isVisible(page, '[data-testid="char-start-grant"]'), "char-start-grant visible after reset");
  await shot("select-fresh-after-reset-desktop-1440x900.png");
} catch (e) {
  c.fail("ui.reset.flow", `error: ${e.message}`);
}

/* =========================================================== 9. 游戏内竖屏提示 */
try {
  await qa.applyViewport(page, "phone");
  await qa.gotoGame(page, { query: "?touch=1&reset=1" });
  await game.waitTitle(page, 12000);
  await qa.sleep(400);
  await game.debugStartRun(page, "grant", { chapter: 1, skipCards: true });
  await qa.sleep(1000);
  const touchHud = await game.hudSnapshot(page);
  c.check("ui.touch.controlsVisible", touchHud.touchVisible, `touch-controls visible=${touchHud.touchVisible}`);
  await shot("game-touch-controls-phone-844x390.png");
  // Rotate to portrait: orientation hint should appear; game should not accept/advance while blocked.
  await qa.applyViewport(page, "portrait");
  await qa.sleep(700);
  let hint = true;
  try {
    await game.waitVisible(page, game.SEL.orientation, 5000);
  } catch {
    hint = false;
  }
  c.check("ui.orientation.inGameHint", hint, hint ? "orientation-hint shown in portrait" : `visible=${(await game.visibleTestIds(page)).join(",")}`);
  if (hint) {
    await shot("orientation-ingame-phone-390x844.png");
    const stPortrait = await game.getDebugState(page);
    evidence.states.portraitBlocked = { paused: stPortrait?.paused, screen: stPortrait?.screen };
  }
  // Rotate back to landscape: hint disappears, game still playable
  await qa.applyViewport(page, "phone");
  await qa.sleep(900);
  let hintGone = true;
  try {
    await game.waitHidden(page, game.SEL.orientation, 5000);
  } catch {
    hintGone = false;
  }
  c.check("ui.orientation.clearsOnLandscape", hintGone, hintGone ? "orientation-hint hidden after landscape" : "still visible");
  const backState = await game.getDebugState(page);
  c.check("ui.orientation.gameStillAlive", backState?.screen !== undefined && backState?.hp > 0, `screen=${backState?.screen}, hp=${backState?.hp}`);
  await shot("game-landscape-restored-phone-844x390.png");
} catch (e) {
  c.fail("ui.orientation.flow", `error: ${e.message}`);
}

/* =========================================================== events */
const drained = await qa.drainEvents(page);
const analysis = qa.analyzeEvents(drained);
evidence.events = { requests: drained.requests.length, external: analysis.external, errors: analysis.errors, warnings: analysis.warnings, badStatus: analysis.badStatus, failed: analysis.failed };
c.check("ui.noExternal", analysis.external.length === 0, JSON.stringify(analysis.external));
c.check("ui.noConsoleErrors", analysis.errors.length === 0, JSON.stringify(analysis.errors).slice(0, 500));
c.check("ui.noBadStatus", analysis.badStatus.length === 0, JSON.stringify(analysis.badStatus.map((b) => `${b.status} ${b.url}`)).slice(0, 300));

const summary = c.summary();
evidence.summary = summary;
const evPath = await qa.saveEvidence("systems-ui.json", evidence);
console.log("evidence:", evPath);
console.log("RESULT", JSON.stringify({ suite: summary.suite, total: summary.total, passed: summary.passed, failed: summary.failed }));
if (summary.failed > 0) process.exitCode = 1;
