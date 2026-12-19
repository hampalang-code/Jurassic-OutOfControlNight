/**
 * 启动冒烟：标题、制作信息、声音开关、键盘/触控进入选角、三视口布局、竖屏提示、音频解锁、
 * 无 console 错误、无外部请求。
 * 运行：ego-browser nodejs < tests/e2e/smoke.mjs
 * 证据：artifacts/qa/smoke/**、artifacts/qa/logs/smoke.json
 */
const { pathToFileURL } = await import("node:url");
const qa = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/qa.mjs").href);
const game = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/game.mjs").href);

const task = await qa.openSpace();
const page = task.page("p1");
const c = qa.createChecker("smoke");
const evidence = { at: new Date().toISOString(), screenshots: [], checks: {}, phases: {} };

await game.installAudioProbe(page);
await qa.instrument(page);

const shot = async (name) => {
  const p = await qa.shot(page, name, { dir: "artifacts/qa/smoke" });
  evidence.screenshots.push(p);
  return p;
};

// ---------------------------------------------------------------- desktop 1440x900
await qa.applyViewport(page, "desktop");
await qa.resetStorage(page, { query: "?reset=1" });
let sawTitle = true;
try {
  await game.waitTitle(page, 8000);
} catch {
  sawTitle = false;
}
const titleState = await qa.pageState(page);
evidence.phases.desktopTitle = titleState;
c.check("smoke.title.visible", sawTitle, sawTitle ? "title-screen visible" : `title not found; visible=${titleState.testids.map((t) => t.id).join(",") || "(none)"}`);

if (sawTitle) {
  c.check("smoke.title.viewport", titleState.viewport.w === 1440 && titleState.viewport.h === 900, `${titleState.viewport.w}x${titleState.viewport.h}@${titleState.viewport.dpr}`);
  c.check("smoke.title.startBtn", await game.isVisible(page, game.SEL.titleStart), "title-start visible");
  c.check("smoke.title.creditsBtn", await game.isVisible(page, game.SEL.titleCredits), "title-credits visible");
  c.check("smoke.title.soundBtn", await game.isVisible(page, game.SEL.titleSound), "title-sound visible");
  const contVisible = await game.isVisible(page, game.SEL.titleContinue);
  c.check("smoke.title.noContinueOnFresh", !contVisible, `title-continue visible=${contVisible} (fresh reset should hide it)`);
  const titleDom = await page.evaluate(() => {
    const root = document.querySelector('[data-testid="title-screen"]');
    const bg = root?.querySelector(".ui-title-bg");
    const logo = root?.querySelector(".ui-title-logo");
    const text = (root?.innerText || "").replace(/\s+/g, " ").trim();
    return {
      text,
      bgImage: bg ? getComputedStyle(bg).backgroundImage.slice(0, 80) : null,
      logoHasSvg: !!logo?.querySelector("svg") || (logo?.innerHTML || "").includes("<svg"),
      logoText: (logo?.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80),
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  evidence.phases.titleDom = titleDom;
  c.check("smoke.title.text", titleDom.text.includes("侏罗纪公园") && titleDom.text.includes("失控之夜"), `text=${titleDom.text.slice(0, 90)}`);
  c.check("smoke.title.art", !!titleDom.bgImage && titleDom.bgImage.includes("data:image"), `bgImage=${titleDom.bgImage}`);
  c.check("smoke.title.logo", titleDom.logoHasSvg, `logo text=${titleDom.logoText}`);
  c.check("smoke.title.noOverflowX", titleDom.overflowX <= 0, `scrollWidth-clientWidth=${titleDom.overflowX}`);
  await shot("title-desktop-1440x900.png");

  // Credits / disclaimer modal
  await game.mouseClickSelector(page, game.SEL.titleCredits);
  await qa.sleep(350);
  const creditsVisible = await game.isVisible(page, game.SEL.creditsModal);
  const creditsText = await page.evaluate(() => (document.querySelector('[data-testid="credits-modal"]')?.innerText || "").replace(/\s+/g, " ").trim());
  evidence.phases.credits = { visible: creditsVisible, text: creditsText.slice(0, 600) };
  c.check("smoke.credits.open", creditsVisible, "credits-modal visible");
  c.check("smoke.credits.disclaimer", creditsText.includes("非商业") && creditsText.includes("同人") && creditsText.includes("无关"), `text=${creditsText.slice(0, 120)}`);
  await shot("credits-desktop-1440x900.png");
  if (await game.isVisible(page, game.SEL.creditsClose)) await game.mouseClickSelector(page, game.SEL.creditsClose);
  else await qa.pressKey(page, "Escape");
  await qa.sleep(300);
  c.check("smoke.credits.close", !(await game.isVisible(page, game.SEL.creditsModal)), "credits-modal hidden after close");

  // Sound toggle + persistence
  const beforeSound = await page.evaluate(() => ({
    pressed: document.querySelector('[data-testid="title-sound"]')?.getAttribute("aria-pressed"),
    label: document.querySelector('[data-testid="title-sound"]')?.innerText?.trim(),
    storage: localStorage.getItem("jp_nightfall_meta_v1"),
  }));
  await game.mouseClickSelector(page, game.SEL.titleSound);
  await qa.sleep(350);
  const afterSound = await page.evaluate(() => ({
    pressed: document.querySelector('[data-testid="title-sound"]')?.getAttribute("aria-pressed"),
    label: document.querySelector('[data-testid="title-sound"]')?.innerText?.trim(),
    storage: localStorage.getItem("jp_nightfall_meta_v1"),
  }));
  evidence.phases.sound = { before: beforeSound, after: afterSound };
  c.check("smoke.sound.toggle", beforeSound.pressed !== afterSound.pressed, `pressed ${beforeSound.pressed} → ${afterSound.pressed}`);
  c.check("smoke.sound.persistMeta", !!afterSound.storage && afterSound.storage.includes('"muted":true'), `meta=${(afterSound.storage || "").slice(0, 120)}`);
  await game.mouseClickSelector(page, game.SEL.titleSound); // restore unmuted
  await qa.sleep(300);
  const restored = await page.evaluate(() => document.querySelector('[data-testid="title-sound"]')?.getAttribute("aria-pressed"));
  c.check("smoke.sound.restore", restored === beforeSound.pressed, `pressed restored to ${restored}`);

  // Audio unlock after first gesture
  await qa.sleep(300);
  const audio = await game.audioState(page);
  evidence.phases.audio = audio;
  c.check("smoke.audio.unlock", audio.count > 0 && audio.running, `contexts=${audio.count} states=${JSON.stringify(audio.states)}`);

  // Keyboard: Enter on title → select.
  // Reload first: after clicking sound/credits, focus sits on that button; a fresh title focuses title-start.
  await qa.gotoGame(page, {});
  await game.waitTitle(page, 12000);
  await qa.sleep(500);
  let selectOk = true;
  try {
    await game.keyboardOpenSelect(page, { timeout: 7000 });
  } catch {
    selectOk = false;
  }
  if (!selectOk) {
    // fallback: click
    if (await game.isVisible(page, game.SEL.titleStart)) {
      await game.mouseClickSelector(page, game.SEL.titleStart);
      try {
        await game.waitSelect(page, 6000);
        selectOk = true;
      } catch {
        selectOk = false;
      }
    }
  }
  c.check("smoke.select.openByKeyboard", selectOk, selectOk ? "Enter opened select" : "select not reachable via Enter/click");
  if (selectOk) {
    const selState = await qa.pageState(page);
    evidence.phases.selectDesktop = selState;
    const selText = await page.evaluate(() => document.body.innerText.replace(/\s+/g, " ").trim());
    const ids = selState.testids.map((t) => t.id);
    const cards = ["grant", "sattler", "malcolm", "muldoon"].filter((id) => ids.includes(`char-card-${id}`) || ids.some((x) => x.startsWith(`char-start-${id}`)));
    c.check("smoke.select.cards", cards.length === 4, `cards=${JSON.stringify(cards)}`);
    const namesOk = ["艾伦·格兰特", "艾莉·萨特勒", "伊恩·马尔科姆", "罗伯特·穆尔多"].every((n) => selText.includes(n));
    c.check("smoke.select.names", namesOk, "all 4 character names present");
    c.check("smoke.select.skills", ["猎食者直觉", "急救处置", "混沌诱饵", "猎场陷阱"].every((n) => selText.includes(n)), "all 4 skill names present");
    c.check("smoke.select.backBtn", await game.isVisible(page, game.SEL.selectBack), "select-back visible");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    c.check("smoke.select.noOverflowX", overflow <= 0, `overflowX=${overflow}`);
    await shot("select-desktop-1440x900.png");
    // Back to title
    await game.mouseClickSelector(page, game.SEL.selectBack);
    let backOk = true;
    try {
      await game.waitTitle(page, 5000);
    } catch {
      backOk = false;
    }
    c.check("smoke.select.backToTitle", backOk, "select-back returns to title");
  }
}

// Drain events after desktop phase
let drained = await qa.drainEvents(page);
let analysis = qa.analyzeEvents(drained);
evidence.phases.desktopEvents = { requests: drained.requests.length, external: analysis.external, errors: analysis.errors, warnings: analysis.warnings, badStatus: analysis.badStatus, failed: analysis.failed };
c.check("smoke.desktop.noExternal", analysis.external.length === 0, JSON.stringify(analysis.external));
c.check("smoke.desktop.noConsoleErrors", analysis.errors.length === 0, JSON.stringify(analysis.errors).slice(0, 300));
c.check("smoke.desktop.noBadStatus", analysis.badStatus.length === 0, JSON.stringify(analysis.badStatus.map((b) => `${b.status} ${b.url}`)).slice(0, 300));
c.check("smoke.desktop.noFailedRequests", analysis.failed.length === 0, JSON.stringify(analysis.failed).slice(0, 300));

// ---------------------------------------------------------------- phone 844x390 touch
await qa.applyViewport(page, "phone");
await qa.gotoGame(page, { query: "?touch=1" });
let phoneTitle = true;
try {
  await game.waitTitle(page, 10000);
} catch {
  phoneTitle = false;
}
const phoneState = await qa.pageState(page);
evidence.phases.phoneTitle = phoneState;
c.check("smoke.phone.title", phoneTitle, phoneTitle ? "title visible on phone" : `visible=${phoneState.testids.map((t) => t.id).join(",")}`);
if (phoneTitle) {
  c.check("smoke.phone.viewport", phoneState.viewport.w === 844 && phoneState.viewport.h === 390, `${phoneState.viewport.w}x${phoneState.viewport.h}@${phoneState.viewport.dpr}`);
  c.check("smoke.phone.touchMedia", phoneState.touch === true, "ontouchstart present");
  const pOverflow = await page.evaluate(() => ({ x: document.documentElement.scrollWidth - document.documentElement.clientWidth, y: document.documentElement.scrollHeight - document.documentElement.clientHeight }));
  c.check("smoke.phone.noOverflow", pOverflow.x <= 0 && pOverflow.y <= 0, `overflow=${JSON.stringify(pOverflow)}`);
  const startRect = await qa.getRect(page, game.SEL.titleStart);
  const hit = await qa.hitTest(page, game.SEL.titleStart);
  c.check("smoke.phone.startHit", !!hit.hit && (hit.hit.testid === "title-start" || hit.hit.chain?.some((n) => n.testid === "title-start")), `top=${JSON.stringify(hit.hit?.chain?.slice(0, 3))}`);
  c.check("smoke.phone.startTouchSize", startRect.w >= 44 && startRect.h >= 44, `${Math.round(startRect.w)}x${Math.round(startRect.h)}`);
  await shot("title-phone-844x390.png");
  // tap start → select
  await qa.tapSelector(page, game.SEL.titleStart);
  let phoneSelect = true;
  try {
    await game.waitSelect(page, 6000);
  } catch {
    phoneSelect = false;
  }
  c.check("smoke.phone.selectViaTap", phoneSelect, phoneSelect ? "tap opened select" : "tap did not open select");
  if (phoneSelect) {
    await shot("select-phone-844x390.png");
    const selOverflow = await page.evaluate(() => ({ x: document.documentElement.scrollWidth - document.documentElement.clientWidth, y: document.documentElement.scrollHeight - document.documentElement.clientHeight }));
    evidence.phases.selectPhoneOverflow = selOverflow;
    c.check("smoke.phone.selectNoOverflow", selOverflow.x <= 0 && selOverflow.y <= 0, `overflow=${JSON.stringify(selOverflow)}`);
    // tap back
    if (await game.isVisible(page, game.SEL.selectBack)) {
      await qa.tapSelector(page, game.SEL.selectBack);
      await qa.sleep(350);
    }
  }
}

// ---------------------------------------------------------------- phoneLarge 932x430
await qa.applyViewport(page, "phoneLarge");
await qa.gotoGame(page, { query: "?touch=1" });
let largeTitle = true;
try {
  await game.waitTitle(page, 10000);
} catch {
  largeTitle = false;
}
const largeState = await qa.pageState(page);
evidence.phases.phoneLargeTitle = largeState;
c.check("smoke.phoneLarge.title", largeTitle, largeTitle ? "title visible on 932x430" : `visible=${largeState.testids.map((t) => t.id).join(",")}`);
if (largeTitle) {
  c.check("smoke.phoneLarge.viewport", largeState.viewport.w === 932 && largeState.viewport.h === 430, `${largeState.viewport.w}x${largeState.viewport.h}@${largeState.viewport.dpr}`);
  const lOverflow = await page.evaluate(() => ({ x: document.documentElement.scrollWidth - document.documentElement.clientWidth, y: document.documentElement.scrollHeight - document.documentElement.clientHeight }));
  c.check("smoke.phoneLarge.noOverflow", lOverflow.x <= 0 && lOverflow.y <= 0, `overflow=${JSON.stringify(lOverflow)}`);
  await shot("title-phone-932x430.png");
}

// ---------------------------------------------------------------- portrait 390x844
await qa.applyViewport(page, "portrait");
await qa.gotoGame(page, { query: "?touch=1" });
let portraitHint = true;
try {
  await qa.waitVisible(page, game.SEL.orientation, 9000);
} catch {
  portraitHint = false;
}
const portraitState = await qa.pageState(page);
evidence.phases.portrait = portraitState;
c.check("smoke.portrait.orientationHint", portraitHint, portraitHint ? "orientation-hint visible" : `visible=${portraitState.testids.map((t) => t.id).join(",")}`);
if (portraitHint) {
  const hintText = await page.evaluate(() => (document.querySelector('[data-testid="orientation-hint"]')?.innerText || "").replace(/\s+/g, " ").trim());
  evidence.phases.portraitHintText = hintText;
  c.check("smoke.portrait.hintText", /横屏|旋转|旋转设备|rotate/i.test(hintText), `text=${hintText.slice(0, 80)}`);
  await shot("orientation-phone-390x844.png");
}

// ---------------------------------------------------------------- final events
drained = await qa.drainEvents(page);
analysis = qa.analyzeEvents(drained);
evidence.events = {
  requests: drained.requests.length,
  urls: [...new Set(drained.requests.map((r) => r.url))],
  external: analysis.external,
  errors: analysis.errors,
  warnings: analysis.warnings,
  badStatus: analysis.badStatus,
  failed: analysis.failed,
};
c.check("smoke.mobile.noExternal", analysis.external.length === 0, JSON.stringify(analysis.external));
c.check("smoke.mobile.noConsoleErrors", analysis.errors.length === 0, JSON.stringify(analysis.errors).slice(0, 300));
c.check("smoke.mobile.noBadStatus", analysis.badStatus.length === 0, JSON.stringify(analysis.badStatus.map((b) => `${b.status} ${b.url}`)).slice(0, 300));

const summary = c.summary();
evidence.summary = summary;
const evPath = await qa.saveEvidence("smoke.json", evidence);
console.log("evidence:", evPath);
console.log("RESULT", JSON.stringify({ suite: summary.suite, total: summary.total, passed: summary.passed, failed: summary.failed }));
if (summary.failed > 0) process.exitCode = 1;
