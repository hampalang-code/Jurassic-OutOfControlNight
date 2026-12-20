/**
 * v2.0 配音验收（252 条 manifest + 真实抽播 + duck + 开关 + 停声路径；5174 QA 集成服，桌面 1440×900）。
 *
 * 覆盖：
 *  A. manifest 完整性（Node 侧）：252 条、分组（radio 107 / npc 88 / event 24 / prologue 1 / card 3 / node 12 / ending 8 / archive 9）、
 *     12 声部、252 文件存在/大小/MP3 魔数/总字节=19,654,992、总时长=3,275,832ms、无外链；关键 key 覆盖（prologue/chapter:1..3/ending 8/node 12/archive 9/抽样 radio+npc+event）。
 *  B. 真实播放抽检：prologue、chapter:1、ch1_intro:0→1（无线电按语音时长自动切句）、node:grant:1、npc（老周）、event（ev-ch1-radio-signal）、
 *     archive:ch1-1（阅读器朗读/停止）、ending 4 样本（grant:dawn / sattler:survivor / malcolm:dawn / muldoon:survivor）。
 *  C. duck：语音播放时 ducked=true，停止/结束/暂停/回标题后恢复 false；audioDebug failed=0、loaded>0、manifest=252。
 *  D. 开关：标题配音关闭后序章/章节卡/结局不自动播、按钮禁用「配音已关闭」；重开恢复。
 *  E. 事件/网络：`/voice-v2/` 请求全部 200、无外网、无 console error、无 404。
 * 运行：ego-browser nodejs < tests/v2/voice.mjs
 */
const fs = await import("node:fs/promises");
const path = await import("node:path");
const { pathToFileURL } = await import("node:url");
const qa = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/v2/lib/qa.mjs").href);
const play = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/v2/lib/play.mjs").href);

const task = await qa.openSpace();
const page = task.page("p1");
const c = qa.createChecker("v2-voice");
const b = play.makeHelper(page, { mode: "keyboard" });
const sleep = qa.sleep;
const evidence = { at: new Date().toISOString(), samples: [], screenshots: [], checks: [] };
const st = () => qa.v2State(page);
const shot = async (name, dir = "artifacts/qa-v2/shots") => {
  const p = await qa.shot(page, name, { dir });
  evidence.screenshots.push(p);
  return p;
};
const log = (label, data) => {
  evidence.steps = evidence.steps || [];
  evidence.steps.push({ label, at: new Date().toISOString(), data });
  console.log(`STEP [${label}] ${JSON.stringify(data)}`);
};
const voice = () => qa.audioState(page);
const waitVoiceKey = async (pred, { timeout = 15000, interval = 100 } = {}) => {
  const deadline = Date.now() + timeout;
  let last = null;
  while (Date.now() < deadline) {
    last = await voice();
    try {
      if (last?.merged && pred(last.merged, last)) return { ok: true, state: last };
    } catch {
      /* ignore */
    }
    await sleep(interval);
  }
  return { ok: false, state: last };
};
const waitVoiceStopped = async ({ timeout = 8000 } = {}) => waitVoiceKey((m) => m.playing !== true, { timeout });
const metaOf = () => page.evaluate(() => JSON.parse(localStorage.getItem("jp_v2_meta") || "null"));
const startRun = async (char, opts = {}) => {
  await qa.debugCall(page, "gotoTitle").catch(() => {});
  await qa.waitTitle(page, 12000).catch(() => {});
  await sleep(250);
  await qa.debugCall(page, "startRun", char, { skipCards: true, skipIntro: true, ...opts });
  await qa.waitGame(page, { timeout: 30000 });
  await sleep(700);
  return st();
};

let fatal = null;
try {
  /* ============================================================ A. manifest（Node） */
  const root = qa.ROOT;
  const manifestPath = path.join(root, "public/voice-v2/manifest.json");
  const m = JSON.parse(await fs.readFile(manifestPath, "utf8"));
  const clips = m.clips || {};
  const keys = Object.keys(clips);
  const groups = {};
  for (const k of keys) groups[clips[k].group] = (groups[clips[k].group] || 0) + 1;
  const expectedGroups = { radio: 107, npc: 88, event: 24, prologue: 1, card: 3, node: 12, ending: 8, archive: 9 };
  evidence.manifest = { clips: keys.length, groups, stats: m.stats, cast: Object.keys(m.cast || {}).length };
  c.check("manifest.count", keys.length === 252 && m.stats?.clips === 252, `clips=${keys.length}, stats.clips=${m.stats?.clips}`);
  c.check("manifest.groups", JSON.stringify(groups) === JSON.stringify(expectedGroups), JSON.stringify(groups));
  c.check("manifest.cast12", Object.keys(m.cast || {}).length === 12, `cast=${Object.keys(m.cast || {}).join(",")}`);
  // files: exists, size, mp3 magic, unique, total bytes
  const files = new Set();
  const badFiles = [];
  let sumBytes = 0;
  for (const k of keys) {
    const clip = clips[k];
    const f = path.join(root, "public", clip.file);
    files.add(clip.file);
    try {
      const buf = await fs.readFile(f);
      sumBytes += buf.length;
      if (buf.length <= 2048) badFiles.push(`${k}: too small ${buf.length}`);
      const magic = buf.subarray(0, 3).toString("latin1");
      const id3 = magic === "ID3";
      const sync = buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0;
      if (!id3 && !sync) badFiles.push(`${k}: not MP3 (magic ${magic})`);
      if (clip.durationMs <= 0) badFiles.push(`${k}: bad duration`);
    } catch {
      badFiles.push(`${k}: missing ${clip.file}`);
    }
  }
  evidence.manifestFiles = { uniqueFiles: files.size, sumBytes, bad: badFiles.slice(0, 8), totalBytesStat: m.stats?.totalBytes, totalDuration: m.stats?.totalDurationMs };
  c.check("manifest.files", badFiles.length === 0 && files.size === 252, `unique=${files.size}, bad=${JSON.stringify(badFiles.slice(0, 5))}`);
  c.check("manifest.totalBytes", sumBytes === m.stats?.totalBytes && m.stats?.totalBytes === 19654992, `sum=${sumBytes}, stats=${m.stats?.totalBytes}`);
  c.check("manifest.totalDuration", m.stats?.totalDurationMs === 3275832, `total=${m.stats?.totalDurationMs}ms`);
  // key coverage samples
  const needKeys = ["prologue", "chapter:1", "chapter:2", "chapter:3", "archive:ch1-1", "archive:ch3-3", "node:grant:1", "node:muldoon:3", "ending:grant:dawn", "ending:muldoon:survivor", "ch1_intro:0", "ch1_intro:1", "ch1_zhou_greet:0", "ch1_ev_radio_signal:0"];
  const missingKeys = needKeys.filter((k) => !clips[k]);
  const endingKeys = keys.filter((k) => clips[k].group === "ending");
  const nodeKeys = keys.filter((k) => clips[k].group === "node");
  const archiveKeys = keys.filter((k) => clips[k].group === "archive");
  const cardKeys = ["chapter:1", "chapter:2", "chapter:3"].filter((k) => clips[k]);
  c.check("manifest.keyCoverage", missingKeys.length === 0 && endingKeys.length === 8 && nodeKeys.length === 12 && archiveKeys.length === 9 && cardKeys.length === 3, `missing=${JSON.stringify(missingKeys)}, endings=${endingKeys.length}, nodes=${nodeKeys.length}, archives=${archiveKeys.length}`);
  const extUrls = keys.filter((k) => /^https?:\/\//.test(clips[k].file || ""));
  c.check("manifest.noExternal", extUrls.length === 0, `external=${extUrls.length}`);
  const groupOf = (key) => clips[key]?.group ?? null;
  const findKeyInGroup = (group) => keys.find((k) => clips[k].group === group);

  /* ============================================================ B. 浏览器 */
  await qa.instrument(page);
  await qa.flushEvents(page);
  await qa.applyViewport(page, "desktop");
  await qa.resetStorage(page, { query: "?reset=1" });
  try {
    await qa.waitAppReady(page, { timeout: 30000 });
  } catch (e) {
    // Robustness: if the fresh page somehow lands on prologue/select instead of title (stray input / restore),
    // record it and reload once with ?reset=1 (serial reruns should normally not hit this).
    evidence.bootRetry = { screen: await qa.appScreen(page), pageState: await qa.pageState(page), error: String(e?.message || e).slice(0, 160) };
    await qa.gotoGame(page, { query: "?reset=1" });
    await qa.waitAppReady(page, { timeout: 45000 });
  }
  await qa.flushEvents(page);
  await sleep(700);

  // --- prologue + chapter:1 via real UI (manual sequence: title → select Sattler → prologue → chapter card) ---
  await qa.debugCall(page, "gotoTitle");
  await qa.waitTitle(page, 12000);
  await sleep(500);
  await b.click('[data-testid="title-start"]');
  await qa.waitSelect(page, 12000);
  await sleep(500);
  await b.click('[data-testid="char-card-sattler"]');
  await sleep(400);
  await b.click('[data-testid="select-start"]');
  await sleep(900);
  if (await qa.isVisible(page, '[data-testid="select-confirm"]')) {
    await b.click('[data-testid="select-confirm-ok"]');
    await sleep(700);
  }
  await qa.waitVisible(page, '[data-testid="prologue-screen"]', 15000);
  const vPro = await waitVoiceKey((x) => x.playing === true && x.key === "prologue", { timeout: 12000 });
  await sleep(1100);
  const vPro2 = await voice();
  const proSub = await page.evaluate(() => (document.querySelector('[data-testid="prologue-screen"]')?.innerText || "").includes("语音旁白播放中"));
  evidence.samples.push({ kind: "prologue", playing: vPro2.merged.playing, key: vPro2.merged.key, ducked: vPro2.merged.ducked, clipMs: clips.prologue?.durationMs });
  log("voice.prologue", { key: vPro2.merged.key, ducked: vPro2.merged.ducked, clip: clips.prologue?.durationMs, subtitle: proSub });
  c.check("voice.prologue", vPro.ok && vPro2.merged.playing === true && vPro2.merged.key === "prologue" && vPro2.merged.ducked === true && proSub === true, `playing=${vPro2.merged.playing}, key=${vPro2.merged.key}, ducked=${vPro2.merged.ducked}, indicator=${proSub}`);
  const tPro = Date.now();
  await b.click('[data-testid="prologue-continue"]');
  // clicking cuts the prologue voice; the next chapter card immediately auto-reads `chapter:N`, so the
  // observable is the key switch (prologue → chapter:N), not a silent gap.
  await qa.waitVisible(page, '[data-testid="chapter-screen"]', 12000);
  const vCh = await waitVoiceKey((x) => x.playing === true && (x.key || "").startsWith("chapter:"), { timeout: 10000 });
  const proCutMs = Date.now() - tPro;
  const stopP = { ok: vCh.ok && vCh.state?.merged?.key !== "prologue", state: vCh.state };
  await sleep(900);
  const vCh2 = await voice();
  evidence.samples.push({ kind: "chapter", playing: vCh2.merged.playing, key: vCh2.merged.key, ducked: vCh2.merged.ducked, clipMs: clips[vCh2.merged.key]?.durationMs });
  log("voice.chapter", { key: vCh2.merged.key, ducked: vCh2.merged.ducked, cutMs: Date.now() - tPro });
  c.check("voice.prologueCut", stopP.ok, `prologue → ${vCh.state?.merged?.key} in ${proCutMs}ms after click (playing=${vCh.state?.merged?.playing})`);
  c.check("voice.chapterCard", vCh.ok && vCh2.merged.playing === true && vCh2.merged.key === "chapter:1" && vCh2.merged.ducked === true, `key=${vCh2.merged.key}, ducked=${vCh2.merged.ducked}`);
  await b.click('[data-testid="chapter-continue"]');
  await qa.waitGame(page, { timeout: 30000 });
  // intro radio ch1_intro:N → next line follows voice duration; sampling may catch the sequence at any
  // line and may skip a line, so compute the expected interval as the sum of skipped clips + 400ms per line.
  const r0 = await waitVoiceKey((x) => x.playing === true && (x.key || "").startsWith("ch1_intro:"), { timeout: 12000, interval: 80 });
  const key0 = r0.state?.merged?.key || "ch1_intro:0";
  const idxOf = (k) => { const m = /^ch1_intro:(\d+)$/.exec(k || ""); return m ? Number(m[1]) : NaN; };
  const i0 = idxOf(key0);
  const t0 = Date.now();
  const r1 = await waitVoiceKey((x) => x.playing === true && (x.key || "").startsWith("ch1_intro:") && x.key !== key0, { timeout: 25000, interval: 80 });
  const interval = Date.now() - t0;
  const key1 = r1.state?.merged?.key || null;
  const i1 = idxOf(key1);
  let expected = null;
  if (Number.isFinite(i0) && Number.isFinite(i1) && i1 > i0) {
    expected = 0;
    for (let i = i0; i < i1; i += 1) expected += (clips[`ch1_intro:${i}`]?.durationMs ?? 0) + 400;
  }
  evidence.samples.push({ kind: "radio", key0, key1, interval, expected, lines: [i0, i1], ducked: r1.state?.merged?.ducked });
  log("voice.radioSeq", { key0, key1, interval, expected, ducked: r1.state?.merged?.ducked });
  c.check("voice.radioStarts", r0.ok && groupOf(key0) === "radio", `key0=${key0}, group=${groupOf(key0)}, ducked=${r0.state?.merged?.ducked}`);
  c.check("voice.radioAutoAdvance", r1.ok && r1.state.merged.ducked === true && expected != null && interval >= expected - 500 && interval <= expected + 3500, `key ${key0}→${key1}, interval=${interval}ms, expected≈${expected}ms (sum clips + 400ms/line)`);
  // pause stops voice & restores duck
  const keyBeforePause = (await voice()).merged.key;
  await qa.pressKey(page, "Escape");
  await qa.waitVisible(page, '[data-testid="pause-screen"]', 6000);
  const pauseStop = await waitVoiceStopped({ timeout: 5000 });
  await sleep(600);
  const vPaused = await voice();
  c.check("voice.pauseStops", pauseStop.ok && vPaused.merged.playing !== true && vPaused.merged.ducked === false, `playing=${vPaused.merged.playing}, ducked=${vPaused.merged.ducked}`);
  await b.resumePause();
  // resume restarts the current HUD-radio line (same key when it was still the active line; otherwise a radio line)
  const resumed = await waitVoiceKey((x) => x.playing === true && groupOf(x.key) === "radio", { timeout: 10000, interval: 80 });
  const resumedKey = resumed.state?.merged?.key || null;
  evidence.samples.push({ kind: "pauseResume", keyBeforePause, resumedKey, sameKey: resumedKey === keyBeforePause });
  c.check("voice.pauseResumeRestarts", resumed.ok && (resumedKey === keyBeforePause || groupOf(resumedKey) === "radio"), `before=${keyBeforePause}, resumed=${resumedKey}, same=${resumedKey === keyBeforePause}, playing=${resumed.state?.merged?.playing}`);
  await qa.pressKey(page, "Escape");
  await qa.waitVisible(page, '[data-testid="pause-screen"]', 6000);
  await sleep(500);
  await b.click('[data-testid="pause-tab-settings"]');
  await sleep(500);
  const pauseVoiceSetting = await page.evaluate(() => { const el = document.querySelector('[data-testid="pause-setting-voice"]'); return el ? { pressed: el.getAttribute("aria-pressed"), text: (el.innerText || "").trim() } : null; });
  await b.resumePause();
  c.check("voice.pauseSettingOn", pauseVoiceSetting && pauseVoiceSetting.pressed === "true" && /配音开启/.test(pauseVoiceSetting.text), JSON.stringify(pauseVoiceSetting));

  // --- node (real E → dialogue voice node:grant:1) ---
  await startRun("grant", { godMode: true });
  const nodeRes = await b.approachInteract("node:grant:1", { done: (_b, a) => (a.nodes || []).includes("node:grant:1"), preferSkip: false, timeout: 16000 });
  // NOTE: approachInteract drives the dialogue; to sample the node voice we re-open via a fresh run and stop inside the dialogue.
  await startRun("grant", { godMode: true });
  {
    const tgt = await b.findTarget("node:grant:1");
    await qa.debugCall(page, "teleport", tgt.x, tgt.y + 24);
    await sleep(300);
    await b.pressInteract();
    await qa.waitVisible(page, '[data-testid="dialogue-box"]', 6000);
    const vNode = await waitVoiceKey((x) => x.playing === true && groupOf(x.key) === "node", { timeout: 12000 });
    await sleep(700);
    const vNode2 = await voice();
    const nodeDlg = await page.evaluate(() => ({ text: (document.querySelector('[data-testid="dialogue-text"]')?.textContent || "").trim().slice(0, 60), speaker: (document.querySelector('[data-testid="dialogue-speaker"]')?.textContent || "").trim() }));
    evidence.samples.push({ kind: "node", key: vNode2.merged.key, playing: vNode2.merged.playing, ducked: vNode2.merged.ducked, clipMs: clips[vNode2.merged.key]?.durationMs, dlg: nodeDlg });
    log("voice.node", { key: vNode2.merged.key, ducked: vNode2.merged.ducked, clip: clips[vNode2.merged.key]?.durationMs, dlg: nodeDlg });
    c.check("voice.nodeDialogue", nodeRes.ok && vNode.ok && vNode2.merged.playing === true && vNode2.merged.key === "node:grant:1" && vNode2.merged.ducked === true, `key=${vNode2.merged.key}, playing=${vNode2.merged.playing}, ducked=${vNode2.merged.ducked}, dlg="${nodeDlg.text}"`);
    await b.driveDialogue({ preferSkip: true, timeout: 12000 });
    // node dialogue end cuts the node voice; the suspended HUD radio may resume immediately (expected), so the
    // observable is that the node clip is no longer the active voice (key leaves the node group).
    const stoppedNode = await waitVoiceKey((x) => groupOf(x.key) !== "node", { timeout: 7000, interval: 80 });
    evidence.samples.push({ kind: "nodeAfter", key: stoppedNode.state?.merged?.key, group: groupOf(stoppedNode.state?.merged?.key), playing: stoppedNode.state?.merged?.playing });
    c.check("voice.nodeStops", stoppedNode.ok, `node key cleared → now key=${stoppedNode.state?.merged?.key} (group=${groupOf(stoppedNode.state?.merged?.key)}, playing=${stoppedNode.state?.merged?.playing})`);
  }

  // --- NPC (zhou dialogue voice; accept quest with real click) ---
  await startRun("grant", { godMode: true });
  {
    const tgt = await b.findTarget("npc:zhou");
    await qa.debugCall(page, "teleport", tgt.x, tgt.y + 24);
    await sleep(300);
    await b.pressInteract();
    await qa.waitVisible(page, '[data-testid="dialogue-box"]', 6000);
    const vNpc = await waitVoiceKey((x) => x.playing === true && groupOf(x.key) === "npc", { timeout: 9000 });
    await sleep(600);
    const vNpc2 = await voice();
    evidence.samples.push({ kind: "npc", key: vNpc2.merged.key, playing: vNpc2.merged.playing, ducked: vNpc2.merged.ducked, clipMs: clips[vNpc2.merged.key]?.durationMs });
    log("voice.npc", { key: vNpc2.merged.key, ducked: vNpc2.merged.ducked, clip: clips[vNpc2.merged.key]?.durationMs });
    c.check("voice.npcDialogue", vNpc.ok && vNpc2.merged.playing === true && groupOf(vNpc2.merged.key) === "npc" && /^ch1_zhou/.test(vNpc2.merged.key || "") && vNpc2.merged.ducked === true, `key=${vNpc2.merged.key}, group=${groupOf(vNpc2.merged.key)}, playing=${vNpc2.merged.playing}, ducked=${vNpc2.merged.ducked}`);
    const dr = await b.driveDialogue({ choose: "accept", timeout: 18000 });
    // dialogue ended & choice accepted; NPC voice must no longer be active (HUD radio may resume right after)
    const stoppedNpc = await waitVoiceKey((x) => groupOf(x.key) !== "npc", { timeout: 7000, interval: 80 });
    evidence.samples.push({ kind: "npcAfter", key: stoppedNpc.state?.merged?.key, group: groupOf(stoppedNpc.state?.merged?.key), playing: stoppedNpc.state?.merged?.playing });
    c.check("voice.npcChoiceStops", dr.ok && dr.chosen === "accept" && stoppedNpc.ok, `dialogueOk=${dr.ok}, chosen=${dr.chosen}, npc key cleared → now key=${stoppedNpc.state?.merged?.key} (group=${groupOf(stoppedNpc.state?.merged?.key)})`);
  }

  // --- event voice (trigger ev-ch1-radio-signal → radio queue plays event key) ---
  {
    await startRun("grant", { godMode: true });
    const evOk = await qa.debugCall(page, "triggerEvent", "ev-ch1-radio-signal");
    const vEv = await waitVoiceKey((x) => x.playing === true && groupOf(x.key) === "event", { timeout: 15000 });
    await sleep(700);
    const vEv2 = await voice();
    const radioTxt = await page.evaluate(() => { const el = document.querySelector('[data-testid="hud-radio"]'); return el ? (el.innerText || "").replace(/\s+/g, " ").trim().slice(0, 80) : ""; });
    evidence.samples.push({ kind: "event", key: vEv2.merged.key, playing: vEv2.merged.playing, ducked: vEv2.merged.ducked, radioTxt, clipMs: clips[vEv2.merged.key]?.durationMs });
    log("voice.event", { ok: evOk, key: vEv2.merged.key, ducked: vEv2.merged.ducked, clip: clips[vEv2.merged.key]?.durationMs, radio: radioTxt });
    c.check("voice.eventRadio", evOk === true && vEv.ok && vEv2.merged.playing === true && groupOf(vEv2.merged.key) === "event" && (vEv2.merged.key || "").startsWith("ch1_ev_") && vEv2.merged.ducked === true, `key=${vEv2.merged.key}, group=${groupOf(vEv2.merged.key)}, ducked=${vEv2.merged.ducked}, radio="${radioTxt}"`);
    await qa.debugCall(page, "stopVoice").catch(() => {});
    await sleep(500);
  }

  // --- archive reader: real E collect → pause → codex → open → read/stop ---
  {
    await startRun("grant", { godMode: true });
    const a1 = await b.approachInteract("archive:ch1-1", { done: (_b, a) => (a.archives || []).includes("ch1-1"), timeout: 9000 });
    if (a1.ok) {
      await qa.waitVisible(page, '[data-testid="archive-screen"]', 6000).catch(() => {});
      await sleep(400);
      await b.click('[data-testid="archive-close"]');
      await qa.waitHidden(page, '[data-testid="archive-screen"]', 5000).catch(() => {});
      await sleep(400);
    }
    await qa.pressKey(page, "Escape");
    await qa.waitVisible(page, '[data-testid="pause-screen"]', 6000);
    await sleep(500);
    await b.click('[data-testid="pause-tab-codex"]');
    await sleep(500);
    await b.click('[data-testid="pause-open-archive-ch1-1"]');
    await qa.waitVisible(page, '[data-testid="archive-screen"]', 7000);
    await sleep(650);
    const btn0 = await page.evaluate(() => ({ text: (document.querySelector('[data-testid="archive-voice"]')?.innerText || "").trim(), pressed: document.querySelector('[data-testid="archive-voice"]')?.getAttribute("aria-pressed") }));
    await b.click('[data-testid="archive-voice"]');
    const vArch = await waitVoiceKey((x) => x.playing === true && x.key === "archive:ch1-1", { timeout: 10000 });
    await sleep(800);
    const vArch2 = await voice();
    const btn1 = await page.evaluate(() => ({ text: (document.querySelector('[data-testid="archive-voice"]')?.innerText || "").trim(), pressed: document.querySelector('[data-testid="archive-voice"]')?.getAttribute("aria-pressed"), note: (document.querySelector('[data-testid="archive-voice-note"]')?.innerText || "").trim() }));
    await shot("voice-archive-read.png");
    await b.click('[data-testid="archive-voice"]');
    const stopArch = await waitVoiceStopped({ timeout: 7000 });
    await sleep(650);
    const vArch3 = await voice();
    const btn2 = await page.evaluate(() => ({ text: (document.querySelector('[data-testid="archive-voice"]')?.innerText || "").trim(), pressed: document.querySelector('[data-testid="archive-voice"]')?.getAttribute("aria-pressed") }));
    evidence.samples.push({ kind: "archive", key: vArch2.merged.key, playing: vArch2.merged.playing, ducked: vArch2.merged.ducked, clipMs: clips["archive:ch1-1"]?.durationMs, btn1, btn2 });
    log("voice.archive", { btn0, btn1, btn2, key: vArch2.merged.key, ducked: vArch2.merged.ducked, stopped: stopArch.ok, duckedAfter: vArch3.merged.ducked });
    c.check("voice.archiveRead", a1.ok && vArch.ok && vArch2.merged.playing === true && vArch2.merged.key === "archive:ch1-1" && vArch2.merged.ducked === true && /停止/.test(btn1.text) && btn1.pressed === "true", `key=${vArch2.merged.key}, playing=${vArch2.merged.playing}, ducked=${vArch2.merged.ducked}, btn="${btn1.text}", pressed=${btn1.pressed}`);
    c.check("voice.archiveStop", stopArch.ok && vArch3.merged.playing !== true && vArch3.merged.ducked === false && /朗读/.test(btn2.text) && !/停止/.test(btn2.text), `playing=${vArch3.merged.playing}, ducked=${vArch3.merged.ducked}, btn="${btn2.text}", pressed=${btn2.pressed}`);
    await b.click('[data-testid="archive-close"]');
    await qa.waitHidden(page, '[data-testid="archive-screen"]', 6000).catch(() => {});
    await sleep(500);
    await b.resumePause();
  }

  // --- endings sampling: 4 of 8 (grant:dawn, sattler:survivor, malcolm:dawn, muldoon:survivor) ---
  for (const [char, tier] of [["grant", "dawn"], ["sattler", "survivor"], ["malcolm", "dawn"], ["muldoon", "survivor"]]) {
    const nodes = tier === "dawn" ? 3 : 2;
    await qa.debugCall(page, "gotoTitle");
    await qa.waitTitle(page, 12000);
    await sleep(350);
    const key = `ending:${char}:${tier}`;
    await qa.debugCall(page, "showEnding", char, tier, { nodes });
    await qa.waitScreen(page, "ending", 15000);
    await qa.waitVisible(page, '[data-testid="ending-screen"]', 8000);
    const vEnd = await waitVoiceKey((x) => x.playing === true && x.key === key, { timeout: 10000 });
    await sleep(900);
    const vEnd2 = await voice();
    const endDom = await page.evaluate(() => ({ heading: (document.querySelector('[data-testid="ending-heading"]')?.innerText || "").trim(), btn: (document.querySelector('[data-testid="ending-voice"]')?.innerText || "").trim(), pressed: document.querySelector('[data-testid="ending-voice"]')?.getAttribute("aria-pressed"), note: (document.querySelector('[data-testid="ending-voice-note"]')?.innerText || "").trim() }));
    await shot(`voice-ending-${char}-${tier}.png`);
    // stop via real click
    await b.click('[data-testid="ending-voice"]');
    const stopEnd = await waitVoiceStopped({ timeout: 7000 });
    await sleep(650);
    const vEnd3 = await voice();
    const endBtn2 = await page.evaluate(() => ({ btn: (document.querySelector('[data-testid="ending-voice"]')?.innerText || "").trim(), pressed: document.querySelector('[data-testid="ending-voice"]')?.getAttribute("aria-pressed") }));
    // replay voice via real click then footer title → stopped & duck restored
    await b.click('[data-testid="ending-voice"]');
    const replay = await waitVoiceKey((x) => x.playing === true && x.key === key, { timeout: 9000 });
    await sleep(500);
    await b.click('[data-testid="ending-title"]');
    await qa.waitTitle(page, 12000);
    const stopFooter = await waitVoiceStopped({ timeout: 8000 });
    await sleep(650);
    const vAfter = await voice();
    evidence.samples.push({ kind: "ending", key, clipMs: clips[key]?.durationMs, heading: endDom.heading, playing: vEnd2.merged.playing, ducked: vEnd2.merged.ducked, btn: endDom.btn, pressed: endDom.pressed, note: endDom.note, stop: { ok: stopEnd.ok, playing: vEnd3.merged.playing, ducked: vEnd3.merged.ducked, btn: endBtn2.btn, pressed: endBtn2.pressed }, replay: replay.ok, footer: { ok: stopFooter.ok, playing: vAfter.merged.playing, ducked: vAfter.merged.ducked } });
    log(`voice.ending.${char}.${tier}`, { key, clip: clips[key]?.durationMs, heading: endDom.heading, playing: vEnd2.merged.playing, ducked: vEnd2.merged.ducked, btn: endDom.btn, replay: replay.ok, footerDuck: vAfter.merged.ducked });
    c.check(`voice.ending.${char}.${tier}`, vEnd.ok && vEnd2.merged.playing === true && vEnd2.merged.key === key && vEnd2.merged.ducked === true && /停止朗读/.test(endDom.btn) && endDom.pressed === "true" && endDom.heading.length > 1, `key=${vEnd2.merged.key}, clip=${clips[key]?.durationMs}ms, heading="${endDom.heading}", btn="${endDom.btn}", ducked=${vEnd2.merged.ducked}`);
    c.check(`voice.ending.${char}.${tier}.stop`, stopEnd.ok && vEnd3.merged.playing !== true && vEnd3.merged.ducked === false && /朗读/.test(endBtn2.btn) && !/停止/.test(endBtn2.btn), `playing=${vEnd3.merged.playing}, ducked=${vEnd3.merged.ducked}, btn="${endBtn2.btn}"`);
    c.check(`voice.ending.${char}.${tier}.footer`, replay.ok && stopFooter.ok && vAfter.merged.playing !== true && vAfter.merged.ducked === false, `replay=${replay.ok}, stopped=${stopFooter.ok}, playing=${vAfter.merged.playing}, ducked=${vAfter.merged.ducked}`);
  }

  // --- voice off: no auto-read / disabled buttons / no fetch ---
  {
    await qa.waitTitle(page, 12000).catch(() => {});
    await sleep(500);
    const vt0 = await page.evaluate(() => { const el = document.querySelector('[data-testid="title-voice-toggle"]'); return { pressed: el?.getAttribute("aria-pressed"), text: (el?.innerText || "").trim() }; });
    if (vt0.pressed !== "false") {
      await b.click('[data-testid="title-voice-toggle"]');
      await sleep(500);
    }
    const metaOff = await metaOf();
    const aOff = await voice();
    c.check("voiceOff.titleOff", metaOff?.settings?.voiceEnabled === false && aOff.merged.enabled === false, `meta=${metaOff?.settings?.voiceEnabled}, enabled=${aOff.merged.enabled}`);
    // prologue/card silent with voice off (real UI start, Sattler so it differs from earlier)
    await b.click('[data-testid="title-start"]');
    await qa.waitSelect(page, 12000);
    await sleep(500);
    await b.click('[data-testid="char-card-malcolm"]');
    await sleep(400);
    await b.click('[data-testid="select-difficulty-survival"]');
    await sleep(300);
    await b.click('[data-testid="select-start"]');
    await sleep(900);
    if (await qa.isVisible(page, '[data-testid="select-confirm"]')) { await b.click('[data-testid="select-confirm-ok"]'); await sleep(700); }
    await qa.waitVisible(page, '[data-testid="prologue-screen"]', 15000);
    await sleep(1500);
    const vOffPro = await voice();
    const proInd = await page.evaluate(() => (document.querySelector('[data-testid="prologue-screen"]')?.innerText || "").includes("配音已关闭"));
    evidence.voiceOffPrologue = { playing: vOffPro.merged.playing, key: vOffPro.merged.key, indicator: proInd };
    c.check("voiceOff.prologueSilent", vOffPro.merged.playing !== true && proInd === true, `playing=${vOffPro.merged.playing}, key=${vOffPro.merged.key}, indicator=${proInd}`);
    await b.click('[data-testid="prologue-continue"]');
    await qa.waitVisible(page, '[data-testid="chapter-screen"]', 12000);
    await sleep(1300);
    const vOffCh = await voice();
    c.check("voiceOff.chapterSilent", vOffCh.merged.playing !== true, `playing=${vOffCh.merged.playing}, key=${vOffCh.merged.key}`);
    await b.click('[data-testid="chapter-continue"]');
    await qa.waitGame(page, { timeout: 30000 });
    await sleep(1600);
    const vOffGame = await voice();
    c.check("voiceOff.gameSilent", vOffGame.merged.playing !== true, `playing=${vOffGame.merged.playing}, key=${vOffGame.merged.key}`);
    // archive button disabled & hint
    await b.approachInteract("archive:ch1-1", { done: (_b, a) => (a.archives || []).includes("ch1-1"), timeout: 9000 });
    await qa.waitVisible(page, '[data-testid="archive-screen"]', 7000).catch(() => {});
    await sleep(700);
    const archOff = await page.evaluate(() => { const el = document.querySelector('[data-testid="archive-voice"]'); return el ? { disabled: el.disabled, text: (el.innerText || "").trim(), note: (document.querySelector('[data-testid="archive-voice-note"]')?.innerText || "").trim(), pressed: el.getAttribute("aria-pressed") } : null; });
    evidence.archiveOff = archOff;
    c.check("voiceOff.archiveDisabled", archOff && archOff.disabled === true && /配音已关闭/.test(archOff.text) && /配音已关闭/.test(archOff.note), JSON.stringify(archOff));
    await shot("voice-off-archive.png");
    await b.click('[data-testid="archive-close"]');
    await qa.waitHidden(page, '[data-testid="archive-screen"]', 5000).catch(() => {});
    await sleep(500);
    // ending with voice off
    await qa.debugCall(page, "showEnding", "sattler", "dawn", { nodes: 3 });
    await qa.waitScreen(page, "ending", 15000);
    await qa.waitVisible(page, '[data-testid="ending-screen"]', 8000);
    await sleep(1600);
    const vOffEnd = await voice();
    const endOff = await page.evaluate(() => { const el = document.querySelector('[data-testid="ending-voice"]'); return el ? { disabled: el.disabled, text: (el.innerText || "").trim(), note: (document.querySelector('[data-testid="ending-voice-note"]')?.innerText || "").trim() } : null; });
    evidence.endingOff = endOff;
    log("voiceOff.ending", { playing: vOffEnd.merged.playing, interval: endOff });
    c.check("voiceOff.endingSilent", vOffEnd.merged.playing !== true, `playing=${vOffEnd.merged.playing}, key=${vOffEnd.merged.key}`);
    c.check("voiceOff.endingDisabled", endOff && endOff.disabled === true && /配音已关闭/.test(endOff.text) && /配音已关闭/.test(endOff.note), JSON.stringify(endOff));
    await shot("voice-off-ending.png");
    // re-enable via title toggle (real click)
    await b.click('[data-testid="ending-title"]');
    await qa.waitTitle(page, 12000);
    await sleep(700);
    await b.click('[data-testid="title-voice-toggle"]');
    await sleep(600);
    const metaOn = await metaOf();
    const aOn = await voice();
    const vtOn = await page.evaluate(() => { const el = document.querySelector('[data-testid="title-voice-toggle"]'); return { pressed: el?.getAttribute("aria-pressed"), text: (el?.innerText || "").trim() }; });
    c.check("voiceOff.reEnable", vtOn.pressed === "true" && metaOn?.settings?.voiceEnabled === true && aOn.merged.enabled === true, `toggle=${vtOn.pressed}, meta=${metaOn?.settings?.voiceEnabled}, enabled=${aOn.merged.enabled}`);
  }

  /* ============================================================ 事件/网络/duck 汇总 */
  const drained = await qa.drainEvents(page);
  const analysis = qa.analyzeEvents(drained);
  const vReq = drained.requests.filter((r) => /\/voice-v2\//.test(r.url));
  const vRes = drained.responses.filter((r) => /\/voice-v2\//.test(r.url));
  const badV = vRes.filter((r) => r.status !== 200);
  const aFinal = await voice();
  evidence.finalAudio = aFinal.merged;
  evidence.events = { requests: drained.requests.length, voiceRequests: vReq.length, voiceResponses: vRes.length, voiceBad: badV.map((x) => `${x.status} ${x.url}`), voiceSample: [...new Set(vReq.map((r) => r.url.split("/voice-v2/")[1] || r.url))].slice(0, 16), external: analysis.external, errors: analysis.errors, badStatus: analysis.badStatus.map((x) => `${x.status} ${x.url}`), failed: analysis.failed };
  log("voice.events", { req: drained.requests.length, voiceReq: vReq.length, voiceRes: vRes.length, bad: badV.length, external: analysis.external.length, errors: analysis.errors.length, audio: { loaded: aFinal.merged.loaded, failed: aFinal.merged.failed, manifest: aFinal.merged.manifest, ducked: aFinal.merged.ducked } });
  c.check("voice.assetsAll200", vRes.length >= 25 && badV.length === 0, `voice responses=${vRes.length}, bad=${JSON.stringify(badV.map((x) => `${x.status} ${x.url}`))}`);
  c.check("voice.audioDebugHealthy", (aFinal.merged.failed ?? 0) === 0 && (aFinal.merged.loaded ?? 0) > 0 && aFinal.merged.manifest === 252, `loaded=${aFinal.merged.loaded}, failed=${aFinal.merged.failed}, manifest=${aFinal.merged.manifest}, lastError=${aFinal.merged.lastError}`);
  c.check("voice.finalDuckRestored", aFinal.merged.playing !== true && aFinal.merged.ducked !== true, `playing=${aFinal.merged.playing}, ducked=${aFinal.merged.ducked}`);
  c.check("voice.noExternal", analysis.external.length === 0, JSON.stringify(analysis.external));
  c.check("voice.noConsoleErrors", analysis.errors.length === 0, JSON.stringify(analysis.errors).slice(0, 500));
  c.check("voice.noBadStatus", analysis.badStatus.length === 0, JSON.stringify(analysis.badStatus.map((x) => `${x.status} ${x.url}`)).slice(0, 300));
} catch (e) {
  fatal = e;
  c.fail("voice.fatal", `${e.message}`);
  evidence.fatal = String(e?.stack || e);
  try {
    await shot("voice-fatal.png");
    evidence.fatalState = qa.pickState(await st());
    const ev = qa.analyzeEvents(await qa.drainEvents(page));
    evidence.fatalEvents = { errors: ev.errors.slice(0, 6), badStatus: ev.badStatus.map((x) => `${x.status} ${x.url}`), external: ev.external };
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
