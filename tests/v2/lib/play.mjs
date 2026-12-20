/**
 * v2.0 gameplay bot helpers for QA E2E (built on tests/v2/lib/qa.mjs).
 *
 * Design: real input first — real WASD/touch-stick movement, real E/touch-interact, real mouse/K fire,
 * real clicks/taps on UI. `teleport` is used only to speed up travel (maps are 5000×2800) and for
 * deterministic scene setup; every core interaction still goes through the engine's real prompt /
 * input path. Callers record which steps were teleport-accelerated for honest reporting.
 */
import * as qa from "./qa.mjs";

const sleep = qa.sleep;

export function makeHelper(page, { mode = "keyboard" } = {}) {
  const touch = mode === "touch";
  const click = async (sel) => (touch ? qa.tapSelector(page, sel) : qa.mouseClickSelector(page, sel));
  const press = async (key) => {
    await qa.pressKey(page, key, { delay: 70 });
  };

  /** Current interactable table from the running engine. */
  const list = async () => (await qa.debugCall(page, "listInteractables")) || [];

  /** Find a target by id; safehouse/npc ids may be passed bare or with prefix. */
  async function findTarget(id) {
    const items = await list();
    let t = items.find((i) => i.id === id);
    if (!t && id.startsWith("safehouse:")) t = items.find((i) => i.id === id);
    if (!t && !id.includes(":")) {
      t = items.find((i) => i.id === `safehouse:${id}` || i.id === `npc:${id}`);
    }
    return t || null;
  }

  /** Real interact press: E on desktop, touch-interact on touch (falls back to E). */
  async function pressInteract() {
    if (touch) {
      if (await qa.isVisible(page, '[data-testid="touch-interact"]')) {
        await qa.tapSelector(page, '[data-testid="touch-interact"]');
        return "touch-interact";
      }
    }
    await qa.pressKey(page, "e", { delay: 80 });
    return "E";
  }

  /** Current dialogue DOM summary. */
  async function dialogueDom() {
    return page.evaluate(() => {
      const root = document.querySelector('[data-testid="dialogue-box"]');
      if (!root) return { visible: false, choices: [], text: "", speaker: "", skip: false };
      const r = root.getBoundingClientRect();
      const cs = getComputedStyle(root);
      const visible = r.width > 0 && r.height > 0 && cs.display !== "none" && cs.visibility !== "hidden" && !root.hidden;
      const choicesEl = root.querySelector('[data-testid="dialogue-choices"]');
      let choices = [];
      if (choicesEl && !choicesEl.hidden) {
        choices = [...choicesEl.querySelectorAll('[data-testid^="dialogue-choice-"]')].map((b) => ({
          id: b.getAttribute("data-testid").replace("dialogue-choice-", ""),
          label: (b.innerText || "").replace(/\s+/g, " ").trim(),
          visible: b.getBoundingClientRect().width > 0,
        }));
      }
      const skipEl = root.querySelector('[data-testid="dialogue-skip"]');
      const skip = !!skipEl && !skipEl.hidden && skipEl.getBoundingClientRect().width > 0;
      return {
        visible,
        choices: choices.filter((c) => c.visible),
        text: (root.querySelector('[data-testid="dialogue-text"]')?.textContent || "").trim(),
        speaker: (root.querySelector('[data-testid="dialogue-speaker"]')?.textContent || "").trim(),
        skip,
      };
    });
  }

  /**
   * Drive an open dialogue with real input until it closes.
   * `choose` = choice id to click when a choice list appears ('accept' | 'decline' | ...).
   * Returns { ok, chosen, skipped, steps }.
   */
  async function driveDialogue({ choose = null, timeout = 25000, preferSkip = false } = {}) {
    const t0 = Date.now();
    let chosen = null;
    let steps = 0;
    let lastText = "";
    while (Date.now() - t0 < timeout) {
      const d = await dialogueDom();
      if (!d.visible) {
        // allow the leave transition to finish
        await sleep(120);
        if (!(await dialogueDom()).visible) return { ok: true, chosen, steps };
        continue;
      }
      steps += 1;
      if (d.choices.length && choose && chosen == null) {
        const sel = `[data-testid="dialogue-choice-${choose}"]`;
        await click(sel);
        chosen = choose;
        await sleep(420);
        continue;
      }
      if (preferSkip && d.skip) {
        await click('[data-testid="dialogue-skip"]');
        await sleep(380);
        continue;
      }
      // Advance one line: Space (desktop) / tap the text (touch). Clicking the text first completes typing.
      if (d.text !== lastText) lastText = d.text;
      if (touch) {
        await qa.tapSelector(page, '[data-testid="dialogue-text"]').catch(() => qa.tapSelector(page, '[data-testid="dialogue-box"]'));
      } else {
        await qa.pressKey(page, "Space", { delay: 90 });
      }
      await sleep(260);
    }
    return { ok: false, chosen, steps };
  }

  /**
   * Approach a target with teleport (travel acceleration), verify the prompt/range with a short real
   * walk when possible, then press the real interact key. `done(before, after, extra)` decides success.
   * Offsets are tried in order so wall-adjacent targets still work.
   */
  async function approachInteract(id, { done = null, offsets = null, mode: imode = mode, teleport = true, walkMs = 0, choose = null, preferSkip = false, timeout = 12000 } = {}) {
    const before = await qa.v2State(page);
    const t = await findTarget(id);
    if (!t) return { ok: false, error: `target not found: ${id}`, before };
    const offs = offsets || [
      [0, 26],
      [24, 14],
      [-24, 14],
      [0, -26],
      [30, 0],
      [-30, 0],
      [0, 44],
    ];
    let lastState = before;
    for (const [dx, dy] of offs) {
      if (teleport) {
        await qa.debugCall(page, "teleport", t.x + dx, t.y + dy);
        await sleep(240);
      }
      if (walkMs > 0) {
        // short real WASD nudge to exercise real movement on the final approach
        await qa.holdKey(page, "d", Math.min(280, walkMs));
        await sleep(160);
      }
      const pre = await qa.v2State(page);
      const prompt = pre?.prompt || null;
      await pressInteract();
      await sleep(420);
      // dialogue-driven interactions (nodes / NPCs / cutscene) may open a dialogue first
      let dlg = await dialogueDom();
      if (dlg.visible) {
        const dr = await driveDialogue({ choose, preferSkip, timeout });
        if (choose && !dr.chosen && dlg.choices.length) {
          // choice list was open before we started; try direct click
          await click(`[data-testid="dialogue-choice-${choose}"]`).catch(() => {});
          await sleep(500);
          await driveDialogue({ choose, preferSkip, timeout });
        }
      }
      // wait for state change / predicate
      const deadline = Date.now() + Math.min(timeout, 9000);
      let after = await qa.v2State(page);
      let ok = false;
      while (Date.now() < deadline) {
        after = await qa.v2State(page);
        try {
          ok = done ? !!done(before, after, { prompt, target: t }) : JSON.stringify(after) !== JSON.stringify(before);
        } catch {
          ok = false;
        }
        if (ok) break;
        // if another dialogue popped up, drive it
        const d2 = await dialogueDom();
        if (d2.visible) await driveDialogue({ choose, preferSkip, timeout: 12000 });
        await sleep(140);
      }
      lastState = after;
      if (ok) return { ok: true, prompt, target: t, before, after, offset: [dx, dy] };
      // close any stray dialogue / modal before retrying
      if (await dialogueDom().then((d) => d.visible)) await driveDialogue({ choose, preferSkip, timeout: 6000 });
      if (await qa.isVisible(page, '[data-testid="archive-screen"]')) {
        await click('[data-testid="archive-close"]').catch(() => {});
        await sleep(350);
      }
    }
    return { ok: false, error: "interact did not take effect", prompt: null, target: t, before, after: lastState };
  }

  /** Walk with real keys toward a world point for up to maxMs (no pathfinding; short nudges only). */
  async function walkToward(x, y, { maxMs = 1500, stopDist = 40, mode: wmode = mode } = {}) {
    const t0 = Date.now();
    let last = await qa.v2State(page);
    const start = { x: last?.player?.x ?? 0, y: last?.player?.y ?? 0 };
    let held = new Set();
    while (Date.now() - t0 < maxMs) {
      last = await qa.v2State(page);
      if (!last?.player) break;
      const dx = x - last.player.x;
      const dy = y - last.player.y;
      if (Math.hypot(dx, dy) <= stopDist) break;
      if (wmode === "touch") {
        // single short stick push in the desired direction
        const dir = { x: dx / (Math.hypot(dx, dy) || 1), y: dy / (Math.hypot(dx, dy) || 1) };
        await qa.stick(page, '[data-testid="touch-stick-move"]', dir, 160, { id: 2 });
        await sleep(80);
        continue;
      }
      const want = new Set();
      if (dx > 14) want.add("d");
      if (dx < -14) want.add("a");
      if (dy > 14) want.add("s");
      if (dy < -14) want.add("w");
      for (const k of [...held]) {
        if (!want.has(k)) {
          await qa.keyUp(page, k);
          held.delete(k);
        }
      }
      for (const k of want) {
        if (!held.has(k)) {
          await qa.keyDown(page, k);
          held.add(k);
        }
      }
      await sleep(110);
    }
    for (const k of held) await qa.keyUp(page, k);
    await sleep(180);
    const end = await qa.v2State(page);
    return {
      start,
      end: { x: end?.player?.x ?? 0, y: end?.player?.y ?? 0 },
      moved: Math.hypot((end?.player?.x ?? 0) - start.x, (end?.player?.y ?? 0) - start.y),
      arrived: end?.player ? Math.hypot(x - end.player.x, y - end.player.y) <= stopDist + 12 : false,
    };
  }

  /** Aim real mouse at a world point and hold fire for holdMs (re-aiming at `getTarget()` positions). */
  async function mouseFireAt(getTarget, { durationMs = 1400, aimOffset = null, reaimMs = 120 } = {}) {
    const t0 = Date.now();
    let shots = 0;
    let aimed = 0;
    let first = true;
    while (Date.now() - t0 < durationMs) {
      const tgt = typeof getTarget === "function" ? await getTarget() : getTarget;
      if (!tgt) break;
      const c = await qa.worldToClient(page, tgt.x + (aimOffset?.x ?? 0), tgt.y + (aimOffset?.y ?? 0));
      if (!c) throw new Error("worldToClient unavailable");
      await page.mouse.move(c.x, c.y, { steps: 2 });
      aimed += 1;
      await sleep(30);
      if (first) {
        await page.mouse.down();
        first = false;
      }
      await sleep(reaimMs);
    }
    if (!first) await page.mouse.up();
    await sleep(90);
    return { aimed, shootMs: Date.now() - t0 };
  }

  /** Hold K (keyboard-only auto-aim fire) for durationMs. */
  async function holdFireKey(durationMs = 1200) {
    await qa.keyDown(page, "k");
    await sleep(durationMs);
    await qa.keyUp(page, "k");
    await sleep(120);
  }

  /** Aim the right stick toward a world target and hold (auto-fire while pushed). */
  async function stickFireAt(getTarget, { durationMs = 1400, reaimMs = 160, id = 3 } = {}) {
    const t0 = Date.now();
    let first = true;
    let end = null;
    const rect = await qa.getRect(page, '[data-testid="touch-stick-aim"]');
    while (Date.now() - t0 < durationMs) {
      const st = await qa.v2State(page);
      const tgt = typeof getTarget === "function" ? await getTarget(st) : getTarget;
      if (!tgt || !st?.player) break;
      const dx = tgt.x - st.player.x;
      const dy = tgt.y - st.player.y;
      const len = Math.hypot(dx, dy) || 1;
      const R = Math.min(rect.w, rect.h) * 0.36;
      const p = { x: rect.cx + (dx / len) * R, y: rect.cy + (dy / len) * R, id, radiusX: 10, radiusY: 10, force: 1 };
      if (first) {
        await page.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: rect.cx, y: rect.cy, id, radiusX: 10, radiusY: 10, force: 1 }] });
        await sleep(40);
        first = false;
      }
      await page.cdp("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [p] });
      end = p;
      await sleep(reaimMs);
    }
    await page.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(90);
    return { end };
  }

  /** Pick the nearest live dino of a species (optionally within maxDist). */
  async function nearestDino(species = null, { maxDist = 900, state = null, includeDead = false } = {}) {
    const st = state || (await qa.v2State(page));
    if (!st?.player) return null;
    const list2 = (st.dinos || []).filter((d) => (!species || d.species === species) && (includeDead || !d.dead));
    list2.sort((a, b) => Math.hypot(a.x - st.player.x, a.y - st.player.y) - Math.hypot(b.x - st.player.x, b.y - st.player.y));
    const d = list2[0];
    if (!d) return null;
    return Math.hypot(d.x - st.player.x, d.y - st.player.y) <= maxDist ? d : null;
  }

  /** Open pause (Esc on desktop / touch-pause on touch), wait pause-screen. */
  async function openPause({ timeout = 6000 } = {}) {
    if (touch) {
      if (await qa.isVisible(page, '[data-testid="touch-pause"]')) await qa.tapSelector(page, '[data-testid="touch-pause"]');
      else await press("Escape");
    } else {
      await press("Escape");
    }
    await qa.waitVisible(page, '[data-testid="pause-screen"]', timeout);
    await sleep(450);
  }

  async function resumePause() {
    if (await qa.isVisible(page, '[data-testid="pause-resume"]')) await click('[data-testid="pause-resume"]');
    await qa.waitHidden(page, '[data-testid="pause-screen"]', 6000).catch(() => {});
    await sleep(450);
  }

  async function pauseTab(tab) {
    await click(`[data-testid="pause-tab-${tab}"]`);
    await sleep(450);
  }

  /**
   * Try to start a fresh run from the title/select UI using real clicks/taps:
   * title-start → select → character card → difficulty → select-start → (overwrite confirm if any)
   * → prologue (click/Space) → chapter card (click/Space) → HUD.
   */
  async function startRunUi(character = "grant", { difficulty = "survival", skipPrologue = true, skipChapter = true, timeout = 90000 } = {}) {
    await qa.waitTitle(page, 20000);
    await click('[data-testid="title-start"]');
    await qa.waitSelect(page, 15000);
    await sleep(500);
    await click(`[data-testid="char-card-${character}"]`);
    await sleep(420);
    if (await qa.isVisible(page, `[data-testid="select-difficulty-${difficulty}"]`)) {
      await click(`[data-testid="select-difficulty-${difficulty}"]`);
      await sleep(350);
    }
    await click('[data-testid="select-start"]');
    await sleep(900);
    if (await qa.isVisible(page, '[data-testid="select-confirm"]')) {
      await click('[data-testid="select-confirm-ok"]');
      await sleep(700);
    }
    // prologue
    let pro = true;
    try {
      await qa.waitVisible(page, '[data-testid="prologue-screen"]', 15000);
    } catch {
      pro = false;
    }
    if (pro) {
      await sleep(750);
      if (skipPrologue) {
        const btn = await qa.isVisible(page, '[data-testid="prologue-continue"]');
        if (btn) await click('[data-testid="prologue-continue"]');
        else await qa.pressKey(page, "Space");
      }
    }
    // chapter card
    let ch = true;
    try {
      await qa.waitVisible(page, '[data-testid="chapter-screen"]', 15000);
    } catch {
      ch = false;
    }
    if (ch) {
      await sleep(650);
      if (skipChapter) {
        const btn = await qa.isVisible(page, '[data-testid="chapter-continue"]');
        if (btn) await click('[data-testid="chapter-continue"]');
        else await qa.pressKey(page, "Space");
      }
    }
    await qa.waitGame(page, { timeout });
    await sleep(900);
    return { prologue: pro, chapterCard: ch };
  }

  return {
    page,
    mode,
    touch,
    click,
    press,
    list,
    findTarget,
    pressInteract,
    dialogueDom,
    driveDialogue,
    approachInteract,
    walkToward,
    mouseFireAt,
    holdFireKey,
    stickFireAt,
    nearestDino,
    openPause,
    resumePause,
    pauseTab,
    startRunUi,
  };
}

export { qa };
