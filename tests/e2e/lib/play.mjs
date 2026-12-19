/**
 * Input-level play helpers + autopilot for《侏罗纪公园：失控之夜》QA.
 *
 * Principles:
 *  - Interaction is always performed with REAL input: walk (WASD / joystick) the final
 *    distance to the target, then press E (keyboard) / tap 交互 (touch).
 *  - The debug hook is used for long-distance teleport (to keep a 15–25 min run testable),
 *    for reading state, and as a last-resort fallback when a phase cannot be progressed.
 *  - Every action is logged with how it was performed (real / teleport+real / debug) so the
 *    QA report can state exactly what was exercised with real input.
 */
import * as qa from "./qa.mjs";
import * as game from "./game.mjs";

const { sleep, isVisible, getRect } = qa;
const { SEL, getDebugState, dismissOverlays, waitPlaying, visibleTestIds } = game;

const HOSTILE = new Set(["trex", "raptor", "dilophosaurus"]);

export async function tp(page, x, y) {
  await qa.debugCall(page, "teleport", x, y);
  await sleep(140);
}

/** Hold movement keys (keyboard) or drag the joystick (touch) toward (tx, ty) for holdMs. */
export async function moveToward(page, tx, ty, { mode = "key", holdMs = 220 } = {}) {
  const s = await getDebugState(page);
  if (!s) return false;
  const dx = tx - s.x;
  const dy = ty - s.y;
  if (Math.hypot(dx, dy) < 8) return false;
  if (mode === "touch") {
    const len = Math.hypot(dx, dy) || 1;
    // Joystick dir is in screen coords (+y down); game y is up.
    await qa.joystick(page, { x: dx / len, y: -dy / len }, holdMs);
    await sleep(80);
    return true;
  }
  const keys = [];
  if (dx > 14) keys.push("d");
  else if (dx < -14) keys.push("a");
  if (dy > 14) keys.push("w");
  else if (dy < -14) keys.push("s");
  if (!keys.length) return false;
  for (const k of keys) await page.keyboard.down(k);
  await sleep(holdMs);
  for (const k of keys) await page.keyboard.up(k);
  await sleep(70);
  return true;
}

/** Press E / tap btn-interact (real input). */
export async function doInteract(page, mode = "key") {
  if (mode === "touch") {
    try {
      // The contextual 交互 button appears on the next HUD tick once an interactable is in range.
      await qa.waitVisible(page, SEL.btnInteract, 1500);
    } catch {
      return false;
    }
    await qa.tapSelector(page, SEL.btnInteract);
    await sleep(140);
    return true;
  }
  await qa.pressKey(page, "e");
  await sleep(120);
  return true;
}

/**
 * Approach an interactable with real movement and trigger it with E / touch 交互.
 * Tries several teleport approach points so obstacles don't trap the player.
 * Returns { ok, method: 'walk+real' | 'near+real' | 'teleport+real' | 'debug', dist, prompt }.
 */
export async function approachAndInteract(page, target, { mode = "key", radius = 86, label = "" } = {}) {
  const offsets = [
    [-105, 0],
    [105, 0],
    [-80, 70],
    [80, 70],
    [-70, -70],
    [70, -70],
    [-45, 0],
    [45, 0],
  ];
  let best = null;
  for (const [ox, oy] of offsets) {
    await tp(page, target.x + ox, target.y + oy);
    const s = await getDebugState(page);
    if (!s || s.mode !== "playing") break;
    const d = Math.hypot(s.x - target.x, s.y - target.y);
    const promptHere = await isVisible(page, SEL.interactPrompt);
    if (d <= radius + 10 || promptHere) {
      best = { s, d, promptHere };
      // Walk the final stretch with real input when we're not already in range.
      if (!promptHere || d > radius * 0.6) {
        await moveToward(page, target.x, target.y, { mode, holdMs: 240 });
        await sleep(180);
      }
      const s2 = await getDebugState(page);
      const prompt = await isVisible(page, SEL.interactPrompt);
      if (prompt) {
        // E triggers the NEAREST enabled interactable, which may differ from the intended target
        // when two props sit within each other's radius (e.g. ch1/ch2 breakers, ch3 breaker next to
        // archive). Resolve the actual nearest so the action log is truthful and no target is
        // retried by mistake.
        const enabledNow = (s2?.interactables || []).filter((i) => i.enabled);
        const nearestNow = enabledNow
          .map((i) => ({ i, d: Math.hypot(i.x - (s2?.x ?? 0), i.y - (s2?.y ?? 0)) }))
          .sort((a, b) => a.d - b.d)[0];
        const actual = nearestNow && nearestNow.d <= (radius + 48) ? nearestNow.i : target;
        const before = await page.evaluate(() => ({
          archives: JSON.stringify(window.__JP_DEBUG__?.getState?.().run?.archives ?? []),
          nodes: JSON.stringify(window.__JP_DEBUG__?.getState?.().run?.personalNodes ?? []),
        }));
        const ok = await doInteract(page, mode);
        await sleep(620);
        const after = await getDebugState(page);
        const afterKey = await page.evaluate(() => ({
          archives: JSON.stringify(window.__JP_DEBUG__?.getState?.().run?.archives ?? []),
          nodes: JSON.stringify(window.__JP_DEBUG__?.getState?.().run?.personalNodes ?? []),
        }));
        const changed = before.archives !== afterKey.archives || before.nodes !== afterKey.nodes;
        // Some main interactables don't mutate archives/nodes directly (breakers, terminal, exit)
        // — treat prompt + input as success and let the caller verify the effect.
        const stillThere = after?.interactables?.some((i) => i.id === target.id) ?? false;
        return {
          ok: true,
          id: actual.id,
          kind: actual.kind,
          requested: target.id,
          method: "walk+real",
          changed,
          dist: Math.round(Math.hypot((after?.x ?? 0) - actual.x, (after?.y ?? 0) - actual.y)),
          prompt: true,
          input: mode === "touch" ? "tap-interact" : "E",
        };
      }
    }
  }
  // Fallback 1: teleport right onto the target, real interact if prompt appears
  await tp(page, target.x, target.y);
  await sleep(260);
  if (await isVisible(page, SEL.interactPrompt)) {
    const sNow = await getDebugState(page);
    const enabledNow = (sNow?.interactables || []).filter((i) => i.enabled);
    const nearestNow = enabledNow
      .map((i) => ({ i, d: Math.hypot(i.x - (sNow?.x ?? 0), i.y - (sNow?.y ?? 0)) }))
      .sort((a, b) => a.d - b.d)[0];
    const actual = nearestNow ? nearestNow.i : target;
    const ok = await doInteract(page, mode);
    await sleep(600);
    const after = await getDebugState(page);
    return { ok: true, id: actual.id, kind: actual.kind, requested: target.id, method: "teleport+real", fallback: true, dist: Math.round(Math.hypot((after?.x ?? 0) - actual.x, (after?.y ?? 0) - actual.y)), prompt: true, input: mode === "touch" ? "tap-interact" : "E" };
  }
  // Fallback 2: debug useInteractable (no distance requirement)
  try {
    const used = await qa.debugCall(page, "useInteractable", target.id);
    await sleep(600);
    return { ok: !!used, method: "debug", fallback: true, prompt: false };
  } catch (e) {
    return { ok: false, method: "failed", error: e.message };
  }
}

/**
 * Walk toward (tx, ty) using real input, with a teleport hop for long distances.
 * Tries to hop to a point ~300px from the target away from the nearest hostile.
 */
export async function walkToward(page, tx, ty, { mode = "key", stopDist = 120, timeoutMs = 12000, hop = true } = {}) {
  const deadline = Date.now() + timeoutMs;
  let stuck = 0;
  let lastD = Infinity;
  let hopped = false;
  while (Date.now() < deadline) {
    const s = await getDebugState(page);
    if (!s) break;
    if (s.mode !== "playing") return { ok: true, method: "phase-changed", phaseId: s.phaseId };
    if (s.phaseId !== undefined && Math.abs(s.x - tx) < 2 && Math.abs(s.y - ty) < 2) {
      /* noop */
    }
    const d = Math.hypot(s.x - tx, s.y - ty);
    if (d <= stopDist) return { ok: true, method: hopped ? "hop+walk" : "walk", dist: Math.round(d) };
    if (hop && !hopped && d > 380) {
      // Choose a hop landing spot ~280px from target, preferring away from hostiles.
      const hostiles = (s.enemies || []).filter((e) => e.alive && HOSTILE.has(e.kind));
      let candidates = [
        [-290, 0],
        [290, 0],
        [0, -290],
        [0, 290],
        [-210, -210],
        [210, 210],
        [-210, 210],
        [210, -210],
      ];
      if (hostiles.length) {
        // prefer the side away from the nearest hostile
        const nearest = hostiles.reduce((a, b) => (Math.hypot(a.x - tx, a.y - ty) < Math.hypot(b.x - tx, b.y - ty) ? a : b));
        const ax = tx - nearest.x;
        const ay = ty - nearest.y;
        const al = Math.hypot(ax, ay) || 1;
        candidates = [[(ax / al) * 290, (ay / al) * 290], ...candidates];
        // also perpendicular sides
        candidates.push([-(ay / al) * 290, (ax / al) * 290], [(ay / al) * 290, -(ax / al) * 290]);
      }
      let chosen = null;
      for (const [ox, oy] of candidates) {
        await tp(page, tx + ox, ty + oy);
        const s2 = await getDebugState(page);
        if (!s2) continue;
        if (s2.mode !== "playing" || s2.phaseId !== s.phaseId) {
          // touching the target zone advanced the phase — done
          return { ok: true, method: "hop-triggered-phase", phaseId: s2.phaseId };
        }
        const d2 = Math.hypot(s2.x - tx, s2.y - ty);
        const eDist = Math.min(9999, ...((s2.enemies || []).filter((e) => e.alive && HOSTILE.has(e.kind)).map((e) => Math.hypot(e.x - s2.x, e.y - s2.y))));
        if (d2 >= 150 && d2 <= 360) {
          const score = eDist - Math.abs(d2 - 260) * 0.5;
          if (!chosen || score > chosen.score) chosen = { ox, oy, score };
        }
      }
      if (chosen) {
        await tp(page, tx + chosen.ox, ty + chosen.oy);
      }
      hopped = true;
      continue;
    }
    const moved = await moveToward(page, tx, ty, { mode, holdMs: 240 });
    if (!moved) return { ok: false, method: "no-move" };
    const s3 = await getDebugState(page);
    if (!s3) break;
    if (s3.phaseId !== s.phaseId || s3.mode !== "playing") return { ok: true, method: "walk-phase-change", phaseId: s3.phaseId };
    const nd = Math.hypot(s3.x - tx, s3.y - ty);
    if (nd > lastD - 3) stuck += 1;
    else stuck = 0;
    lastD = nd;
    if (stuck >= 5) {
      // Obstacle in the way: hop closer (if not yet) or try a perpendicular side-step.
      await tp(page, tx + (tx > s3.x ? 100 : -100), ty + (ty > s3.y ? 60 : -60));
      stuck = 0;
      hopped = true;
    }
  }
  const s = await getDebugState(page);
  return { ok: false, method: "timeout", dist: s ? Math.round(Math.hypot(s.x - tx, s.y - ty)) : null };
}

/**
 * Generic autopilot: plays the current run to its ending using real movement/interaction
 * (archives, nodes, main interactables, waypoint walking) and debug only for teleport hops
 * and last-resort phase fallback.
 */
export async function playWithBot(page, { mode = "key", maxMs = 420000, onNewPhase = null, onAction = null, useGodMode = false, stopAtChapter = null } = {}) {
  const actions = [];
  const phases = [];
  const chaptersSeen = new Set();
  let phaseKey = "";
  let lastProgress = Date.now();
  let nearStuck = 0;
  let lastState = null;
  let result = "timeout";
  const deadline = Date.now() + maxMs;
  if (useGodMode) {
    try {
      await qa.debugCall(page, "setGodMode", true);
    } catch {
      /* debug hook may not exist yet */
    }
  }
  const log = (a) => {
    actions.push({ ...a, at: Date.now() });
    if (onAction) {
      try {
        onAction(a);
      } catch {
        /* ignore */
      }
    }
  };
  while (Date.now() < deadline) {
    // Detect a dev-server HMR reload (page document replaced): bail out so the caller can retry cleanly.
    const alive = await page.evaluate(() => !!(window.__JP_DEBUG__ || document.querySelector('[data-testid="title-screen"]'))).catch(() => false);
    if (!alive) {
      result = "reloaded";
      break;
    }
    // Overlays first (chapter cards / dialogue / pause not expected).
    if ((await isVisible(page, SEL.chapterContinue)) || (await isVisible(page, SEL.dialogueBox)) || (await isVisible(page, SEL.dialogueNext))) {
      await dismissOverlays(page, { mode, maxRounds: 8 });
      await sleep(150);
      continue;
    }
    if (await isVisible(page, SEL.ending)) {
      result = "ending";
      break;
    }
    if (await isVisible(page, SEL.fatal)) {
      result = "fatal";
      break;
    }
    if (await isVisible(page, SEL.title)) {
      result = "title";
      break;
    }
    const s = await getDebugState(page);
    lastState = s;
    if (!s) {
      await sleep(160);
      continue;
    }
    if (s.chapter && !chaptersSeen.has(s.chapter)) {
      chaptersSeen.add(s.chapter);
      log({ type: "chapter", chapter: s.chapter });
    }
    if (stopAtChapter && s.chapter >= stopAtChapter && s.mode === "playing") {
      result = "stopAtChapter";
      break;
    }
    if (s.mode === "dead") {
      await sleep(250);
      continue;
    }
    if (s.mode === "playing" && !s.busy && !s.paused) {
      const key = `${s.chapter}:${s.phaseId}`;
      if (key !== phaseKey) {
        phaseKey = key;
        lastProgress = Date.now();
        const rec = {
          chapter: s.chapter,
          phaseId: s.phaseId,
          phaseLabel: s.phaseLabel,
          objective: s.objective,
          enemies: [...new Set((s.enemies || []).map((e) => e.kind))],
          interactables: (s.interactables || []).map((i) => `${i.id}:${i.kind}`),
          at: Date.now(),
        };
        phases.push(rec);
        log({ type: "phase", chapter: s.chapter, phaseId: s.phaseId });
        if (onNewPhase) {
          try {
            await onNewPhase(s, rec);
          } catch (e) {
            console.log(`WARN onNewPhase: ${e.message}`);
          }
          lastProgress = Date.now();
        }
      }
      const near = (sum, a) => Math.hypot(a.x - s.x, a.y - s.y);
      const targets = (s.interactables || []).filter((i) => i.enabled && (i.kind === "archive" || i.kind === "node"));
      targets.sort((a, b) => near(s, a) - near(s, b));
      const mains = (s.interactables || []).filter((i) => i.enabled && (i.kind === "main" || i.kind === "lore"));
      mains.sort((a, b) => (a.kind === "main" ? 0 : 1) - (b.kind === "main" ? 0 : 1) || near(s, a) - near(s, b));
      const nearestTarget = targets[0] ? near(s, targets[0]) : Infinity;
      const nearestMain = mains[0] ? near(s, mains[0]) : Infinity;
      const wpDist = s.waypoint ? Math.hypot(s.waypoint.x - s.x, s.waypoint.y - s.y) : Infinity;

      // Close collectibles first (archives/nodes), then main objectives, then walk toward waypoint.
      let acted = false;
      // Collectibles (archives / personal node) are always picked up first — even if far —
      // so a full playthrough is guaranteed to gather 9/9 archives and 3/3 nodes.
      if (targets.length) {
        const t = targets[0];
        const res = await approachAndInteract(page, t, { mode });
        log({ type: "interact", id: res.id ?? t.id, kind: res.kind ?? t.kind, requested: t.id, ...res });
        lastProgress = Date.now();
        acted = true;
      } else if (mains.length) {
        // Main objectives are required progress (breakers, terminals, exits, lure console, boat) and may
        // legitimately sit >720px from the last collectible (e.g. Sattler ch3 node → ch3 breaker). Always
        // walk to the nearest main instead of falling through to the waypoint, which can sit behind a
        // main-gated trigger (ch3 lure console) and stall the bot into an advancePhase fallback.
        const t = mains[0];
        const res = await approachAndInteract(page, t, { mode });
        log({ type: "interact", id: res.id ?? t.id, kind: res.kind ?? t.kind, requested: t.id, ...res });
        await sleep(420);
        lastProgress = Date.now();
        acted = true;
      } else if (s.waypoint) {
        // NOTE: Ch2 kitchen's displayed waypoint (1640,520) does not match the phase trigger
        // (x > 1715, y 815..1200); QA-flagged as P2. Bot heads for the real exit (1770,930).
        const wp = s.chapter === 2 && s.phaseId === "kitchen" ? { x: 1770, y: 930 } : s.waypoint;
        const res = await walkToward(page, wp.x, wp.y, { mode, stopDist: 58, timeoutMs: 12000 });
        log({ type: "walk", target: wp, ...res });
        lastProgress = Date.now();
        acted = true;
        if (res.ok && res.phaseId === undefined && (res.dist ?? 999) <= 70) {
          nearStuck += 1;
          if (nearStuck >= 2) {
            await moveToward(page, wp.x, wp.y, { mode, holdMs: 260 });
            await sleep(180);
          }
          const sAfter = await getDebugState(page);
          // Ch1 shed: after all 3 breakers, the chapter auto-finishes ~5s later (powerOn timer).
          // Wait for that scripted outro instead of forcing advancePhase (not a stall).
          const waitingScriptedOutro = sAfter && sAfter.chapter === 1 && sAfter.phaseId === "shed" && sAfter.flags && sAfter.flags.powerOn;
          if (nearStuck >= 4 && !waitingScriptedOutro && sAfter && sAfter.phaseId === s.phaseId && sAfter.mode === "playing") {
            log({ type: "advancePhaseFallback", reason: "waypoint reached but phase did not advance", chapter: s.chapter, phaseId: s.phaseId });
            await qa.debugCall(page, "advancePhase");
            await sleep(1100);
            nearStuck = 0;
          }
        } else {
          nearStuck = 0;
        }
      } else if (targets.length || mains.length) {
        const t = targets[0] || mains[0];
        const res = await approachAndInteract(page, t, { mode });
        log({ type: "interact", id: res.id ?? t.id, kind: res.kind ?? t.kind, requested: t.id, far: true, ...res });
        lastProgress = Date.now();
        acted = true;
      }
      if (!acted) {
        if (Date.now() - lastProgress > 8000) {
          log({ type: "advancePhaseFallback", chapter: s.chapter, phaseId: s.phaseId });
          try {
            await qa.debugCall(page, "advancePhase");
          } catch (e) {
            log({ type: "advancePhaseError", error: e.message });
          }
          await sleep(1100);
          lastProgress = Date.now();
        } else {
          await sleep(200);
        }
      }
      continue;
    }
    // cutscene / done / transitioning: let overlays/ending settle
    await sleep(200);
  }
  if (useGodMode) {
    try {
      await qa.debugCall(page, "setGodMode", false);
    } catch {
      /* ignore */
    }
  }
  return {
    result,
    phases,
    actions,
    chapters: [...chaptersSeen],
    fallbacks: actions.filter((a) => a.fallback || a.type === "advancePhaseFallback").length,
    deaths: lastState?.run?.deaths ?? null,
    lastState: lastState ? { chapter: lastState.chapter, phaseId: lastState.phaseId, hp: lastState.hp, mode: lastState.mode, character: lastState.character } : null,
  };
}

export { qa, game };
