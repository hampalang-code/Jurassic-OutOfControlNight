/**
 * Capability probe for the QA toolchain (ego-browser only).
 * Run:  ego-browser nodejs < tests/e2e/probe.mjs
 *
 * Validates on tests/e2e/fixtures/probe.html:
 *  - viewport presets desktop 1440x900 / phone 844x390 / phoneLarge 932x430 / portrait 390x844
 *  - keyboard events (w/a/s/d/j/Space/e/k/Escape)
 *  - real CDP touch tap + joystick drag on mobile viewport
 *  - screenshots, hit-testing, CDP console/network capture
 */
const { pathToFileURL } = await import("node:url");
const qa = await import(pathToFileURL("/Users/adon/Documents/hampalang-code/恐龙乱斗/tests/e2e/lib/qa.mjs").href);

const task = await qa.openSpace();
const page = task.page("p1");
const c = qa.createChecker("toolchain-probe");
const evidence = {};

// ---------- Desktop 1440x900 ----------
await qa.applyViewport(page, "desktop");
await qa.instrument(page);
await qa.gotoGame(page, { path: "/tests/e2e/fixtures/probe.html" });
await page.waitForFunction(() => window.__probe && window.__probe.events.length > 0, undefined, { timeout: 8000 });
let st = await qa.pageState(page);
evidence.desktop = st;
c.check("probe.desktop.viewport", st.viewport.w === 1440 && st.viewport.h === 900, `got ${st.viewport.w}x${st.viewport.h}@${st.viewport.dpr}`);
c.check("probe.desktop.noTouch", st.touch === false, `ontouchstart=${st.touch}`);

await page.keyboard.down("w");
await page.keyboard.down("j");
await page.keyboard.press("Space");
await page.keyboard.press("e");
await page.keyboard.down("k");
await page.keyboard.up("k");
await page.keyboard.up("j");
await page.keyboard.up("w");
await page.keyboard.press("Escape");
await qa.sleep(120);
const deskEvents = await page.evaluate(() => window.__probe.events.map((e) => ({ type: e.type, detail: e.detail })));
evidence.desktop.events = deskEvents;
const dk = deskEvents.filter((e) => e.type === "keydown").map((e) => e.detail);
for (const expected of ["w", "j", " ", "e", "k", "Escape"]) {
  c.check(`probe.desktop.key.${JSON.stringify(expected)}`, dk.includes(expected), `keydowns=${JSON.stringify(dk)}`);
}
c.check("probe.desktop.keysReleased", (await page.evaluate(() => [...window.__probe.keysDown])).length === 0, "all keys released");
await qa.shot(page, "probe-desktop-1440x900.png", { dir: "artifacts/qa/explore" });

// ---------- Phone 844x390 touch ----------
await qa.applyViewport(page, "phone");
await page.reload({ waitUntil: "load" });
await page.waitForFunction(() => window.__probe && window.__probe.events.length > 0, undefined, { timeout: 8000 });
st = await qa.pageState(page);
evidence.phone = st;
c.check("probe.phone.viewport", st.viewport.w === 844 && st.viewport.h === 390, `got ${st.viewport.w}x${st.viewport.h}@${st.viewport.dpr}`);
c.check("probe.phone.touch", st.touch === true, "ontouchstart present");
const hit = await qa.hitTest(page, "#btn");
c.check("probe.phone.hitBtn", hit.hit?.tag === "DIV" || hit.hit?.chain?.some((n) => n.id === "btn"), `top=${JSON.stringify(hit.hit?.chain?.[0])}`);
await qa.tapSelector(page, "#btn");
await qa.sleep(120);
const tapEvents = await page.evaluate(() => window.__probe.events.filter((e) => e.type.startsWith("btn:")).map((e) => e.type + ":" + JSON.stringify(e.detail)));
evidence.phone.tapEvents = tapEvents;
c.check("probe.phone.touchTap", tapEvents.some((e) => e.startsWith("btn:pointerdown")) && tapEvents.some((e) => e.startsWith("btn:touchend")) && tapEvents.some((e) => e.startsWith("btn:click")), JSON.stringify(tapEvents));

const jr = await qa.joystick(page, { x: 1, y: -1 }, 700, { selector: "#pad" });
evidence.phone.joystick = jr;
const padEvents = await page.evaluate(() => window.__probe.events.filter((e) => e.type.startsWith("pad:")).map((e) => ({ type: e.type, detail: e.detail })));
evidence.phone.padEvents = padEvents;
const moves = padEvents.filter((e) => e.type === "pad:move");
c.check("probe.phone.joystickMoves", moves.length >= 3 && padEvents.some((e) => e.type === "pad:up"), `moves=${moves.length}`);
const lastMove = moves[moves.length - 1]?.detail;
c.check("probe.phone.joystickDirection", !!lastMove && lastMove.x > 0.3 && lastMove.y > 0.3, `lastAxis=${JSON.stringify(lastMove)}`);
await qa.shot(page, "probe-mobile-844x390.png", { dir: "artifacts/qa/explore" });

// ---------- PhoneLarge 932x430 ----------
await qa.applyViewport(page, "phoneLarge");
await page.reload({ waitUntil: "load" });
await page.waitForFunction(() => window.__probe && window.__probe.events.length > 0, undefined, { timeout: 8000 });
st = await qa.pageState(page);
evidence.phoneLarge = st;
c.check("probe.phoneLarge.viewport", st.viewport.w === 932 && st.viewport.h === 430, `got ${st.viewport.w}x${st.viewport.h}@${st.viewport.dpr}`);
c.check("probe.phoneLarge.touch", st.touch === true, "ontouchstart present");

// ---------- Portrait 390x844 ----------
await qa.applyViewport(page, "portrait");
await page.reload({ waitUntil: "load" });
await page.waitForFunction(() => window.__probe && window.__probe.events.length > 0, undefined, { timeout: 8000 });
st = await qa.pageState(page);
evidence.portrait = st;
c.check("probe.portrait.viewport", st.viewport.w === 390 && st.viewport.h === 844, `got ${st.viewport.w}x${st.viewport.h}@${st.viewport.dpr}`);

// ---------- CDP events: console / network / exceptions ----------
const drained = await qa.drainEvents(page);
const analysis = qa.analyzeEvents(drained);
evidence.network = {
  requestCount: drained.requests.length,
  urls: [...new Set(drained.requests.map((r) => r.url))],
  external: analysis.external,
  errors: analysis.errors,
  badStatus: analysis.badStatus,
  failed: analysis.failed,
};
c.check("probe.network.noExternal", analysis.external.length === 0, `external=${JSON.stringify(analysis.external)}`);
c.check("probe.console.noErrors", analysis.errors.length === 0, `errors=${JSON.stringify(analysis.errors)}`);

const summary = c.summary();
evidence.summary = summary;
const evPath = await qa.saveEvidence("probe.json", evidence);
console.log("evidence:", evPath);
console.log("RESULT", JSON.stringify({ suite: summary.suite, total: summary.total, passed: summary.passed, failed: summary.failed }));
