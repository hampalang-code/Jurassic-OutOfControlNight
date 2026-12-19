/**
 * 配音版 E2E 验收（5174 无 HMR；桌面 1440×900 + 手机 844×390 触控）。
 *
 * 覆盖（对应 task-10）：
 *  A. 标题配音开关：默认开、点击关闭、meta.voice 持久化、刷新保持、重新开启
 *  B. 序章/章节卡自动朗读 + 点击即切（截断语音、不自动推进）
 *  C. 过场对白（5 句：ch1_intro 3 + char_intro_grant 2）：逐句自动推进（语音播完 +0.6s 切句）、
 *     Space 跳过当前句并截断、Skip 结束（随后进入 HUD 无线电属正常）
 *  D. HUD 无线电（ch1_brachiosaurus 2 句）：字幕逐句停留 ≈ clip+0.4s；播放 key 与清单一致；播完停声
 *  E. 暂停立即停声、恢复后重播当前无线电；暂停页配音开关；音乐压低（audioDebug.voice.ducked）
 *  F. 死亡立即停声（cancelRadio）、无后续语音；检查点复活后保持静默
 *  G. 结局自动朗读 +「朗读/停止」切换 + 底部按钮停声
 *  H. 档案阅读器「朗读档案/停止」+ 关闭阅读器/关闭暂停停声（切换档案 = 关闭后重开另一个）
 *  I. voiceEnabled=false：不自动播/按钮禁用/对白保持手动节奏；重新开启恢复
 *  J. 手机 844×390：触控开关/朗读按钮热区与命中、无溢出、截图 11–14
 *  K. 无 console error / 无外部请求 / 无 404（配音全部本地）
 *
 * 观测手段：window.__JP_DEBUG__（getState().audio / audioDebug()）+ 注入式音频探针
 * （fetch / decodeAudioData / AudioBufferSourceNode 起止与时长）+ DOM 状态，三者互证。
 * 运行：ego-browser nodejs < tests/e2e/voice.mjs
 */
const { pathToFileURL } = await import("node:url");
const qa = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/qa.mjs").href);
const game = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/game.mjs").href);
const voice = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/voice.mjs").href);

const task = await qa.openSpace();
const page = task.page("p1");
const c = qa.createChecker("voice");
const evidence = { at: new Date().toISOString(), screenshots: [], sections: {}, manifest: null };
const sleep = qa.sleep;
const shot = async (name, dir = "artifacts/qa/voice") => {
  const p = await qa.shot(page, name, { dir });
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

/** DOM probe: visibility/disabled/text/aria/rect. */
async function dom(sel) {
  return page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return { exists: false, visible: false, disabled: false, text: "", pressed: null, rect: [0, 0, 0, 0], hidden: true, cls: "" };
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const visible = r.width > 0 && r.height > 0 && cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.02;
    return {
      exists: true,
      visible,
      hidden: el.hidden,
      disabled: !!el.disabled,
      text: ((el.innerText || el.getAttribute("aria-label") || "") + "").replace(/\s+/g, " ").trim(),
      pressed: el.getAttribute("aria-pressed"),
      rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
      cls: String(el.className || ""),
    };
  }, sel);
}

/** Wait until voice playback appears in debug (or probe when debug lacks playing). */
async function voiceStart({ keyIncludes = null, timeout = 14000 } = {}) {
  const deadline = Date.now() + timeout;
  let last = null;
  let pr = null;
  while (Date.now() < deadline) {
    last = await voice.readVoiceState(page);
    pr = await voice.readVoiceProbe(page);
    const dbg = last?.ok && last.merged.playing === true && (keyIncludes == null || (last.merged.key || "").includes(keyIncludes));
    const probe = (pr?.voiceSources || []).length > 0 && pr.activeVoiceCount > 0;
    if (dbg) return { ok: true, via: "debug", state: last, probe: pr };
    if (last?.ok && last.merged.playing == null && probe) return { ok: true, via: "probe", state: last, probe: pr };
    await sleep(90);
  }
  return { ok: false, state: last, probe: pr };
}

/** Wait until voice playback stops (debug says not playing & probe has no active voice-like source). */
async function voiceStopped({ timeout = 7000 } = {}) {
  const deadline = Date.now() + timeout;
  let last = null;
  let pr = null;
  while (Date.now() < deadline) {
    last = await voice.readVoiceState(page);
    pr = await voice.readVoiceProbe(page);
    const dbg = last?.ok && (last.merged.playing === false || last.merged.playing == null);
    const probe = !pr || pr.activeVoiceCount === 0;
    if (dbg && probe) return { ok: true, state: last, probe: pr };
    if (last?.ok && last.merged.playing == null && probe) return { ok: true, via: "probe", state: last, probe: pr };
    await sleep(80);
  }
  return { ok: false, state: last, probe: pr };
}

/** Probe sources matching a clip duration; tolerance 0.35s to avoid matching other clips. */
function sourcesFor(probe, clip, since = 0, tol = 0.35) {
  const want = clip.durationMs / 1000;
  return (probe?.voiceSources || []).filter((s) => s.startT >= since && Math.abs((s.duration ?? 0) - want) <= tol);
}

/** Latest probe source for a clip started after `since`. */
function sourceOf(probe, clip, since = 0, tol = 0.35) {
  const list = sourcesFor(probe, clip, since, tol).sort((a, b) => b.startT - a.startT);
  return list[0] ?? null;
}

/** Was a probe source cut (stopped/ended) within `withinMs` after `after`? */
function wasCut(source, after, withinMs = 1600) {
  if (!source) return { ok: false, reason: "missing source" };
  // Prefer the synchronous stop() timestamp: the 'ended' listener runs on the main thread and can be
  // delivered seconds late when the page is CPU-starved (observed under load), which is a probe
  // artifact, not product behavior.
  const endT = source.stopped && source.stopT ? source.stopT : source.ended ? source.endT : null;
  if (!endT) return { ok: false, reason: "not ended", stopped: source.stopped, ended: source.ended };
  return { ok: endT >= after - 150 && endT <= after + withinMs, endT, delta: endT - after, stopT: source.stopT, endT2: source.endT, stopped: source.stopped, ended: source.ended, natural: source.ended && !source.stopped };
}

/** Game-clock speed (1 = ≥20fps real-time; <1 = dt clamp stretches game timers) over [from, to]. */
async function gs(from, to) {
  const st = await voice.gameStats(page, from, to);
  return st.speed || 1;
}

/** Read dialogue overlay state. */
async function dialogueState() {
  return page.evaluate(() => {
    const root = document.querySelector('[data-testid="dialogue-box"]');
    if (!root) return { visible: false };
    const r = root.getBoundingClientRect();
    const cs = getComputedStyle(root);
    const visible = r.width > 0 && r.height > 0 && cs.display !== "none" && cs.visibility !== "hidden" && !root.hidden;
    const text = (root.querySelector("[data-dialogue-text]")?.textContent || "").trim();
    const progress = (root.querySelector("[data-dialogue-progress]")?.textContent || "").trim();
    const hint = (root.querySelector("[data-dialogue-hint]")?.textContent || "").replace(/\s+/g, " ").trim();
    return { visible, complete: root.classList.contains("is-complete"), text, progress, hint, auto: root.dataset.auto, variant: root.dataset.variant };
  });
}

/** Wait until the HUD radio queue is fully finished (subtitle hidden + voice stopped, stable). */
async function waitRadioDone({ timeout = 18000 } = {}) {
  const deadline = Date.now() + timeout;
  let last = null;
  let radioVis = true;
  let quiet = 0;
  while (Date.now() < deadline) {
    last = await voice.readVoiceState(page);
    radioVis = await game.isVisible(page, game.SEL.radioSubtitle);
    const stopped = last?.merged?.playing === false || last?.merged?.playing == null;
    if (!radioVis && stopped) {
      quiet += 1;
      if (quiet >= 3) return { ok: true, state: last, radioVis };
    } else {
      quiet = 0;
    }
    await sleep(140);
  }
  return { ok: false, state: last, radioVis };
}

/** Poll the HUD radio subtitle timeline until hidden (records text/key changes). */
async function captureRadioTimeline({ timeoutMs = 20000, intervalMs = 70 } = {}) {
  const t0 = Date.now();
  const samples = [];
  let seen = false;
  let lastText = "";
  while (Date.now() - t0 < timeoutMs) {
    const s = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="radio-subtitle"]');
      let visible = false;
      let text = "";
      if (el) {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        visible = r.width > 0 && r.height > 0 && cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.05 && !el.hidden;
        text = (el.innerText || "").replace(/\s+/g, " ").trim();
      }
      const st = window.__JP_DEBUG__?.getState?.();
      return { visible, text, key: st?.audio?.voiceKey ?? null, playing: st?.audio?.voicePlaying ?? null, ducked: window.__JP_DEBUG__?.audioDebug?.()?.voice?.ducked ?? null };
    });
    const absT = Date.now();
    const t = absT - t0;
    samples.push({ t, absT, ...s });
    if (s.visible) {
      seen = true;
      lastText = s.text;
    } else if (seen && !s.visible) {
      // require it to stay hidden briefly (avoid transition flashes)
      await sleep(180);
      const again = await page.evaluate(() => {
        const el = document.querySelector('[data-testid="radio-subtitle"]');
        if (!el) return false;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.05 && !el.hidden;
      });
      if (!again) break;
    }
    await sleep(intervalMs);
  }
  return { samples, seen, lastText };
}

try {
  /* ============================================================ 0. 启动 & 清单 */
  await voice.installVoiceProbe(page);
  await qa.instrument(page);
  await qa.applyViewport(page, "desktop");
  await qa.resetStorage(page, { query: "?reset=1" });
  let booted = true;
  try {
    await game.waitAppReady(page, 15000);
    await game.waitTitle(page, 12000);
  } catch {
    booted = false;
  }
  if (!booted) throw new Error("app not booted");
  c.pass("voice.boot", "title ready");
  await sleep(700);

  const manifest = await voice.loadVoiceManifest();
  evidence.manifest = { ok: manifest.ok, clips: Object.keys(manifest.clips || {}).length, stats: manifest.stats };
  c.check("voice.manifest.loaded", manifest.ok && Object.keys(manifest.clips).length === 105, `clips=${Object.keys(manifest.clips || {}).length}`);
  c.check("voice.manifest.stats", !!manifest.stats && manifest.stats.clips === 105, JSON.stringify(manifest.stats));

  const clipPrologue = voice.findClip(manifest, { source: "prologue", key: "prologue" });
  const clipCh1 = voice.findClip(manifest, { key: "chapter:1" });
  const clipIntro0 = voice.findClip(manifest, { source: "radio:ch1_intro:0" });
  const clipIntro1 = voice.findClip(manifest, { source: "radio:ch1_intro:1" });
  const clipIntro2 = voice.findClip(manifest, { source: "radio:ch1_intro:2" });
  const clipGrant0 = voice.findClip(manifest, { source: "radio:char_intro_grant:0" });
  const clipGrant1 = voice.findClip(manifest, { source: "radio:char_intro_grant:1" });
  const clipBrachio0 = voice.findClip(manifest, { source: "radio:ch1_brachiosaurus:0" });
  const clipBrachio1 = voice.findClip(manifest, { source: "radio:ch1_brachiosaurus:1" });
  const clipStampede0 = voice.findClip(manifest, { source: "radio:ch1_stampede:0" });
  const clipNode = voice.findClip(manifest, { source: "node:grant:1" });
  const clipArchive22 = voice.findClip(manifest, { source: "archive:ch2-2", key: "archive:ch2-2" });
  const clipArchive11 = voice.findClip(manifest, { key: "archive:ch1-1" });
  const clipArchive33 = voice.findClip(manifest, { key: "archive:ch3-3" });
  const clipEndingGrantDawn = voice.findClip(manifest, { source: "ending:grant:dawn", key: "ending:grant:dawn" });
  evidence.clips = {
    prologue: clipPrologue?.durationMs,
    ch1: clipCh1?.durationMs,
    intro: [clipIntro0?.durationMs, clipIntro1?.durationMs, clipIntro2?.durationMs],
    grant: [clipGrant0?.durationMs, clipGrant1?.durationMs],
    brachio: [clipBrachio0?.durationMs, clipBrachio1?.durationMs],
    stampede: clipStampede0?.durationMs,
    node: clipNode?.durationMs,
    archive22: clipArchive22?.durationMs,
    endingGrantDawn: clipEndingGrantDawn?.durationMs,
  };
  c.check(
    "voice.clips.resolved",
    [clipPrologue, clipCh1, clipIntro0, clipIntro1, clipIntro2, clipGrant0, clipGrant1, clipBrachio0, clipBrachio1, clipStampede0, clipNode, clipArchive22, clipArchive11, clipArchive33, clipEndingGrantDawn].every(Boolean),
    JSON.stringify(evidence.clips),
  );

  /* ============================================================ A. 标题配音开关 + 持久化 */
  try {
    const t0 = await dom('[data-testid="title-voice-toggle"]');
    const hit0 = await qa.hitTest(page, '[data-testid="title-voice-toggle"]');
    evidence.titleToggle = { t0, hit: hit0.hit?.chain?.[0] };
    c.check("voice.title.toggleVisible", t0.visible && t0.pressed === "true", `visible=${t0.visible}, pressed=${t0.pressed}, text="${t0.text}"`);
    c.check("voice.title.toggleHit", !!hit0.hit, `top=${JSON.stringify(hit0.hit?.chain?.[0])}`);
    const st0 = await voice.readVoiceState(page);
    c.check("voice.title.enabledDefault", st0?.merged.enabled === true || st0?.merged.enabled === null, `enabled=${st0?.merged.enabled}, meta.voice=${st0?.merged.metaVoice}`);
    await game.mouseClickSelector(page, '[data-testid="title-voice-toggle"]');
    await sleep(500);
    const t1 = await dom('[data-testid="title-voice-toggle"]');
    const meta1 = await metaOf();
    const st1 = await voice.readVoiceState(page);
    evidence.titleOff = { pressed: t1.pressed, text: t1.text, metaVoice: meta1?.voice, enabled: st1?.merged.enabled };
    c.check("voice.title.toggleOff", t1.pressed === "false" && /配音\s*关/.test(t1.text), `pressed=${t1.pressed}, text="${t1.text}"`);
    c.check("voice.title.metaPersistedOff", meta1?.voice === false, `meta.voice=${meta1?.voice}`);
    c.check("voice.title.engineDisabled", st1?.merged.enabled === false || st1?.merged.enabled === null, `enabled=${st1?.merged.enabled}`);
    await shot("title-voice-off-desktop.png");
    await page.reload({ waitUntil: "load" });
    await game.waitAppReady(page, 15000);
    await game.waitTitle(page, 12000);
    await sleep(600);
    const t2 = await dom('[data-testid="title-voice-toggle"]');
    const meta2 = await metaOf();
    c.check("voice.title.persistsAfterReload", t2.pressed === "false" && meta2?.voice === false, `pressed=${t2.pressed}, meta.voice=${meta2?.voice}`);
    await game.mouseClickSelector(page, '[data-testid="title-voice-toggle"]');
    await sleep(500);
    const t3 = await dom('[data-testid="title-voice-toggle"]');
    const meta3 = await metaOf();
    c.check("voice.title.toggleBackOn", t3.pressed === "true" && meta3?.voice === true, `pressed=${t3.pressed}, meta.voice=${meta3?.voice}`);
  } catch (e) {
    c.fail("voice.title.flow", `error: ${e.message}`);
  }

  /* ============================================================ B/C/D. 序章→章节卡→过场→HUD 无线电 */
  let inGame = false;
  try {
    await qa.resetStorage(page, { query: "?reset=1" });
    await game.waitAppReady(page, 15000);
    await game.waitTitle(page, 12000);
    await sleep(600);
    await game.mouseClickSelector(page, game.SEL.titleStart);
    await game.waitSelect(page, 9000);
    await sleep(500);
    await game.mouseClickSelector(page, '[data-testid="char-card-grant"]');
    await sleep(500);
    const tStart = Date.now();
    await game.mouseClickSelector(page, '[data-testid="char-start-grant"]');
    // --- prologue card auto-read ---
    let cardOk = true;
    try {
      await game.waitVisible(page, game.SEL.chapterContinue, 10000);
    } catch {
      cardOk = false;
    }
    c.check("voice.prologue.cardShown", cardOk, cardOk ? "prologue card visible" : "prologue card missing");
    const vPrologue = await voiceStart({ keyIncludes: "prologue", timeout: 10000 });
    evidence.prologueVoice = { ok: vPrologue.ok, via: vPrologue.via, key: vPrologue.state?.merged?.key, playing: vPrologue.state?.merged?.playing };
    c.check("voice.prologue.autoPlays", vPrologue.ok && (vPrologue.state?.merged?.key === "prologue" || vPrologue.via === "probe"), `playing=${vPrologue.state?.merged?.playing}, key=${vPrologue.state?.merged?.key}, via=${vPrologue.via}`);
    let pSrcProbe = vPrologue.probe;
    let pSrc = sourceOf(pSrcProbe, clipPrologue, tStart);
    if (!pSrc) {
      await sleep(400);
      pSrcProbe = await voice.readVoiceProbe(page);
      pSrc = sourceOf(pSrcProbe, clipPrologue, tStart);
    }
    c.check("voice.prologue.durationMatches", !!pSrc && Math.abs(pSrc.duration - clipPrologue.durationMs / 1000) <= 0.6, `probe=${pSrc?.duration}s expected=${clipPrologue.durationMs / 1000}s`);
    await sleep(1400);
    const stillCard = await game.isVisible(page, game.SEL.chapterContinue);
    await sleep(600);
    const stillCard2 = await game.isVisible(page, game.SEL.chapterContinue);
    c.check("voice.card.noAutoAdvance", stillCard && stillCard2, `prologue card visible after ~2.1s=${stillCard2}`);
    // click to cut voice & advance → chapter 1 card auto voice
    const tCutPrologue = Date.now();
    await game.mouseClickSelector(page, game.SEL.chapterContinue);
    const vCh1 = await voiceStart({ keyIncludes: "chapter:1", timeout: 10000 });
    const probeAfterP = await voice.readVoiceProbe(page);
    const pCut = wasCut(sourceOf(probeAfterP, clipPrologue, tStart), tCutPrologue, 2500);
    evidence.prologueCut = { cut: pCut, nextOk: vCh1.ok, nextKey: vCh1.state?.merged?.key };
    c.check("voice.prologue.clickCuts", pCut.ok && !pCut.natural, `prologue cut ${pCut.delta}ms after click (stopped=${pCut.stopped}, ended=${pCut.ended}, natural=${pCut.natural})`);
    c.check("voice.chapter1.autoPlays", vCh1.ok && (vCh1.state?.merged?.key === "chapter:1" || vCh1.via === "probe"), `playing=${vCh1.state?.merged?.playing}, key=${vCh1.state?.merged?.key}, via=${vCh1.via}`);
    // chapter 1 card remains until click/Space
    await sleep(1200);
    const ch1Still = await game.isVisible(page, game.SEL.chapterContinue);
    c.check("voice.chapter1.noAutoAdvance", ch1Still, `chapter 1 card visible after 1.2s=${ch1Still}`);
    // Space cuts chapter voice & starts cutscene dialogue
    const tCutCh1 = Date.now();
    await qa.pressKey(page, "Space");
    let dlgShown = true;
    try {
      await game.waitVisible(page, game.SEL.dialogueBox, 8000);
    } catch {
      dlgShown = false;
    }
    c.check("voice.dialogue.shown", dlgShown, dlgShown ? "dialogue visible" : "dialogue missing");
    const vLine0 = await voiceStart({ keyIncludes: clipIntro0.key, timeout: 8000 });
    const probeD = await voice.readVoiceProbe(page);
    const ch1Cut = wasCut(sourceOf(probeD, clipCh1, tCutPrologue), tCutCh1, 2500);
    evidence.chapter1Cut = { cut: ch1Cut, line0Ok: vLine0.ok, line0Key: vLine0.state?.merged?.key, expected: clipIntro0.key };
    c.check("voice.chapter1.clickCuts", ch1Cut.ok, `chapter1 voice cut ${ch1Cut.delta}ms after Space (stopped=${ch1Cut.stopped}, ended=${ch1Cut.ended})`);
    c.check("voice.dialogue.line0Voice", vLine0.ok && (vLine0.state?.merged?.key === clipIntro0.key || vLine0.via === "probe"), `playing=${vLine0.state?.merged?.playing}, key=${vLine0.state?.merged?.key}, expected=${clipIntro0.key}, via=${vLine0.via}`);
    const d0 = await dialogueState();
    const totalLines = Number((d0.progress.match(/\/\s*(\d+)/) || [])[1] || 0);
    evidence.dialogueLines = { total: totalLines, progress: d0.progress, hint: d0.hint, auto: d0.auto };
    c.check("voice.dialogue.total5", totalLines === 5, `progress="${d0.progress}" (expected / 05 = ch1_intro 3 + char_intro_grant 2)`);
    c.check("voice.dialogue.autoHint", /自动播放/.test(d0.hint) && d0.auto === "1", `hint="${d0.hint}", data-auto=${d0.auto}`);

    // --- C. auto-advance line 0 → line 1 ---
    const src0Probe = await voice.readVoiceProbe(page);
    const src0 = sourceOf(src0Probe, clipIntro0, tCutCh1);
    const vLine1 = await voiceStart({ keyIncludes: clipIntro1.key, timeout: clipIntro0.durationMs * 2 + 12000 });
    const probe1 = await voice.readVoiceProbe(page);
    const src1 = sourceOf(probe1, clipIntro1, src0?.startT ?? tCutCh1);
    const interval = src0 && src1 ? src1.startT - src0.startT : null;
    const dl1 = await dialogueState();
    evidence.autoAdvance = { line0Src: !!src0, line1Src: !!src1, interval, expected: clipIntro0.durationMs + 600, progress: dl1.progress, hint: dl1.hint };
    c.check("voice.dialogue.autoAdvance", vLine1.ok && !!src1, `line2 playing=${vLine1.ok}, key=${vLine1.state?.merged?.key}, expected=${clipIntro1.key}, src0=${!!src0}, src1=${!!src1}`);
    c.check("voice.dialogue.autoTiming", interval != null && interval >= clipIntro0.durationMs + 400 && interval <= clipIntro0.durationMs + 2200, `line1→line2 interval=${interval}ms; expected ≈ ${clipIntro0.durationMs + 600}ms`);
    c.check("voice.dialogue.progress2", /02\s*\/\s*05/.test(dl1.progress), `progress="${dl1.progress}"`);

    // --- Space on fully-revealed line 2 → advances to line 3 & truncates line 2 voice ---
    let complete2 = false;
    for (let i = 0; i < 60; i += 1) {
      const d = await dialogueState();
      if (d.complete && /02\s*\/\s*05/.test(d.progress)) {
        complete2 = true;
        break;
      }
      await sleep(100);
    }
    const tSkip = Date.now();
    await qa.pressKey(page, "Space");
    let vLine2 = null;
    for (let i = 0; i < 16; i += 1) {
      await sleep(110);
      const d = await dialogueState();
      if (/03\s*\/\s*05/.test(d.progress)) break;
      if (i === 4) await qa.pressKey(page, "Space");
    }
    vLine2 = await voiceStart({ keyIncludes: clipIntro2.key, timeout: 5000 });
    const dl3 = await dialogueState();
    const probe2 = await voice.readVoiceProbe(page);
    const src2 = sourceOf(probe2, clipIntro2, tSkip);
    const src1End = sourceOf(probe2, clipIntro1, src1?.startT ?? 0);
    const skipLatency = src2 ? src2.startT - tSkip : null;
    evidence.skipLine2 = { complete2, latency: skipLatency, line3Key: vLine2.state?.merged?.key, expected: clipIntro2.key, progress: dl3.progress, src1: src1End ? { stopped: src1End.stopped, ended: src1End.ended, stopT: src1End.stopT, endT: src1End.endT } : null, pressT: tSkip };
    c.check("voice.dialogue.skipAdvances", vLine2.ok && /03\s*\/\s*05/.test(dl3.progress), `line3 playing=${vLine2.ok}, key=${vLine2.state?.merged?.key}, expected=${clipIntro2.key}, progress="${dl3.progress}"`);
    c.check("voice.dialogue.skipTruncates", skipLatency != null && skipLatency < clipIntro1.durationMs + 400, `skip latency=${skipLatency}ms; line2 clip=${clipIntro1.durationMs}ms`);
    c.check("voice.dialogue.skipStopsOld", !!src1End && (src1End.stopped || src1End.ended) && (src1End.stopT || src1End.endT || 0) <= tSkip + 900, `stopped=${src1End?.stopped}, ended=${src1End?.ended}, delta=${src1End ? (src1End.stopT || src1End.endT || 0) - tSkip : null}ms`);

    // --- Skip button ends dialogue & cuts current voice; HUD radio then starts (expected) ---
    await sleep(350);
    const tSkipBtn = Date.now();
    if (await game.isVisible(page, game.SEL.dialogueSkip)) await game.mouseClickSelector(page, game.SEL.dialogueSkip);
    else await qa.pressKey(page, "Space");
    let dlgClosed = true;
    try {
      await game.waitHidden(page, game.SEL.dialogueBox, 5000);
    } catch {
      dlgClosed = false;
    }
    const probeAfterSkip = await voice.readVoiceProbe(page);
    const src2End = sourceOf(probeAfterSkip, clipIntro2, src2?.startT ?? 0);
    const skipCut = wasCut(src2End, tSkipBtn, 2500);
    evidence.skipButton = { closed: dlgClosed, cut: skipCut, latency: Date.now() - tSkipBtn };
    c.check("voice.dialogue.skipButtonEnds", dlgClosed, `dialogue hidden=${dlgClosed}`);
    c.check("voice.dialogue.skipButtonCutsVoice", skipCut.ok && !skipCut.natural, `line3 voice cut ${skipCut.delta}ms after Skip (stopped=${skipCut.stopped}, ended=${skipCut.ended}, natural=${skipCut.natural})`);

    // --- HUD & D. multi-line radio subtitle timing ---
    let hudOk = true;
    try {
      await game.waitPlaying(page, { timeout: 14000 });
    } catch {
      hudOk = false;
    }
    inGame = hudOk;
    c.check("voice.hudReached", hudOk, hudOk ? "HUD visible & playing" : `visible=${(await game.visibleTestIds(page)).join(",")}`);
    if (hudOk && clipBrachio0 && clipBrachio1) {
      // wait for first radio subtitle appearance
      let seen = false;
      for (let i = 0; i < 70; i += 1) {
        if (await game.isVisible(page, game.SEL.radioSubtitle)) {
          seen = true;
          break;
        }
        await sleep(80);
      }
      c.check("voice.radio.subtitleShown", seen, seen ? "radio subtitle visible" : "radio subtitle not visible");
      if (seen) {
        const timeline = await captureRadioTimeline({ timeoutMs: (clipBrachio0.durationMs + clipBrachio1.durationMs + 6000) * 2.4, intervalMs: 85 });
        const vis = timeline.samples.filter((s) => s.visible && s.text);
        const first = vis[0];
        const second = vis.find((s) => s.text !== first?.text && s.text.length > 0);
        const afterSecond = second ? timeline.samples.filter((s) => s.absT > second.absT) : [];
        const endSample = afterSecond.find((s) => !s.visible);
        const keyFirst = first?.key ?? null;
        const keySecond = second?.key ?? null;
        // probe sources (accurate starts) for both lines
        const probeR = await voice.readVoiceProbe(page);
        const srcR0 = sourceOf(probeR, clipBrachio0, 0, 0.35);
        const srcR1 = sourceOf(probeR, clipBrachio1, 0, 0.35);
        // subtitle ↔ voice alignment: subtitle appears with voice start; text changes at line2 voice start; hides at line2 end.
        // HUD radio countdown runs on game time (session dt clamped to 0.05s/frame), so under low FPS the wall
        // duration stretches by 1/gameSpeed; evaluate in GAME time and report measured wall + speed.
        const voiceGap = srcR0 && srcR1 ? srcR1.startT - srcR0.startT : null; // wall, expected ≈ (clip0+400)/speed
        const appearLag = first && srcR0 ? first.absT - srcR0.startT : null; // subtitle appears with/just after voice
        const changeLag = second && srcR1 ? second.absT - srcR1.startT : null; // text change at/just after line2 voice start
        const endLag = endSample && srcR1 ? endSample.absT - srcR1.startT : null; // subtitle hides at/just after line2 voice ends
        const speed1 = voiceGap != null ? await gs(srcR0.startT, srcR1.startT) : 1;
        const speed2 = endSample && srcR1 ? await gs(srcR1.startT, endSample.absT) : 1;
        const gameGap = voiceGap != null ? voiceGap * speed1 : null; // game time: expected ≈ clip0+400
        const gameEndLag = endLag != null ? endLag * speed2 : null; // game time: expected ≈ clip1+400
        const heldWall = first && second ? second.absT - first.absT : null;
        const speedHeld = heldWall != null ? await gs(first.absT, second.absT) : 1;
        const heldGame = heldWall != null ? heldWall * speedHeld : null;
        const expectedWall1 = Math.round((clipBrachio0.durationMs + 400) / Math.max(0.2, speed1));
        evidence.radioBrachio = {
          line1: { text: first?.text, key: keyFirst, expected: clipBrachio0.key, clipMs: clipBrachio0.durationMs },
          line2: { text: second?.text, key: keySecond, expected: clipBrachio1.key, clipMs: clipBrachio1.durationMs },
          timing: { voiceGap, speed1, gameGap, appearLag, changeLag, endLag, speed2, gameEndLag, heldWall, speedHeld, heldGame, expectedWall1, firstAt: first?.absT, secondAt: second?.absT, hiddenAt: endSample?.absT, src0Start: srcR0?.startT, src1Start: srcR1?.startT },
          samples: timeline.samples.length,
        };
        c.check("voice.radio.line1Key", keyFirst === clipBrachio0.key, `key=${keyFirst}, expected=${clipBrachio0.key}; text="${(first?.text || "").slice(0, 40)}"`);
        c.check("voice.radio.line1Text", /腕龙|长影子|雨/.test(first?.text || ""), `text="${(first?.text || "").slice(0, 60)}"`);
        c.check("voice.radio.line2Key", !!second && keySecond === clipBrachio1.key, `key=${keySecond}, expected=${clipBrachio1.key}; text="${(second?.text || "").slice(0, 40)}"`);
        c.check("voice.radio.appearsWithVoice", appearLag != null && appearLag >= -300 && appearLag <= 1400, `subtitle first seen ${appearLag}ms after line1 voice start (wall)`);
        // Game-clock assertions: HUD countdown = clip + 0.4s in GAME time. Wall gap scales by 1/speed when FPS < 20
        // (dt clamp); when FPS >= 20 speed≈1 and wall ≈ clip+400ms. Report both + measured game speed.
        c.check("voice.radio.fpsSanity", speed1 >= 0.2, `gameSpeed=${speed1} (1=real-time ≥20fps; <1 means dt-clamp stretch; wall gap=${voiceGap}ms)`);
        c.check("voice.radio.line1Duration", gameGap != null && gameGap >= clipBrachio0.durationMs + 250 && gameGap <= clipBrachio0.durationMs + 950, `line1 voice→line2: game=${Math.round(gameGap)}ms (clip+400=${clipBrachio0.durationMs + 400}ms), wall=${voiceGap}ms, speed=${speed1}, expectedWall≈${expectedWall1}ms`);
        c.check("voice.radio.line1WallNotBeforeClip", voiceGap != null && voiceGap >= clipBrachio0.durationMs + 250, `line1 wall gap=${voiceGap}ms must be >= clip+250 (never cut early)`);
        c.check("voice.radio.line2SubtitlesFollowVoice", changeLag != null && changeLag >= -300 && changeLag <= 1400, `subtitle text changed ${changeLag}ms after line2 voice start (wall)`);
        c.check("voice.radio.fpsSanity2", speed2 >= 0.2, `gameSpeed=${speed2} over line2`);
        c.check("voice.radio.line2Duration", gameEndLag != null && gameEndLag >= clipBrachio1.durationMs + 250 && gameEndLag <= clipBrachio1.durationMs + 1100, `line2 voice→subtitle hidden: game=${gameEndLag != null ? Math.round(gameEndLag) : null}ms (clip+400=${clipBrachio1.durationMs + 400}ms), wall=${endLag}ms, speed=${speed2}`);
        c.check("voice.radio.line2WallNotBeforeClip", endLag != null && endLag >= clipBrachio1.durationMs + 250, `line2 wall=${endLag}ms must be >= clip+250`);
        // 字幕保持（首次观测→文本切换）按游戏时钟：≈ clip0（观测延迟按游戏时钟约 100–300ms），并配合 line1Duration 判定。
        c.check("voice.radio.line1SubtitleHeld", heldGame != null && heldGame >= clipBrachio0.durationMs - 50 && heldGame <= clipBrachio0.durationMs + 1100, `subtitle line1 held: game=${heldGame != null ? Math.round(heldGame) : null}ms, wall=${heldWall}ms, speed=${speedHeld} (clip=${clipBrachio0.durationMs}ms, appearLag=${appearLag}ms)`);
        const stopR = await voiceStopped({ timeout: 5000 });
        await sleep(600);
        const stAfterR = await voice.readVoiceState(page);
        evidence.radioAfter = { stopped: stopR.ok, playing: stAfterR?.merged?.playing, ducked: stAfterR?.audioDebug?.voice?.ducked };
        c.check("voice.radio.stopsAtEnd", stopR.ok && stAfterR?.merged?.playing !== true, `stopped=${stopR.ok}, playing=${stAfterR?.merged?.playing}`);
        if (stAfterR?.audioDebug?.voice) c.check("voice.radio.duckRestored", stAfterR.audioDebug.voice.ducked === false, `ducked=${stAfterR.audioDebug.voice.ducked}`);
      }
    } else if (hudOk) {
      c.fail("voice.radio.clips", "ch1_brachiosaurus clips not found in manifest");
    }
  } catch (e) {
    c.fail("voice.prologueDialogue.flow", `error: ${e.message}`);
    evidence.flowError = e.message;
    try {
      await shot("error-prologue-dialogue.png");
    } catch {
      /* ignore */
    }
  }

  /* ============================================================ E. 暂停立即停声 + 恢复重播 + 配音开关 + 音乐压低 */
  try {
    if (!inGame) throw new Error("not in game");
    // stampede radio (2 lines): step into the stampede trigger zone
    await qa.debugCall(page, "teleport", 1020, 470);
    const vStampede = await voiceStart({ keyIncludes: clipStampede0.key, timeout: 10000 });
    await sleep(350);
    const stPlay = await voice.readVoiceState(page);
    evidence.stampede = { ok: vStampede.ok, key: vStampede.state?.merged?.key, expected: clipStampede0.key, ducked: stPlay?.merged?.ducked, audioDebugKeys: stPlay?.audioDebug?.voice ? Object.keys(stPlay.audioDebug.voice) : null };
    c.check("voice.stampede.plays", vStampede.ok && (vStampede.state?.merged?.key === clipStampede0.key || vStampede.via === "probe"), `playing=${vStampede.state?.merged?.playing}, key=${vStampede.state?.merged?.key}`);
    if (stPlay?.audioDebug?.voice) {
      evidence.duckDuringVoice = stPlay.audioDebug.voice.ducked;
      c.check("voice.music.duckedWhileVoice", stPlay.audioDebug.voice.ducked === true, `audioDebug.voice.ducked=${stPlay.audioDebug.voice.ducked}`);
      c.check("voice.audioDebug.loaded", (stPlay.audioDebug.voice.loaded ?? 0) > 0, `loaded=${stPlay.audioDebug.voice.loaded}, pending=${stPlay.audioDebug.voice.pending}, failed=${stPlay.audioDebug.voice.failed}`);
      if ((stPlay.audioDebug.voice.failed ?? 0) > 0) c.fail("voice.audioDebug.noFailed", `failed=${stPlay.audioDebug.voice.failed}, lastError=${stPlay.audioDebug.voice.lastError}`);
    } else {
      evidence.duckDuringVoice = "unavailable";
    }
    const tPause = Date.now();
    await qa.pressKey(page, "Escape");
    try {
      await game.waitVisible(page, game.SEL.pauseModal, 5000);
    } catch {
      /* handled below */
    }
    const stopP = await voiceStopped({ timeout: 3500 });
    await sleep(250);
    const stPaused = await voice.readVoiceState(page);
    evidence.pauseStop = { latencyMs: Date.now() - tPause, stopped: stopP.ok, playing: stPaused?.merged?.playing, paused: stPaused?.merged?.paused, ducked: stPaused?.audioDebug?.voice?.ducked };
    c.check("voice.pause.opens", await game.isVisible(page, game.SEL.pauseModal), "pause modal opened");
    c.check("voice.pause.stopsVoice", stopP.ok && stPaused?.merged?.playing === false, `playing=${stPaused?.merged?.playing}, latency=${Date.now() - tPause}ms`);
    if (stPaused?.audioDebug?.voice) c.check("voice.music.duckRestoredOnPause", stPaused.audioDebug.voice.ducked === false, `ducked=${stPaused.audioDebug.voice.ducked}`);
    await sleep(700);
    const pToggle = await dom('[data-testid="pause-voice-toggle"]');
    const pToggleHit = await qa.hitTest(page, '[data-testid="pause-voice-toggle"]');
    evidence.pauseToggle = { ...pToggle, hit: pToggleHit.hit?.chain?.[0] };
    c.check("voice.pause.toggleVisible", pToggle.visible && pToggle.pressed === "true", `visible=${pToggle.visible}, pressed=${pToggle.pressed}, text="${pToggle.text}"`);
    c.check("voice.pause.toggleHit", !!pToggleHit.hit, `top=${JSON.stringify(pToggleHit.hit?.chain?.[0])}`);
    await shot("11-voice-pause.png");
    await shot("11-voice-pause.png", "docs/screenshots");
    // pause toggle → off → meta + engine; then back on
    await game.mouseClickSelector(page, '[data-testid="pause-voice-toggle"]');
    await sleep(600);
    const pToggleOff = await dom('[data-testid="pause-voice-toggle"]');
    const metaPausedOff = await metaOf();
    const stPausedOff = await voice.readVoiceState(page);
    evidence.pauseToggleOff = { pressed: pToggleOff.pressed, text: pToggleOff.text, metaVoice: metaPausedOff?.voice, enabled: stPausedOff?.merged?.enabled };
    c.check("voice.pause.toggleOff", pToggleOff.pressed === "false" && /配音\s*关/.test(pToggleOff.text) && metaPausedOff?.voice === false, `pressed=${pToggleOff.pressed}, meta.voice=${metaPausedOff?.voice}`);
    c.check("voice.pause.toggleEngine", stPausedOff?.merged?.enabled === false || stPausedOff?.merged?.enabled === null, `enabled=${stPausedOff?.merged?.enabled}`);
    await game.mouseClickSelector(page, '[data-testid="pause-voice-toggle"]');
    await sleep(600);
    const pToggleOn = await dom('[data-testid="pause-voice-toggle"]');
    const metaPausedOn = await metaOf();
    c.check("voice.pause.toggleBackOn", pToggleOn.pressed === "true" && metaPausedOn?.voice === true, `pressed=${pToggleOn.pressed}, meta.voice=${metaPausedOn?.voice}`);
    // resume → current radio voice restarts
    const tResume = Date.now();
    await game.mouseClickSelector(page, game.SEL.pauseResume);
    try {
      await game.waitHidden(page, game.SEL.pauseModal, 4000);
    } catch {
      /* ignore */
    }
    const vResume = await voiceStart({ keyIncludes: clipStampede0.key, timeout: 6000 });
    evidence.pauseResume = { ok: vResume.ok, key: vResume.state?.merged?.key, expected: clipStampede0.key, latency: Date.now() - tResume, via: vResume.via };
    c.check("voice.pause.resumeRestartsRadio", vResume.ok && (vResume.state?.merged?.key === clipStampede0.key || vResume.via === "probe"), `playing=${vResume.state?.merged?.playing}, key=${vResume.state?.merged?.key}, latency=${Date.now() - tResume}ms`);
    // let the 2-line stampede radio finish completely (subtitle hidden + voice stopped + duck restored)
    const stopAll = await waitRadioDone({ timeout: 36000 });
    await sleep(700);
    const stAfter = await voice.readVoiceState(page);
    evidence.pauseAfterDone = { stopped: stopAll.ok, radioVis: stopAll.radioVis, playing: stAfter?.merged?.playing, ducked: stAfter?.audioDebug?.voice?.ducked, key: stAfter?.merged?.key };
    c.check("voice.pause.radioFinishes", stopAll.ok && stAfter?.merged?.playing !== true, `stopped=${stopAll.ok}, radioVis=${stopAll.radioVis}, playing=${stAfter?.merged?.playing}, key=${stAfter?.merged?.key}`);
    if (stAfter?.audioDebug?.voice) c.check("voice.music.duckRestoredAfterVoice", stAfter.audioDebug.voice.ducked === false, `ducked=${stAfter.audioDebug.voice.ducked}`);
  } catch (e) {
    c.fail("voice.pause.flow", `error: ${e.message}`);
    try {
      await shot("error-pause.png");
    } catch {
      /* ignore */
    }
  }

  /* ============================================================ F. 死亡立即停声（节点完成语音） */
  try {
    if (await game.isVisible(page, game.SEL.pauseModal)) {
      if (await game.isVisible(page, game.SEL.pauseResume)) await game.mouseClickSelector(page, game.SEL.pauseResume);
      await sleep(700);
      await voiceStopped({ timeout: 9000 });
    }
    await game.waitPlaying(page, { timeout: 10000 });
    await sleep(400);
    const stBefore = await voice.readVoiceState(page);
    const nodesBefore = stBefore?.state?.run?.personalNodes ?? [];
    await page.evaluate(() => window.__JP_DEBUG__?.completeNode?.(0));
    const vNode = await voiceStart({ keyIncludes: clipNode.key, timeout: 10000 });
    await sleep(500);
    const radioVisible = await game.isVisible(page, game.SEL.radioSubtitle);
    const radioText = await page.evaluate(() => (document.querySelector('[data-testid="radio-subtitle"]')?.innerText || "").replace(/\s+/g, " ").trim());
    evidence.nodeVoice = { ok: vNode.ok, key: vNode.state?.merged?.key, expected: clipNode.key, radioVisible, radioText: radioText.slice(0, 70), clipMs: clipNode.durationMs, nodesBefore };
    c.check("voice.node.plays", vNode.ok && (vNode.state?.merged?.key === clipNode.key || vNode.via === "probe"), `playing=${vNode.state?.merged?.playing}, key=${vNode.state?.merged?.key}, expected=${clipNode.key}`);
    c.check("voice.node.radioPrompt", radioVisible, `radio-subtitle visible=${radioVisible}, text="${radioText.slice(0, 40)}"`);
    const stillPlaying = await page.evaluate(() => window.__JP_DEBUG__?.getState?.().audio?.voicePlaying === true);
    if (stillPlaying) {
      const tKill = Date.now();
      await qa.debugCall(page, "killPlayer");
      const stopK = await voiceStopped({ timeout: 2500 });
      await sleep(350);
      const radioAfter = await game.isVisible(page, game.SEL.radioSubtitle);
      const stDead = await voice.readVoiceState(page);
      const probeMid = await voice.readVoiceProbe(page);
      const lateStarts = (probeMid?.voiceSources || []).filter((s) => s.startT > tKill + 250);
      evidence.deathStop = { killT: tKill, stopLatency: Date.now() - tKill, stopped: stopK.ok, playing: stDead?.merged?.playing, mode: stDead?.state?.session?.mode, radioVisibleAfter: radioAfter, lateStarts: lateStarts.length };
      c.check("voice.death.stopsImmediately", stopK.ok && stDead?.merged?.playing === false, `playing=${stDead?.merged?.playing}, stopLatency=${Date.now() - tKill}ms`);
      c.check("voice.death.clearsRadioSubtitle", !radioAfter, `radio-subtitle visible after death=${radioAfter}`);
      c.check("voice.death.noLateVoice", lateStarts.length === 0, `new voice sources after kill=${lateStarts.length}`);
    } else {
      c.fail("voice.death.setup", `node voice was not playing before death (duration=${clipNode?.durationMs}ms)`);
    }
    let respawned = null;
    for (let i = 0; i < 40; i += 1) {
      await sleep(250);
      const st = await game.getDebugState(page);
      if (st?.mode === "playing" && st?.hp > 0) {
        respawned = st;
        break;
      }
    }
    c.check("voice.death.respawns", !!respawned, respawned ? `hp=${respawned.hp}, phase=${respawned.phaseId}` : "no respawn");
    await sleep(900);
    const stAfterRespawn = await voice.readVoiceState(page);
    evidence.deathRespawn = { playing: stAfterRespawn?.merged?.playing, key: stAfterRespawn?.merged?.key, nodes: respawned?.run?.personalNodes };
    c.check("voice.death.silentAfterRespawn", stAfterRespawn?.merged?.playing !== true, `playing=${stAfterRespawn?.merged?.playing}, key=${stAfterRespawn?.merged?.key}`);
    c.check("voice.death.nodeStillDone", JSON.stringify(respawned?.run?.personalNodes?.[0]) === "true", `nodes=${JSON.stringify(respawned?.run?.personalNodes)}`);
    await shot("death-voice-stopped-desktop.png");
  } catch (e) {
    c.fail("voice.death.flow", `error: ${e.message}`);
    try {
      await shot("error-death.png");
    } catch {
      /* ignore */
    }
  }

  /* ============================================================ H. 档案阅读器朗读 */
  try {
    await game.waitPlaying(page, { timeout: 10000 });
    await sleep(400);
    await qa.debugCall(page, "setArchives", ["ch1-1", "ch1-2", "ch1-3", "ch2-1", "ch2-2", "ch2-3", "ch3-1", "ch3-2", "ch3-3"]);
    await sleep(700);
    await qa.pressKey(page, "Escape");
    await game.waitVisible(page, game.SEL.pauseModal, 6000);
    await sleep(700);
    await game.mouseClickSelector(page, '[data-testid="archive-item-ch2-2"]');
    await sleep(700);
    const readerOpen = await game.isVisible(page, '[data-testid="pause-archive-reader"]');
    c.check("voice.archive.readerOpens", readerOpen, `reader visible=${readerOpen}`);
    const btnIdle = await dom('[data-testid="archive-read-voice"]');
    const btnHit = await qa.hitTest(page, '[data-testid="archive-read-voice"]');
    c.check("voice.archive.readBtnVisible", btnIdle.visible && !btnIdle.disabled && /朗读/.test(btnIdle.text), `visible=${btnIdle.visible}, disabled=${btnIdle.disabled}, text="${btnIdle.text}"`);
    c.check("voice.archive.readBtnHit", !!btnHit.hit, `top=${JSON.stringify(btnHit.hit?.chain?.[0])}`);
    // play
    await game.mouseClickSelector(page, '[data-testid="archive-read-voice"]');
    const vArch = await voiceStart({ keyIncludes: clipArchive22.key, timeout: 10000 });
    const btnPlaying = await dom('[data-testid="archive-read-voice"]');
    const readerNote = await page.evaluate(() => (document.querySelector('[data-archive-voice-note]')?.innerText || "").trim());
    evidence.archivePlay = { ok: vArch.ok, key: vArch.state?.merged?.key, expected: clipArchive22.key, btnText: btnPlaying.text, pressed: btnPlaying.pressed, note: readerNote };
    c.check("voice.archive.plays", vArch.ok && (vArch.state?.merged?.key === clipArchive22.key || vArch.via === "probe"), `playing=${vArch.state?.merged?.playing}, key=${vArch.state?.merged?.key}, expected=${clipArchive22.key}`);
    c.check("voice.archive.btnShowsStop", /停止/.test(btnPlaying.text) && btnPlaying.pressed === "true", `text="${btnPlaying.text}", pressed=${btnPlaying.pressed}, note="${readerNote}"`);
    await shot("13-voice-archive.png");
    await shot("13-voice-archive.png", "docs/screenshots");
    // stop via button
    const tStopA = Date.now();
    await game.mouseClickSelector(page, '[data-testid="archive-read-voice"]');
    const stopA = await voiceStopped({ timeout: 4500 });
    await sleep(350);
    const btnStopped = await dom('[data-testid="archive-read-voice"]');
    evidence.archiveStop = { ok: stopA.ok, latency: Date.now() - tStopA, btnText: btnStopped.text, playing: stopA.state?.merged?.playing };
    c.check("voice.archive.btnStops", stopA.ok && /朗读/.test(btnStopped.text) && !/停止/.test(btnStopped.text), `stopped=${stopA.ok}, playing=${stopA.state?.merged?.playing}, btn="${btnStopped.text}"`);
    // play again → close reader while playing → stops
    await game.mouseClickSelector(page, '[data-testid="archive-read-voice"]');
    const vArch2 = await voiceStart({ keyIncludes: clipArchive22.key, timeout: 7000 });
    c.check("voice.archive.replays", vArch2.ok, `playing=${vArch2.state?.merged?.playing}`);
    await sleep(450);
    const tClose = Date.now();
    await game.mouseClickSelector(page, '[data-testid="pause-archive-close"]');
    const stopClose = await voiceStopped({ timeout: 4500 });
    await sleep(350);
    const readerClosed = !(await game.isVisible(page, '[data-testid="pause-archive-reader"]'));
    evidence.archiveClose = { closed: readerClosed, stopped: stopClose.ok, latency: Date.now() - tClose, playing: stopClose.state?.merged?.playing };
    c.check("voice.archive.closeStops", readerClosed && stopClose.ok, `closed=${readerClosed}, stopped=${stopClose.ok}, playing=${stopClose.state?.merged?.playing}, latency=${Date.now() - tClose}ms`);
    // open a different archive → no auto-play; play → archive:ch3-3; close pause → stops
    await game.mouseClickSelector(page, '[data-testid="archive-item-ch3-3"]');
    await sleep(700);
    const stOpen2 = await voice.readVoiceState(page);
    const btnOpen2 = await dom('[data-testid="archive-read-voice"]');
    c.check("voice.archive.openNoAutoPlay", stOpen2?.merged?.playing !== true && /朗读/.test(btnOpen2.text) && !/停止/.test(btnOpen2.text), `playing=${stOpen2?.merged?.playing}, btn="${btnOpen2.text}"`);
    await game.mouseClickSelector(page, '[data-testid="archive-read-voice"]');
    const vArch3 = await voiceStart({ keyIncludes: clipArchive33.key, timeout: 8000 });
    evidence.archiveSecond = { ok: vArch3.ok, key: vArch3.state?.merged?.key, expected: clipArchive33.key };
    c.check("voice.archive.secondPlays", vArch3.ok && (vArch3.state?.merged?.key === clipArchive33.key || vArch3.via === "probe"), `playing=${vArch3.state?.merged?.playing}, key=${vArch3.state?.merged?.key}, expected=${clipArchive33.key}`);
    await sleep(450);
    await game.mouseClickSelector(page, '[data-testid="pause-archive-close"]');
    await sleep(450);
    const stopSwitch = await voiceStopped({ timeout: 4500 });
    c.check("voice.archive.switchStopsOld", stopSwitch.ok, `stopped=${stopSwitch.ok}, playing=${stopSwitch.state?.merged?.playing}`);
    // close pause → no voice
    const tResume2 = Date.now();
    if (await game.isVisible(page, game.SEL.pauseResume)) await game.mouseClickSelector(page, game.SEL.pauseResume);
    await sleep(600);
    await game.waitHidden(page, game.SEL.pauseModal, 5000).catch(() => {});
    await sleep(500);
    const stAfterResume = await voice.readVoiceState(page);
    evidence.archiveResume = { playing: stAfterResume?.merged?.playing, key: stAfterResume?.merged?.key, latency: Date.now() - tResume2 };
    c.check("voice.archive.resumeSilent", stAfterResume?.merged?.playing !== true, `playing=${stAfterResume?.merged?.playing}, key=${stAfterResume?.merged?.key}`);
  } catch (e) {
    c.fail("voice.archive.flow", `error: ${e.message}`);
    try {
      await shot("error-archive.png");
    } catch {
      /* ignore */
    }
  }

  /* ============================================================ G. 结局自动朗读 + 朗读/停止 + 底栏停声 */
  try {
    await qa.debugCall(page, "returnToTitle");
    await game.waitTitle(page, 9000);
    await sleep(500);
    const metaBeforeEnding = await metaOf();
    c.check("voice.ending.voiceOnBefore", metaBeforeEnding?.voice !== false, `meta.voice=${metaBeforeEnding?.voice}`);
    await qa.debugCall(page, "startRun", "grant", { chapter: 3, personalNodes: [true, true, true], archives: ["ch1-1", "ch1-2", "ch1-3", "ch2-1", "ch2-2", "ch2-3", "ch3-1", "ch3-2", "ch3-3"], skipCards: true, skipIntro: true });
    await page.waitForFunction(() => { const s = window.__JP_DEBUG__?.getState?.(); return s && s.session?.mode === "playing" && !s.session.busy; }, undefined, { timeout: 15000, polling: 120 });
    await sleep(700);
    await qa.debugCall(page, "finishChapterNow", true);
    await game.waitEnding(page, 15000);
    const vEnd = await voiceStart({ keyIncludes: "ending:grant:dawn", timeout: 10000 });
    await sleep(650);
    const endBtn = await dom('[data-testid="ending-voice"]');
    const endBtnHit = await qa.hitTest(page, '[data-testid="ending-voice"]');
    const stEnd = await voice.readVoiceState(page);
    evidence.endingVoice = { ok: vEnd.ok, key: vEnd.state?.merged?.key, expected: "ending:grant:dawn", targetMs: clipEndingGrantDawn?.durationMs, btn: endBtn, playing: stEnd?.merged?.playing, ducked: stEnd?.audioDebug?.voice?.ducked };
    c.check("voice.ending.autoPlays", vEnd.ok && (vEnd.state?.merged?.key === "ending:grant:dawn" || vEnd.via === "probe"), `playing=${vEnd.state?.merged?.playing}, key=${vEnd.state?.merged?.key}, via=${vEnd.via}`);
    c.check("voice.ending.btnVisible", endBtn.visible && !endBtn.disabled, `visible=${endBtn.visible}, disabled=${endBtn.disabled}, text="${endBtn.text}"`);
    c.check("voice.ending.btnLabel", /停止朗读/.test(endBtn.text) && endBtn.pressed === "true", `text="${endBtn.text}", pressed=${endBtn.pressed}`);
    c.check("voice.ending.btnHit", !!endBtnHit.hit, `top=${JSON.stringify(endBtnHit.hit?.chain?.[0])}`);
    c.check("voice.ending.ducked", !stEnd?.audioDebug?.voice || stEnd.audioDebug.voice.ducked === true, `ducked=${stEnd?.audioDebug?.voice?.ducked}`);
    await shot("12-voice-ending.png");
    await shot("12-voice-ending.png", "docs/screenshots");
    // click ending-voice → stops
    const tStopBtn = Date.now();
    await game.mouseClickSelector(page, '[data-testid="ending-voice"]');
    const stopBtn = await voiceStopped({ timeout: 5000 });
    await sleep(450);
    const endBtnAfterStop = await dom('[data-testid="ending-voice"]');
    evidence.endingStop = { ok: stopBtn.ok, latency: Date.now() - tStopBtn, playing: stopBtn.state?.merged?.playing, btnText: endBtnAfterStop.text, pressed: endBtnAfterStop.pressed };
    c.check("voice.ending.btnStops", stopBtn.ok && stopBtn.state?.merged?.playing === false, `stopped=${stopBtn.ok}, playing=${stopBtn.state?.merged?.playing}, latency=${Date.now() - tStopBtn}ms`);
    c.check("voice.ending.btnStopsLabel", /朗读/.test(endBtnAfterStop.text) && !/停止/.test(endBtnAfterStop.text), `text="${endBtnAfterStop.text}", pressed=${endBtnAfterStop.pressed}`);
    // click again → replays
    await game.mouseClickSelector(page, '[data-testid="ending-voice"]');
    const vEnd2 = await voiceStart({ keyIncludes: "ending:grant:dawn", timeout: 8000 });
    c.check("voice.ending.btnReplays", vEnd2.ok, `playing=${vEnd2.state?.merged?.playing}, key=${vEnd2.state?.merged?.key}`);
    await sleep(500);
    // footer title while playing → title + stopped
    const tFooter = Date.now();
    await game.mouseClickSelector(page, game.SEL.endingTitle);
    let titleBack = true;
    try {
      await game.waitTitle(page, 9000);
    } catch {
      titleBack = false;
    }
    const stopFooter = await voiceStopped({ timeout: 5000 });
    await sleep(700);
    const stTitle = await voice.readVoiceState(page);
    evidence.endingFooterStop = { titleBack, stopped: stopFooter.ok, playing: stTitle?.merged?.playing, latency: Date.now() - tFooter };
    c.check("voice.ending.footerTitleStops", titleBack && stopFooter.ok && stTitle?.merged?.playing !== true, `titleBack=${titleBack}, stopped=${stopFooter.ok}, playing=${stTitle?.merged?.playing}, latency=${Date.now() - tFooter}ms`);
  } catch (e) {
    c.fail("voice.ending.flow", `error: ${e.message}`);
    try {
      await shot("error-ending.png");
    } catch {
      /* ignore */
    }
  }

  /* ============================================================ I. voiceEnabled=false：不播/禁用/手动节奏 */
  try {
    if (!(await game.isVisible(page, game.SEL.title))) {
      await qa.debugCall(page, "returnToTitle");
      await game.waitTitle(page, 9000);
    }
    await sleep(900);
    // robust toggle off (title may still be animating right after ending)
    let tOffState = await dom('[data-testid="title-voice-toggle"]');
    for (let i = 0; i < 4 && tOffState.pressed !== "false"; i += 1) {
      await game.mouseClickSelector(page, '[data-testid="title-voice-toggle"]');
      await sleep(700);
      tOffState = await dom('[data-testid="title-voice-toggle"]');
    }
    const metaOff = await metaOf();
    const stOff = await voice.readVoiceState(page);
    evidence.titleOffAfterEnding = { pressed: tOffState.pressed, text: tOffState.text, metaVoice: metaOff?.voice, enabled: stOff?.merged?.enabled };
    c.check("voice.off.titleOff", tOffState.pressed === "false" && metaOff?.voice === false, `pressed=${tOffState.pressed}, meta.voice=${metaOff?.voice}, text="${tOffState.text}"`);
    await voice.resetVoiceProbe(page);
    // start sattler via real UI clicks
    await game.mouseClickSelector(page, game.SEL.titleStart);
    await game.waitSelect(page, 9000);
    await sleep(450);
    await game.mouseClickSelector(page, '[data-testid="char-card-sattler"]');
    await sleep(450);
    await game.mouseClickSelector(page, '[data-testid="char-start-sattler"]');
    await game.waitVisible(page, game.SEL.chapterContinue, 10000);
    await sleep(1500);
    const vOffPrologue = await voice.readVoiceState(page);
    const prOff1 = await voice.readVoiceProbe(page);
    evidence.offPrologue = { playing: vOffPrologue?.merged?.playing, key: vOffPrologue?.merged?.key, voiceSources: prOff1?.voiceSources?.length ?? 0, fetched: prOff1?.fetched?.map((f) => f.url.split("/").slice(-2).join("/")) ?? [] };
    c.check("voice.off.prologueSilent", vOffPrologue?.merged?.playing !== true && (prOff1?.voiceSources?.length ?? 0) === 0, `playing=${vOffPrologue?.merged?.playing}, voiceSources=${prOff1?.voiceSources?.length ?? 0}`);
    c.check("voice.off.prologueNoFetch", !(prOff1?.fetched || []).some((f) => /prologue|chapter-1/.test(f.url)), `fetched=${JSON.stringify(evidence.offPrologue.fetched)}`);
    await sleep(500);
    await game.mouseClickSelector(page, game.SEL.chapterContinue);
    await sleep(1000);
    const card2 = await game.isVisible(page, game.SEL.chapterContinue);
    c.check("voice.off.chapterCardShown", card2, "chapter 1 card shown after prologue");
    await sleep(1200);
    const prOff2 = await voice.readVoiceProbe(page);
    c.check("voice.off.cardSilent", (prOff2?.voiceSources?.length ?? 0) === 0, `voiceSources=${prOff2?.voiceSources?.length ?? 0}`);
    await game.mouseClickSelector(page, game.SEL.chapterContinue);
    await game.waitVisible(page, game.SEL.dialogueBox, 8000);
    await sleep(900);
    const dlgOff1 = await dialogueState();
    const vOffDlg = await voice.readVoiceState(page);
    const prOff3 = await voice.readVoiceProbe(page);
    c.check("voice.off.dialogueSilent", vOffDlg?.merged?.playing !== true && (prOff3?.voiceSources?.length ?? 0) === 0, `playing=${vOffDlg?.merged?.playing}, voiceSources=${prOff3?.voiceSources?.length ?? 0}`);
    // manual pacing: wait 2.4s → progress stays 01 / 05, data-auto=0
    await sleep(2400);
    const dlgOff2 = await dialogueState();
    evidence.offDialogue = { initial: dlgOff1.progress, after2_4s: dlgOff2.progress, auto: dlgOff2.auto, hint: dlgOff2.hint };
    c.check("voice.off.manualPacing", dlgOff2.progress === dlgOff1.progress && /^01\s*\/\s*05/.test(dlgOff2.progress) && dlgOff2.auto === "0", `progress=${dlgOff1.progress}→${dlgOff2.progress}, data-auto=${dlgOff2.auto}, hint="${dlgOff2.hint}"`);
    // advance via click (complete typing then advance), then Skip
    for (let i = 0; i < 4; i += 1) {
      const d = await dialogueState();
      if (!/01\s*\/\s*05/.test(d.progress)) break;
      await game.mouseClickSelector(page, game.SEL.dialogueBox);
      await sleep(420);
    }
    const dlgOff3 = await dialogueState();
    c.check("voice.off.manualAdvance", /02\s*\/\s*05/.test(dlgOff3.progress), `progress="${dlgOff3.progress}" after clicks`);
    if (await game.isVisible(page, game.SEL.dialogueSkip)) await game.mouseClickSelector(page, game.SEL.dialogueSkip);
    await game.waitHidden(page, game.SEL.dialogueBox, 6000).catch(() => {});
    await game.waitPlaying(page, { timeout: 12000 });
    await sleep(1400);
    const stHudOff = await voice.readVoiceState(page);
    const prOff4 = await voice.readVoiceProbe(page);
    evidence.offHud = { playing: stHudOff?.merged?.playing, voiceSources: prOff4?.voiceSources?.length ?? 0, radioVisible: await game.isVisible(page, game.SEL.radioSubtitle) };
    c.check("voice.off.hudSilent", stHudOff?.merged?.playing !== true && (prOff4?.voiceSources?.length ?? 0) === 0, `playing=${stHudOff?.merged?.playing}, voiceSources=${prOff4?.voiceSources?.length ?? 0}`);
    // pause: toggle shows off; archive read disabled + hint
    await qa.debugCall(page, "setArchives", ["ch1-1", "ch1-2", "ch2-2"]);
    await sleep(500);
    await qa.pressKey(page, "Escape");
    await game.waitVisible(page, game.SEL.pauseModal, 6000);
    await sleep(700);
    const pToggleOff = await dom('[data-testid="pause-voice-toggle"]');
    evidence.pauseToggleOff = pToggleOff;
    c.check("voice.off.pauseToggleOff", pToggleOff.visible && pToggleOff.pressed === "false" && /配音\s*关/.test(pToggleOff.text), `pressed=${pToggleOff.pressed}, text="${pToggleOff.text}"`);
    await shot("pause-voice-off-desktop.png");
    await game.mouseClickSelector(page, '[data-testid="archive-item-ch2-2"]');
    await sleep(700);
    const readBtnOff = await dom('[data-testid="archive-read-voice"]');
    const readerNoteOff = await page.evaluate(() => (document.querySelector('[data-archive-voice-note]')?.innerText || "").trim());
    evidence.archiveReadOff = { btn: readBtnOff, note: readerNoteOff };
    c.check("voice.off.archiveReadDisabled", readBtnOff.visible && (readBtnOff.disabled === true || /配音已关闭/.test(readBtnOff.text)), `visible=${readBtnOff.visible}, disabled=${readBtnOff.disabled}, text="${readBtnOff.text}"`);
    c.check("voice.off.archiveHint", /配音已关闭/.test(readerNoteOff) || /配音已关闭/.test(readBtnOff.text), `note="${readerNoteOff}", btn="${readBtnOff.text}"`);
    if (!readBtnOff.disabled) await game.mouseClickSelector(page, '[data-testid="archive-read-voice"]');
    await sleep(800);
    const vOffArch = await voice.readVoiceState(page);
    c.check("voice.off.archiveNoPlay", vOffArch?.merged?.playing !== true, `playing=${vOffArch?.merged?.playing}, key=${vOffArch?.merged?.key}`);
    if (await game.isVisible(page, '[data-testid="pause-archive-close"]')) await game.mouseClickSelector(page, '[data-testid="pause-archive-close"]');
    await sleep(500);
    if (await game.isVisible(page, game.SEL.pauseResume)) await game.mouseClickSelector(page, game.SEL.pauseResume);
    await sleep(700);
    await game.waitPlaying(page, { timeout: 10000 });
    // ending with voice off
    await qa.debugCall(page, "startRun", "sattler", { chapter: 3, personalNodes: [true, true, true], archives: ["ch1-1"], skipCards: true, skipIntro: true });
    await page.waitForFunction(() => { const s = window.__JP_DEBUG__?.getState?.(); return s && s.session?.mode === "playing" && !s.session.busy; }, undefined, { timeout: 15000, polling: 120 });
    await sleep(700);
    await qa.debugCall(page, "finishChapterNow", true);
    await game.waitEnding(page, 15000);
    await sleep(1500);
    const vOffEnd = await voice.readVoiceState(page);
    const prOffEnd = await voice.readVoiceProbe(page);
    const endBtnOff = await dom('[data-testid="ending-voice"]');
    const endHintOff = await page.evaluate(() => (document.querySelector('[data-testid="ending-screen"]')?.innerText || "").replace(/\s+/g, " ").match(/配音已关闭[^。·|]{0,24}/)?.[0] ?? "");
    evidence.endingOff = { playing: vOffEnd?.merged?.playing, key: vOffEnd?.merged?.key, btn: endBtnOff, hint: endHintOff, voiceSources: prOffEnd?.voiceSources?.length ?? 0 };
    c.check("voice.off.endingSilent", vOffEnd?.merged?.playing !== true, `playing=${vOffEnd?.merged?.playing}, key=${vOffEnd?.merged?.key}`);
    c.check("voice.off.endingNoVoiceSource", (prOffEnd?.voiceSources?.length ?? 0) === 0, `voiceSources=${prOffEnd?.voiceSources?.length ?? 0}`);
    c.check("voice.off.endingBtnDisabled", endBtnOff.visible && (endBtnOff.disabled === true || /配音已关闭/.test(endBtnOff.text)), `visible=${endBtnOff.visible}, disabled=${endBtnOff.disabled}, text="${endBtnOff.text}"`);
    c.check("voice.off.endingHint", /配音已关闭/.test(endHintOff) || /配音已关闭/.test(endBtnOff.text), `hint="${endHintOff}", btn="${endBtnOff.text}"`);
    await shot("ending-voice-off-desktop.png");
    if (!endBtnOff.disabled && endBtnOff.visible) await game.mouseClickSelector(page, '[data-testid="ending-voice"]');
    await sleep(800);
    const vOffEnd2 = await voice.readVoiceState(page);
    c.check("voice.off.endingNoPlayOnClick", vOffEnd2?.merged?.playing !== true, `playing=${vOffEnd2?.merged?.playing}, key=${vOffEnd2?.merged?.key}`);
    // back to title, re-enable voice
    await game.mouseClickSelector(page, game.SEL.endingTitle).catch(() => {});
    await game.waitTitle(page, 9000).catch(() => {});
    await sleep(900);
    if (!(await game.isVisible(page, game.SEL.title))) {
      await qa.debugCall(page, "returnToTitle");
      await game.waitTitle(page, 9000);
      await sleep(700);
    }
    let tt = await dom('[data-testid="title-voice-toggle"]');
    for (let i = 0; i < 4 && tt.pressed === "false"; i += 1) {
      await game.mouseClickSelector(page, '[data-testid="title-voice-toggle"]');
      await sleep(700);
      tt = await dom('[data-testid="title-voice-toggle"]');
    }
    const metaOn = await metaOf();
    const stOn = await voice.readVoiceState(page);
    evidence.reEnabled = { pressed: tt.pressed, metaVoice: metaOn?.voice, enabled: stOn?.merged?.enabled };
    c.check("voice.reEnable", tt.pressed === "true" && metaOn?.voice === true && (stOn?.merged?.enabled === true || stOn?.merged?.enabled === null), `pressed=${tt.pressed}, meta.voice=${metaOn?.voice}, enabled=${stOn?.merged?.enabled}`);
  } catch (e) {
    c.fail("voice.off.flow", `error: ${e.message}`);
    try {
      await shot("error-voice-off.png");
    } catch {
      /* ignore */
    }
  }

  /* ============================================================ J. 手机 844×390 触控 */
  try {
    await qa.applyViewport(page, "phone");
    await qa.gotoGame(page, { query: "?touch=1" });
    await game.waitAppReady(page, 15000);
    await game.waitTitle(page, 12000);
    await sleep(900);
    const mt = await dom('[data-testid="title-voice-toggle"]');
    const mtHit = await qa.hitTest(page, '[data-testid="title-voice-toggle"]');
    evidence.mobileTitleToggle = { ...mt, hit: mtHit.hit?.chain?.[0] };
    c.check("voice.mobile.titleToggle", mt.visible && mt.rect[2] >= 44 && mt.rect[3] >= 44 && !!mtHit.hit && mt.pressed === "true", `${mt.rect[2]}x${mt.rect[3]}, pressed=${mt.pressed}, hit=${!!mtHit.hit}`);
    await shot("title-voice-mobile-844x390.png");
    // start sattler via touch; capture prologue auto-read, then tap through to HUD
    await qa.tapSelector(page, game.SEL.titleStart);
    await game.waitSelect(page, 9000);
    await sleep(650);
    await qa.tapSelector(page, '[data-testid="char-card-sattler"]');
    await sleep(700);
    // Use the shared helper: existing save → restart (confirm) or fresh start, whichever the slot shows.
    const pickedMob = await game.pickCharacter(page, "sattler", { mode: "touch", dest: "new" });
    evidence.mobilePickedAction = pickedMob;
    await game.waitVisible(page, game.SEL.chapterContinue, 10000);
    await sleep(1300);
    const vMobPrologue = await voiceStart({ keyIncludes: "prologue", timeout: 9000 });
    evidence.mobilePrologue = { ok: vMobPrologue.ok, key: vMobPrologue.state?.merged?.key, via: vMobPrologue.via };
    c.check("voice.mobile.prologueAuto", vMobPrologue.ok, `playing=${vMobPrologue.state?.merged?.playing}, key=${vMobPrologue.state?.merged?.key}`);
    await shot("prologue-voice-mobile-844x390.png");
    // tap through prologue card → chapter card → dialogue → skip → HUD (gated on session playing)
    const mobHudOk = await game.advanceToHud(page, { mode: "touch", timeout: 70000 });
    c.check("voice.mobile.hud", mobHudOk, mobHudOk ? "reached HUD (playing) on phone" : `visible=${(await game.visibleTestIds(page)).join(",")}`);
    await sleep(900);
    // seed archives BEFORE opening pause
    await qa.debugCall(page, "setArchives", ["ch1-1", "ch2-2", "ch3-3"]);
    await sleep(600);
    await qa.tapSelector(page, game.SEL.pauseButton);
    await game.waitVisible(page, game.SEL.pauseModal, 6000);
    await sleep(900);
    const pt = await dom('[data-testid="pause-voice-toggle"]');
    const ptHit = await qa.hitTest(page, '[data-testid="pause-voice-toggle"]');
    evidence.mobilePauseToggle = { ...pt, hit: ptHit.hit?.chain?.[0] };
    c.check("voice.mobile.pauseToggle", pt.visible && pt.rect[2] >= 44 && pt.rect[3] >= 44 && !!ptHit.hit && pt.pressed === "true", `${pt.rect[2]}x${pt.rect[3]}, pressed=${pt.pressed}, hit=${!!ptHit.hit}`);
    const overflowP1 = await page.evaluate(() => ({ x: document.documentElement.scrollWidth - innerWidth, y: document.documentElement.scrollHeight - innerHeight }));
    evidence.mobilePauseOverflow = overflowP1;
    c.check("voice.mobile.pauseNoOverflow", overflowP1.x <= 1 && overflowP1.y <= 1, `overflow=${JSON.stringify(overflowP1)}`);
    await shot("14-voice-mobile.png");
    await shot("14-voice-mobile.png", "docs/screenshots");
    // archive reader voice on mobile
    await qa.tapSelector(page, '[data-testid="archive-item-ch2-2"]');
    await sleep(850);
    const ar = await dom('[data-testid="archive-read-voice"]');
    const arHit = await qa.hitTest(page, '[data-testid="archive-read-voice"]');
    evidence.mobileArchiveBtn = { ...ar, hit: arHit.hit?.chain?.[0] };
    c.check("voice.mobile.archiveBtn", ar.visible && ar.rect[2] >= 44 && ar.rect[3] >= 44 && !!arHit.hit, `${ar.rect[2]}x${ar.rect[3]}, text="${ar.text}", hit=${!!arHit.hit}`);
    await qa.tapSelector(page, '[data-testid="archive-read-voice"]');
    const vMobArch = await voiceStart({ keyIncludes: clipArchive22.key, timeout: 10000 });
    c.check("voice.mobile.archivePlays", vMobArch.ok, `playing=${vMobArch.state?.merged?.playing}, key=${vMobArch.state?.merged?.key}`);
    await sleep(700);
    await shot("archive-voice-mobile-844x390.png");
    await qa.tapSelector(page, '[data-testid="pause-archive-close"]');
    await sleep(700);
    const stopMobReader = await voiceStopped({ timeout: 4500 });
    c.check("voice.mobile.archiveCloseStops", stopMobReader.ok, `stopped=${stopMobReader.ok}`);
    if (await game.isVisible(page, game.SEL.pauseResume)) await qa.tapSelector(page, game.SEL.pauseResume);
    await sleep(800);
    await game.waitPlaying(page, { timeout: 10000 });
    // ending on mobile: auto voice + button size/hit + overflow
    await qa.debugCall(page, "startRun", "sattler", { chapter: 3, personalNodes: [true, true, true], archives: ["ch1-1", "ch2-2", "ch3-3"], skipCards: true, skipIntro: true });
    await page.waitForFunction(() => { const s = window.__JP_DEBUG__?.getState?.(); return s && s.session?.mode === "playing" && !s.session.busy; }, undefined, { timeout: 15000, polling: 120 });
    await sleep(700);
    await qa.debugCall(page, "finishChapterNow", true);
    await game.waitEnding(page, 15000);
    const vMobEnd = await voiceStart({ keyIncludes: "ending:sattler:dawn", timeout: 10000 });
    await sleep(900);
    const me = await dom('[data-testid="ending-voice"]');
    const meHit = await qa.hitTest(page, '[data-testid="ending-voice"]');
    const overflowE = await page.evaluate(() => ({ x: document.documentElement.scrollWidth - innerWidth, y: document.documentElement.scrollHeight - innerHeight }));
    evidence.mobileEnding = { voiceOk: vMobEnd.ok, key: vMobEnd.state?.merged?.key, btn: me, hit: meHit.hit?.chain?.[0], overflow: overflowE };
    c.check("voice.mobile.endingAuto", vMobEnd.ok, `playing=${vMobEnd.state?.merged?.playing}, key=${vMobEnd.state?.merged?.key}`);
    c.check("voice.mobile.endingBtn", me.visible && me.rect[2] >= 44 && me.rect[3] >= 44 && !!meHit.hit, `${me.rect[2]}x${me.rect[3]}, text="${me.text}", hit=${!!meHit.hit}`);
    c.check("voice.mobile.endingNoOverflow", overflowE.x <= 1, `overflow=${JSON.stringify(overflowE)}`);
    await shot("ending-voice-mobile-844x390.png");
    await shot("ending-voice-mobile-844x390.png", "docs/screenshots");
    // tap ending-voice → stops; tap again → replays; tap ending-select → select & stop
    await qa.tapSelector(page, '[data-testid="ending-voice"]');
    const stopMobEnd = await voiceStopped({ timeout: 5000 });
    c.check("voice.mobile.endingBtnStops", stopMobEnd.ok, `stopped=${stopMobEnd.ok}, playing=${stopMobEnd.state?.merged?.playing}`);
    await sleep(550);
    await qa.tapSelector(page, '[data-testid="ending-voice"]');
    const vMobEnd2 = await voiceStart({ keyIncludes: "ending:sattler:dawn", timeout: 8000 });
    c.check("voice.mobile.endingBtnReplays", vMobEnd2.ok, `playing=${vMobEnd2.state?.merged?.playing}`);
    await sleep(550);
    await qa.tapSelector(page, game.SEL.endingSelect);
    await game.waitSelect(page, 9000);
    await sleep(700);
    const stopMobSelect = await voiceStopped({ timeout: 5000 });
    c.check("voice.mobile.endingSelectStops", stopMobSelect.ok, `stopped=${stopMobSelect.ok}, playing=${stopMobSelect.state?.merged?.playing}`);
  } catch (e) {
    c.fail("voice.mobile.flow", `error: ${e.message}`);
    try {
      await shot("error-mobile.png");
    } catch {
      /* ignore */
    }
  }

  /* ============================================================ K. 事件：无外网 / 无错误 / 无 404 */
  const drained = await qa.drainEvents(page);
  const analysis = qa.analyzeEvents(drained);
  const voiceRequests = drained.requests.filter((r) => /\/voice\//.test(r.url));
  const voiceResponses = drained.responses.filter((r) => /\/voice\//.test(r.url));
  const badVoice = voiceResponses.filter((r) => r.status !== 200);
  evidence.events = {
    requests: drained.requests.length,
    voiceRequests: voiceRequests.length,
    voiceSample: [...new Set(voiceRequests.map((r) => r.url.split("/voice/")[1] || r.url))].slice(0, 14),
    voiceBadStatus: badVoice.map((r) => `${r.status} ${r.url}`),
    external: analysis.external,
    errors: analysis.errors,
    warnings: analysis.warnings,
    badStatus: analysis.badStatus,
    failed: analysis.failed,
  };
  c.check("voice.noExternal", analysis.external.length === 0, JSON.stringify(analysis.external));
  c.check("voice.noConsoleErrors", analysis.errors.length === 0, JSON.stringify(analysis.errors).slice(0, 600));
  c.check("voice.noBadStatus", analysis.badStatus.length === 0, JSON.stringify(analysis.badStatus.map((b) => `${b.status} ${b.url}`)).slice(0, 300));
  c.check("voice.assetsAll200", badVoice.length === 0, `voice responses=${voiceResponses.length}, bad=${JSON.stringify(badVoice.map((r) => `${r.status} ${r.url}`))}`);
  c.check("voice.assetsFetched", voiceRequests.length > 0, `voice requests=${voiceRequests.length}`);
  const prFinal = await voice.readVoiceProbe(page);
  evidence.finalProbe = { decodesOk: prFinal?.decodesOk, decodesFail: prFinal?.decodesFail, decodeError: prFinal?.decodeError, fetchErrors: prFinal?.fetchErrors, voiceSources: prFinal?.voiceSources?.length, audioCtx: prFinal?.contexts };
  c.check("voice.audioDecodeOk", (prFinal?.decodesFail ?? 0) === 0, `decodesOk=${prFinal?.decodesOk}, decodesFail=${prFinal?.decodesFail}, err=${prFinal?.decodeError}`);
  c.check("voice.noFetchErrors", (prFinal?.fetchErrors?.length ?? 0) === 0, JSON.stringify(prFinal?.fetchErrors));
} catch (e) {
  c.fail("voice.fatal", `${e.message}`);
  try {
    await shot("fatal-error.png");
  } catch {
    /* ignore */
  }
}

const summary = c.summary();
evidence.summary = summary;
const evPath = await qa.saveEvidence("voice.json", evidence);
console.log("evidence:", evPath);
console.log("RESULT", JSON.stringify({ suite: summary.suite, total: summary.total, passed: summary.passed, failed: summary.failed }));
if (summary.failed > 0) process.exitCode = 1;
