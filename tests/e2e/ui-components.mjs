/**
 * UI 组件级验收（真实 src/ui + mock hooks，tests/e2e/fixtures/ui-harness.html）：
 * 不依赖引擎即可验证：标题/制作信息/声音开关、键盘与触摸进入选角、4 角色卡、
 * 序章卡/章节卡/对话推进、HUD、暂停（节点/档案/阅读器/操作说明）、结局卡与按钮、
 * 竖屏提示、触控热区与命中、桌面/手机布局。
 * 运行：ego-browser nodejs < tests/e2e/ui-components.mjs
 * 证据：artifacts/qa/ui-components/**、artifacts/qa/logs/ui-components.json
 */
const { pathToFileURL } = await import("node:url");
const qa = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/qa.mjs").href);
const game = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/game.mjs").href);

const HARNESS = "/tests/e2e/fixtures/ui-harness.html";
const task = await qa.openSpace();
const page = task.page("p1");
const c = qa.createChecker("ui-components");
const evidence = { at: new Date().toISOString(), screenshots: [], calls: [] };
const shot = async (name) => {
  const p = await qa.shot(page, name, { dir: "artifacts/qa/ui-components" });
  evidence.screenshots.push(p);
  return p;
};
const calls = async () => page.evaluate(() => window.__HARNESS__?.calls ?? []);
const hstate = async () => page.evaluate(() => window.__HARNESS__?.getState() ?? null);

await qa.instrument(page);
await qa.applyViewport(page, "desktop");
await qa.gotoGame(page, { path: HARNESS });
let ok = true;
try {
  await game.waitTitle(page, 15000);
} catch {
  ok = false;
}
if (!ok) {
  c.fail("ui.boot", `harness title not visible; visible=${(await game.visibleTestIds(page)).join(",")}`);
  const summary = c.summary();
  await qa.saveEvidence("ui-components.json", { ...evidence, summary });
  process.exitCode = 1;
  throw new Error("harness boot failed");
}
c.pass("ui.boot", "UI harness mounted");
await qa.sleep(800);
await shot("title-desktop-1440x900.png");

/* ---------- desktop title ---------- */
c.check("ui.title.start", await game.isVisible(page, game.SEL.titleStart), "title-start visible");
c.check("ui.title.credits", await game.isVisible(page, game.SEL.titleCredits), "title-credits visible");
c.check("ui.title.sound", await game.isVisible(page, game.SEL.titleSound), "title-sound visible");
c.check("ui.title.noContinue", !(await game.isVisible(page, game.SEL.titleContinue)), "title-continue hidden for fresh meta");
const titleText = await page.evaluate(() => (document.querySelector('[data-testid="title-screen"]')?.innerText || "").replace(/\s+/g, " ").trim());
c.check("ui.title.copy", titleText.includes("侏罗纪公园") && titleText.includes("失控之夜"), `text=${titleText.slice(0, 80)}`);
c.check("ui.title.fanKicker", /同人/.test(titleText), "kicker mentions 同人");
// credits
await game.mouseClickSelector(page, game.SEL.titleCredits);
await qa.sleep(500);
c.check("ui.credits.open", await game.isVisible(page, game.SEL.creditsModal), "credits-modal visible");
const creditsText = await page.evaluate(() => (document.querySelector('[data-testid="credits-modal"]')?.innerText || "").replace(/\s+/g, " ").trim());
c.check("ui.credits.disclaimer", creditsText.includes("非商业") && creditsText.includes("无关"), `text=${creditsText.slice(0, 100)}`);
await game.mouseClickSelector(page, game.SEL.creditsClose);
await qa.sleep(450);
// sound toggle
const p0 = await page.evaluate(() => document.querySelector('[data-testid="title-sound"]')?.getAttribute("aria-pressed"));
await game.mouseClickSelector(page, game.SEL.titleSound);
await qa.sleep(300);
const p1 = await page.evaluate(() => document.querySelector('[data-testid="title-sound"]')?.getAttribute("aria-pressed"));
c.check("ui.sound.toggle", p0 !== p1, `${p0} → ${p1}`);
await game.mouseClickSelector(page, game.SEL.titleSound);
await qa.sleep(300);

/* ---------- keyboard: Enter → select → 2 + Enter → sattler ---------- */
// Reload so the title's default focus (title-start) is active — pure-keyboard flow starts from a fresh title.
await qa.gotoGame(page, { path: HARNESS });
let kbOpened = true;
try {
  await game.keyboardOpenSelect(page, { timeout: 8000 });
} catch (e) {
  kbOpened = false;
  evidence.kbError = e.message;
}
await qa.sleep(500);
c.check("ui.kb.enterToSelect", kbOpened, kbOpened ? "Enter opened select" : `failed: ${evidence.kbError}`);
const selText = await page.evaluate(() => document.body.innerText.replace(/\s+/g, " ").trim());
c.check("ui.select.names", ["艾伦·格兰特", "艾莉·萨特勒", "伊恩·马尔科姆", "罗伯特·穆尔多"].every((n) => selText.includes(n)), "4 names present");
c.check("ui.select.skills", ["猎食者直觉", "急救处置", "混沌诱饵", "猎场陷阱"].every((n) => selText.includes(n)), "4 skills present");
c.check("ui.select.back", await game.isVisible(page, game.SEL.selectBack), "select-back visible");
await shot("select-desktop-1440x900.png");
await qa.pressKey(page, "2");
await qa.sleep(350);
const selAfter2 = await page.evaluate(() => {
  const card = document.querySelector('[data-testid="char-card-sattler"]');
  return { selected: card?.classList.contains("is-selected") || card?.getAttribute("aria-selected") || card?.className || "" };
});
c.check("ui.kb.digitSelects", selAfter2.selected === true || /selected|active/i.test(String(selAfter2.selected)), JSON.stringify(selAfter2));
await qa.pressKey(page, "Enter");
await qa.sleep(600);
let cardVisible = await game.waitAny(page, [game.SEL.chapterContinue, game.SEL.dialogueBox], 6000);
c.check("ui.kb.startChapterCard", !!cardVisible, `overlay=${cardVisible}`);
await qa.sleep(500);
await shot("card-prologue-desktop-1440x900.png");
const cardText1 = await page.evaluate(() => (document.querySelector('[data-testid="chapter-screen"]')?.innerText || "").replace(/\s+/g, " ").trim());
evidence.cards = [cardText1.slice(0, 160)];
c.check("ui.card.prologue", cardText1.includes("风暴夜") || cardText1.includes("1993"), `text=${cardText1.slice(0, 80)}`);
// Space through prologue → ch1 card
await qa.pressKey(page, "Space");
await qa.sleep(800);
await qa.pressKey(page, "Space");
await qa.sleep(800);
// now may be ch1 card, then dialogue
let overlay = await game.waitAny(page, [game.SEL.chapterContinue, game.SEL.dialogueBox], 6000);
for (let i = 0; i < 8 && overlay; i += 1) {
  if (overlay === game.SEL.chapterContinue) {
    const t = await page.evaluate(() => (document.querySelector('[data-testid="chapter-screen"]')?.innerText || "").replace(/\s+/g, " ").trim());
    if (!evidence.cards.some((x) => x.slice(0, 20) === t.slice(0, 20))) evidence.cards.push(t.slice(0, 160));
    await qa.pressKey(page, "Space");
  } else {
    const d = await page.evaluate(() => (document.querySelector('[data-testid="dialogue-box"]')?.innerText || "").replace(/\s+/g, " ").trim());
    evidence.dialogues = evidence.dialogues || [];
    if (d && !evidence.dialogues.some((x) => x.slice(0, 20) === d.slice(0, 20))) evidence.dialogues.push(d.slice(0, 160));
    if (await game.isVisible(page, game.SEL.dialogueSkip)) await game.mouseClickSelector(page, game.SEL.dialogueSkip);
    else await qa.pressKey(page, "Space");
  }
  await qa.sleep(650);
  overlay = await game.waitAny(page, [game.SEL.chapterContinue, game.SEL.dialogueBox], 2500);
  if (await game.isVisible(page, game.SEL.hud)) break;
}
let hud = true;
try {
  await game.waitHud(page, 7000);
} catch {
  hud = false;
}
c.check("ui.kb.hudReached", hud, hud ? "Space advanced cards/dialogue to HUD" : `visible=${(await game.visibleTestIds(page)).join(",")}`);
const callsAfterStart = await calls();
evidence.calls = callsAfterStart;
c.check("ui.kb.startedSattler", callsAfterStart.includes("onStartNew:sattler"), `calls=${callsAfterStart.filter((x) => x.startsWith("on")).join(",")}`);
await qa.sleep(800);
await shot("hud-desktop-1440x900.png");
const hudText = await page.evaluate(() => (document.querySelector('[data-testid="hud"]')?.innerText || "").replace(/\s+/g, " ").trim());
evidence.hudText = hudText.slice(0, 300);
c.check("ui.hud.content", hudText.includes("萨特勒") && /围栏|雨林|目标/.test(hudText), `hud=${hudText.slice(0, 100)}`);
c.check("ui.hud.noTouchOnDesktop", !(await game.isVisible(page, game.SEL.touchControls)), "touch-controls hidden on desktop");
c.check("ui.hud.objective", (await page.evaluate(() => (document.querySelector('[data-testid="objective-text"]')?.innerText || "").trim())).length > 0, "objective text non-empty");
c.check("ui.hud.radio", await game.isVisible(page, game.SEL.radioSubtitle), "radio subtitle visible");

/* ---------- pause via Esc + content + reader + help + resume ---------- */
await qa.pressKey(page, "Escape");
let pauseOpen = true;
try {
  await game.waitVisible(page, game.SEL.pauseModal, 5000);
} catch {
  pauseOpen = false;
}
c.check("ui.pause.esc", pauseOpen, pauseOpen ? "Esc opened pause" : `visible=${(await game.visibleTestIds(page)).join(",")}`);
if (pauseOpen) {
  await qa.sleep(650);
  await shot("pause-desktop-1440x900.png");
  const snap = await game.pauseSnapshot(page);
  evidence.pause = { testids: snap?.testids, archiveItems: snap?.archiveItems, nodeItems: snap?.nodeItems };
  c.check("ui.pause.buttons", ["pause-resume", "pause-restart", "pause-quit", "pause-archives", "pause-volume", "pause-mute", "pause-help"].every((id) => snap?.testids?.includes(id)), `testids=${(snap?.testids || []).join(",")}`);
  c.check("ui.pause.nodes", (snap?.nodeItems || []).length === 3, `nodes=${(snap?.nodeItems || []).length}`);
  c.check("ui.pause.archives9", (snap?.archiveItems || []).length === 9, `archive items=${(snap?.archiveItems || []).length}`);
  c.check("ui.pause.nodeStates", snap?.nodeItems?.every((n) => /未完成|已完成/.test(n.text)), `nodes=${JSON.stringify(snap?.nodeItems?.map((n) => n.text.slice(0, 24)))}`);
  // help modal
  if (await game.isVisible(page, '[data-testid="pause-help"]')) {
    await game.mouseClickSelector(page, '[data-testid="pause-help"]');
    await qa.sleep(600);
    const helpText = await page.evaluate(() => (document.querySelector('[data-testid="help-modal"]')?.innerText || "").replace(/\s+/g, " ").trim());
    c.check("ui.help.open", await game.isVisible(page, game.SEL.helpModal), "help modal opened");
    c.check("ui.help.keys", /WASD|移动/.test(helpText) && /J|攻击/.test(helpText) && /Space|闪避/.test(helpText) && /K|技能/.test(helpText) && /E|交互/.test(helpText), `text=${helpText.slice(0, 110)}`);
    await shot("help-desktop-1440x900.png");
    await game.mouseClickSelector(page, game.SEL.helpClose);
    await qa.sleep(500);
    c.check("ui.help.close", !(await game.isVisible(page, game.SEL.helpModal)), "help modal closed");
  }
  // archive reader: locked item should not open; harness has 0 collected archives initially
  const lockedClickable = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="archive-item-ch1-1"]');
    return el ? { disabled: el.disabled, tag: el.tagName } : null;
  });
  c.check("ui.pause.lockedArchiveDisabled", !!lockedClickable && lockedClickable.disabled === true, JSON.stringify(lockedClickable));
  // resume button
  await game.mouseClickSelector(page, game.SEL.pauseResume);
  await qa.sleep(550);
  c.check("ui.pause.resumeBtn", !(await game.isVisible(page, game.SEL.pauseModal)), "pause-resume closed modal");
  const calls1 = await calls();
  c.check("ui.pause.hooks", calls1.includes("onPause") && calls1.includes("onResume"), `calls=${calls1.filter((x) => /on(Pause|Resume)/.test(x)).join(",")}`);

  // seed archives/nodes, pause again → enabled archive item → reader
  await page.evaluate(() => {
    window.__HARNESS__.setArchives(["ch1-1", "ch1-2", "ch2-2"]);
    window.__HARNESS__.setNodes([true, false, true]);
  });
  await qa.sleep(500);
  await qa.pressKey(page, "Escape");
  await game.waitVisible(page, game.SEL.pauseModal, 5000);
  await qa.sleep(650);
  const snap2 = await game.pauseSnapshot(page);
  c.check("ui.pause.nodeDoneState", /已完成/.test(snap2?.nodeItems?.[0]?.text || "") && /未完成/.test(snap2?.nodeItems?.[1]?.text || ""), `nodes=${JSON.stringify(snap2?.nodeItems?.map((n) => n.text.slice(0, 20)))}`);
  if (await game.isVisible(page, '[data-testid="archive-item-ch2-2"]')) {
    const enabled = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="archive-item-ch2-2"]');
      return !!el && !el.disabled;
    });
    c.check("ui.pause.collectedArchiveEnabled", enabled, `enabled=${enabled}`);
    await game.mouseClickSelector(page, '[data-testid="archive-item-ch2-2"]');
    await qa.sleep(650);
    const readerText = await page.evaluate(() => (document.querySelector('[data-testid="pause-archive-reader"]')?.innerText || "").replace(/\s+/g, " ").trim());
    evidence.archiveReader = readerText.slice(0, 300);
    c.check("ui.archiveReader.open", await game.isVisible(page, '[data-testid="pause-archive-reader"]'), "archive reader opened");
    c.check("ui.archiveReader.title", readerText.includes("厨房值班表"), `text=${readerText.slice(0, 80)}`);
    c.check("ui.archiveReader.body", readerText.includes("冷库门锁坏了") || readerText.includes("别把它们关在厨房里"), "archive body text present");
    await shot("archive-reader-desktop-1440x900.png");
    await game.mouseClickSelector(page, '[data-testid="pause-archive-close"]');
    await qa.sleep(500);
    c.check("ui.archiveReader.close", !(await game.isVisible(page, '[data-testid="pause-archive-reader"]')), "archive reader closed");
  } else {
    c.fail("ui.archiveReader.item", "archive-item-ch2-2 not visible");
  }
  // Esc resumes
  await qa.pressKey(page, "Escape");
  await qa.sleep(600);
  c.check("ui.pause.escResume", !(await game.isVisible(page, game.SEL.pauseModal)), "Esc closed pause");
}

/* ---------- ending (dawn, new unlock) ---------- */
await page.evaluate(() => window.__HARNESS__.showEnding("grant", "dawn"));
try {
  await game.waitEnding(page, 8000);
} catch {
  c.fail("ui.ending.open", "ending screen not shown");
}
if (await game.isVisible(page, game.SEL.ending)) {
  await qa.sleep(900);
  const snap = await game.endingSnapshot(page);
  evidence.ending = { heading: snap?.heading, text: snap?.text?.slice(0, 600), testids: snap?.testids };
  c.check("ui.ending.heading", snap?.heading === "黎明之后", `heading="${snap?.heading}"`);
  c.check("ui.ending.copy", (snap?.text || "").includes("你带走了脚印") && (snap?.text || "").includes("蒂姆"), "ending subtitle/body present");
  c.check("ui.ending.stats", (snap?.text || "").includes("9 / 9") && (snap?.text || "").includes("3 / 3"), `stats 9/9 & 3/3 present`);
  c.check("ui.ending.buttons", ["ending-replay", "ending-select", "ending-title"].every((id) => snap?.testids?.includes(id)), `buttons=${(snap?.testids || []).filter((t) => t.startsWith("ending-")).join(",")}`);
  await shot("ending-grant-dawn-desktop-1440x900.png");
  // ending-select → select
  await game.mouseClickSelector(page, game.SEL.endingSelect);
  await game.waitSelect(page, 8000);
  await qa.sleep(600);
  c.check("ui.ending.selectOpens", true, "ending-select opened select");
  const selUnlocked = await page.evaluate(() => document.body.innerText.replace(/\s+/g, " ").trim());
  c.check("ui.ending.unlockShownInSelect", selUnlocked.includes("黎明之后") || /已解锁/.test(selUnlocked), `select text has unlock info`);
  await shot("select-after-ending-desktop-1440x900.png");
  await game.mouseClickSelector(page, game.SEL.selectBack);
  await qa.sleep(700);
  c.check("ui.ending.backTitle", await game.isVisible(page, game.SEL.title), "select-back returned to title");
  c.check("ui.ending.titleContinueNow", await game.isVisible(page, game.SEL.titleContinue), "title-continue shown after unlock/save");
  // ending replay from harness: show ending → replay → new run chapter flow
  await page.evaluate(() => window.__HARNESS__.showEnding("muldoon", "survivor"));
  await game.waitEnding(page, 8000);
  await qa.sleep(700);
  const snapSurv = await game.endingSnapshot(page);
  c.check("ui.ending.survivorHeading", snapSurv?.heading === "未合拢的陷阱", `heading="${snapSurv?.heading}"`);
  await shot("ending-muldoon-survivor-desktop-1440x900.png");
  await game.mouseClickSelector(page, game.SEL.endingReplay);
  await qa.sleep(600);
  let replayCard = await game.waitAny(page, [game.SEL.chapterContinue, game.SEL.dialogueBox], 6000);
  c.check("ui.ending.replay", !!replayCard, `replay overlay=${replayCard}`);
}

/* ---------- portrait orientation hint (desktop narrow) ---------- */
await qa.applyViewport(page, "portrait");
await page.evaluate(() => window.__HARNESS__.showTitle());
await qa.sleep(900);
let hint = true;
try {
  await game.waitVisible(page, game.SEL.orientation, 5000);
} catch {
  hint = false;
}
c.check("ui.orientation.portrait", hint, hint ? "orientation-hint shown in portrait" : `visible=${(await game.visibleTestIds(page)).join(",")}`);
if (hint) {
  await shot("orientation-title-390x844.png");
  const hintText = await page.evaluate(() => (document.querySelector('[data-testid="orientation-hint"]')?.innerText || "").replace(/\s+/g, " ").trim());
  c.check("ui.orientation.copy", /横屏/.test(hintText), `text=${hintText.slice(0, 60)}`);
}
await qa.applyViewport(page, "phoneLarge");
await qa.sleep(700);

/* ---------- phone 844×390 touch ---------- */
await qa.applyViewport(page, "phone");
await qa.gotoGame(page, { path: HARNESS, query: "?touch=1" });
try {
  await game.waitTitle(page, 10000);
} catch {
  c.fail("ui.phone.title", "title not visible on phone");
}
await qa.sleep(800);
c.check("ui.phone.title", await game.isVisible(page, game.SEL.title), "title on phone");
await shot("title-phone-844x390.png");
const hitStart = await qa.hitTest(page, game.SEL.titleStart);
c.check("ui.phone.startHit", !!hitStart.hit && (hitStart.hit.testid === "title-start" || hitStart.hit.chain?.some((n) => n.testid === "title-start")), `top=${JSON.stringify(hitStart.hit?.chain?.slice(0, 2))}`);
await qa.tapSelector(page, game.SEL.titleStart);
await game.waitSelect(page, 8000);
await qa.sleep(700);
await shot("select-phone-844x390.png");
const cardHit = await qa.hitTest(page, '[data-testid="char-card-sattler"]');
c.check("ui.phone.cardHit", !!cardHit.hit && cardHit.hit.chain?.some((n) => (n.testid || "").includes("sattler") || (n.cls || "").includes("card")), `top=${JSON.stringify(cardHit.hit?.chain?.[0])}`);
await qa.tapSelector(page, '[data-testid="char-card-sattler"]');
await qa.sleep(700);
await shot("select-sattler-phone-844x390.png");
const startSattlerVisible = await game.isVisible(page, '[data-testid="char-start-sattler"]');
c.check("ui.phone.startVisibleAfterCard", startSattlerVisible, `char-start-sattler visible=${startSattlerVisible}`);
if (startSattlerVisible) await qa.tapSelector(page, '[data-testid="char-start-sattler"]');
else await game.pickCharacter(page, "sattler", { mode: "touch", dest: "new" });
await qa.sleep(700);
let overlay2 = await game.waitAny(page, [game.SEL.chapterContinue, game.SEL.dialogueBox], 7000);
c.check("ui.phone.cardOpened", !!overlay2, `overlay=${overlay2}`);
if (overlay2) {
  await qa.sleep(500);
  await shot("card-prologue-phone-844x390.png");
  // tap through cards & dialogue
  for (let i = 0; i < 10; i += 1) {
    if (await game.isVisible(page, game.SEL.hud)) break;
    if (await game.isVisible(page, game.SEL.chapterContinue)) await qa.tapSelector(page, game.SEL.chapterContinue);
    else if (await game.isVisible(page, game.SEL.dialogueSkip)) await qa.tapSelector(page, game.SEL.dialogueSkip);
    else if (await game.isVisible(page, game.SEL.dialogueBox)) await qa.tapSelector(page, game.SEL.dialogueBox);
    await qa.sleep(600);
  }
}
let hudPhone = true;
try {
  await game.waitHud(page, 7000);
} catch {
  hudPhone = false;
}
c.check("ui.phone.hud", hudPhone, hudPhone ? "touch reached HUD" : `visible=${(await game.visibleTestIds(page)).join(",")}`);
if (hudPhone) {
  await qa.sleep(900);
  await shot("hud-touch-phone-844x390.png");
  c.check("ui.phone.touchControls", await game.isVisible(page, game.SEL.touchControls), "touch-controls visible");
  for (const [name, sel] of Object.entries({ attack: game.SEL.btnAttack, dodge: game.SEL.btnDodge, skill: game.SEL.btnSkill, pause: game.SEL.pauseButton, joystick: game.SEL.joystick })) {
    const r = await qa.getRect(page, sel);
    const hit = await qa.hitTest(page, sel);
    c.check(`ui.phone.target.${name}`, r.w >= 44 && r.h >= 44 && !!hit.hit, `${Math.round(r.w)}x${Math.round(r.h)} top=${JSON.stringify(hit.hit?.chain?.[0]?.testid || hit.hit?.chain?.[0]?.tag)}`);
  }
  // pause button tap
  await qa.tapSelector(page, game.SEL.pauseButton);
  await qa.sleep(650);
  c.check("ui.phone.pauseTap", await game.isVisible(page, game.SEL.pauseModal), "tap pause-button opened pause");
  if (await game.isVisible(page, game.SEL.pauseModal)) {
    await shot("pause-touch-phone-844x390.png");
    const slide = await qa.getRect(page, game.SEL.pauseVolume);
    c.check("ui.phone.volumeInViewport", slide.x >= 0 && slide.x + slide.w <= 846, `volume rect=${Math.round(slide.x)},${Math.round(slide.w)}`);
    await qa.tapSelector(page, game.SEL.pauseResume);
    await qa.sleep(650);
    c.check("ui.phone.resumeTap", !(await game.isVisible(page, game.SEL.pauseModal)), "tap resume closed pause");
  }
  // orientation during game
  await qa.applyViewport(page, "portrait");
  await qa.sleep(900);
  let orient = true;
  try {
    await game.waitVisible(page, game.SEL.orientation, 5000);
  } catch {
    orient = false;
  }
  c.check("ui.phone.orientation", orient, orient ? "orientation hint shown" : "orientation hint missing");
  if (orient) await shot("orientation-game-390x844.png");
  await qa.applyViewport(page, "phone");
  await qa.sleep(800);
  c.check("ui.phone.orientationClears", !(await game.isVisible(page, game.SEL.orientation)), "orientation hint hidden on landscape");
  // ending on phone
  await page.evaluate(() => window.__HARNESS__.showEnding("sattler", "dawn"));
  await game.waitEnding(page, 8000);
  await qa.sleep(900);
  const endSnap = await game.endingSnapshot(page);
  c.check("ui.phone.ending", endSnap?.heading === "一个都不能少", `heading="${endSnap?.heading}"`);
  await shot("ending-sattler-dawn-phone-844x390.png");
  for (const [name, sel] of Object.entries({ replay: game.SEL.endingReplay, select: game.SEL.endingSelect, title: game.SEL.endingTitle })) {
    const r = await qa.getRect(page, sel);
    const hit = await qa.hitTest(page, sel);
    c.check(`ui.phone.endingBtn.${name}`, r.w >= 44 && r.h >= 44 && !!hit.hit, `${Math.round(r.w)}x${Math.round(r.h)} top=${JSON.stringify(hit.hit?.chain?.[0]?.testid || hit.hit?.chain?.[0]?.tag)}`);
  }
  const endOverflow = await page.evaluate(() => ({ x: document.documentElement.scrollWidth - innerWidth, y: document.documentElement.scrollHeight - innerHeight }));
  evidence.phoneEndingOverflow = endOverflow;
  c.check("ui.phone.endingOverflowX", endOverflow.x <= 1, JSON.stringify(endOverflow));
}

/* ---------- events ---------- */
const drained = await qa.drainEvents(page);
const analysis = qa.analyzeEvents(drained);
evidence.events = { external: analysis.external, errors: analysis.errors, warnings: analysis.warnings, badStatus: analysis.badStatus };
c.check("ui.noExternal", analysis.external.length === 0, JSON.stringify(analysis.external));
c.check("ui.noConsoleErrors", analysis.errors.length === 0, JSON.stringify(analysis.errors).slice(0, 500));
c.check("ui.noBadStatus", analysis.badStatus.length === 0, JSON.stringify(analysis.badStatus.map((b) => `${b.status} ${b.url}`)).slice(0, 200));

const summary = c.summary();
evidence.summary = summary;
const evPath = await qa.saveEvidence("ui-components.json", evidence);
console.log("evidence:", evPath);
console.log("RESULT", JSON.stringify({ suite: summary.suite, total: summary.total, passed: summary.passed, failed: summary.failed }));
if (summary.failed > 0) process.exitCode = 1;
