/**
 * 8 张结局卡矩阵：4 角色 × {dawn(3/3), survivor(缺节点)}。
 * 通过 window.__JP_DEBUG__ 的 startRun(chapter:3, personalNodes, archives) → finishChapterNow()
 * 触发真实结局流程（章节 3 完成 → 结局判定 → 结局页 → meta 解锁），验证：
 *  - 判定正确（3/3 → dawn；缺任一 → survivor；survivor 覆盖缺不同节点）
 *  - 结局卡展示：标题/副题/正文/结局卡插画/节点清单/档案统计/操作按钮
 *  - meta 解锁写入、新解锁标记、返回标题后可继续
 *  - 无控制台错误/无外部请求
 * 运行：ego-browser nodejs < tests/e2e/endings.mjs
 */
const { pathToFileURL } = await import("node:url");
const qa = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/qa.mjs").href);
const game = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/game.mjs").href);

const task = await qa.openSpace();
const page = task.page("p1");
const c = qa.createChecker("endings");
const evidence = { at: new Date().toISOString(), cases: [], screenshots: [] };
const content = await game.loadContentExpectations();
console.log(`loaded content: ${content.endings.length} endings, names=${Object.keys(content.names).join(",")}`);
if (content.endings.length !== 8) c.fail("endings.contentParse", `expected 8 endings in content, parsed ${content.endings.length}`);

const ALL_ARCHIVES = ["ch1-1", "ch1-2", "ch1-3", "ch2-1", "ch2-2", "ch2-3", "ch3-1", "ch3-2", "ch3-3"];
const metaOf = async () => {
  const raw = await page.evaluate(() => localStorage.getItem("jp_nightfall_meta_v1"));
  try {
    return JSON.parse(raw || "null");
  } catch {
    return null;
  }
};

// Each survivor case misses a different node so that every "missing node" position is exercised.
const CASES = [
  { character: "grant", tier: "dawn", nodes: [true, true, true], archives: ALL_ARCHIVES },
  { character: "grant", tier: "survivor", nodes: [false, true, true], archives: ["ch1-1", "ch1-2", "ch2-1", "ch2-3"], missing: 0 },
  { character: "sattler", tier: "dawn", nodes: [true, true, true], archives: ALL_ARCHIVES },
  { character: "sattler", tier: "survivor", nodes: [true, false, true], archives: ["ch1-1", "ch2-1", "ch2-2", "ch3-1", "ch3-2", "ch3-3", "ch1-3"], missing: 1 },
  { character: "malcolm", tier: "dawn", nodes: [true, true, true], archives: ["ch1-1", "ch2-1", "ch3-1"] },
  { character: "malcolm", tier: "survivor", nodes: [true, true, false], archives: [], missing: 2 },
  { character: "muldoon", tier: "dawn", nodes: [true, true, true], archives: ALL_ARCHIVES },
  { character: "muldoon", tier: "survivor", nodes: [false, false, true], archives: ["ch2-2", "ch3-2", "ch3-3", "ch1-2", "ch1-1", "ch2-1"], missing: [0, 1] },
];

await qa.applyViewport(page, "desktop");
await qa.instrument(page);
await qa.resetStorage(page, { query: "?reset=1" });
let booted = true;
try {
  await game.waitAppReady(page, 12000);
  await game.waitTitle(page, 10000);
} catch {
  booted = false;
}
const bootState = await qa.pageState(page);
if (!booted) {
  console.error("BOOT FAILED: state=", JSON.stringify({ visible: bootState.testids, debug: bootState.debugKeys, url: bootState.url }));
  c.fail("endings.boot", "app did not reach title/debug hook");
  const summary = c.summary();
  await qa.saveEvidence("endings.json", { ...evidence, summary, bootState });
  process.exitCode = 1;
  throw new Error("app not booted");
}
c.pass("endings.boot", "title screen ready, debug hook present");

for (const [idx, kase] of CASES.entries()) {
  const { character, tier, nodes, archives } = kase;
  const exp = content.endings.find((e) => e.character === character && e.tier === tier);
  const label = `${character}/${tier}`;
  const caseEvidence = { label, character, tier, nodes, archives, expectedTitle: exp?.title, checks: [] };

  // Reset all slots/meta and start directly at chapter 3 with the desired node/archive state.
  // Retry up to 3x: during active development a Vite HMR reload can interrupt a run (state resets to title).
  let started = false;
  const attemptLog = [];
  for (let attempt = 0; attempt < 3 && !started; attempt += 1) {
    try {
      await qa.debugCall(page, "resetAll");
      await qa.sleep(280);
      await qa.debugCall(page, "startRun", character, { chapter: 3, personalNodes: nodes, archives, skipCards: true, skipIntro: true });
      try {
        await page.waitForFunction(
          (ch) => {
            const st = window.__JP_DEBUG__?.getState?.();
            return !!st && !!st.run && st.run.chapter === ch && (st.screen === "game" || st.uiScreen === "ending");
          },
          3,
          { timeout: 8000, polling: 120 },
        );
        await page.waitForFunction(
          () => {
            const s = window.__JP_DEBUG__?.getState?.();
            return !!s && (s.session?.mode === "playing" || s.uiScreen === "ending");
          },
          undefined,
          { timeout: 8000, polling: 100 },
        );
      } catch {
        /* state verified below */
      }
      const probe = await game.getDebugState(page);
      attemptLog.push({ attempt, screen: probe?.screen, chapter: probe?.chapter, run: probe?.run?.character, mode: probe?.mode });
      if (probe?.chapter === 3 && probe?.run?.character === character) {
        started = true;
        break;
      }
      await qa.sleep(700);
    } catch (e) {
      attemptLog.push({ attempt, error: e.message });
      await qa.sleep(800);
    }
  }
  caseEvidence.startAttempts = attemptLog;
  if (!started) {
    c.fail(`endings.${label}.startRun`, `startRun failed after retries: ${JSON.stringify(attemptLog)}`);
    caseEvidence.error = "startRun failed";
    evidence.cases.push(caseEvidence);
    continue;
  }
  const st0 = await game.getDebugState(page);
  caseEvidence.stateAtStart = { chapter: st0?.chapter, hp: st0?.hp, phaseId: st0?.phaseId, runCharacter: st0?.run?.character, runNodes: st0?.run?.personalNodes, runArchives: st0?.run?.archives };
  c.check(`endings.${label}.inChapter3`, st0?.chapter === 3 && st0?.run?.character === character, `chapter=${st0?.chapter}, char=${st0?.run?.character}`);
  c.check(`endings.${label}.nodesApplied`, JSON.stringify(st0?.run?.personalNodes) === JSON.stringify(nodes), `run.personalNodes=${JSON.stringify(st0?.run?.personalNodes)}`);
  c.check(`endings.${label}.archivesApplied`, Array.isArray(st0?.run?.archives) && st0.run.archives.length === archives.length, `run.archives=${JSON.stringify(st0?.run?.archives)}`);

  // Trigger chapter completion → ending flow (fast path: wait for uiScreen === 'ending').
  let reached = false;
  try {
    await qa.debugCall(page, "finishChapterNow", true);
    await page.waitForFunction(() => window.__JP_DEBUG__?.getState?.().uiScreen === "ending", undefined, { timeout: 15000, polling: 100 });
    reached = await game.isVisible(page, game.SEL.ending);
    if (!reached) reached = await game.driveToEnding(page, { mode: "mouse", timeout: 20000 });
  } catch (e) {
    caseEvidence.error = `finish: ${e.message}`;
    try {
      reached = await game.driveToEnding(page, { mode: "mouse", timeout: 20000 });
    } catch {
      /* ignore */
    }
  }
  if (!reached) {
    const st = await game.getDebugState(page);
    const vis = await game.visibleTestIds(page);
    c.fail(`endings.${label}.endingReached`, `ending not reached; state=${JSON.stringify({ screen: st?.screen, uiScreen: st?.uiScreen, chapter: st?.chapter, phaseId: st?.phaseId, paused: st?.paused })} visible=${vis.join(",")}`);
    caseEvidence.failState = { st, vis };
    evidence.cases.push(caseEvidence);
    // try to recover to title for next case
    try {
      await qa.debugCall(page, "returnToTitle");
      await qa.sleep(500);
    } catch {
      /* ignore */
    }
    continue;
  }
  c.pass(`endings.${label}.endingReached`, "ending screen reached via finishChapterNow");
  await qa.sleep(350);

  // Wait for the expected ending copy to be rendered (reveal animations).
  if (exp) {
    try {
      await game.waitEndingText(page, exp.title, 10000);
    } catch {
      /* record below */
    }
  }
  const snap = await game.endingSnapshot(page);
  caseEvidence.snapshot = snap ? { ...snap, text: snap.text.slice(0, 1200) } : null;
  const text = snap?.text || "";
  const heading = snap?.heading || "";

  c.check(`endings.${label}.title`, !!exp && text.includes(exp.title) && (heading.includes(exp.title) || text.includes(`「${exp.title}」`) || text.includes(exp.title)), `expected "${exp?.title}"; heading="${heading.slice(0, 60)}"`);
  if (exp) {
    c.check(`endings.${label}.subtitle`, text.includes(exp.subtitle), `expected subtitle "${exp.subtitle}"`);
    const bodyHit = exp.body.filter((p) => text.includes(p.slice(0, 14)));
    c.check(`endings.${label}.body`, bodyHit.length >= Math.min(2, exp.body.length), `body paragraphs matched ${bodyHit.length}/${exp.body.length}`);
  }
  c.check(`endings.${label}.characterName`, text.includes(content.names[character]?.cn || ""), `name="${content.names[character]?.cn}"`);
  // Personal-node checklist: all 3 titles, correct done count, missed ones marked 未完成.
  const nodeDefs = content.nodes[character] || [];
  const nodeTitlesOk = nodeDefs.length === 3 && nodeDefs.every((n) => n && text.includes(n.title));
  c.check(`endings.${label}.nodeTitles`, nodeTitlesOk, `titles=${JSON.stringify(nodeDefs.map((n) => n?.title))}`);
  const doneCount = nodes.filter(Boolean).length;
  c.check(`endings.${label}.nodeCount`, text.includes(`${doneCount} / 3`), `expected "${doneCount} / 3" in ending text`);
  if (nodes.some((v) => !v)) {
    c.check(`endings.${label}.missedMarked`, text.includes("未完成"), `text should mark missed node as 未完成`);
  }
  // Archives stats (archives do not affect the ending tier, only the collected list/stat)
  c.check(`endings.${label}.archiveStat`, text.includes(`${archives.length} / 9`), `expected "${archives.length} / 9" in ending text`);
  if (archives.length > 0) {
    c.check(`endings.${label}.archiveChips`, text.includes("已收集档案"), `collected archive chips should render`);
  } else {
    c.check(`endings.${label}.archiveEmpty`, text.includes("未收集") || text.includes("不影响结局"), `empty archive hint should render`);
  }
  // New unlock ribbon: fresh resetAll before each case → isNewUnlock should be true
  const newAttr = await page.evaluate(() => document.querySelector('[data-testid="ending-screen"]')?.dataset?.new ?? null);
  c.check(`endings.${label}.newUnlockMarked`, newAttr === "true", `ending-screen[data-new]=${newAttr}`);
  c.check(`endings.${label}.endingCardArt`, snap?.cardCount >= 1 || (await page.evaluate(() => {
    const root = document.querySelector('[data-testid="ending-screen"]');
    return !!root && [...root.querySelectorAll("img, [style*='background-image'], svg")].some((el) => {
      const r = el.getBoundingClientRect();
      if (r.width < 60 || r.height < 60) return false;
      if (el.tagName === "IMG") return (el.getAttribute("src") || "").length > 100;
      if (el.tagName === "SVG") return true;
      const bg = getComputedStyle(el).backgroundImage;
      return bg.includes("data:image") || bg.includes("url(");
    });
  })), `cardCount=${snap?.cardCount}`);
  c.check(`endings.${label}.buttons`, ["ending-replay", "ending-select", "ending-title"].every((id) => snap?.testids?.includes(id)), `buttons=${snap?.testids?.filter((t) => t.startsWith("ending-")).join(",")}`);

  // New unlock + meta persistence
  const metaRaw = await page.evaluate(() => localStorage.getItem("jp_nightfall_meta_v1"));
  let meta = null;
  try {
    meta = JSON.parse(metaRaw || "null");
  } catch {
    /* ignore */
  }
  caseEvidence.meta = meta;
  c.check(`endings.${label}.metaUnlock`, !!meta && meta.endings?.[character]?.[tier] === true, `meta.endings.${character}=${JSON.stringify(meta?.endings?.[character])}`);
  c.check(`endings.${label}.metaLastCharacter`, meta?.lastCharacter === character, `lastCharacter=${meta?.lastCharacter}`);

  const shotPath = await qa.shot(page, `ending-${character}-${tier}-desktop-1440x900.png`, { dir: "artifacts/qa/endings" });
  evidence.screenshots.push(shotPath);
  caseEvidence.shot = shotPath;

  // Return to title (ending-title) — validated once thoroughly, and used to clean up for all cases.
  if (await game.isVisible(page, game.SEL.endingTitle)) {
    await game.mouseClickSelector(page, game.SEL.endingTitle);
  } else {
    await qa.debugCall(page, "returnToTitle");
  }
  let titleBack = true;
  try {
    await game.waitTitle(page, 8000);
  } catch {
    titleBack = false;
  }
  c.check(`endings.${label}.backToTitle`, titleBack, "ending-title returns to title screen");
  if (titleBack) {
    // Completing a run clears its slot (clearSlot: true). This case started from resetAll with no
    // other saves, so there is nothing to continue: title-continue must be hidden, and the unlock
    // must instead be visible on the select screen (verified in the post-matrix block).
    const contVisible = await game.isVisible(page, game.SEL.titleContinue);
    const runKeys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("jp_nightfall_run_v1_")));
    const runInfo = {};
    for (const k of runKeys) {
      try {
        const r = JSON.parse(localStorage.getItem(k) || "null");
        runInfo[k] = r ? `${r.character}/ch${r.chapter}` : null;
      } catch {
        runInfo[k] = "unparsable";
      }
    }
    caseEvidence.runsAtTitle = runInfo;
    c.check(`endings.${label}.titleContinueHiddenAfterClear`, !contVisible, `title-continue visible=${contVisible} (completed run clears slot); runs=${JSON.stringify(runInfo)}`);
    const metaAfter = await metaOf();
    c.check(`endings.${label}.metaPersists`, metaAfter?.endings?.[character]?.[tier] === true, `meta.endings.${character}.${tier}=${metaAfter?.endings?.[character]?.[tier]}`);
  }
  caseEvidence.checks = c.results.filter((r) => r.id.startsWith(`endings.${label}.`));
  evidence.cases.push(caseEvidence);
}

// ---------- after matrix: persistence + select unlock display + continue flow ----------
try {
  await qa.debugCall(page, "resetAll");
  await qa.sleep(200);
  // Unlock two cards deterministically via showEnding for display checks
  await qa.debugCall(page, "showEnding", "grant", "dawn");
  await game.waitEnding(page, 10000);
  await qa.sleep(400);
  const s1 = await game.endingSnapshot(page);
  c.check("endings.unlock.showEndingGrantDawn", !!s1 && s1.text.includes("黎明之后"), `heading=${s1?.heading}`);
  await qa.debugCall(page, "returnToTitle");
  await game.waitTitle(page, 8000);
  await qa.sleep(300);
  // showEnding does not create an unfinished run slot → nothing to continue; unlocks are meta-only.
  const cont = await game.isVisible(page, game.SEL.titleContinue);
  c.check("endings.unlock.titleContinueHiddenWithoutSave", !cont, `title-continue visible=${cont} (no unfinished run)`);
  // Title start → select: the unlocked ending must be displayed for the character.
  if (await game.isVisible(page, game.SEL.titleStart)) {
    await game.mouseClickSelector(page, game.SEL.titleStart);
    await game.waitSelect(page, 8000);
    await qa.sleep(700);
    const selText = await page.evaluate(() => document.body.innerText.replace(/\s+/g, " ").trim());
    evidence.selectAfterUnlock = selText.slice(0, 500);
    c.check("endings.unlock.selectShowsEnding", selText.includes("黎明之后") && /1\s*\/\s*2\s*已解锁/.test(selText), `select text sample=${selText.slice(0, 160)}`);
    const shotSel = await qa.shot(page, "select-unlocked-desktop-1440x900.png", { dir: "artifacts/qa/endings" });
    evidence.screenshots.push(shotSel);
    if (await game.isVisible(page, game.SEL.selectBack)) {
      await game.mouseClickSelector(page, game.SEL.selectBack);
      await game.waitTitle(page, 8000);
      await qa.sleep(300);
    }
  }
} catch (e) {
  c.fail("endings.unlock.flow", `post-matrix flow error: ${e.message}`);
}

// ---------- events ----------
const drained = await qa.drainEvents(page);
const analysis = qa.analyzeEvents(drained);
evidence.events = { requests: drained.requests.length, external: analysis.external, errors: analysis.errors, warnings: analysis.warnings, badStatus: analysis.badStatus, failed: analysis.failed };
c.check("endings.noExternal", analysis.external.length === 0, JSON.stringify(analysis.external));
c.check("endings.noConsoleErrors", analysis.errors.length === 0, JSON.stringify(analysis.errors).slice(0, 500));
c.check("endings.noBadStatus", analysis.badStatus.length === 0, JSON.stringify(analysis.badStatus.map((b) => `${b.status} ${b.url}`)).slice(0, 300));

const summary = c.summary();
evidence.summary = summary;
const evPath = await qa.saveEvidence("endings.json", evidence);
console.log("evidence:", evPath);
console.log("RESULT", JSON.stringify({ suite: summary.suite, total: summary.total, passed: summary.passed, failed: summary.failed }));
if (summary.failed > 0) process.exitCode = 1;
