/**
 * v2.0 smoke E2E（桌面 1440×900，5174 QA 集成服 / 无 HMR）：
 *   加载 → 标题（制作信息/AI 声明/操作说明/配音/声音开关+持久化）→ 选角（4 卡/难度）
 *   → 序章（自动朗读）→ 章节卡（自动朗读）→ 进入游戏 HUD → 暂停（地图/日志/图鉴/背包/设置/帮助）→ 继续
 *   → 无外网 / 无 404 / 无 console error / 无溢出 / 截图。
 * 运行：ego-browser nodejs < tests/v2/smoke.mjs
 */
const { pathToFileURL } = await import("node:url");
const qa = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/v2/lib/qa.mjs").href);

const task = await qa.openSpace();
const page = task.page("p1");
const c = qa.createChecker("v2-smoke");
const sleep = qa.sleep;
const evidence = { at: new Date().toISOString(), screenshots: [], steps: [], base: qa.BASE };
const shot = async (name, dir = "artifacts/qa-v2/shots") => {
  const p = await qa.shot(page, name, { dir });
  evidence.screenshots.push(p);
  return p;
};
const dom = async (sel) =>
  page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return { exists: false, visible: false, text: "", pressed: null, disabled: false, rect: [0, 0, 0, 0] };
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const visible = r.width > 0 && r.height > 0 && cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.02;
    return {
      exists: true,
      visible,
      text: ((el.innerText || el.getAttribute("aria-label") || "") + "").replace(/\s+/g, " ").trim(),
      pressed: el.getAttribute("aria-pressed"),
      disabled: !!el.disabled,
      rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
    };
  }, sel);
const note = (label, data) => {
  evidence.steps.push({ label, at: new Date().toISOString(), data });
  console.log(`STEP [${label}] ${JSON.stringify(data)}`);
};

let fatal = null;
try {
  // ---------- servers ----------
  const servers = await qa.probeServers();
  evidence.servers = servers;
  c.check("smoke.server", servers.integration?.ok || servers.dev?.ok, `integration(5174)=${servers.integration?.status}, dev(5175)=${servers.dev?.status}, preview(4174)=${servers.preview?.status}`);
  if (!servers.integration?.ok) qa.setBase(qa.BASES.integration);

  // ---------- boot ----------
  await qa.instrument(page);
  await qa.flushEvents(page); // drop console history replayed from a previous document on Runtime.enable
  await qa.applyViewport(page, "desktop");
  await qa.resetStorage(page, { query: "?reset=1" });
  const t0 = Date.now();
  let booted = true;
  try {
    await qa.waitAppReady(page, { timeout: 75000 });
  } catch (e) {
    booted = false;
    evidence.bootError = e.message;
  }
  evidence.bootMs = Date.now() - t0;
  {
    // Capture boot-window events separately (after flushing stale history), so both boot and gameplay are checked.
    const bootRaw = await qa.drainEvents(page);
    const bootAn = qa.analyzeEvents(bootRaw);
    evidence.bootEvents = {
      requests: bootRaw.requests.length,
      errors: bootAn.errors,
      badStatus: bootAn.badStatus.map((b) => `${b.status} ${b.url}`),
      external: bootAn.external,
      failed: bootAn.failed,
    };
  }
  if (!booted) {
    const ps = await qa.pageState(page);
    const ev = qa.analyzeEvents(await qa.drainEvents(page));
    evidence.bootFailure = { pageState: ps, events: { errors: ev.errors, badStatus: ev.badStatus, external: ev.external, failed: ev.failed } };
    await shot("smoke-boot-failure.png");
    c.fail("smoke.boot", `not ready in 75s (${e2text(evidence.bootError)}); url=${ps.url}; visible=${(ps.testids || []).slice(0, 10).map((t) => t.id).join(",")}; errors=${JSON.stringify(ev.errors.slice(0, 3))}`);
  } else {
    c.check("smoke.boot", true, `ready in ${evidence.bootMs}ms (art bundle + title)`);
  }
  function e2text(x) {
    return typeof x === "string" ? x.slice(0, 160) : JSON.stringify(x)?.slice(0, 160);
  }

  if (booted) {
    await sleep(900);
    /* ================= 标题 ================= */
    const title = await qa.v2State(page);
    note("title", { appScreen: title?.appScreen, modal: title?.modal, version: (await dom('[data-testid="title-about"]'))?.text });
    c.check("title.visible", await qa.isVisible(page, '[data-testid="title-screen"]'), "title-screen visible");
    c.check("title.startBtn", (await dom('[data-testid="title-start"]')).visible, "title-start visible");
    const aiNotice = await dom('[data-testid="title-ai-notice"]');
    const fan = await dom('[data-testid="title-fan-disclaimer"]');
    const warn = await dom('[data-testid="title-warning"]');
    c.check("title.notices", aiNotice.visible && /AI|合成|配音/.test(aiNotice.text) && fan.visible && /同人|非商业/.test(fan.text) && warn.visible && /16/.test(warn.text), `ai="${aiNotice.text.slice(0, 40)}" fan="${fan.text.slice(0, 30)}" warn="${warn.text.slice(0, 26)}"`);
    // title art (data URL, no external)
    const titleArt = await page.evaluate(() => {
      const bg = document.querySelector('.v2-title [data-art]') || document.querySelector('[data-testid="title-screen"] img');
      return bg ? { tag: bg.tagName, src: (bg.getAttribute('src') || '').slice(0, 40) } : null;
    });
    evidence.titleArt = titleArt;
    await shot("smoke-01-title.png");
    // voice + sound toggles
    const vt0 = await dom('[data-testid="title-voice-toggle"]');
    const st0 = await dom('[data-testid="title-sound-toggle"]');
    c.check("title.voiceDefaultOn", vt0.visible && vt0.pressed === "true" && /配音 开/.test(vt0.text), `pressed=${vt0.pressed} text="${vt0.text}"`);
    c.check("title.soundDefaultOn", st0.visible && st0.pressed === "true", `pressed=${st0.pressed} text="${st0.text}"`);
    await qa.mouseClickSelector(page, '[data-testid="title-voice-toggle"]');
    await sleep(450);
    const vt1 = await dom('[data-testid="title-voice-toggle"]');
    const metaAfterVoice = await page.evaluate(() => JSON.parse(localStorage.getItem("jp_v2_meta") || "null"));
    c.check("title.voiceToggleOff", vt1.pressed === "false" && /配音 关/.test(vt1.text) && metaAfterVoice?.settings?.voiceEnabled === false, `pressed=${vt1.pressed}, meta.voiceEnabled=${metaAfterVoice?.settings?.voiceEnabled}`);
    await qa.mouseClickSelector(page, '[data-testid="title-sound-toggle"]');
    await sleep(450);
    const st1 = await dom('[data-testid="title-sound-toggle"]');
    const metaAfterSound = await page.evaluate(() => JSON.parse(localStorage.getItem("jp_v2_meta") || "null"));
    c.check("title.soundToggleOff", st1.pressed === "false" && metaAfterSound?.settings?.muted === true, `pressed=${st1.pressed}, meta.muted=${metaAfterSound?.settings?.muted}`);
    await shot("smoke-02-title-toggles-off.png");

    /* ================= 制作信息 / 操作说明 ================= */
    await qa.mouseClickSelector(page, '[data-testid="title-about"]');
    await sleep(650);
    const about = await dom("[data-about]");
    const aboutText = await page.evaluate(() => (document.querySelector("[data-about]")?.innerText || "").replace(/\s+/g, " "));
    evidence.about = { visible: about.visible, text: aboutText.slice(0, 700) };
    c.check("about.opens", about.visible && /制作信息/.test(aboutText), `visible=${about.visible}`);
    c.check("about.disclaimer", /AI/.test(aboutText) && /同人|非商业/.test(aboutText) && /16\+/.test(aboutText) && /v2\.0/.test(aboutText) && /原创/.test(aboutText), `len=${aboutText.length}, hasAI=${/AI/.test(aboutText)}, hasFan=${/同人|非商业/.test(aboutText)}, has16=${/16\+/.test(aboutText)}, hasVer=${/v2\.0/.test(aboutText)}`);
    c.check("about.credits", /制作名单|CREDITS/.test(aboutText) && /配音/.test(aboutText), `credits=${/制作名单|CREDITS/.test(aboutText)}, voice=${/配音/.test(aboutText)}`);
    await shot("smoke-03-about.png");
    await page.evaluate(() => {
      const btns = [...document.querySelectorAll("[data-about] [data-about-close]")];
      const b = btns[btns.length - 1];
      if (b) b.click();
    });
    await sleep(550);
    c.check("about.closes", !(await qa.isVisible(page, "[data-about]")), "about overlay hidden");
    // help via title-help
    await qa.mouseClickSelector(page, '[data-testid="title-help"]');
    await sleep(650);
    const helpText = await page.evaluate(() => (document.querySelector("[data-about]")?.innerText || "").replace(/\s+/g, " "));
    evidence.help = { text: helpText.slice(0, 500) };
    c.check("help.opens", /操作说明|操作/.test(helpText) && /WASD|移动|触控/.test(helpText), `len=${helpText.length}`);
    await shot("smoke-04-help.png");
    await page.evaluate(() => {
      const btns = [...document.querySelectorAll("[data-about] [data-about-close]")];
      const b = btns[btns.length - 1];
      if (b) b.click();
    });
    await sleep(500);

    /* ================= 持久化：重新加载（不带 reset=1） ================= */
    await qa.gotoGame(page, { query: "" });
    await qa.waitAppReady(page, { timeout: 75000 });
    await sleep(700);
    const vtR = await dom('[data-testid="title-voice-toggle"]');
    const stR = await dom('[data-testid="title-sound-toggle"]');
    c.check("title.persistReload", vtR.pressed === "false" && stR.pressed === "false", `voice=${vtR.pressed}, sound=${stR.pressed}`);
    // restore defaults for the rest of the run
    await qa.mouseClickSelector(page, '[data-testid="title-voice-toggle"]');
    await sleep(300);
    await qa.mouseClickSelector(page, '[data-testid="title-sound-toggle"]');
    await sleep(350);
    const vtOn = await dom('[data-testid="title-voice-toggle"]');
    const stOn = await dom('[data-testid="title-sound-toggle"]');
    c.check("title.togglesRestored", vtOn.pressed === "true" && stOn.pressed === "true", `voice=${vtOn.pressed}, sound=${stOn.pressed}`);

    /* ================= 选角 ================= */
    await qa.mouseClickSelector(page, '[data-testid="title-start"]');
    await qa.waitSelect(page, 15000);
    await sleep(750);
    const cards = await page.evaluate(() => ["grant", "sattler", "malcolm", "muldoon"].map((id) => {
      const el = document.querySelector(`[data-testid="char-card-${id}"]`);
      if (!el) return { id, exists: false };
      const r = el.getBoundingClientRect();
      return { id, exists: true, visible: r.width > 0 && r.height > 0, pressed: el.getAttribute("aria-pressed"), text: (el.innerText || "").replace(/\s+/g, " ").slice(0, 50) };
    }));
    evidence.selectCards = cards;
    c.check("select.visible", await qa.isVisible(page, '[data-testid="select-screen"]'), "select-screen visible");
    c.check("select.4cards", cards.every((x) => x.exists && x.visible), JSON.stringify(cards.map((x) => `${x.id}:${x.visible}:${x.pressed}`)));
    c.check("select.cardGrantSelected", cards[0]?.pressed === "true", `grant pressed=${cards[0]?.pressed}`);
    const diffBtns = await page.evaluate(() => ["survival", "hardcore"].map((d) => {
      const el = document.querySelector(`[data-testid="select-difficulty-${d}"]`);
      return el ? { d, visible: el.getBoundingClientRect().width > 0, pressed: el.getAttribute("aria-pressed"), text: (el.innerText || "").replace(/\s+/g, " ").slice(0, 30) } : { d, exists: false };
    }));
    evidence.difficulty = diffBtns;
    c.check("select.difficulty", diffBtns.every((x) => x.visible), JSON.stringify(diffBtns.map((x) => `${x.d}:${x.pressed}:${x.text}`)));
    // switch difficulty hardcore then back (real clicks)
    await qa.mouseClickSelector(page, '[data-testid="select-difficulty-hardcore"]');
    await sleep(450);
    const hard = await dom('[data-testid="select-difficulty-hardcore"]');
    const diffNote = await dom('[data-testid="select-difficulty-note"]');
    c.check("select.hardcoreToggle", hard.pressed === "true", `pressed=${hard.pressed}, note="${diffNote.text.slice(0, 50)}"`);
    await qa.mouseClickSelector(page, '[data-testid="select-difficulty-survival"]');
    await sleep(450);
    await shot("smoke-05-select.png");
    // choose Grant & start
    await qa.mouseClickSelector(page, '[data-testid="char-card-grant"]');
    await sleep(450);
    // detail panel shows loadout
    const detail = await dom('[data-testid="select-detail"]');
    c.check("select.detail", detail.visible && /Grant|格兰特|手枪|9mm|地质锤|锤/.test(detail.text), `text="${detail.text.slice(0, 90)}"`);
    await qa.mouseClickSelector(page, '[data-testid="select-start"]');
    // existing save → confirm (fresh storage so normally absent)
    await sleep(900);
    if (await qa.isVisible(page, '[data-testid="select-confirm"]')) {
      await qa.mouseClickSelector(page, '[data-testid="select-confirm-ok"]');
    }

    /* ================= 序章 ================= */
    let proShown = true;
    try {
      await qa.waitVisible(page, '[data-testid="prologue-screen"]', 15000);
    } catch {
      proShown = false;
    }
    c.check("prologue.shown", proShown, proShown ? "prologue-screen visible" : `screen=${await qa.appScreen(page)}`);
    if (proShown) {
      await sleep(1400);
      const vPro = await qa.audioState(page);
      evidence.prologueVoice = vPro.merged;
      c.check("prologue.voice", vPro.merged.playing === true && vPro.merged.key === "prologue", `playing=${vPro.merged.playing}, key=${vPro.merged.key}, ducked=${vPro.merged.ducked}, ctx=${vPro.merged.ctxState || vPro.merged.unlocked}`);
      await shot("smoke-06-prologue.png");
      const proText = await page.evaluate(() => (document.querySelector('[data-testid="prologue-screen"]')?.innerText || "").replace(/\s+/g, " ").slice(0, 200));
      evidence.prologueText = proText;
      c.check("prologue.text", proText.length > 60, `len=${proText.length}, text="${proText.slice(0, 80)}"`);
      // click to cut voice & advance
      await qa.mouseClickSelector(page, '[data-testid="prologue-continue"]');
    }

    /* ================= 章节卡 ================= */
    let chShown = true;
    try {
      await qa.waitVisible(page, '[data-testid="chapter-screen"]', 15000);
    } catch {
      chShown = false;
    }
    c.check("chapterCard.shown", chShown, chShown ? "chapter-screen visible" : `screen=${await qa.appScreen(page)}`);
    if (chShown) {
      await sleep(1200);
      const vCh = await qa.audioState(page);
      evidence.chapterVoice = vCh.merged;
      c.check("chapterCard.voice", vCh.merged.playing === true && vCh.merged.key === "chapter:1", `playing=${vCh.merged.playing}, key=${vCh.merged.key}, ducked=${vCh.merged.ducked}`);
      await shot("smoke-07-chapter-card.png");
      const chText = await page.evaluate(() => (document.querySelector('[data-testid="chapter-screen"]')?.innerText || "").replace(/\s+/g, " ").slice(0, 160));
      evidence.chapterText = chText;
      c.check("chapterCard.text", /第一章|雨林|围栏|风暴/.test(chText), `text="${chText.slice(0, 80)}"`);
      await qa.mouseClickSelector(page, '[data-testid="chapter-continue"]');
    }

    /* ================= 进入游戏 HUD ================= */
    let gameOk = true;
    try {
      await qa.waitGame(page, { timeout: 30000 });
    } catch {
      gameOk = false;
    }
    evidence.inGame = gameOk;
    if (!gameOk) {
      const ps = await qa.pageState(page);
      const st = await qa.v2State(page);
      evidence.gameFail = { screen: st?.appScreen, visible: ps.testids.slice(0, 14).map((t) => t.id), url: ps.url };
      await shot("smoke-game-failure.png");
    }
    c.check("game.hud", gameOk, gameOk ? "HUD visible & engine running" : `screen=${(await qa.appScreen(page))}, visible=${(await qa.pageState(page)).testids.slice(0, 10).map((t) => t.id).join(",")}`);
    if (gameOk) {
      await sleep(1400);
      const st = await qa.v2State(page);
      evidence.startState = qa.pickState(st);
      c.check("game.startState", st.character === "grant" && st.chapter === 1 && st.phase === "day" && st.player?.hp === 100 && st.mainStep === 1, `char=${st.character} ch=${st.chapter} phase=${st.phase} hp=${st.player?.hp} step=${st.mainStep} weapon=${st.player?.weapon} syr=${st.player?.syringes}/${st.player?.syringeCap}`);
      c.check("game.startLoadout", st.player?.weapon === "pistol" && st.player?.syringes === 2, `weapon=${st.player?.weapon}, syringes=${st.player?.syringes}/${st.player?.syringeCap}, reserve=${JSON.stringify(st.reserve)}`);
      const hud = await page.evaluate(() => {
        const g = (sel) => (document.querySelector(sel)?.innerText || "").replace(/\s+/g, " ").trim();
        return {
          hud: !!document.querySelector('[data-testid="hud"]'),
          character: g('[data-testid="hud-character"]'),
          region: g('[data-testid="hud-region"]'),
          clock: g('[data-testid="hud-clock"]'),
          phase: g('[data-testid="hud-phase"]'),
          hp: g('[data-testid="hud-hp-text"]'),
          objective: g('[data-testid="hud-objective"]'),
          weapon: g('[data-testid="hud-weapon"]'),
          ammo: g('[data-testid="hud-ammo"]'),
          syringes: g('[data-testid="hud-syringes"]'),
          touchVisible: (() => { const el = document.querySelector('[data-testid="touch-controls"]'); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== 'none'; })(),
        };
      });
      evidence.hud = hud;
      c.check("game.hudContent", /格兰特|Grant/.test(hud.character) && /100/.test(hud.hp) && /护林站|无线|哈蒙德|围栏/.test(hud.objective) && hud.ammo.length > 0, `char="${hud.character}" hp="${hud.hp}" obj="${hud.objective.slice(0, 46)}" weapon="${hud.weapon.replace(/\s+/g, " ").slice(0, 40)}" ammo="${hud.ammo}"`);
      c.check("game.clockDay", /16:|白昼/.test(hud.clock + " " + hud.phase), `clock="${hud.clock}" phase="${hud.phase}" region="${hud.region}"`);
      c.check("game.desktopNoTouchControls", hud.touchVisible === false, `touch-controls visible=${hud.touchVisible}`);
      await shot("smoke-08-hud-ch1-day.png");
      // real WASD movement
      const p0 = st.player;
      await qa.holdKey(page, "d", 500);
      await sleep(220);
      const stMove = await qa.v2State(page);
      const moved = Math.hypot((stMove.player?.x ?? 0) - p0.x, (stMove.player?.y ?? 0) - p0.y);
      evidence.move = { from: [p0.x, p0.y], to: [stMove.player?.x, stMove.player?.y], dist: Math.round(moved) };
      c.check("game.wasdMove", moved > 40, `moved ${Math.round(moved)}px from (${p0.x},${p0.y}) to (${stMove.player?.x},${stMove.player?.y})`);
      await shot("smoke-09-hud-after-move.png");

      /* ================= 暂停（Esc）与各页 ================= */
      await qa.pressKey(page, "Escape");
      let pauseOk = true;
      try {
        await qa.waitVisible(page, '[data-testid="pause-screen"]', 8000);
      } catch {
        pauseOk = false;
      }
      c.check("pause.opensOnEsc", pauseOk, pauseOk ? "pause-screen visible" : `screen=${await qa.appScreen(page)} modal=${(await qa.v2State(page))?.modal}`);
      if (pauseOk) {
        await sleep(1000);
        const stP = await qa.v2State(page);
        c.check("pause.statePaused", stP.paused === true && stP.appScreen === "game", `paused=${stP.paused}, appScreen=${stP.appScreen}`);
        // Map must be drawn on first open (before any tab switch); a blank canvas here is a real UI bug.
        const mapFirst = await page.evaluate(() => {
          const c = document.querySelector('[data-testid="pause-map"]');
          if (!c) return null;
          let nonDark = 0;
          let drawn = false;
          try {
            const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
            for (let i = 0; i < d.length; i += 4 * 53) if (d[i] + d[i + 1] + d[i + 2] > 90) nonDark += 1;
            drawn = nonDark > 5;
          } catch (e) {
            return { error: String(e) };
          }
          return { canvas: [c.width, c.height], nonDark, drawn, explored: c.dataset.explored ?? null };
        });
        evidence.mapFirstOpen = mapFirst;
        await shot("smoke-10-pause-map.png");
        c.check("pause.mapDrawnOnFirstOpen", !!mapFirst && mapFirst.canvas?.[0] >= 600 && mapFirst.drawn === true, `canvas=${JSON.stringify(mapFirst?.canvas)}, nonDark=${mapFirst?.nonDark}, explored=${mapFirst?.explored}`);
        // after switching away and back, the map must also render (workaround / regression)
        await qa.mouseClickSelector(page, '[data-testid="pause-tab-quests"]');
        await sleep(450);
        await qa.mouseClickSelector(page, '[data-testid="pause-tab-map"]');
        await sleep(800);
        const mapAfterSwitch = await page.evaluate(() => {
          const c = document.querySelector('[data-testid="pause-map"]');
          if (!c) return null;
          let nonDark = 0;
          try {
            const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
            for (let i = 0; i < d.length; i += 4 * 53) if (d[i] + d[i + 1] + d[i + 2] > 90) nonDark += 1;
          } catch (e) {
            return { error: String(e) };
          }
          return { canvas: [c.width, c.height], nonDark, explored: c.dataset.explored ?? null };
        });
        evidence.mapAfterSwitch = mapAfterSwitch;
        c.check("pause.mapDrawnAfterTabSwitch", !!mapAfterSwitch && mapAfterSwitch.canvas?.[0] >= 600 && mapAfterSwitch.nonDark > 5, `canvas=${JSON.stringify(mapAfterSwitch?.canvas)}, nonDark=${mapAfterSwitch?.nonDark}, explored=${mapAfterSwitch?.explored}`);
        await shot("smoke-10b-pause-map-after-switch.png");
        // tabs
        const tabs = ["map", "quests", "codex", "inventory", "settings", "help"];
        const seen = [];
        for (const tab of tabs) {
          const sel = `[data-testid="pause-tab-${tab}"]`;
          if (!(await qa.isVisible(page, sel))) {
            seen.push(`${tab}:missing`);
            continue;
          }
          await qa.mouseClickSelector(page, sel);
          await sleep(450);
          const selected = await dom(sel);
          const content = await page.evaluate(() => (document.querySelector('[data-testid="pause-content"]')?.innerText || "").replace(/\s+/g, " "));
          const overflow = await qa.overflow(page);
          seen.push({ tab, selected: selected.pressed ?? selected.text.slice(0, 10), contentLen: content.length, overflowX: overflow.x, overflowY: overflow.y });
          if (tab === "quests") await shot("smoke-11-pause-quests.png");
          if (tab === "codex") await shot("smoke-12-pause-codex.png");
          if (tab === "inventory") await shot("smoke-13-pause-inventory.png");
          if (tab === "settings") await shot("smoke-14-pause-settings.png");
          if (tab === "help") await shot("smoke-15-pause-help.png");
        }
        evidence.pauseTabs = seen;
        c.check("pause.tabsAllRender", seen.every((s) => typeof s === "object" && s.contentLen > 20), JSON.stringify(seen.map((s) => (typeof s === "string" ? s : `${s.tab}:${s.contentLen}:ov${s.overflowX}`))));
        c.check("pause.tabsNoOverflow", seen.every((s) => typeof s !== "object" || (s.overflowX <= 1 && s.overflowY <= 1)), JSON.stringify(seen.filter((s) => typeof s === "object" && (s.overflowX > 1 || s.overflowY > 1))));
        // settings: voice toggle in pause
        await qa.mouseClickSelector(page, '[data-testid="pause-tab-settings"]');
        await sleep(500);
        const pauseVoice = await dom('[data-testid="pause-setting-voice"]');
        c.check("pause.settingsVoice", pauseVoice.visible && /配音/.test(pauseVoice.text), `visible=${pauseVoice.visible} text="${pauseVoice.text}"`);
        // resume via real click
        await qa.mouseClickSelector(page, '[data-testid="pause-resume"]');
        await sleep(900);
        const afterResume = await qa.v2State(page);
        const pausedHidden = !(await qa.isVisible(page, '[data-testid="pause-screen"]'));
        evidence.resume = { hidden: pausedHidden, paused: afterResume.paused, modal: afterResume.modal };
        c.check("pause.resume", pausedHidden && afterResume.paused === false && afterResume.appScreen === "game", `hidden=${pausedHidden}, paused=${afterResume.paused}, modal=${afterResume.modal}`);
        await shot("smoke-16-resumed.png");
      }
    }

    /* ================= 事件 / 外网 / 溢出 ================= */
    const drained = await qa.drainEvents(page);
    const analysis = qa.analyzeEvents(drained);
    const bootEv = evidence.bootEvents || { errors: [], badStatus: [], external: [], failed: [] };
    evidence.events = {
      requests: drained.requests.length,
      responses: drained.responses.length,
      bootErrors: bootEv.errors,
      bootBadStatus: bootEv.badStatus,
      external: [...new Set([...analysis.external, ...bootEv.external])],
      errors: [...new Set([...analysis.errors, ...bootEv.errors])],
      warnings: analysis.warnings.slice(0, 10),
      badStatus: [...new Set([...analysis.badStatus.map((b) => `${b.status} ${b.url}`), ...bootEv.badStatus])],
      failed: [...analysis.failed, ...bootEv.failed],
      sample: drained.requests.slice(0, 12).map((r) => r.url.replace(qa.BASE, "")),
    };
    c.check("events.noExternal", evidence.events.external.length === 0, JSON.stringify(evidence.events.external));
    c.check("events.noConsoleErrors", evidence.events.errors.length === 0, JSON.stringify(evidence.events.errors).slice(0, 500));
    c.check("events.noBadStatus", evidence.events.badStatus.length === 0, JSON.stringify(evidence.events.badStatus).slice(0, 300));
    c.check("events.noFailedRequests", evidence.events.failed.length === 0, JSON.stringify(evidence.events.failed).slice(0, 300));
    const ov = await qa.overflow(page);
    evidence.overflow = ov;
    c.check("layout.noOverflowDesktop", ov.x <= 1, `overflow=${JSON.stringify(ov)}`);
    // images all local/data URLs
    const imgStat = await page.evaluate(() => {
      const imgs = [...document.querySelectorAll("img")];
      return { total: imgs.length, external: imgs.filter((i) => /^https?:/.test(i.getAttribute("src") || "")).length };
    });
    c.check("assets.noExternalImages", imgStat.external === 0, JSON.stringify(imgStat));
    const canvases = await page.evaluate(() => [...document.querySelectorAll("canvas")].map((c) => ({ w: c.width, h: c.height, cssW: Math.round(c.getBoundingClientRect().width), cssH: Math.round(c.getBoundingClientRect().height) })));
    evidence.canvases = canvases;
    c.check("render.canvas", canvases.some((x) => x.w > 100 && x.h > 100), JSON.stringify(canvases));
  }
} catch (e) {
  fatal = e;
  c.fail("smoke.fatal", `${e.message}`);
  try {
    await shot("smoke-fatal.png");
    evidence.fatalState = { pageState: await qa.pageState(page), debug: await qa.v2State(page) };
    const ev = qa.analyzeEvents(await qa.drainEvents(page));
    evidence.fatalEvents = { errors: ev.errors.slice(0, 6), badStatus: ev.badStatus.map((b) => `${b.status} ${b.url}`), external: ev.external };
  } catch {
    /* ignore */
  }
}

const summary = c.summary();
evidence.summary = summary;
if (fatal) evidence.fatal = String(fatal?.stack || fatal);
const evPath = await qa.saveEvidence("smoke.json", evidence);
console.log("evidence:", evPath);
console.log("RESULT", JSON.stringify({ suite: summary.suite, total: summary.total, passed: summary.passed, failed: summary.failed }));
if (summary.failed > 0) process.exitCode = 1;
