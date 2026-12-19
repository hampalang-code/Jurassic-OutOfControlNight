/**
 * Game-specific QA flow helpers for 《侏罗纪公园：失控之夜》.
 * Builds on ./qa.mjs. Selectors follow the data-testid contract in task-5 + lead message:
 *   title-* / char-card-* / char-start-* / char-continue-* / char-restart-* / select-back / select-confirm
 *   chapter-continue / dialogue-box / dialogue-next / dialogue-skip
 *   hud / objective-text / interact-prompt / pause-button / radio-subtitle / waypoint-arrow
 *   touch-controls / btn-attack / btn-dodge / btn-skill / btn-interact / joystick
 *   pause-modal / pause-resume / pause-restart / pause-quit / pause-archives / pause-volume / pause-mute / pause-node-<i>
 *   ending-screen / ending-card / ending-replay / ending-select / ending-title / ending-heading
 *   orientation-hint / archive-item-<id>
 */
import * as qa from "./qa.mjs";

export const { sleep, isVisible, waitVisible, waitHidden, waitAnyVisible, getRect, hitTest, pressKey, holdKey, tapSelector, holdSelector, joystick, mouseClickSelector, shot, pageState, readStorage } = qa;

export const SEL = {
  title: '[data-testid="title-screen"]',
  titleStart: '[data-testid="title-start"]',
  titleContinue: '[data-testid="title-continue"]',
  titleCredits: '[data-testid="title-credits"]',
  titleSound: '[data-testid="title-sound"]',
  creditsModal: '[data-testid="credits-modal"]',
  creditsClose: '[data-testid="credits-close"]',
  helpModal: '[data-testid="help-modal"]',
  helpClose: '[data-testid="help-close"]',
  orientation: '[data-testid="orientation-hint"]',
  selectBack: '[data-testid="select-back"]',
  selectConfirm: '[data-testid="select-confirm"]',
  chapterContinue: '[data-testid="chapter-continue"]',
  dialogueBox: '[data-testid="dialogue-box"]',
  dialogueNext: '[data-testid="dialogue-next"]',
  dialogueSkip: '[data-testid="dialogue-skip"]',
  hud: '[data-testid="hud"]',
  objective: '[data-testid="objective-text"]',
  interactPrompt: '[data-testid="interact-prompt"]',
  pauseButton: '[data-testid="pause-button"]',
  radioSubtitle: '[data-testid="radio-subtitle"]',
  waypointArrow: '[data-testid="waypoint-arrow"]',
  touchControls: '[data-testid="touch-controls"]',
  btnAttack: '[data-testid="btn-attack"]',
  btnDodge: '[data-testid="btn-dodge"]',
  btnSkill: '[data-testid="btn-skill"]',
  btnInteract: '[data-testid="btn-interact"]',
  joystick: '[data-testid="joystick"]',
  pauseModal: '[data-testid="pause-modal"]',
  pauseResume: '[data-testid="pause-resume"]',
  pauseRestart: '[data-testid="pause-restart"]',
  pauseQuit: '[data-testid="pause-quit"]',
  pauseArchives: '[data-testid="pause-archives"]',
  pauseVolume: '[data-testid="pause-volume"]',
  pauseMute: '[data-testid="pause-mute"]',
  ending: '[data-testid="ending-screen"]',
  endingCard: '[data-testid="ending-card"]',
  endingHeading: '[data-testid="ending-heading"]',
  endingReplay: '[data-testid="ending-replay"]',
  endingSelect: '[data-testid="ending-select"]',
  endingTitle: '[data-testid="ending-title"]',
  loading: '[data-testid="loading-screen"]',
  fatal: '[data-testid="fatal-screen"]',
  toast: '[data-testid="toast"]',
};

export const CHAR_NAMES = {
  grant: { cn: '艾伦·格兰特', en: 'ALAN GRANT' },
  sattler: { cn: '艾莉·萨特勒', en: 'ELLIE SATTLER' },
  malcolm: { cn: '伊恩·马尔科姆', en: 'IAN MALCOLM' },
  muldoon: { cn: '罗伯特·穆尔多', en: 'ROBERT MULDOON' },
};

export const ENDING_TITLES = {
  grant: { dawn: '黎明之后', survivor: '留在雨里' },
  sattler: { dawn: '一个都不能少', survivor: '未完成的分诊' },
  malcolm: { dawn: '混沌的证明', survivor: '未被听取的预言' },
  muldoon: { dawn: '猎场归你管', survivor: '未合拢的陷阱' },
};

/** Wait for title screen (game booted past loading). */
export async function waitTitle(page, timeout = 20000) {
  await waitVisible(page, SEL.title, timeout);
  return true;
}

/**
 * Wait for character select screen.
 * Note: in 'continue' mode cards show char-continue-<id> / char-restart-<id> instead of
 * char-start-<id>, so only the select screen + cards are required here.
 */
export async function waitSelect(page, timeout = 15000) {
  await page.waitForFunction(
    () => {
      const sel = document.querySelector('[data-testid="select-screen"]');
      if (!sel || sel.hidden) return false;
      const r = sel.getBoundingClientRect();
      const s = getComputedStyle(sel);
      if (r.width === 0 || r.height === 0 || s.display === "none" || s.visibility === "hidden") return false;
      return [...document.querySelectorAll('[data-testid^="char-card-"]')].some((el) => {
        const b = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return b.width > 0 && b.height > 0 && cs.display !== "none" && cs.visibility !== "hidden";
      });
    },
    undefined,
    { timeout, polling: 100 },
  );
  return true;
}

/** Wait for in-game HUD. */
export async function waitHud(page, timeout = 20000) {
  await waitVisible(page, SEL.hud, timeout);
  return true;
}

/** Wait for ending screen. */
export async function waitEnding(page, timeout = 25000) {
  await waitVisible(page, SEL.ending, timeout);
  return true;
}

/** Wait until debug state satisfies predicate. */
export async function waitDebugState(page, predicate, { timeout = 15000, polling = 120 } = {}) {
  await page.waitForFunction(
    (src) => {
      try {
        const fn = new Function("s", `return (${src})(s);`);
        return !!fn(window.__JP_DEBUG__?.getState?.());
      } catch {
        return false;
      }
    },
    predicate.toString(),
    { timeout, polling },
  );
  return true;
}

/**
 * Read and flatten window.__JP_DEBUG__.getState().
 * main.ts exposes { screen, character, chapter, paused, endingTier, run, meta, session: {...} };
 * QA helpers expect the session fields (mode, phaseId, hp, x, y, enemies, interactables...) flattened.
 */
export async function getDebugState(page) {
  return page.evaluate(() => {
    try {
      const raw = window.__JP_DEBUG__?.getState?.();
      if (!raw) return null;
      const session = raw.session || {};
      const out = { ...raw, ...session, session, raw };
      out.mode = session.mode ?? raw.mode ?? null;
      out.phaseId = session.phaseId ?? null;
      out.phaseIndex = session.phaseIndex ?? null;
      out.phaseLabel = session.phaseLabel ?? "";
      out.hp = session.hp ?? raw.hp ?? 0;
      out.maxHp = session.maxHp ?? 100;
      out.x = session.x ?? 0;
      out.y = session.y ?? 0;
      out.busy = session.busy ?? false;
      out.finishing = session.finishing ?? false;
      out.enemies = session.enemies ?? [];
      out.interactables = session.interactables ?? [];
      out.npcs = session.npcs ?? [];
      out.objective = session.objective ?? "";
      out.waypoint = session.waypoint ?? null;
      out.flags = session.flags ?? {};
      out.character = raw.character ?? session.character ?? raw.run?.character ?? null;
      out.chapter = raw.chapter ?? session.chapter ?? raw.run?.chapter ?? null;
      out.screen = raw.screen ?? null;
      out.uiScreen = raw.uiScreen ?? null;
      out.deaths = raw.run?.deaths ?? 0;
      return out;
    } catch (e) {
      return { error: String(e) };
    }
  });
}

/** Return current visible testids (short) — useful for branch decisions when UI differs from expectation. */
export async function visibleTestIds(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll("[data-testid]")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && s.display !== "none" && s.visibility !== "hidden" && parseFloat(s.opacity || "1") > 0.01;
      })
      .map((el) => el.getAttribute("data-testid")),
  );
}

/** Wait until any of the selectors is visible, or timeout; returns matched selector or null. */
export async function waitAny(page, selectors, timeout = 8000) {
  try {
    return await qa.waitAnyVisible(page, selectors, timeout);
  } catch {
    return null;
  }
}

/** Activate a control using the specified input mode. */
export async function activate(page, selector, mode = "mouse") {
  if (mode === "touch") {
    await tapSelector(page, selector);
  } else if (mode === "key") {
    await pressKey(page, "Enter");
  } else {
    await mouseClickSelector(page, selector);
  }
  await sleep(180);
}

/** Handle one chapter card / dialogue overlay step with the given input mode. Returns true if handled. */
async function handleOverlayOnce(page, mode = "mouse", skipDialogue = true) {
  if (await isVisible(page, SEL.chapterContinue)) {
    if (mode === "key") await pressKey(page, "Space");
    else await activate(page, SEL.chapterContinue, mode);
    await sleep(300);
    return true;
  }
  if (skipDialogue && (await isVisible(page, SEL.dialogueSkip))) {
    if (mode === "key") await pressKey(page, "Space");
    else await activate(page, SEL.dialogueSkip, mode);
    await sleep(280);
    return true;
  }
  if (await isVisible(page, SEL.dialogueNext)) {
    if (mode === "key") await pressKey(page, "Space");
    else await activate(page, SEL.dialogueNext, mode);
    await sleep(240);
    return true;
  }
  if (await isVisible(page, SEL.dialogueBox)) {
    if (mode === "touch") await tapSelector(page, SEL.dialogueBox);
    else await pressKey(page, "Space");
    await sleep(220);
    return true;
  }
  return false;
}

/**
 * Dismiss chapter cards / dialogue / overlays until the HUD is visible AND the session is
 * actually playing. The engine calls ui.showGame() just before the intro cutscene dialogue
 * appears, so "HUD visible" alone is racy — gate on session.mode === 'playing' when the
 * debug hook is available (and on a stable HUD when running against the UI harness).
 */
export async function advanceToHud(page, { mode = "mouse", timeout = 60000, skipDialogue = true } = {}) {
  const deadline = Date.now() + timeout;
  let guard = 0;
  let stable = 0;
  while (Date.now() < deadline) {
    guard += 1;
    if (await isVisible(page, SEL.ending)) return false;
    if (await isVisible(page, SEL.fatal)) throw new Error("fatal screen shown while advancing to HUD");
    if (await isVisible(page, SEL.orientation)) {
      await sleep(200);
      continue;
    }
    if (await handleOverlayOnce(page, mode, skipDialogue)) {
      stable = 0;
      continue;
    }
    const dbg = await page
      .evaluate(() => {
        try {
          const s = window.__JP_DEBUG__?.getState?.();
          return s ? { mode: s.session?.mode ?? null, busy: Boolean(s.session?.busy), finishing: Boolean(s.session?.finishing) } : null;
        } catch {
          return null;
        }
      })
      .catch(() => null);
    if (dbg) {
      if (dbg.mode === "playing" && !dbg.busy && !dbg.finishing && (await isVisible(page, SEL.hud))) {
        await sleep(320);
        if ((await isVisible(page, SEL.hud)) && !(await isVisible(page, SEL.dialogueBox)) && !(await isVisible(page, SEL.chapterContinue))) return true;
      }
      await sleep(150);
      if (guard > 700) break;
      continue;
    }
    // No debug hook (UI harness / preview without debug): require a stable HUD with no overlays.
    if (await isVisible(page, SEL.hud)) {
      stable += 1;
      if (stable >= 2) {
        await sleep(300);
        if ((await isVisible(page, SEL.hud)) && !(await isVisible(page, SEL.dialogueBox)) && !(await isVisible(page, SEL.chapterContinue))) return true;
      }
    } else {
      stable = 0;
    }
    await sleep(160);
    if (guard > 400) break;
  }
  return isVisible(page, SEL.hud);
}

/**
 * Advance from HUD through chapter outro / ending using debug hook finishChapterNow().
 * Handles chapter cards, outro dialogue and ending screen. Returns true if ending screen reached.
 */
export async function driveToEnding(page, { mode = "mouse", timeout = 60000 } = {}) {
  const deadline = Date.now() + timeout;
  let finishCalls = 0;
  let lastState = null;
  while (Date.now() < deadline) {
    if (await isVisible(page, SEL.ending)) return true;
    if (await isVisible(page, SEL.chapterContinue)) {
      await activate(page, SEL.chapterContinue, mode);
      continue;
    }
    if (await isVisible(page, SEL.dialogueSkip)) {
      await activate(page, SEL.dialogueSkip, mode);
      continue;
    }
    if (await isVisible(page, SEL.dialogueNext)) {
      await activate(page, SEL.dialogueNext, mode);
      continue;
    }
    if (await isVisible(page, SEL.dialogueBox)) {
      if (mode === "touch") await tapSelector(page, SEL.dialogueBox);
      else await pressKey(page, "Space");
      await sleep(120);
      continue;
    }
    if (await isVisible(page, SEL.hud) && finishCalls < 4) {
      lastState = await getDebugState(page);
      finishCalls += 1;
      try {
        await qa.debugCall(page, "finishChapterNow");
      } catch (e) {
        console.log(`WARN finishChapterNow failed: ${e.message}`);
      }
      await sleep(450);
      continue;
    }
    await sleep(160);
  }
  return isVisible(page, SEL.ending);
}

/** Dismiss chapter cards / dialogue overlays without requiring HUD; returns when none remain. */
export async function dismissOverlays(page, { mode = "mouse", maxRounds = 16 } = {}) {
  for (let i = 0; i < maxRounds; i += 1) {
    if (await isVisible(page, SEL.chapterContinue)) {
      if (mode === "key") await pressKey(page, "Space");
      else if (mode === "touch") await tapSelector(page, SEL.chapterContinue);
      else await mouseClickSelector(page, SEL.chapterContinue);
      await sleep(250);
      continue;
    }
    if (await isVisible(page, SEL.dialogueSkip)) {
      if (mode === "key") await pressKey(page, "Space");
      else if (mode === "touch") await tapSelector(page, SEL.dialogueSkip);
      else await mouseClickSelector(page, SEL.dialogueSkip);
      await sleep(250);
      continue;
    }
    if (await isVisible(page, SEL.dialogueNext)) {
      if (mode === "key") await pressKey(page, "Space");
      else if (mode === "touch") await tapSelector(page, SEL.dialogueNext);
      else await mouseClickSelector(page, SEL.dialogueNext);
      await sleep(200);
      continue;
    }
    if (await isVisible(page, SEL.dialogueBox)) {
      if (mode === "touch") await tapSelector(page, SEL.dialogueBox);
      else await pressKey(page, "Space");
      await sleep(180);
      continue;
    }
    return true;
  }
  return false;
}

/** Wait until the gameplay simulation is in 'playing' mode (not busy/cutscene/paused); dismisses overlays. */
export async function waitPlaying(page, { timeout = 15000, mode = "mouse" } = {}) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    await dismissOverlays(page, { mode, maxRounds: 6 });
    const st = await getDebugState(page);
    if (st && st.mode === "playing" && !st.busy && !st.paused) return st;
    if (await isVisible(page, SEL.ending) || await isVisible(page, SEL.chapterContinue) || await isVisible(page, SEL.fatal)) {
      if (await isVisible(page, SEL.ending) || await isVisible(page, SEL.fatal)) return st;
      await dismissOverlays(page, { mode, maxRounds: 6 });
      continue;
    }
    await sleep(180);
  }
  return null;
}

/**
 * Finish the current chapter via debug hook and advance through outro/next chapter card/intro
 * until either the next chapter's HUD is ready or the ending screen appears.
 * Returns 'hud' | 'ending' | 'unknown'.
 */
export async function completeChapter(page, { mode = "mouse", timeout = 60000, skipOutro = true } = {}) {
  const stBefore = await getDebugState(page);
  try {
    await qa.debugCall(page, "finishChapterNow", skipOutro);
  } catch (e) {
    return { result: "error", error: e.message, before: stBefore };
  }
  const deadline = Date.now() + timeout;
  let calls = 0;
  while (Date.now() < deadline) {
    if (await isVisible(page, SEL.ending)) return { result: "ending", before: stBefore };
    if (await isVisible(page, SEL.fatal)) return { result: "fatal", before: stBefore };
    if (await isVisible(page, SEL.hud)) {
      const st = await getDebugState(page);
      if (st && st.mode === "playing" && !st.busy) {
        // HUD ready: either next chapter started or still same chapter (finish was ignored)
        if (st.chapter !== stBefore?.chapter) return { result: "hud", before: stBefore, after: st };
        if (calls < 2) {
          calls += 1;
          await sleep(500);
          if (await isVisible(page, SEL.hud)) {
            const st2 = await getDebugState(page);
            if (st2 && st2.mode === "playing" && st2.chapter === stBefore?.chapter && !st2.finishing) {
              // finish did not take effect; try again
              await qa.debugCall(page, "finishChapterNow", skipOutro);
            }
          }
        }
      }
      await dismissOverlays(page, { mode, maxRounds: 6 });
      await sleep(220);
      continue;
    }
    await dismissOverlays(page, { mode, maxRounds: 6 });
    await sleep(220);
  }
  return { result: "timeout", before: stBefore };
}

/**
 * Open select from a freshly shown title using ONLY the keyboard (Enter).
 * Waits for the title's default focus (title-start) before pressing Enter, retrying once.
 * Returns true on success, throws otherwise.
 */
export async function keyboardOpenSelect(page, { timeout = 9000 } = {}) {
  await waitTitle(page);
  // Title.show() focuses title-start in a rAF; wait until it actually holds focus.
  try {
    await page.waitForFunction(() => document.activeElement?.getAttribute("data-testid") === "title-start", undefined, { timeout: 3000, polling: 80 });
  } catch {
    /* focus may stay elsewhere (e.g. after previous clicks); Enter below will reveal it */
  }
  await pressKey(page, "Enter");
  // Wait up to 2.5s for the select screen; only retry Enter if the title is still up
  // (never press Enter while select is already open — that would start the focused run).
  for (let i = 0; i < 5; i += 1) {
    await sleep(400);
    if (await isVisible(page, '[data-testid^="char-card-"]')) {
      await waitSelect(page, timeout);
      return true;
    }
    if (!(await isVisible(page, SEL.title))) break;
  }
  if (!(await isVisible(page, SEL.title))) {
    // some other screen appeared (e.g. a run started or an overlay) — report precisely
    const vis = await visibleTestIds(page);
    throw new Error(`Enter on title opened unexpected screen: visible=${vis.join(",")}`);
  }
  // title still up: focus may have settled late; retry once
  await pressKey(page, "Enter");
  for (let i = 0; i < 10; i += 1) {
    await sleep(400);
    if (await isVisible(page, '[data-testid^="char-card-"]')) {
      await waitSelect(page, timeout);
      return true;
    }
  }
  const active = await page.evaluate(() => document.activeElement?.getAttribute("data-testid") || document.activeElement?.tagName || null);
  throw new Error(`Enter on title did not open select (activeElement=${active})`);
}

/** Open select screen from title via given mode (touch tap / mouse click / Enter key). */
export async function openSelect(page, { mode = "mouse" } = {}) {
  await waitTitle(page);
  if (mode === "touch") {
    await tapSelector(page, SEL.titleStart);
  } else if (mode === "key") {
    // Title focuses primary action; Enter activates it.
    await pressKey(page, "Enter");
    await sleep(250);
    if (!(await isVisible(page, '[data-testid^="char-card-"]'))) await pressKey(page, "Enter");
  } else {
    await mouseClickSelector(page, SEL.titleStart);
  }
  await waitSelect(page);
  return true;
}

/**
 * Pick a character on the select screen, handling continue / restart / confirm.
 * dest: 'continue' (resume saved run), 'new' (restart fresh slot), 'auto' (prefer continue if present, else start).
 */
export async function pickCharacter(page, character, { mode = "mouse", dest = "new" } = {}) {
  const startSel = `[data-testid="char-start-${character}"]`;
  const continueSel = `[data-testid="char-continue-${character}"]`;
  const restartSel = `[data-testid="char-restart-${character}"]`;
  const order =
    dest === "continue"
      ? [continueSel, startSel, restartSel]
      : dest === "auto"
        ? [continueSel, startSel, restartSel]
        : [startSel, restartSel, continueSel];
  let chosen = null;
  for (const sel of order) {
    if (await isVisible(page, sel)) {
      chosen = sel;
      break;
    }
  }
  if (!chosen) {
    // Character detail panel may need the card selected first (common on touch / small screens).
    const cardSel = `[data-testid="char-card-${character}"]`;
    if (await isVisible(page, cardSel)) {
      await activate(page, cardSel, mode);
      await sleep(400);
      for (const sel of order) {
        if (await isVisible(page, sel)) {
          chosen = sel;
          break;
        }
      }
    }
  }
  if (!chosen) throw new Error(`no usable action for ${character} on select screen (visible: ${(await visibleTestIds(page)).join(",")})`);
  await activate(page, chosen, mode);
  // Confirmation dialog (restart existing slot): panel = select-confirm, OK = select-confirm-ok
  await sleep(250);
  if (await isVisible(page, '[data-testid="select-confirm"]')) {
    const okSel = '[data-testid="select-confirm-ok"]';
    if (await isVisible(page, okSel)) await activate(page, okSel, mode);
    else await activate(page, SEL.selectConfirm, mode);
    await sleep(300);
  }
  return chosen;
}

/** Wait for HUD after picking a character; if the run is already in-game, returns immediately. */
export async function enterRunFromSelect(page, character, { mode = "mouse", dest = "new", timeout = 60000 } = {}) {
  const chosen = await pickCharacter(page, character, { mode, dest });
  const ok = await advanceToHud(page, { mode, timeout });
  if (!ok) {
    const st = await pageState(page);
    throw new Error(`did not reach HUD after picking ${character} (chosen=${chosen}); visible=${st.testids.map((t) => t.id).join(",")}`);
  }
  return chosen;
}

/** Start a run directly via debug hook (bypasses title/select/cards). */
export async function debugStartRun(page, character, opts = {}) {
  const payload = { skipCards: true, ...opts };
  await qa.debugCall(page, "startRun", character, payload);
  await sleep(450);
  // Wait for one of the known screens to settle.
  await waitAny(page, [SEL.hud, SEL.chapterContinue, SEL.dialogueBox, SEL.ending, SEL.fatal], 15000);
  if (await isVisible(page, SEL.fatal)) throw new Error("fatal screen shown after startRun");
  if (await isVisible(page, SEL.ending)) return getDebugState(page);
  // Always gate on session.mode === 'playing' (HUD can appear a beat before the intro cutscene / phase enter).
  await advanceToHud(page, { mode: "mouse", timeout: 30000 });
  return getDebugState(page);
}

/** Return to title screen via debug hook and wait for it. */
export async function debugReturnToTitle(page) {
  await qa.debugCall(page, "returnToTitle");
  await waitTitle(page, 10000);
  await sleep(350);
}

/** Wait for the game app to expose the debug hook (or for the title screen). */
export async function waitAppReady(page, timeout = 20000) {
  await page.waitForFunction(
    () => !!window.__JP_DEBUG__ || !!document.querySelector('[data-testid="title-screen"]') || !!document.querySelector('[data-testid="fatal-screen"]'),
    undefined,
    { timeout, polling: 150 },
  );
  return true;
}

/** Create/attach the audio probe before navigation to track WebAudio context state. */
export async function installAudioProbe(page) {
  await page.cdp("Page.addScriptToEvaluateOnNewDocument", {
    source: `(() => {
      try {
        const Orig = window.AudioContext || window.webkitAudioContext;
        if (!Orig) return;
        window.__qaAudio = { instances: [], createdAt: [] };
        const Wrapped = function (...args) {
          const ctx = new Orig(...args);
          try { window.__qaAudio.instances.push(ctx); window.__qaAudio.createdAt.push(Date.now()); } catch (e) {}
          return ctx;
        };
        Wrapped.prototype = Orig.prototype;
        try { Object.setPrototypeOf(Wrapped, Orig); } catch (e) {}
        window.AudioContext = Wrapped;
        if (window.webkitAudioContext) window.webkitAudioContext = Wrapped;
      } catch (e) {}
    })();`,
  });
}

export async function audioState(page) {
  return page.evaluate(() => {
    const probe = window.__qaAudio;
    const instances = probe?.instances ?? [];
    return {
      supported: !!(window.AudioContext || window.webkitAudioContext),
      count: instances.length,
      states: instances.map((c) => ({ state: c.state, time: Math.round((c.currentTime || 0) * 100) / 100, sampleRate: c.sampleRate })),
      running: instances.some((c) => c.state === "running"),
    };
  });
}

/**
 * Parse ENDINGS / CHARACTER_COPY / ENDING titles out of src/content/index.ts (no TS runtime available in ego node).
 * Keeps e2e assertions in sync with the narrative source even when prose is revised.
 */
export async function loadContentExpectations() {
  const fs = await import("node:fs/promises");
  // Narrative may split content across src/content/*.ts; prefer the dedicated module over index.ts
  // (index.ts is the re-export barrel and may briefly hold stale copies during refactors).
  const dir = `${qa.ROOT}/src/content`;
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith(".ts")).sort();
  const sources = {};
  for (const f of files) sources[f] = await fs.readFile(`${dir}/${f}`, "utf8");
  const pickSource = (marker) => {
    const nonIndex = files.filter((f) => f !== "index.ts" && sources[f].includes(marker));
    const chosen = nonIndex.length ? nonIndex : files.filter((f) => sources[f].includes(marker));
    return chosen.map((f) => sources[f]).join("\n");
  };
  const endingsSrc = pickSource("export const ENDINGS");
  const radioAt = endingsSrc.indexOf("export const RADIO");
  const section = endingSection(endingsSrc, radioAt);
  function endingSection(text, radioPos) {
    const start = text.indexOf("export const ENDINGS");
    if (start < 0) return "";
    const nextDecl = radioPos > start ? radioPos : text.indexOf("export const RADIO");
    return text.slice(start, nextDecl > start ? nextDecl : undefined);
  }
  const charsSrc = pickSource("CHARACTER_COPY");
  const entries = [];
  const entryRe = /character:\s*'(\w+)',\s*tier:\s*'(dawn|survivor)',\s*title:\s*'((?:[^'\\]|\\.)*)',\s*subtitle:\s*'((?:[^'\\]|\\.)*)',\s*quote:\s*'((?:[^'\\]|\\.)*)',\s*body:\s*\[([\s\S]*?)\],\s*\}/g;
  const unescape = (s) => s.replace(/\\'/g, "'").replace(/\\\\/g, "\\");
  let m;
  while ((m = entryRe.exec(section))) {
    const bodyRaw = m[6];
    const body = [];
    const strRe = /'((?:[^'\\]|\\.)*)'/g;
    let s;
    while ((s = strRe.exec(bodyRaw))) body.push(unescape(s[1]));
    entries.push({ character: m[1], tier: m[2], title: unescape(m[3]), subtitle: unescape(m[4]), quote: unescape(m[5]), body });
  }
  const names = {};
  for (const id of ["grant", "sattler", "malcolm", "muldoon"]) {
    const re = new RegExp(`${id}:\\s*\\{[\\s\\S]*?name:\\s*'([^']+)'[\\s\\S]*?enName:\\s*'([^']+)'`);
    const hit = charsSrc.match(re);
    if (hit) names[id] = { cn: hit[1], en: hit[2] };
  }
  // personal nodes: character + chapter + title/hint/completeText
  const nodes = {};
  const nodesSrc = pickSource("export const PERSONAL_NODES");
  const nodesStart = nodesSrc.indexOf("export const PERSONAL_NODES");
  const nodesEnd = nodesSrc.indexOf("export const ENDINGS");
  const nodeSection = nodesStart >= 0 ? nodesSrc.slice(nodesStart, nodesEnd > nodesStart ? nodesEnd : undefined) : "";
  const nodeRe = /character:\s*'(\w+)',\s*chapter:\s*(\d),\s*title:\s*'((?:[^'\\]|\\.)*)',\s*hint:\s*'((?:[^'\\]|\\.)*)',\s*completeText:\s*'((?:[^'\\]|\\.)*)',?\s*\}/g;
  let n;
  while ((n = nodeRe.exec(nodeSection))) {
    const character = n[1];
    nodes[character] ||= [];
    nodes[character][Number(n[2]) - 1] = { title: unescape(n[3]), hint: unescape(n[4]), completeText: unescape(n[5]) };
  }
  // archives: id, chapter, index, title, source, body
  const archives = [];
  const archSrc = pickSource("export const ARCHIVES");
  const archStart = archSrc.indexOf("export const ARCHIVES");
  const archEnd = archSrc.indexOf("export const PERSONAL_NODES");
  const archSection = archStart >= 0 ? archSrc.slice(archStart, archEnd > archStart ? archEnd : undefined) : "";
  const archRe = /id:\s*'(ch(\d)-\d)',\s*chapter:\s*(\d),\s*index:\s*(\d),\s*title:\s*'((?:[^'\\]|\\.)*)',\s*source:\s*'((?:[^'\\]|\\.)*)',\s*body:\s*'((?:[^'\\]|\\.)*)'/g;
  let a;
  while ((a = archRe.exec(archSection))) {
    archives.push({ id: a[1], chapter: Number(a[3]), index: Number(a[4]), title: unescape(a[5]), source: unescape(a[6]), body: unescape(a[7]) });
  }
  return { endings: entries, names, nodes, archives };
}

/** If a confirm dialog is open (select-confirm or pause-confirm), accept or cancel it. */
export async function confirmIfOpen(page, { mode = "mouse", accept = true } = {}) {
  const selectOpen = await isVisible(page, '[data-testid="select-confirm"]');
  const pauseOpen = await isVisible(page, '[data-testid="pause-confirm"]');
  if (!selectOpen && !pauseOpen) return null;
  const sel = selectOpen
    ? accept
      ? '[data-testid="select-confirm-ok"]'
      : '[data-testid="select-confirm-cancel"]'
    : accept
      ? '[data-testid="pause-confirm-ok"]'
      : '[data-testid="pause-confirm-cancel"]';
  if (await isVisible(page, sel)) {
    if (mode === "touch") await tapSelector(page, sel);
    else await mouseClickSelector(page, sel);
    await sleep(350);
  }
  return selectOpen ? "select" : "pause";
}

/** Wait until the ending screen's text contains a given needle (reveal animation / staged copy). */
export async function waitEndingText(page, needle, timeout = 10000) {
  await page.waitForFunction(
    (text) => {
      const root = document.querySelector('[data-testid="ending-screen"]');
      return !!root && (root.innerText || "").includes(text);
    },
    needle,
    { timeout, polling: 120 },
  );
  return true;
}

/** Read ending screen details (text, heading, buttons, testids). */
export async function endingSnapshot(page) {
  await waitEnding(page);
  return page.evaluate(() => {
    const root = document.querySelector('[data-testid="ending-screen"]');
    if (!root) return null;
    const text = (el) => (el?.innerText || "").replace(/\s+/g, " ").trim();
    return {
      text: text(root),
      heading: text(document.querySelector('[data-testid="ending-heading"]')),
      cardCount: root.querySelectorAll('[data-testid="ending-card"]').length,
      testids: [...root.querySelectorAll("[data-testid]")].map((el) => el.getAttribute("data-testid")),
      buttons: [...root.querySelectorAll("button")].map((b) => ({ testid: b.getAttribute("data-testid"), text: text(b), visible: b.getBoundingClientRect().width > 0 })),
    };
  });
}

/** Read pause modal info. */
export async function pauseSnapshot(page) {
  return page.evaluate(() => {
    const root = document.querySelector('[data-testid="pause-modal"]');
    if (!root) return null;
    const text = (el) => (el?.innerText || "").replace(/\s+/g, " ").trim();
    return {
      text: text(root),
      testids: [...root.querySelectorAll("[data-testid]")].map((el) => el.getAttribute("data-testid")),
      archiveItems: [...root.querySelectorAll('[data-testid^="archive-item-"]')].map((el) => el.getAttribute("data-testid")),
      nodeItems: [...root.querySelectorAll('[data-testid^="pause-node-"]')].map((el) => ({ id: el.getAttribute("data-testid"), text: text(el) })),
      volumeValue: document.querySelector('[data-testid="pause-volume"]')?.value ?? null,
      mutePressed: document.querySelector('[data-testid="pause-mute"]')?.getAttribute("aria-pressed") ?? null,
    };
  });
}

/** Read HUD text snapshot. */
export async function hudSnapshot(page) {
  return page.evaluate(() => {
    const text = (sel) => (document.querySelector(sel)?.innerText || "").replace(/\s+/g, " ").trim();
    return {
      hud: text('[data-testid="hud"]'),
      objective: text('[data-testid="objective-text"]'),
      interact: text('[data-testid="interact-prompt"]'),
      radio: text('[data-testid="radio-subtitle"]'),
      pauseVisible: !!document.querySelector('[data-testid="pause-button"]')?.getBoundingClientRect().width,
      touchVisible: (() => {
        const el = document.querySelector('[data-testid="touch-controls"]');
        if (!el) return false;
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && s.display !== "none" && s.visibility !== "hidden";
      })(),
    };
  });
}
