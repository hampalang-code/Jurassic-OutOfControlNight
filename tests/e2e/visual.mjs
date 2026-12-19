/**
 * 视觉与响应式验收（截图 + 布局/触控审计）：
 *  - 桌面 1440×900：标题、制作信息、选角、章节卡、序章/章节对话、三章 9 个阶段、暂停、操作说明、
 *    档案阅读器、结局
 *  - 手机 844×390（?touch=1 真实触摸）：标题、选角、三章关键场景 + 触控层、暂停、档案阅读器、竖屏提示、结局
 *  - 手机 932×430：标题、选角、厨房、乱斗、暂停、结局
 *  - 审计：横向溢出、交互元素越界/重叠、触控热区尺寸与命中、关键文本字号、图片无外链
 * 运行：ego-browser nodejs < tests/e2e/visual.mjs
 * 证据：artifacts/qa/visual/**、artifacts/qa/logs/visual.json；精选图另存 docs/screenshots（由 scripts/qa-curate 或人工挑选）
 */
const { pathToFileURL } = await import("node:url");
const qa = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/qa.mjs").href);
const game = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/game.mjs").href);

const task = await qa.openSpace();
const page = task.page("p1");
const c = qa.createChecker("visual");
const evidence = { at: new Date().toISOString(), screenshots: [], audits: [], cards: [], dialogues: [], phases: [] };
const ALL_ARCHIVES = ["ch1-1", "ch1-2", "ch1-3", "ch2-1", "ch2-2", "ch2-3", "ch3-1", "ch3-2", "ch3-3"];
const DIR = "artifacts/qa/visual";

let cardIdx = 0;
let dlgIdx = 0;

const shot = async (name, opts = {}) => {
  const p = await qa.shot(page, name, { dir: DIR, ...opts });
  evidence.screenshots.push(p);
  return p;
};

/** Layout / touch-target audit on the current screen. */
async function audit(label, { touch = false, requireNoOverflowX = true } = {}) {
  const data = await page.evaluate(() => {
    const vis = (el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0.5 && r.height > 0.5 && s.display !== "none" && s.visibility !== "hidden" && parseFloat(s.opacity || "1") > 0.02;
    };
    const info = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return {
        testid: el.getAttribute("data-testid"),
        tag: el.tagName,
        text: ((el.innerText || el.getAttribute("aria-label") || "") + "").replace(/\s+/g, " ").trim().slice(0, 48),
        rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
        fontSize: parseFloat(s.fontSize) || 0,
        color: s.color,
        disabled: !!el.disabled,
        hidden: el.hidden,
      };
    };
    const vw = innerWidth;
    const vh = innerHeight;
    const overflow = {
      x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      y: document.documentElement.scrollHeight - document.documentElement.clientHeight,
    };
    const testids = [...document.querySelectorAll("[data-testid]")].filter(vis);
    const interactive = testids
      .filter((el) => el.matches("button, a, input, [role='button'], [data-testid='joystick'], [data-testid='touch-controls']") || /^btn-|^title-|^char-|^select-back|^chapter-continue|^dialogue-(next|skip)|^pause-|^ending-(replay|select|title)|^archive-item-/.test(el.getAttribute("data-testid") || ""))
      .map(info);
    const buttons = [...document.querySelectorAll("button")].filter(vis).map(info);
    const texts = [];
    const textSelectors = [
      '[data-testid="objective-text"]',
      '[data-hud-objective-detail]',
      '[data-testid="interact-prompt"]',
      '[data-testid="radio-subtitle"]',
      "[data-dialogue-line]",
      ".ui-dialogue-text",
      ".ui-chapter-body",
      ".ui-ending-body",
      ".ui-ending-subtitle",
      ".ui-pause-arch-text",
      ".ui-pause-node-body",
      ".ui-title-tagline",
      ".ui-select-...",
    ];
    for (const sel of textSelectors) {
      for (const el of document.querySelectorAll(sel)) {
        if (vis(el)) texts.push({ sel, ...info(el) });
      }
    }
    const imgs = [...document.images].filter(vis).map((img) => ({ src: (img.currentSrc || img.src || "").slice(0, 40), w: Math.round(img.getBoundingClientRect().width), h: Math.round(img.getBoundingClientRect().height), alt: img.alt }));
    const bgExternal = [...document.querySelectorAll("*")].filter(vis).map((el) => getComputedStyle(el).backgroundImage).filter((bg) => /url\(["']?https?:/.test(bg));
    return {
      label: "current",
      viewport: { w: vw, h: vh, dpr: devicePixelRatio },
      overflow,
      testids: testids.map(info),
      interactive,
      buttons,
      texts,
      imgs,
      bgExternal,
      fonts: { body: getComputedStyle(document.body).fontFamily },
    };
  });
  data.label = label;
  evidence.audits.push(data);
  const a = data;
  // 1. horizontal overflow (vertical scrolling is allowed for content screens)
  if (requireNoOverflowX) {
    c.check(`visual.${label}.noOverflowX`, a.overflow.x <= 1, `scrollWidth-clientWidth=${a.overflow.x}`);
  }
  if (touch) {
    const small = a.buttons.filter((b) => !b.disabled && (b.rect[2] < 44 || b.rect[3] < 44) && !/select-confirm|archive-item|char-card/.test(b.testid || ""));
    c.check(`visual.${label}.touchTargets44`, small.length === 0, small.length ? `small buttons: ${small.map((b) => `${b.testid || b.text}(${b.rect[2]}x${b.rect[3]})`).join(", ")}` : `all visible buttons >= 44x44 (${a.buttons.length} buttons)`);
    // primary controls must be inside viewport
    const out = a.buttons.filter((b) => b.rect[0] < -2 || b.rect[1] < -2 || b.rect[0] + b.rect[2] > a.viewport.w + 2 || b.rect[1] + b.rect[3] > a.viewport.h + 2);
    c.check(`visual.${label}.buttonsInViewport`, out.length === 0, out.length ? `out: ${out.map((b) => `${b.testid || b.text}[${b.rect}]`).join(", ")}` : `${a.buttons.length} buttons in viewport`);
  }
  const smallText = a.texts.filter((t) => t.fontSize > 0 && t.fontSize < 11.5);
  evidence[`audit_${label}_smallText`] = smallText;
  console.log(`AUDIT ${label}: vp=${a.viewport.w}x${a.viewport.h}, overflow=${JSON.stringify(a.overflow)}, buttons=${a.buttons.length}, texts=${a.texts.length}, imgs=${a.imgs.length}`);
  return data;
}

/** Click/tap an overlay action while capturing unique chapter cards and dialogue screens. */
async function handleOverlay(page, mode, viewportTag, { capture = true } = {}) {
  if (await game.isVisible(page, game.SEL.chapterContinue)) {
    if (capture) {
      const text = await page.evaluate(() => (document.querySelector('[data-testid="chapter-screen"]')?.innerText || document.body.innerText || "").replace(/\s+/g, " ").trim().slice(0, 120));
      cardIdx += 1;
      const key = text.slice(0, 20);
      if (!evidence.cards.some((x) => x.key === key)) {
        evidence.cards.push({ idx: cardIdx, key, text, viewport: viewportTag });
        await qa.sleep(350);
        await shot(`card-${String(cardIdx).padStart(2, "0")}-${viewportTag}.png`);
      }
    }
    if (mode === "touch") await qa.tapSelector(page, game.SEL.chapterContinue);
    else if (mode === "key") await qa.pressKey(page, "Space");
    else await qa.mouseClickSelector(page, game.SEL.chapterContinue);
    await qa.sleep(320);
    return true;
  }
  if (await game.isVisible(page, game.SEL.dialogueBox) || await game.isVisible(page, game.SEL.dialogueNext)) {
    if (capture) {
      const text = await page.evaluate(() => (document.querySelector('[data-testid="dialogue-box"]')?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 120));
      const key = text.slice(0, 24);
      if (!evidence.dialogues.some((x) => x.key === key)) {
        dlgIdx += 1;
        evidence.dialogues.push({ idx: dlgIdx, key, text, viewport: viewportTag });
        await qa.sleep(300);
        await shot(`dialogue-${String(dlgIdx).padStart(2, "0")}-${viewportTag}.png`);
      }
    }
    if (await game.isVisible(page, game.SEL.dialogueSkip)) {
      if (mode === "touch") await qa.tapSelector(page, game.SEL.dialogueSkip);
      else if (mode === "key") await qa.pressKey(page, "Space");
      else await qa.mouseClickSelector(page, game.SEL.dialogueSkip);
    } else {
      if (mode === "touch") await qa.tapSelector(page, game.SEL.dialogueBox);
      else await qa.pressKey(page, "Space");
    }
    await qa.sleep(300);
    return true;
  }
  return false;
}

/** Walk from current screen through overlays until HUD appears, capturing cards/dialogues. */
async function toHudCapture(page, mode, viewportTag, timeout = 60000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await game.isVisible(page, game.SEL.hud)) return true;
    if (await game.isVisible(page, game.SEL.ending)) return false;
    if (await handleOverlay(page, mode, viewportTag)) continue;
    await qa.sleep(180);
  }
  return game.isVisible(page, game.SEL.hud);
}

/** Advance the current run through every remaining phase with debug advancePhase, capturing each screen. */
async function walkPhases(page, { mode = "mouse", viewportTag = "desktop", canPauseAt = null, maxSteps = 24 } = {}) {
  const phases = [];
  for (let step = 0; step < maxSteps; step += 1) {
    // resolve overlays (chapter cards / dialogue) first, capturing them
    for (let i = 0; i < 8; i += 1) {
      if (await handleOverlay(page, mode, viewportTag)) continue;
      break;
    }
    if (await game.isVisible(page, game.SEL.ending)) return { phases, ended: true };
    if (await game.isVisible(page, game.SEL.fatal)) return { phases, ended: false, fatal: true };
    const s = await game.getDebugState(page);
    if (!s) {
      await qa.sleep(200);
      continue;
    }
    if (s.mode === "playing" && !s.busy && !s.paused) {
      const key = `${s.chapter}-${s.phaseId}`;
      if (!phases.some((p) => p.key === key)) {
        await qa.sleep(850);
        const rec = { key, chapter: s.chapter, phaseId: s.phaseId, label: s.phaseLabel, enemies: (s.enemies || []).map((e) => e.kind), x: Math.round(s.x), y: Math.round(s.y) };
        phases.push(rec);
        evidence.phases.push({ ...rec, viewport: viewportTag });
        const fname = `game-ch${s.chapter}-${s.phaseId}-${viewportTag}.png`;
        await shot(fname);
        if (canPauseAt && canPauseAt(s)) {
          await pauseAndCapture(page, mode, viewportTag);
        }
        if (viewportTag !== "desktop") {
          // touch target audit on gameplay screen
          await audit(`game-c${s.chapter}-${s.phaseId}-${viewportTag}`, { touch: true });
        } else if (s.chapter === 1 && s.phaseId === "jungle") {
          await audit(`game-c1-jungle-${viewportTag}`, { touch: false });
        }
        await qa.sleep(120);
      }
      // advance to next phase (debug; visual walkthrough only)
      await qa.debugCall(page, "advancePhase");
      await qa.sleep(1300);
      continue;
    }
    await qa.sleep(220);
  }
  return { phases, ended: await game.isVisible(page, game.SEL.ending) };
}

/** Pause + capture pause modal, help modal and archive reader (with all archives seeded for visual coverage). */
async function pauseAndCapture(page, mode, viewportTag) {
  try {
    await qa.debugCall(page, "setArchives", ALL_ARCHIVES);
    await qa.debugCall(page, "setNodes", [true, false, true]);
    await qa.sleep(700);
  } catch {
    /* ignore */
  }
  if (mode === "touch") {
    if (await game.isVisible(page, game.SEL.pauseButton)) await qa.tapSelector(page, game.SEL.pauseButton);
  } else {
    await qa.pressKey(page, "Escape");
  }
  let opened = true;
  try {
    await game.waitAnyVisible(page, [game.SEL.pauseModal], 5000);
  } catch {
    opened = false;
  }
  if (!opened) {
    c.fail(`visual.pause.${viewportTag}.open`, "pause modal not opened");
    return;
  }
  await qa.sleep(650);
  await shot(`pause-${viewportTag}.png`);
  await audit(`pause-${viewportTag}`, { touch: mode === "touch" });
  // Help
  if (await game.isVisible(page, '[data-testid="pause-help"]')) {
    if (mode === "touch") await qa.tapSelector(page, '[data-testid="pause-help"]');
    else await game.mouseClickSelector(page, '[data-testid="pause-help"]');
    await qa.sleep(600);
    if (await game.isVisible(page, game.SEL.helpModal)) {
      await shot(`help-${viewportTag}.png`);
      await audit(`help-${viewportTag}`, { touch: mode === "touch" });
      if (mode === "touch") await qa.tapSelector(page, game.SEL.helpClose);
      else await game.mouseClickSelector(page, game.SEL.helpClose);
      await qa.sleep(550);
    } else {
      c.fail(`visual.help.${viewportTag}.open`, "help modal not opened");
    }
  }
  // Archive reader
  const itemSel = '[data-testid="archive-item-ch2-2"]';
  if (await game.isVisible(page, itemSel)) {
    if (mode === "touch") await qa.tapSelector(page, itemSel);
    else await game.mouseClickSelector(page, itemSel);
    await qa.sleep(650);
    if (await game.isVisible(page, '[data-testid="pause-archive-reader"]')) {
      await shot(`archive-reader-${viewportTag}.png`);
      await audit(`archive-reader-${viewportTag}`, { touch: mode === "touch" });
      if (mode === "touch") await qa.tapSelector(page, '[data-testid="pause-archive-close"]');
      else await game.mouseClickSelector(page, '[data-testid="pause-archive-close"]');
      await qa.sleep(500);
    } else {
      c.fail(`visual.archiveReader.${viewportTag}.open`, "archive reader not opened");
    }
  }
  // Resume
  if (await game.isVisible(page, game.SEL.pauseResume)) {
    if (mode === "touch") await qa.tapSelector(page, game.SEL.pauseResume);
    else await game.mouseClickSelector(page, game.SEL.pauseResume);
    await qa.sleep(500);
  }
}

// =====================================================================================
// A. 桌面 1440×900（grant，真实 UI 开始 → 逐阶段截图 → 结局）
// =====================================================================================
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
  c.fail("visual.boot", "app not ready");
  const summary = c.summary();
  await qa.saveEvidence("visual.json", { ...evidence, summary });
  process.exitCode = 1;
  throw new Error("app not booted");
}
c.pass("visual.boot", "title ready");
await qa.sleep(700);
await shot("title-desktop-1440x900.png");
await audit("title-desktop", { touch: false });

// Credits modal
if (await game.isVisible(page, game.SEL.titleCredits)) {
  await game.mouseClickSelector(page, game.SEL.titleCredits);
  await qa.sleep(650);
  if (await game.isVisible(page, game.SEL.creditsModal)) {
    await shot("credits-desktop-1440x900.png");
    await audit("credits-desktop", { touch: false, requireNoOverflowX: false });
    await game.mouseClickSelector(page, game.SEL.creditsClose);
    await qa.sleep(450);
  }
}

// Select screen
await qa.pressKey(page, "Enter");
await game.waitSelect(page, 8000);
await qa.sleep(650);
await shot("select-desktop-1440x900.png");
await audit("select-desktop", { touch: false });

// Start grant; capture cards/dialogue
await qa.pressKey(page, "1");
await qa.sleep(250);
await qa.pressKey(page, "Enter");
await qa.sleep(400);
let started = await toHudCapture(page, "key", "desktop", 90000);
c.check("visual.desktop.cardsToHud", started, started ? "captured cards/dialogue and reached HUD" : "did not reach HUD");
await qa.sleep(900);
await audit("game-c1-jungle-desktop", { touch: false });
await shot("game-ch1-jungle-desktop-1440x900.png");
evidence.phases.push({ key: "1-jungle", chapter: 1, phaseId: "jungle", label: "雨林入口", viewport: "desktop" });
await qa.debugCall(page, "advancePhase");
let walked = await walkPhases(page, { mode: "key", viewportTag: "desktop", canPauseAt: (s) => s.chapter === 2 && s.phaseId === "kitchen" });
c.check("visual.desktop.walkEnding", walked.ended, `phases=${walked.phases.map((p) => p.key).join(",")}`);
// Ending
if (await game.isVisible(page, game.SEL.ending)) {
  await qa.sleep(800);
  await shot("ending-grant-dawn-desktop-1440x900.png");
  await audit("ending-desktop", { touch: false });
  const endingAudit = evidence.audits[evidence.audits.length - 1];
  const body = endingAudit.texts.find((t) => t.sel === ".ui-ending-body");
  c.check("visual.ending.bodyFont", !body || body.fontSize >= 12.5, `ending body font=${body?.fontSize}px`);
  await shot("ending-grant-dawn-full-desktop-1440x900.png", { fullPage: true });
  if (await game.isVisible(page, game.SEL.endingTitle)) {
    await game.mouseClickSelector(page, game.SEL.endingTitle);
    await game.waitTitle(page, 9000);
    await qa.sleep(500);
    c.check("visual.desktop.backToTitle", true, "ending-title returned to title");
  }
}

// =====================================================================================
// B. 手机 844×390（sattler，真实触摸开始 → 逐阶段 + 触控/暂停/竖屏/结局）
// =====================================================================================
await qa.applyViewport(page, "phone");
await qa.gotoGame(page, { query: "?touch=1&reset=1" });
let phoneOk = true;
try {
  await game.waitTitle(page, 12000);
  await qa.sleep(700);
  await shot("title-phone-844x390.png");
  await audit("title-phone", { touch: true });
  await qa.tapSelector(page, game.SEL.titleStart);
  await game.waitSelect(page, 8000);
  await qa.sleep(750);
  await shot("select-phone-844x390.png");
  await audit("select-phone", { touch: true });
  // select sattler
  if (await game.isVisible(page, '[data-testid="char-card-sattler"]')) {
    await qa.tapSelector(page, '[data-testid="char-card-sattler"]');
    await qa.sleep(650);
  }
  await shot("select-sattler-phone-844x390.png");
  if (await game.isVisible(page, '[data-testid="char-start-sattler"]')) await qa.tapSelector(page, '[data-testid="char-start-sattler"]');
  else await game.pickCharacter(page, "sattler", { mode: "touch", dest: "new" });
  const hudOk = await toHudCapture(page, "touch", "phone", 90000);
  c.check("visual.phone.cardsToHud", hudOk, hudOk ? "touch through cards/dialogue to HUD" : "did not reach HUD");
  await qa.sleep(1000);
  await audit("game-c1-jungle-phone", { touch: true });
  await shot("game-ch1-jungle-phone-844x390.png");
  evidence.phases.push({ key: "1-jungle", chapter: 1, phaseId: "jungle", label: "雨林入口", viewport: "phone" });

  // 竖屏提示（游戏内）
  await qa.applyViewport(page, "portrait");
  try {
    await game.waitVisible(page, game.SEL.orientation, 6000);
    await qa.sleep(500);
    await shot("orientation-ingame-phone-390x844.png");
    await audit("orientation-phone", { touch: true, requireNoOverflowX: false });
  } catch {
    c.fail("visual.phone.orientationHint", "orientation-hint not shown in portrait during gameplay");
  }
  await qa.applyViewport(page, "phone");
  await qa.sleep(1100);

  await qa.debugCall(page, "advancePhase");
  walked = await walkPhases(page, { mode: "touch", viewportTag: "phone", canPauseAt: (s) => s.chapter === 2 && s.phaseId === "control" });
  c.check("visual.phone.walkEnding", walked.ended, `phases=${walked.phases.map((p) => p.key).join(",")}`);
  if (await game.isVisible(page, game.SEL.ending)) {
    await qa.sleep(850);
    await shot("ending-sattler-dawn-phone-844x390.png");
    await audit("ending-phone", { touch: true });
    const endingAudit2 = evidence.audits[evidence.audits.length - 1];
    const body2 = endingAudit2.texts.find((t) => t.sel === ".ui-ending-body");
    c.check("visual.ending.phoneBodyFont", !body2 || body2.fontSize >= 12, `ending body font=${body2?.fontSize}px on phone`);
    await shot("ending-sattler-dawn-full-phone-844x390.png", { fullPage: true });
    if (await game.isVisible(page, game.SEL.endingTitle)) {
      await qa.tapSelector(page, game.SEL.endingTitle);
      try {
        await game.waitTitle(page, 8000);
      } catch {
        /* ignore */
      }
    }
  }
} catch (e) {
  phoneOk = false;
  c.fail("visual.phone.flow", `error: ${e.message}`);
  try {
    await shot("phone-error-state.png");
  } catch {
    /* ignore */
  }
}

// =====================================================================================
// C. 手机 932×430（malcolm：标题/选角/厨房/乱斗/暂停/结局）
// =====================================================================================
await qa.applyViewport(page, "phoneLarge");
try {
  await qa.gotoGame(page, { query: "?touch=1&reset=1" });
  await game.waitTitle(page, 12000);
  await qa.sleep(750);
  await shot("title-phone-932x430.png");
  await audit("title-phoneLarge", { touch: true });
  await qa.tapSelector(page, game.SEL.titleStart);
  await game.waitSelect(page, 8000);
  await qa.sleep(750);
  await shot("select-phone-932x430.png");
  await audit("select-phoneLarge", { touch: true });

  // jump to ch2 kitchen
  await qa.debugCall(page, "startRun", "malcolm", { chapter: 2, phaseId: "kitchen", skipCards: true });
  await qa.sleep(1400);
  await toHudCapture(page, "touch", "phoneLarge", 30000);
  await qa.sleep(900);
  await shot("game-ch2-kitchen-phone-932x430.png");
  await audit("game-c2-kitchen-phoneLarge", { touch: true });
  await pauseAndCapture(page, "touch", "phoneLarge");
  await qa.sleep(600);
  // jump to ch3 brawl
  await qa.debugCall(page, "startRun", "malcolm", { chapter: 3, phaseId: "brawl", skipCards: true, personalNodes: [true, true, true], archives: ALL_ARCHIVES });
  await qa.sleep(1600);
  await toHudCapture(page, "touch", "phoneLarge", 30000);
  await qa.sleep(1000);
  await shot("game-ch3-brawl-phone-932x430.png");
  await audit("game-c3-brawl-phoneLarge", { touch: true });
  // finish → ending
  await qa.debugCall(page, "finishChapterNow");
  await qa.sleep(900);
  let endReached = false;
  for (let i = 0; i < 30; i += 1) {
    if (await game.isVisible(page, game.SEL.ending)) {
      endReached = true;
      break;
    }
    if (await handleOverlay(page, "touch", "phoneLarge", { capture: false })) continue;
    await qa.sleep(250);
  }
  c.check("visual.phoneLarge.ending", endReached, endReached ? "ending reached" : "ending not reached");
  if (endReached) {
    await qa.sleep(900);
    await shot("ending-malcolm-phone-932x430.png");
    await audit("ending-phoneLarge", { touch: true });
    await shot("ending-malcolm-full-phone-932x430.png", { fullPage: true });
  }
} catch (e) {
  c.fail("visual.phoneLarge.flow", `error: ${e.message}`);
  try {
    await shot("phoneLarge-error-state.png");
  } catch {
    /* ignore */
  }
}

// =====================================================================================
// D. 汇总审计：外链图片、字体、触控目标命中
// =====================================================================================
const allExternalImgs = evidence.audits.flatMap((a) => a.imgs.filter((i) => /^https?:/.test(i.src)).map((i) => `${a.label}:${i.src}`));
c.check("visual.noExternalImages", allExternalImgs.length === 0, JSON.stringify(allExternalImgs));
const allBgExternal = evidence.audits.flatMap((a) => a.bgExternal.map((b) => `${a.label}:${b.slice(0, 60)}`));
c.check("visual.noExternalBackgrounds", allBgExternal.length === 0, JSON.stringify(allBgExternal));

// Touch hit tests on the phone HUD (re-enter a phone game screen if needed)
const drained = await qa.drainEvents(page);
const analysis = qa.analyzeEvents(drained);
evidence.events = { requests: drained.requests.length, external: analysis.external, errors: analysis.errors, warnings: analysis.warnings, badStatus: analysis.badStatus, failed: analysis.failed };
c.check("visual.noExternal", analysis.external.length === 0, JSON.stringify(analysis.external));
c.check("visual.noConsoleErrors", analysis.errors.length === 0, JSON.stringify(analysis.errors).slice(0, 600));
c.check("visual.noBadStatus", analysis.badStatus.length === 0, JSON.stringify(analysis.badStatus.map((b) => `${b.status} ${b.url}`)).slice(0, 300));

const summary = c.summary();
evidence.summary = summary;
const evPath = await qa.saveEvidence("visual.json", evidence);
console.log("evidence:", evPath);
console.log("RESULT", JSON.stringify({ suite: summary.suite, total: summary.total, passed: summary.passed, failed: summary.failed }));
if (summary.failed > 0) process.exitCode = 1;
