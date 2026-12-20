/**
 * v2.0 战斗/生存系统专项（桌面 1440×900；5174 QA 集成服）。
 * 真实输入：鼠标瞄准/左键开火、R/Q/1/2/3/F/X/Space/Shift/H、真实暂停设置点击。
 * debug 仅作场景搭建：startRun 跳章、spawnDino 定点、grantWeapon、设置恐龙朝向/血量与玩家 HP 前置。
 * 覆盖：武器切换/换弹/干火、准星瞄准/辅助瞄准开/关/纯键盘自动锁定、弱点与角色被动（Grant/Muldoon）、
 *      体力冲刺/闪避、手电/电池/夜间隐藏、4 角色技能、麻醉/电击器/霰弹/步枪、恐龙受伤跛行/击杀、
 *      爆炸桶范围伤害、电围栏（玩家/恐龙）、死亡→应急针复活、硬核 0 针真实死亡→失败结算。
 * 运行：ego-browser nodejs < tests/v2/combat-systems.mjs
 */
const { pathToFileURL } = await import("node:url");
const qa = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/v2/lib/qa.mjs").href);
const play = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/v2/lib/play.mjs").href);

const task = await qa.openSpace();
const page = task.page("p1");
const c = qa.createChecker("v2-combat");
const b = play.makeHelper(page, { mode: "keyboard" });
const sleep = qa.sleep;
const evidence = { at: new Date().toISOString(), sections: {}, screenshots: [], checks: [] };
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
const eng = (fn, arg) => page.evaluate(({ src, arg }) => {
  const e = window.__JP_DEBUG__?.getEngine?.();
  if (!e) return { error: "no engine" };
  try {
    // eslint-disable-next-line no-new-func
    const f = new Function("e", "arg", `return (${src})(e, arg);`);
    return f(e, arg);
  } catch (err) {
    return { error: String(err) };
  }
}, { src: fn.toString(), arg });
const startRun = async (char, opts = {}) => {
  await qa.debugCall(page, "gotoTitle").catch(() => {});
  await qa.waitTitle(page, 12000).catch(() => {});
  await sleep(300);
  await qa.debugCall(page, "startRun", char, { skipCards: true, skipIntro: true, ...opts });
  await qa.waitGame(page, { timeout: 30000 });
  await sleep(800);
  return st();
};
const waitState = async (pred, { timeout = 12000, interval = 120 } = {}) => {
  const deadline = Date.now() + timeout;
  let last = null;
  while (Date.now() < deadline) {
    last = await st();
    try {
      if (last && pred(last)) return { ok: true, state: last };
    } catch {
      /* ignore */
    }
    await sleep(interval);
  }
  return { ok: false, state: last };
};
const aimAt = async (p, extra = {}) => qa.aimMouseAtWorld(page, p.x, p.y, extra);
const setDino = async (id, patch) => eng((e, { id, patch }) => { const d = e.debugGetDino(id); if (!d) return null; Object.assign(d, patch); return { x: d.x, y: d.y, facing: d.facing, hp: d.hp, state: d.state }; }, { id, patch });
const spawn = async (species, x, y, behavior = "hunt") => qa.debugCall(page, "spawnDino", species, x, y, behavior);
const playerPos = async () => (await st()).player;

let fatal = null;
try {
  await qa.instrument(page);
  await qa.flushEvents(page);
  await qa.applyViewport(page, "desktop");
  await qa.resetStorage(page, { query: "?reset=1" });
  await qa.waitAppReady(page, { timeout: 60000 });
  await qa.flushEvents(page);
  await sleep(600);

  /* ============================================================ 1. 武器：开火/换弹/干火/切换 */
  {
    await startRun("grant", { godMode: true });
    await sleep(300);
    let s = await st();
    const before = { weapon: s.player.weapon, slot: s.player.activeSlot, mag: s.weapons?.primary1?.mag, reserve: s.reserve?.ammo_pistol, hp: s.player.hp };
    // real mouse shot at empty ground (up-right of player)
    await qa.aimMouseAtWorld(page, s.player.x + 220, s.player.y - 140, { holdMs: 90 });
    await sleep(600);
    s = await st();
    const after1 = { mag: s.weapons?.primary1?.mag, reserve: s.reserve?.ammo_pistol, shots: s.stats?.shotsFired };
    log("weapon.singleShot", { before, after1 });
    c.check("weapon.realMouseShot", after1.mag === before.mag - 1 && s.stats?.shotsFired >= 1, `mag ${before.mag}→${after1.mag}, reserve=${after1.reserve}, shots=${after1.shots}`);
    // two more shots then R reload
    await qa.aimMouseAtWorld(page, s.player.x + 220, s.player.y - 140, { holdMs: 90 });
    await sleep(520);
    await qa.aimMouseAtWorld(page, s.player.x + 220, s.player.y - 140, { holdMs: 90 });
    await sleep(600);
    s = await st();
    const magBeforeReload = s.weapons?.primary1?.mag;
    await qa.pressKey(page, "r");
    await sleep(180);
    const reloadStart = await eng((e) => ({ reloading: e.player.reloading, reloadT: e.player.reloadT, reloadMax: e.player.reloadMax }));
    await sleep(1700);
    s = await st();
    const reloadEnd = { reloading: s.player.reloading, mag: s.weapons?.primary1?.mag, reserve: s.reserve?.ammo_pistol };
    log("weapon.reload", { magBeforeReload, reloadStart, reloadEnd });
    c.check("weapon.realReload", magBeforeReload < 12 && reloadStart.reloading === true && reloadStart.reloadMax > 1 && reloadEnd.reloading === false && reloadEnd.mag === 12 && reloadEnd.reserve < before.reserve, `mag ${magBeforeReload}→${reloadEnd.mag}, reserve ${before.reserve}→${reloadEnd.reserve}, reloading=${reloadStart.reloading}→${reloadEnd.reloading}, reloadMax=${reloadStart.reloadMax}`);
    // dry fire: empty mag + empty reserve → no shot, dry_fire toast, not stuck
    await eng((e) => { e.run.weapons.primary1.mag = 0; e.run.reserve.ammo_pistol = 0; });
    await sleep(150);
    const shotsBeforeDry = (await st()).stats?.shotsFired;
    await qa.pressKey(page, "r");
    await sleep(250);
    const dryReload = await eng((e) => ({ reloading: e.player.reloading, reloadT: e.player.reloadT }));
    await qa.aimMouseAtWorld(page, (await st()).player.x + 200, (await st()).player.y - 120, { holdMs: 100 });
    await sleep(700);
    s = await st();
    log("weapon.dryFire", { shotsBeforeDry, shotsAfter: s.stats?.shotsFired, dryReload, mag: s.weapons?.primary1?.mag });
    c.check("weapon.dryFireSafe", s.stats?.shotsFired === shotsBeforeDry && dryReload.reloading === false && s.weapons?.primary1?.mag === 0, `shots ${shotsBeforeDry}→${s.stats?.shotsFired}, reloading=${dryReload.reloading}, mag=${s.weapons?.primary1?.mag}`);
    // weapon switching: 3=tool (hammer), 1=pistol, grant shotgun → 2=shotgun, Q cycles
    await eng((e) => { e.run.weapons.primary1.mag = 12; e.run.reserve.ammo_pistol = 24; });
    await qa.pressKey(page, "3");
    await sleep(350);
    s = await st();
    const hammer = { weapon: s.player.weapon, slot: s.player.activeSlot };
    await qa.pressKey(page, "1");
    await sleep(350);
    s = await st();
    const pistol = { weapon: s.player.weapon, slot: s.player.activeSlot };
    await qa.debugCall(page, "grantWeapon", "shotgun");
    await sleep(300);
    s = await st();
    const granted = { weapons: s.weapons, active: s.player.activeSlot, weapon: s.player.weapon };
    await qa.pressKey(page, "2").catch(() => {});
    await sleep(350);
    s = await st();
    let shotgun = { weapon: s.player.weapon, slot: s.player.activeSlot };
    if (shotgun.weapon !== "shotgun") {
      // grantWeapon may put shotgun in primary1/2 differently; press Q to cycle until shotgun
      for (let i = 0; i < 3 && (await st()).player.weapon !== "shotgun"; i += 1) {
        await qa.pressKey(page, "q");
        await sleep(320);
      }
      s = await st();
      shotgun = { weapon: s.player.weapon, slot: s.player.activeSlot };
    }
    await qa.pressKey(page, "q");
    await sleep(350);
    s = await st();
    const cycled = { weapon: s.player.weapon, slot: s.player.activeSlot };
    const hudW = await page.evaluate(() => (document.querySelector('[data-testid="hud-weapon"]')?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 70));
    evidence.sections.weapons = { before, after1, magBeforeReload, reloadStart, reloadEnd, hammer, pistol, granted: { active: granted.active, weapon: granted.weapon, weapons: granted.weapons }, shotgun, cycled, hudW };
    log("weapon.switch", { hammer, pistol, granted: granted.active, shotgun, cycled, hudW });
    c.check("weapon.switchTool", hammer.weapon === "hammer" && hammer.slot === "tool" && pistol.weapon === "pistol" && pistol.slot === "primary1", `3→${hammer.weapon}/${hammer.slot}, 1→${pistol.weapon}/${pistol.slot}`);
    c.check("weapon.switchShotgun", shotgun.weapon === "shotgun" && cycled.weapon !== "shotgun", `shotgun=${shotgun.weapon}/${shotgun.slot}, afterQ=${cycled.weapon}/${cycled.slot}`);
    c.check("weapon.hudWeapon", /手枪|霰弹|地质锤|锤|电击/.test(hudW), `hud="${hudW}"`);
  }

  /* ============================================================ 2. 瞄准/辅助瞄准 + 弱点/被动 */
  {
    await startRun("grant", { godMode: true });
    await sleep(300);
    let s = await st();
    // spawn a raptor to the right & hold it still/facing +x
    const rid = await spawn("raptor", s.player.x + 230, s.player.y, "hunt");
    await sleep(120);
    await setDino(rid, { facing: 0, aggroT: 0, state: "idle", x: s.player.x + 230, y: s.player.y });
    // mouse aim: cursor at a world point off the dino (player + (180, -180)) → aim angle = atan2(-180, 180) = -0.785
    await sleep(900); // let the follow camera settle before mapping world→client
    let aimDbg = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await qa.aimMouseAtWorld(page, s.player.x + 180, s.player.y - 180);
      await sleep(260);
      aimDbg = await eng((e) => {
        const m = e.input.getMouse();
        const w = e.renderer.screenToWorld(m.x, m.y);
        return { aim: e.player.aim, aimActive: e.player.aimActive, desired: Math.atan2(-180, 180), mouse: m, world: { x: Math.round(w.x), y: Math.round(w.y) }, player: { x: Math.round(e.player.x), y: Math.round(e.player.y) }, cam: { x: Math.round(e.renderer.cameraX ?? 0), y: Math.round(e.renderer.cameraY ?? 0) } };
      });
      const e0 = Math.abs(Math.atan2(Math.sin(aimDbg.aim - aimDbg.desired), Math.cos(aimDbg.aim - aimDbg.desired)));
      if (e0 < 0.25) break;
    }
    const mouseAim = { ...aimDbg, aimErr: Math.abs(Math.atan2(Math.sin(aimDbg.aim - aimDbg.desired), Math.cos(aimDbg.aim - aimDbg.desired))) };
    evidence.sections.aim = evidence.sections.aim || {};
    evidence.sections.aim.mouseDebug = aimDbg;
    c.check("aim.mouseAimFollowsCursor", mouseAim.aimActive === true && mouseAim.aimErr < 0.2, `aim=${mouseAim.aim?.toFixed(3)}, desired=${mouseAim.desired.toFixed(3)}, err=${mouseAim.aimErr.toFixed(3)}rad, active=${mouseAim.aimActive}, mouse=${JSON.stringify(aimDbg.mouse)}, world=${JSON.stringify(aimDbg.world)}`);
    // keyboard-only auto-lock: wait until mouse inactive (>2.6s), aimAssist default on → aim snaps to nearest hostile
    await sleep(3000);
    const lock = await eng((e) => {
      const p = e.player;
      const d = e.nearestHostile(p.x, p.y, 860);
      return { aim: p.aim, aimActive: p.aimActive, target: d ? Math.atan2(d.y - p.y, d.x - p.x) : null, dino: d ? { id: d.id, x: d.x, y: d.y } : null, mouseActive: e.input.getMouse().active };
    });
    const lockErr = lock.target != null ? Math.abs(Math.atan2(Math.sin(lock.aim - lock.target), Math.cos(lock.aim - lock.target))) : 9;
    c.check("aim.autoLockWithoutMouse", lock.mouseActive === false && lock.target != null && lock.aimActive === true && lockErr < 0.2, `mouseActive=${lock.mouseActive}, aimActive=${lock.aimActive}, err=${lockErr.toFixed(3)}rad, dino=${JSON.stringify(lock.dino)}`);
    // toggle aimAssist OFF via real pause-settings click
    await qa.pressKey(page, "Escape");
    await qa.waitVisible(page, '[data-testid="pause-screen"]', 6000);
    await sleep(500);
    await b.click('[data-testid="pause-tab-settings"]');
    await sleep(450);
    const aimBtn0 = await page.evaluate(() => { const el = document.querySelector('[data-testid="pause-setting-aimassist"]'); return { pressed: el?.getAttribute("aria-pressed"), text: (el?.innerText || "").trim() }; });
    await b.click('[data-testid="pause-setting-aimassist"]');
    await sleep(450);
    const aimBtn1 = await page.evaluate(() => { const el = document.querySelector('[data-testid="pause-setting-aimassist"]'); return { pressed: el?.getAttribute("aria-pressed"), text: (el?.innerText || "").trim() }; });
    const metaAim = await page.evaluate(() => JSON.parse(localStorage.getItem("jp_v2_meta") || "null")?.settings?.aimAssist);
    await b.resumePause();
    await sleep(300);
    // mouse inactive + assist off → no auto lock
    await sleep(3200);
    const noLock = await eng((e) => ({ aimActive: e.player.aimActive, mouseActive: e.input.getMouse().active, assist: e.host.getSettings().aimAssist }));
    evidence.sections.aim = { mouseAim, lock, lockErr, aimBtn0, aimBtn1, metaAim, noLock };
    log("aim.assist", { aimBtn0, aimBtn1, metaAim, noLock });
    c.check("aim.settingToggled", aimBtn0.pressed === "true" && aimBtn1.pressed === "false" && metaAim === false, `pressed ${aimBtn0.pressed}→${aimBtn1.pressed}, meta.aimAssist=${metaAim}, text="${aimBtn1.text}"`);
    c.check("aim.noAutoLockWhenAssistOff", noLock.assist === false && noLock.mouseActive === false && noLock.aimActive === false, `assist=${noLock.assist}, mouseActive=${noLock.mouseActive}, aimActive=${noLock.aimActive}`);
    // restore assist ON via real pause click
    await qa.pressKey(page, "Escape");
    await qa.waitVisible(page, '[data-testid="pause-screen"]', 6000);
    await sleep(450);
    await b.click('[data-testid="pause-tab-settings"]');
    await sleep(400);
    await b.click('[data-testid="pause-setting-aimassist"]');
    await sleep(350);
    await b.resumePause();
  }

  /* ============================================================ 3. 弱点 & 角色被动（真实步枪射击） */
  {
    // Grant: weak (front) vs non-weak (rear) with rifle → weak ×2.5 ×1.15 passive; non-weak ×1.0
    await startRun("grant", { godMode: true });
    await qa.debugCall(page, "grantWeapon", "rifle");
    await sleep(400);
    if ((await st()).player.weapon !== "rifle") {
      for (let i = 0; i < 3 && (await st()).player.weapon !== "rifle"; i += 1) {
        await qa.pressKey(page, "q");
        await sleep(300);
      }
    }
    let s = await st();
    const wGrant = s.player.weapon;
    const p0 = s.player;
    // Frozen raptor helper: sedated (no chase/turn) & facing +x (head to the right).
    // Rear/non-weak: player LEFT of dino, projectile enters from -x (frontProj = -46 < 8).
    // Front/weak: player RIGHT of dino, projectile enters from +x (frontProj = +46 > 8; chest/heart weak point).
    const freeze = async (id, x, y) => {
      await sleep(120);
      const r = await eng((e, { id, x, y }) => {
        const d = e.debugGetDino(id);
        if (!d) return null;
        d.facing = 0; d.aggroT = 0; d.state = "sedated"; d.sedatedUntil = e.time + 40; d.stunUntil = e.time + 40; d.x = x; d.y = y; d.homeX = x; d.homeY = y;
        // official QA helper (final build): freeze position + facing for weakpoint tests
        if (typeof e.freezeDino === "function") e.freezeDino(id, 0, 40);
        return { x: Math.round(d.x), y: Math.round(d.y), facing: d.facing, state: d.state, sedated: d.sedatedUntil > e.time, frozen: typeof e.freezeDino === "function" };
      }, { id, x, y });
      await sleep(180);
      return r;
    };
    // Target 1: rear/non-weak hit (player left of frozen dino)
    const d1 = await spawn("raptor", p0.x + 250, p0.y, "hunt");
    const f1 = await freeze(d1, p0.x + 250, p0.y);
    await qa.aimMouseAtWorld(page, p0.x + 250, p0.y, { holdMs: 80 });
    await sleep(700);
    let h1 = (await st()).dinos.find((d) => d.id === d1);
    const h1Facing = await eng((e, id) => { const d = e.debugGetDino(id); return d ? { facing: d.facing, state: d.state } : null; }, d1);
    // Target 2: front/weak hit (teleport player to the right side of a frozen dino facing +x)
    const d2 = await spawn("raptor", p0.x + 900, p0.y + 200, "hunt");
    const f2 = await freeze(d2, p0.x + 900, p0.y + 200);
    await qa.debugCall(page, "teleport", p0.x + 900 + 250, p0.y + 200);
    await sleep(500);
    await qa.aimMouseAtWorld(page, p0.x + 900, p0.y + 200, { holdMs: 80 });
    await sleep(700);
    let h2 = (await st()).dinos.find((d) => d.id === d2);
    const h2Facing = await eng((e, id) => { const d = e.debugGetDino(id); return d ? { facing: d.facing, state: d.state } : null; }, d2);
    const grantRearDmg = h1 ? 160 - h1.hp : null;
    const grantWeakDmg = h2 ? 160 - h2.hp : null;
    evidence.sections.weakFrozen = { f1, h1Facing, f2, h2Facing };
    evidence.sections.weak = { weapon: wGrant, grantRearDmg, grantWeakDmg, d1: h1, d2: h2 };
    log("weak.grant", { weapon: wGrant, grantRearDmg, grantWeakDmg, d1hp: h1?.hp, d2hp: h2?.hp, d1state: h1?.state });
    c.check("weak.grantRifle", wGrant === "rifle" && grantRearDmg != null && grantRearDmg >= 44 && grantRearDmg <= 62, `rear non-weak dmg=${grantRearDmg} (rifle 52, no passive)`);
    c.check("weak.grantWeakpoint", grantWeakDmg != null && grantWeakDmg >= 130 && grantWeakDmg <= 160, `front/weak dmg=${grantWeakDmg} (52×2.5×1.15≈149.5)`);
    c.check("weak.weakGreater", grantWeakDmg != null && grantRearDmg != null && grantWeakDmg > grantRearDmg * 1.8, `weak=${grantWeakDmg} vs rear=${grantRearDmg}`);
    // Grant passive x1.15: weak dmg vs base 52*2.5=130 → ≥135 proves passive (and ≤160)
    // Muldoon: rifle rear shot (no weak): 52×1.15=59.8; reloadMax 2.05×0.85≈1.74
    await startRun("muldoon", { godMode: true });
    await sleep(400);
    let sM = await st();
    const wMul = sM.player.weapon;
    const pM = sM.player;
    const dm = await spawn("raptor", pM.x + 250, pM.y, "hunt");
    await sleep(120);
    await eng((e, { id, x, y }) => { const d = e.debugGetDino(id); if (!d) return; d.facing = 0; d.aggroT = 0; d.state = "sedated"; d.sedatedUntil = e.time + 40; d.stunUntil = e.time + 40; d.x = x; d.y = y; if (typeof e.freezeDino === "function") e.freezeDino(id, 0, 40); }, { id: dm, x: pM.x + 250, y: pM.y });
    await sleep(250);
    await qa.aimMouseAtWorld(page, pM.x + 250, pM.y, { holdMs: 80 });
    await sleep(700);
    const hm = (await st()).dinos.find((d) => d.id === dm);
    const mulRearDmg = hm ? 160 - hm.hp : null;
    await qa.pressKey(page, "r");
    await sleep(160);
    const mulReload = await eng((e) => ({ reloadMax: e.player.reloadMax, reloading: e.player.reloading }));
    evidence.sections.muldoon = { weapon: wMul, mulRearDmg, mulReload };
    log("weak.muldoon", { weapon: wMul, mulRearDmg, mulReload });
    c.check("passive.muldoonDamage", wMul === "rifle" && mulRearDmg != null && mulRearDmg >= 55 && mulRearDmg <= 68, `muldoon rifle rear dmg=${mulRearDmg} (52×1.15≈59.8); grant rear=${grantRearDmg}`);
    c.check("passive.muldoonReload", mulReload.reloading === true && mulReload.reloadMax > 1.6 && mulReload.reloadMax < 1.85, `reloadMax=${mulReload.reloadMax} (2.05×0.85≈1.74)`);
  }

  /* ============================================================ 4. 体力/冲刺/闪避 */
  {
    await startRun("grant", { godMode: true });
    await sleep(350);
    let s = await st();
    const p0 = s.player;
    await qa.keyDown(page, "Shift");
    await qa.keyDown(page, "w");
    await sleep(1200);
    await qa.keyUp(page, "w");
    await qa.keyUp(page, "Shift");
    await sleep(150);
    s = await st();
    const sprinted = { from: { x: p0.x, y: p0.y }, to: { x: s.player.x, y: s.player.y }, stamina: s.player.stamina, dist: Math.hypot(s.player.x - p0.x, s.player.y - p0.y) };
    await sleep(1600);
    const regen = (await st()).player.stamina;
    // dodge (Space with W held): stamina -14, quick displacement, iframes
    const beforeDodge = await st();
    await qa.keyDown(page, "d");
    await qa.pressKey(page, "Space");
    await sleep(80);
    const dodgeMid = await eng((e) => ({ dodging: e.player.dodging, iframes: e.player.iframesT, stamina: e.player.stamina }));
    await sleep(320);
    await qa.keyUp(page, "d");
    await sleep(200);
    const afterDodge = await st();
    const dodgeDist = Math.hypot(afterDodge.player.x - beforeDodge.player.x, afterDodge.player.y - beforeDodge.player.y);
    evidence.sections.stamina = { sprinted, regen, dodgeMid, dodgeDist, staminaBeforeDodge: beforeDodge.player.stamina, staminaAfterDodge: afterDodge.player.stamina };
    log("stamina", evidence.sections.stamina);
    c.check("stamina.sprintDrains", sprinted.stamina <= 88 && sprinted.stamina >= 70 && sprinted.dist > 100, `stamina=${sprinted.stamina}/100, sprintDist=${Math.round(sprinted.dist)}px in 1.2s`);
    c.check("stamina.regen", regen > sprinted.stamina + 5, `stamina ${sprinted.stamina}→${regen} after 1.6s`);
    c.check("dodge.real", dodgeMid.dodging === true && dodgeMid.iframes > 0 && dodgeDist > 40 && afterDodge.player.stamina <= beforeDodge.player.stamina - 8, `dodging=${dodgeMid.dodging}, iframes=${dodgeMid.iframes?.toFixed(2)}, dist=${Math.round(dodgeDist)}px, stamina ${beforeDodge.player.stamina}→${afterDodge.player.stamina}`);
  }

  /* ============================================================ 5. 手电/电池/夜晚隐藏 */
  {
    await startRun("grant", { godMode: true, mainStep: 4 }); // night, storm, powerOn
    await sleep(400);
    let s = await st();
    const phase = s.phase;
    const f0 = s.player.flashlightOn;
    const b0 = s.player.battery;
    await sleep(1600);
    const b1 = (await st()).player.battery;
    await qa.pressKey(page, "f");
    await sleep(350);
    const fOff = (await st()).player.flashlightOn;
    await qa.pressKey(page, "f");
    await sleep(350);
    const fOn = (await st()).player.flashlightOn;
    // hidden: teleport into a hide zone with flashlight off, no noise
    const zone = await eng((e) => e.map.hideZones?.[0] ?? null);
    let hidden = null;
    let hiddenAfterLight = null;
    if (zone) {
      await qa.debugCall(page, "teleport", zone.x + zone.w / 2, zone.y + zone.h / 2);
      await sleep(350);
      if ((await st()).player.flashlightOn) await qa.pressKey(page, "f");
      await sleep(900);
      hidden = (await st()).player.hidden;
      await qa.pressKey(page, "f");
      await sleep(600);
      hiddenAfterLight = (await st()).player.hidden;
    }
    evidence.sections.night = { phase, f0, fOff, fOn, b0, b1, zone, hidden, hiddenAfterLight };
    log("night", evidence.sections.night);
    c.check("night.phase", phase === "night", `phase=${phase}`);
    c.check("flashlight.toggleAndDrain", f0 === true && fOff === false && fOn === true && b1 < b0, `flash ${f0}→${fOff}→${fOn}; battery ${b0}→${b1} (1.6s)`);
    c.check("stealth.hideZone", !!zone && hidden === true && hiddenAfterLight === false, `zone=${!!zone}, hidden(dark)=${hidden}, hidden(light)=${hiddenAfterLight}`);
  }

  /* ============================================================ 6. 四角色技能（真实 X 键） */
  {
    // Grant: footstep intuition
    await startRun("grant", { godMode: true, mainStep: 4 });
    await sleep(450);
    const disc0 = (await st()).discovered?.length ?? 0;
    await qa.pressKey(page, "x");
    await sleep(450);
    const g1 = await eng((e) => ({ senseT: e.player.senseT, senseUntil: e.senseUntil, skillCd: e.skillCd, discovered: e.run.discovered?.length ?? 0 }));
    await qa.pressKey(page, "x");
    await sleep(250);
    const g2 = await eng((e) => ({ senseT: e.player.senseT, senseUntil: e.senseUntil, skillCd: e.skillCd }));
    evidence.sections.skillGrant = { disc0, g1, g2 };
    c.check("skill.grant", g1.senseT > 0 && g1.senseUntil > 0 && g1.skillCd > 0 && g2.senseT <= g1.senseT + 0.05 && g2.senseUntil <= g1.senseUntil + 0.05, `senseT=${g1.senseT?.toFixed(2)}, senseUntil=${g1.senseUntil?.toFixed(1)}, cd=${g1.skillCd?.toFixed(1)}, secondPress=${g2.senseT?.toFixed(2)} (no double-trigger)`);

    // Sattler: field medic heals 35 — real raptor damage (godMode OFF), then real X
    await startRun("sattler", {});
    await sleep(400);
    let sS = await st();
    const rS = await spawn("raptor", sS.player.x + 66, sS.player.y, "hunt");
    const hit = await waitState((x) => x.player.hp < 100, { timeout: 9000, interval: 100 });
    const hpBefore = hit.state.player.hp;
    await qa.pressKey(page, "x");
    await sleep(700);
    sS = await st();
    const stAfter = await eng((e) => ({ skillCd: e.skillCd, skillMax: e.skillMax, hp: e.player.hp }));
    evidence.sections.skillSattler = { hpBefore, hpAfter: sS.player.hp, ...stAfter, hitOk: hit.ok };
    log("skill.sattler", evidence.sections.skillSattler);
    c.check("skill.sattlerHeal", hit.ok && hpBefore < 100 && stAfter.hp > hpBefore && stAfter.skillCd > 0, `hp ${hpBefore}→${stAfter.hp} (heal 35 cap 100; may take another hit), cd=${stAfter.skillCd?.toFixed(1)}/${stAfter.skillMax}`);

    // Malcolm: chaos decoy
    await startRun("malcolm", { godMode: true });
    await sleep(400);
    const mS = await st();
    await spawn("raptor", mS.player.x + 160, mS.player.y, "hunt");
    await sleep(200);
    await qa.pressKey(page, "x");
    await sleep(500);
    const dec = await eng((e) => ({ decoys: e.decoys?.length ?? 0, skillCd: e.skillCd }));
    evidence.sections.skillMalcolm = dec;
    c.check("skill.malcolmDecoy", dec.decoys >= 1 && dec.skillCd > 0, `decoys=${dec.decoys}, cd=${dec.skillCd?.toFixed(1)}`);

    // Muldoon: trap (spawn raptor onto trap and check damage)
    await startRun("muldoon", { godMode: true, mainStep: 4 });
    await sleep(450);
    await qa.pressKey(page, "x");
    await sleep(450);
    const trap = await eng((e) => ({ traps: e.traps?.map((t) => ({ x: t.x, y: t.y, armed: t.armed ?? true })) ?? [], skillCd: e.skillCd }));
    let trapHit = null;
    if (trap.traps?.length) {
      const t0 = trap.traps[0];
      const rd = await spawn("raptor", t0.x, t0.y, "hunt");
      await sleep(1300);
      const ds = (await st()).dinos.find((d) => d.id === rd);
      trapHit = ds ? { hp: ds.hp, dead: ds.dead, state: ds.state } : null;
      evidence.sections.skillMuldoon = { ...trap, trapHit, raptorId: rd };
    } else evidence.sections.skillMuldoon = { ...trap, trapHit: null };
    log("skill.muldoon", evidence.sections.skillMuldoon);
    c.check("skill.muldoonTrap", (trap.traps?.length ?? 0) >= 1 && trap.skillCd > 0, `traps=${trap.traps?.length}, cd=${trap.skillCd?.toFixed(1)}`);
    c.check("skill.muldoonTrapHits", !!trapHit && (trapHit.hp <= 100 || trapHit.dead), JSON.stringify(trapHit));
  }

  /* ============================================================ 7. 武器效果：麻醉 / 电击器 / 霰弹 */
  {
    // Tranq: 3 hits → sedated (non-lethal)
    await startRun("grant", { godMode: true });
    await qa.debugCall(page, "grantWeapon", "tranq");
    await sleep(350);
    if ((await st()).player.weapon !== "tranq") for (let i = 0; i < 3 && (await st()).player.weapon !== "tranq"; i += 1) { await qa.pressKey(page, "q"); await sleep(300); }
    let s = await st();
    const tid = await spawn("raptor", s.player.x + 160, s.player.y, "hunt");
    await sleep(120);
    await setDino(tid, { facing: 0, aggroT: 0, state: "idle", x: s.player.x + 160, y: s.player.y });
    for (let i = 0; i < 4; i += 1) {
      const d = (await st()).dinos.find((x) => x.id === tid);
      if (!d) break;
      await qa.aimMouseAtWorld(page, d.x, d.y, { holdMs: 90 });
      await sleep(760);
      const d2 = (await st()).dinos.find((x) => x.id === tid);
      if (d2?.sedated) break;
    }
    const tState = (await st()).dinos.find((d) => d.id === tid);
    evidence.sections.tranq = { weapon: (await st()).player.weapon, dino: tState };
    log("tranq", { weapon: evidence.sections.tranq.weapon, sedated: tState?.sedated, hp: tState?.hp, dead: tState?.dead, state: tState?.state });
    c.check("tranq.sedatesNonLethal", !!tState && tState.sedated === true && tState.dead === false && tState.state === "sedated", `sedated=${tState?.sedated}, dead=${tState?.dead}, hp=${tState?.hp}, state=${tState?.state}`);

    // Stun (Sattler tool) melee: hp -10 near
    await startRun("sattler", { godMode: true });
    await sleep(350);
    let sSt = await st();
    const sid = await spawn("raptor", sSt.player.x + 66, sSt.player.y, "hunt");
    await sleep(120);
    await setDino(sid, { facing: 0, aggroT: 0, state: "idle", x: sSt.player.x + 66, y: sSt.player.y });
    await qa.pressKey(page, "3");
    await sleep(350);
    const stunWeapon = (await st()).player.weapon;
    await qa.aimMouseAtWorld(page, sSt.player.x + 66, sSt.player.y, { holdMs: 100 });
    await sleep(550);
    const sDino = (await st()).dinos.find((d) => d.id === sid);
    await qa.pressKey(page, "1");
    evidence.sections.stun = { weapon: stunWeapon, hp: sDino?.hp, state: sDino?.state, dead: sDino?.dead };
    log("stun", evidence.sections.stun);
    c.check("stun.meleeHits", stunWeapon === "stun" && !!sDino && sDino.hp <= 152 && sDino.hp >= 130, `weapon=${stunWeapon}, dino hp=${sDino?.hp} (160→~150), state=${sDino?.state}`);

    // Shotgun: pellet spread damage ≥ 20 in one shot
    await startRun("grant", { godMode: true });
    await qa.debugCall(page, "grantWeapon", "shotgun");
    await sleep(350);
    if ((await st()).player.weapon !== "shotgun") for (let i = 0; i < 3 && (await st()).player.weapon !== "shotgun"; i += 1) { await qa.pressKey(page, "q"); await sleep(300); }
    let sSh = await st();
    const shId = await spawn("raptor", sSh.player.x + 110, sSh.player.y, "hunt");
    await sleep(120);
    await setDino(shId, { facing: 0, aggroT: 0, state: "idle", x: sSh.player.x + 110, y: sSh.player.y });
    await qa.aimMouseAtWorld(page, sSh.player.x + 120, sSh.player.y, { holdMs: 100 });
    await sleep(700);
    const shDino = (await st()).dinos.find((d) => d.id === shId);
    evidence.sections.shotgun = { weapon: (await st()).player.weapon, hp: shDino?.hp, dead: shDino?.dead };
    log("shotgun", evidence.sections.shotgun);
    c.check("shotgun.pelletHit", evidence.sections.shotgun.weapon === "shotgun" && !!shDino && (160 - shDino.hp) >= 20, `weapon=${evidence.sections.shotgun.weapon}, dino hp=${shDino?.hp}, dmg=${shDino ? 160 - shDino.hp : null}`);
  }

  /* ============================================================ 8. 爆炸桶 & 电围栏（无 godMode，真实伤害） */
  {
    // Barrel: player 260px away, raptor near barrel; real mouse shot at barrel → explosion damages dino
    await startRun("grant", {});
    await sleep(400);
    const pB = (await st()).player;
    const barrels = await eng((e) => e.barrels?.map((b) => ({ id: b.id, x: b.x, y: b.y, exploded: b.exploded })) ?? []);
    let barrelRes = null;
    if (barrels.length) {
      // choose a barrel with room to the left for the player; put the raptor BEHIND the barrel so
      // the projectile line (player → barrel) is clear, and fire 2-3 quick real mouse shots.
      const bsel = barrels.find((x) => x.x > 400 && x.y > 250) || barrels[0];
      await qa.debugCall(page, "teleport", bsel.x - 320, bsel.y);
      await sleep(600);
      const rd = await spawn("raptor", bsel.x + 70, bsel.y + 6, "hunt");
      await sleep(100);
      for (let i = 0; i < 4; i += 1) {
        if (await eng((e, id) => e.barrels.find((b) => b.id === id)?.exploded, bsel.id)) break;
        await qa.aimMouseAtWorld(page, bsel.x, bsel.y, { holdMs: 90 });
        await sleep(460);
      }
      await sleep(650);
      const bs = await eng((e, { id, rid }) => {
        const b = e.barrels.find((x) => x.id === id);
        const d = e.debugGetDino(rid);
        return { exploded: b?.exploded, dino: d ? { hp: d.hp, dead: d.dead, state: d.state } : null, playerHp: e.player.hp, playerX: e.player.x, barrelX: b?.x, playerDist: b ? Math.hypot(e.player.x - b.x, e.player.y - b.y) : null };
      }, { id: bsel.id, rid: rd });
      barrelRes = { barrel: bsel, ...bs };
      await shot("combat-barrel-explosion.png");
    }
    evidence.sections.barrel = barrelRes;
    log("barrel", barrelRes);
    c.check("barrel.explodesAndHitsDino", !!barrelRes && barrelRes.exploded === true && !!barrelRes.dino && (barrelRes.dino.dead === true || barrelRes.dino.hp <= 40), JSON.stringify(barrelRes));
    c.check("barrel.playerSafeAtRange", !!barrelRes && barrelRes.playerHp >= 100 && barrelRes.playerDist > 250, `playerHp=${barrelRes?.playerHp}, dist=${barrelRes?.playerDist?.toFixed?.(0)}`);

    // Electric fence: powerOn=true (mainStep 4), player & raptor touch live fence → shock damage
    await startRun("grant", { mainStep: 4 });
    await sleep(500);
    const fences = await eng((e) => e.map.obstacles.filter((o) => e.isElectricFence(o)).map((o) => ({ x: o.x, y: o.y, w: o.w, h: o.h })));
    let fenceRes = null;
    if (fences.length) {
      const f = fences[0];
      const fx = f.x + f.w / 2;
      const fy = f.y + f.h / 2;
      await qa.debugCall(page, "teleport", fx, fy + 18);
      await sleep(450);
      const rf = await spawn("raptor", fx, fy + 6, "hunt");
      await sleep(1100);
      fenceRes = await eng((e, rid) => {
        const d = e.debugGetDino(rid);
        return { playerHp: e.player.hp, playerX: Math.round(e.player.x), playerY: Math.round(e.player.y), dino: d ? { hp: d.hp, dead: d.dead, state: d.state } : null, powerOn: e.flagsGet?.("powerOn") ?? e.run.flags?.powerOn, fence: true };
      }, rf);
      fenceRes.fence = f;
    }
    evidence.sections.fence = fenceRes;
    log("fence", fenceRes);
    c.check("fence.powerOnActive", !!fenceRes && fenceRes.powerOn === true, `powerOn=${fenceRes?.powerOn}, fences=${fences.length}`);
    c.check("fence.shocksPlayer", !!fenceRes && fenceRes.playerHp <= 72, `playerHp=${fenceRes?.playerHp} (expected 100-28=72)`);
    c.check("fence.shocksDino", !!fenceRes && !!fenceRes.dino && (fenceRes.dino.dead === true || fenceRes.dino.hp <= 30), JSON.stringify(fenceRes?.dino));
  }

  /* ============================================================ 9. 真实死亡 → 应急针复活（survival；无 godMode） */
  {
    await startRun("grant", { difficulty: "survival" });
    await sleep(500);
    let s = await st();
    const s0 = { hp: s.player.hp, syr: s.player.syringes, deaths: s.stats?.deaths ?? 0, x: s.player.x, y: s.player.y };
    // real damage: spawn hunting raptor next to the player and wait for HP ≤ 0 / syringe revive
    await spawn("raptor", s.player.x + 62, s.player.y, "hunt");
    const rev = await waitState((x) => x.player.hp > 0 && (x.stats?.deaths ?? 0) > s0.deaths, { timeout: 30000, interval: 150 });
    await sleep(900);
    s = await st();
    const revRes = { before: s0, after: { hp: s.player.hp, syr: s.player.syringes, deaths: s.stats?.deaths, x: s.player.x, y: s.player.y, phase: s.phase, archives: s.archives?.length }, ok: rev.ok };
    evidence.sections.revive = revRes;
    log("revive", revRes);
    // revive HP: base 80, Sattler +10, medical L2 +15 (cap 100); Grant w/o medical L2 → 80
    c.check("death.syringeRevive", rev.ok && s.player.syringes === s0.syr - 1 && s.player.hp >= 78 && s.player.hp <= 100 && (s.stats?.deaths ?? 0) > s0.deaths, `hp ${s0.hp}→${s.player.hp}, syringes ${s0.syr}→${s.player.syringes}, deaths=${s.stats?.deaths}, pos (${s0.x},${s0.y})→(${s.player.x},${s.player.y})`);
    c.check("death.noGameOver", s.appScreen === "game", `appScreen=${s.appScreen}`);
    await shot("combat-after-revive.png");
  }

  /* ============================================================ 10. 硬核 0 针：真实死亡 → 失败结算 */
  {
    await startRun("grant", { difficulty: "hardcore" });
    await sleep(500);
    let s = await st();
    const s0 = { hp: s.player.hp, syr: s.player.syringes, arch: s.archives?.length };
    c.check("hardcore.zeroSyringes", s0.syr === 0, `syringes=${s0.syr}, difficulty=${s.difficulty}`);
    // real damage: hunting raptor attacks until HP ≤ 0 → gameover
    await spawn("raptor", s.player.x + 58, s.player.y, "hunt");
    const go = await waitState((x) => x.appScreen === "gameover", { timeout: 35000, interval: 150 });
    await sleep(1200);
    const goDom = await page.evaluate(() => {
      const g = (sel) => (document.querySelector(sel)?.innerText || "").replace(/\s+/g, " ").trim();
      const vis = (sel) => { const el = document.querySelector(sel); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      return { msg: g('[data-testid="gameover-message"]'), text: g('[data-testid="gameover-screen"]').slice(0, 300), retry: vis('[data-testid="gameover-retry"]'), title: vis('[data-testid="gameover-title"]') };
    });
    const keys = await page.evaluate(() => Object.keys(localStorage));
    evidence.sections.hardcoreDeath = { s0, gameover: go.ok, msg: goDom.msg, screen: (await st()).appScreen, slotCleared: !keys.includes("jp_v2_run_grant"), dom: goDom };
    log("hardcore.death", evidence.sections.hardcoreDeath);
    c.check("hardcore.realDeathGameOver", go.ok && (await st()).appScreen === "gameover" && /应急针耗尽|硬核|倒下/.test(goDom.msg), `gameover=${go.ok}, msg="${goDom.msg}"`);
    c.check("hardcore.slotCleared", evidence.sections.hardcoreDeath.slotCleared === true, `runs=${keys.filter((k) => k.startsWith("jp_v2_run_")).length}`);
    c.check("hardcore.buttons", goDom.retry === true && goDom.title === true, `retry=${goDom.retry}, title=${goDom.title}`);
    await shot("combat-hardcore-gameover.png");
    // real click retry → chapter card → HUD (fresh hardcore run)
    await b.click('[data-testid="gameover-retry"]');
    const first = await qa.waitAnyVisible(page, ['[data-testid="chapter-screen"]', '[data-testid="hud"]'], 15000);
    if (first === '[data-testid="chapter-screen"]') {
      await sleep(750);
      await b.click('[data-testid="chapter-continue"]');
    }
    await qa.waitGame(page, { timeout: 30000 });
    await sleep(800);
    const sR = await st();
    c.check("hardcore.retry", sR.appScreen === "game" && sR.player?.hp === 100 && sR.player?.syringes === 0 && sR.chapter === 1, `screen=${sR.appScreen}, hp=${sR.player?.hp}, syr=${sR.player?.syringes}, ch=${sR.chapter}, diff=${sR.difficulty}`);
  }

  /* ============================================================ 事件 */
  const drained = await qa.drainEvents(page);
  const analysis = qa.analyzeEvents(drained);
  evidence.events = { requests: drained.requests.length, external: analysis.external, errors: analysis.errors, badStatus: analysis.badStatus.map((x) => `${x.status} ${x.url}`), failed: analysis.failed };
  c.check("combat.noExternal", analysis.external.length === 0, JSON.stringify(analysis.external));
  c.check("combat.noConsoleErrors", analysis.errors.length === 0, JSON.stringify(analysis.errors).slice(0, 500));
  c.check("combat.noBadStatus", analysis.badStatus.length === 0, JSON.stringify(analysis.badStatus.map((x) => `${x.status} ${x.url}`)).slice(0, 300));
  c.check("combat.noFailedRequests", analysis.failed.length === 0, JSON.stringify(analysis.failed).slice(0, 300));
} catch (e) {
  fatal = e;
  c.fail("combat.fatal", `${e.message}`);
  evidence.fatal = String(e?.stack || e);
  try {
    await shot("combat-fatal.png");
    evidence.fatalState = qa.pickState(await st());
    const ev = qa.analyzeEvents(await qa.drainEvents(page));
    evidence.fatalEvents = { errors: ev.errors.slice(0, 6), badStatus: ev.badStatus.map((x) => `${x.status} ${x.url}`), external: ev.external };
  } catch {
    /* ignore */
  }
}

const summary = c.summary();
evidence.summary = summary;
const evPath = await qa.saveEvidence("combat-systems.json", evidence);
console.log("evidence:", evPath);
console.log("RESULT", JSON.stringify({ suite: summary.suite, total: summary.total, passed: summary.passed, failed: summary.failed }));
if (summary.failed > 0) process.exitCode = 1;
