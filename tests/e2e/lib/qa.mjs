/**
 * QA harness shared helpers for ego-browser nodejs scripts.
 *
 * Usage inside an ego-browser script:
 *   const { pathToFileURL } = await import("node:url");
 *   const qa = await import(pathToFileURL("/Users/adon/.../tests/e2e/lib/qa.mjs").href);
 *   const task = await qa.openSpace();
 *   const page = task.page("p1");
 *
 * Notes for ego-browser:
 *  - Device emulation overrides do NOT reliably persist across rounds; call applyViewport() at the
 *    start of every round before interacting.
 *  - The script does not inherit shell env vars; everything is absolute here.
 *  - This file is plain ESM, imported dynamically by ego-browser's Node runtime.
 */

export const ROOT = "/Users/adon/Documents/hampalang-code/恐龙乱斗";
export const BASE = "http://127.0.0.1:5174";
export const PREVIEW_BASE = "http://127.0.0.1:4173";
export const ARTIFACTS = `${ROOT}/artifacts/qa`;
export const SHOTS = `${ROOT}/docs/screenshots`;
export const SPACE_NAME = "jp-qa";

/** Viewport presets. touch=true also enables CDP touch emulation (5 points). */
export const VIEWPORTS = {
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false, touch: false },
  phone: { width: 844, height: 390, deviceScaleFactor: 3, mobile: true, touch: true },
  phoneLarge: { width: 932, height: 430, deviceScaleFactor: 3, mobile: true, touch: true },
  portrait: { width: 390, height: 844, deviceScaleFactor: 3, mobile: true, touch: true },
};

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Open the shared QA task space (create/claim/use). Keeps the page alive across rounds. */
export async function openSpace() {
  const spaces = await listTaskSpaces();
  const entry = spaces.find((s) => s.name === SPACE_NAME);
  if (!entry) return createTaskSpace(SPACE_NAME);
  if (entry.ownership === "user") return claimTaskSpace(SPACE_NAME);
  if (entry.ownership === "agentDelegatedToUser") return takeOverTaskSpace(SPACE_NAME);
  return useTaskSpace(SPACE_NAME);
}

/** Apply a viewport preset (or raw metrics object) + touch emulation. Must be re-run each round. */
export async function applyViewport(page, nameOrMetrics = "desktop") {
  const vp = typeof nameOrMetrics === "string" ? VIEWPORTS[nameOrMetrics] : nameOrMetrics;
  if (!vp) throw new Error(`unknown viewport preset: ${nameOrMetrics}`);
  const orientation =
    vp.width > vp.height
      ? { type: "landscapePrimary", angle: 90 }
      : { type: "portraitPrimary", angle: 0 };
  await page.cdp("Emulation.setDeviceMetricsOverride", {
    width: vp.width,
    height: vp.height,
    deviceScaleFactor: vp.deviceScaleFactor ?? 1,
    mobile: !!vp.mobile,
    screenWidth: vp.width,
    screenHeight: vp.height,
    screenOrientation: orientation,
  });
  // maxTouchPoints must be 1..16; omit it entirely when disabling touch.
  await page.cdp("Emulation.setTouchEmulationEnabled", vp.touch ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
  try {
    await page.cdp("Emulation.setEmitTouchEventsForMouse", {
      enabled: !!vp.touch,
      configuration: vp.touch ? "mobile" : "desktop",
    });
  } catch {
    // Older/newer CDP builds may not support this; dispatchTouchEvent still works.
  }
  return vp;
}

/**
 * Enable diagnostics: console/exception events + network events.
 * egoAutomated.disable is required for Runtime.consoleAPICalled to be delivered.
 */
export async function instrument(page) {
  try {
    await page.cdp("egoAutomated.disable");
  } catch {
    // ignore if already disabled
  }
  await page.cdp("Runtime.enable");
  await page.cdp("Network.enable");
  try {
    await page.cdp("Log.enable");
  } catch {
    // Log domain optional
  }
  try {
    await page.cdp("Page.enable");
  } catch {
    // optional
  }
}

/** Navigate to the game (or another URL) and wait for the load event. */
export async function gotoGame(page, { base = BASE, query = "", path = "/", waitUntil = "load" } = {}) {
  const url = `${base}${path}${query ? (query.startsWith("?") ? query : `?${query}`) : ""}`;
  await page.goto(url, { waitUntil });
  return url;
}

/** Clear localStorage/sessionStorage and reload (or navigate) to a clean state. */
export async function resetStorage(page, { base = BASE, query = "", path = "/" } = {}) {
  try {
    await page.evaluate(() => {
      try {
        localStorage.clear();
        sessionStorage.clear();
      } catch {
        /* ignore */
      }
    });
  } catch {
    // page may be about:blank
  }
  return gotoGame(page, { base, query, path });
}

/** Read localStorage keys/values (parsed JSON when possible). */
export async function readStorage(page) {
  return page.evaluate(() => {
    const out = {};
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      let value = localStorage.getItem(key);
      try {
        value = JSON.parse(value);
      } catch {
        /* keep string */
      }
      out[key] = value;
    }
    return out;
  });
}

/** Screenshot helper. dir relative to project root, e.g. "artifacts/qa/title" or "docs/screenshots". */
export async function shot(page, name, { dir = "artifacts/qa", fullPage = false, clip } = {}) {
  const safeDir = dir.startsWith("/") ? dir : `${ROOT}/${dir}`;
  const path = `${safeDir}/${name}`;
  const opts = { path };
  if (fullPage) opts.fullPage = true;
  if (clip) opts.clip = clip;
  await page.screenshot(opts);
  return path;
}

/** Viewport info + page info (ego page.info() also reports viewport). */
export async function pageInfo(page) {
  const info = await page.info();
  return info;
}

/**
 * Scroll an element into the viewport if it is (partly) outside — needed for tall screens
 * such as the ending screen or pause archive list before real mouse/touch input or hit tests.
 */
export async function ensureInView(page, selector) {
  const scrolled = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return false;
    const r = el.getBoundingClientRect();
    if (r.top < 2 || r.left < 2 || r.bottom > innerHeight - 2 || r.right > innerWidth - 2) {
      el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
      return true;
    }
    return false;
  }, selector);
  if (scrolled) await sleep(260);
  return scrolled;
}

/** Bounding rect + hit-test info for a selector. */
export async function getRect(page, selector) {
  const r = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const b = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return {
      x: b.x,
      y: b.y,
      w: b.width,
      h: b.height,
      cx: b.x + b.width / 2,
      cy: b.y + b.height / 2,
      visible: b.width > 0 && b.height > 0 && s.display !== "none" && s.visibility !== "hidden" && parseFloat(s.opacity || "1") > 0.01,
    };
  }, selector);
  if (!r) throw new Error(`element not found: ${selector}`);
  return r;
}

/** Check visibility of a selector (returns bool). */
export async function isVisible(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return false;
    const b = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return b.width > 0 && b.height > 0 && s.display !== "none" && s.visibility !== "hidden" && parseFloat(s.opacity || "1") > 0.01;
  }, selector);
}

/** Wait until selector is present and visibly rendered. */
export async function waitVisible(page, selector, timeout = 12000) {
  await page.waitForFunction(
    (sel) => {
      const el = document.querySelector(sel);
      if (!el) return false;
      const b = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return b.width > 0 && b.height > 0 && s.display !== "none" && s.visibility !== "hidden" && parseFloat(s.opacity || "1") > 0.01;
    },
    selector,
    { timeout, polling: 80 },
  );
  return true;
}

/** Wait until selector is gone or hidden. */
export async function waitHidden(page, selector, timeout = 12000) {
  await page.waitForFunction(
    (sel) => {
      const el = document.querySelector(sel);
      if (!el) return true;
      const b = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return b.width === 0 || b.height === 0 || s.display === "none" || s.visibility === "hidden" || parseFloat(s.opacity || "1") <= 0.01;
    },
    selector,
    { timeout, polling: 80 },
  );
  return true;
}

/** Wait until any of the selectors is visible; resolves with the selector that appeared. */
export async function waitAnyVisible(page, selectors, timeout = 15000) {
  const list = Array.isArray(selectors) ? selectors : [selectors];
  await page.waitForFunction(
    (sels) =>
      sels.some((sel) => {
        const el = document.querySelector(sel);
        if (!el) return false;
        const b = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return b.width > 0 && b.height > 0 && s.display !== "none" && s.visibility !== "hidden" && parseFloat(s.opacity || "1") > 0.01;
      }),
    list,
    { timeout, polling: 80 },
  );
  for (const sel of list) {
    if (await isVisible(page, sel)) return sel;
  }
  return list[0];
}

/**
 * What element is actually on top at a selector's center? Used for occlusion / hit-target QA.
 * Returns { hit, isSelf, isDescendant, selector, rect }.
 */
export async function hitTest(page, selector, { scroll = true } = {}) {
  if (scroll) await ensureInView(page, selector);
  const r = await getRect(page, selector);
  const hit = await page.evaluate(
    ({ x, y }) => {
      const el = document.elementFromPoint(x, y);
      if (!el) return null;
      const chain = [];
      let cur = el;
      while (cur && chain.length < 6) {
        chain.push({ tag: cur.tagName, id: cur.id || null, testid: cur.getAttribute?.("data-testid") || null, cls: (cur.className && String(cur.className).slice(0, 60)) || null });
        cur = cur.parentElement;
      }
      return { chain, testid: el.getAttribute?.("data-testid") || null, tag: el.tagName };
    },
    { x: r.cx, y: r.cy },
  );
  return { selector, rect: r, hit };
}

/** Raw touch tap at CSS coordinates (real touch event stream through CDP). */
export async function touchTapAt(page, x, y, { holdMs = 60, id = 1 } = {}) {
  await page.cdp("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y, id, radiusX: 8, radiusY: 8, force: 1 }],
  });
  await sleep(holdMs);
  await page.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(60);
}

/** Tap an element by selector using real touch events (mobile). */
export async function tapSelector(page, selector, opts = {}) {
  await ensureInView(page, selector);
  const r = await getRect(page, selector);
  if (!r.visible) throw new Error(`cannot tap invisible element: ${selector}`);
  await touchTapAt(page, r.cx, r.cy, opts);
  return r;
}

/** Press and hold an element with touch (mobile), then release. */
export async function holdSelector(page, selector, holdMs = 500, { id = 1 } = {}) {
  await ensureInView(page, selector);
  const r = await getRect(page, selector);
  if (!r.visible) throw new Error(`cannot hold invisible element: ${selector}`);
  await page.cdp("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: r.cx, y: r.cy, id, radiusX: 8, radiusY: 8, force: 1 }],
  });
  await sleep(holdMs);
  await page.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(60);
  return r;
}

/**
 * Drag the virtual joystick from its center in a direction and hold for holdMs.
 * dir: { x, y } in screen coords (+x right, +y down; up = negative y). Magnitude <= 1.
 */
export async function joystick(page, dir, holdMs = 600, { selector = '[data-testid="joystick"]', id = 2 } = {}) {
  const r = await getRect(page, selector);
  if (!r.visible) throw new Error(`joystick not visible: ${selector}`);
  const len = Math.hypot(dir.x, dir.y) || 1;
  const mag = Math.min(1, Math.hypot(dir.x, dir.y));
  const radius = Math.min(r.w, r.h) * 0.36;
  const dx = (dir.x / len) * mag * radius;
  const dy = (dir.y / len) * mag * radius;
  const start = { x: r.cx, y: r.cy, id };
  await page.cdp("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ ...start, radiusX: 10, radiusY: 10, force: 1 }],
  });
  await sleep(60);
  const steps = 6;
  for (let i = 1; i <= steps; i += 1) {
    await page.cdp("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: r.cx + (dx * i) / steps, y: r.cy + (dy * i) / steps, id, radiusX: 10, radiusY: 10, force: 1 }],
    });
    await sleep(16);
  }
  await sleep(holdMs);
  await page.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(60);
  return { rect: r, offset: { x: dx, y: dy } };
}

/** Hold a touch touchpoint at a selector while another action happens (e.g. joystick + attack). */
export async function touchDownAt(page, selector, { id = 3 } = {}) {
  const r = await getRect(page, selector);
  await page.cdp("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: r.cx, y: r.cy, id, radiusX: 8, radiusY: 8, force: 1 }],
  });
  return r;
}
export async function touchUpAt(page, selector, { id = 3 } = {}) {
  const r = await getRect(page, selector);
  await page.cdp("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: r.cx, y: r.cy, id, radiusX: 8, radiusY: 8, force: 1 }],
  });
  await page.cdp("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x: r.cx + 1, y: r.cy + 1, id, radiusX: 8, radiusY: 8, force: 1 }],
  });
  await page.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  return r;
}

/** Real mouse click at element center (desktop). */
export async function mouseClickSelector(page, selector, { label } = {}) {
  await ensureInView(page, selector);
  const r = await getRect(page, selector);
  if (!r.visible) throw new Error(`cannot click invisible element: ${selector}`);
  await page.mouse.click(r.cx, r.cy, label ? { label } : undefined);
  await sleep(120);
  return r;
}

/** Keyboard helpers. key names: "w","a","s","d","j","e","k","Space","Escape","Enter","ArrowUp",... */
export async function pressKey(page, key, { delay = 60 } = {}) {
  await page.keyboard.press(key);
  await sleep(delay);
}

export async function holdKey(page, key, holdMs = 500) {
  await page.keyboard.down(key);
  await sleep(holdMs);
  await page.keyboard.up(key);
}

export async function keyDown(page, key) {
  await page.keyboard.down(key);
}
export async function keyUp(page, key) {
  await page.keyboard.up(key);
}

/** Press a key repeatedly (for menus / dialogue advance). */
export async function tapKey(page, key, times = 1, { interval = 180, delay = 60 } = {}) {
  for (let i = 0; i < times; i += 1) {
    await page.keyboard.press(key);
    await sleep(interval);
  }
  await sleep(delay);
}

/** Drain buffered CDP events and summarize network/console/exception activity. */
export async function drainEvents(page) {
  const raw = await page.events();
  const summary = {
    rawCount: raw.length,
    requests: [],
    responses: [],
    ws: [],
    consoleAll: [],
    consoleErrors: [],
    consoleWarnings: [],
    exceptions: [],
    logErrors: [],
    failed: [],
    badStatus: [],
    external: [],
  };
  const byId = new Map();
  for (const ev of raw) {
    const p = ev.params || {};
    switch (ev.method) {
      case "Network.requestWillBeSent": {
        const req = { id: p.requestId, url: p.request?.url || "", method: p.request?.method || "GET", type: p.type || "", initiator: p.initiator?.type || "" };
        summary.requests.push(req);
        if (req.id) byId.set(req.id, req);
        break;
      }
      case "Network.responseReceived": {
        const res = { id: p.requestId, url: p.response?.url || byId.get(p.requestId)?.url || "", status: p.response?.status ?? 0, mimeType: p.response?.mimeType || "", type: p.type || "" };
        summary.responses.push(res);
        if (res.status >= 400) summary.badStatus.push(res);
        break;
      }
      case "Network.loadingFailed": {
        const req = byId.get(p.requestId);
        summary.failed.push({ url: req?.url || p.requestId, error: p.errorText || "failed", type: p.type || "" });
        break;
      }
      case "Network.webSocketCreated": {
        summary.ws.push(p.url || "");
        break;
      }
      case "Runtime.consoleAPICalled": {
        const text = (p.args || [])
          .map((a) => {
            if (a.value !== undefined) return typeof a.value === "string" ? a.value : JSON.stringify(a.value);
            if (a.description !== undefined) return String(a.description);
            if (a.unserializableValue !== undefined) return String(a.unserializableValue);
            return "";
          })
          .join(" ");
        const item = { type: p.type || "log", text, at: new Date().toISOString() };
        summary.consoleAll.push(item);
        if (p.type === "error" || p.type === "assert") summary.consoleErrors.push(item);
        if (p.type === "warning") summary.consoleWarnings.push(item);
        break;
      }
      case "Runtime.exceptionThrown": {
        const d = p.exceptionDetails || {};
        summary.exceptions.push({
          text: d.text || "exception",
          description: d.exception?.description || "",
          url: d.url || "",
          line: d.lineNumber,
          column: d.columnNumber,
        });
        break;
      }
      case "Log.entryAdded": {
        const e = p.entry || {};
        if (e.level === "error") summary.logErrors.push({ text: e.text || "", url: e.url || "", source: e.source || "" });
        break;
      }
      default:
        break;
    }
  }
  return summary;
}

/**
 * URL allowlist for "no external network requests":
 *  - only http(s)/ws(s) URLs can be external app requests; browser-internal schemes
 *    (chrome://, chrome-extension://, devtools://, edge://, data:, blob:, about:, file:)
 *    are ignored (a fresh Page may start on chrome://new-tab-page before goto).
 *  - http(s)/ws(s) requests are local only when the hostname is loopback.
 */
export function isLocalUrl(url) {
  if (!url) return true;
  let u;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (!["http:", "https:", "ws:", "wss:"].includes(u.protocol)) return true;
  return ["127.0.0.1", "localhost", "[::1]", "::1"].includes(u.hostname);
}

/** Analyze drained events: external requests, errors, failures. */
export function analyzeEvents(events) {
  const external = [...events.requests.map((r) => r.url), ...events.ws].filter((u) => !isLocalUrl(u));
  const errors = [
    ...events.consoleErrors.map((c) => `console.error: ${c.text}`),
    ...events.exceptions.map((e) => `exception: ${e.text} ${e.description}`.trim()),
    ...events.logErrors.map((e) => `log.error: ${e.text}`),
  ];
  const warnings = events.consoleWarnings.map((c) => `console.warn: ${c.text}`);
  return {
    external,
    errors,
    warnings,
    failed: events.failed,
    badStatus: events.badStatus,
    ok: external.length === 0 && errors.length === 0 && events.badStatus.length === 0,
  };
}

/** Snapshot of visible testids + canvas + viewport + storage keys (for evidence & debugging). */
export async function pageState(page) {
  return page.evaluate(() => {
    const vis = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.display !== "none" && s.visibility !== "hidden" && parseFloat(s.opacity || "1") > 0.01;
    };
    const testids = [...document.querySelectorAll("[data-testid]")]
      .filter(vis)
      .map((el) => ({
        id: el.getAttribute("data-testid"),
        text: ((el.innerText || el.getAttribute("aria-label") || el.getAttribute("title") || "") + "").replace(/\s+/g, " ").trim().slice(0, 90),
        rect: (() => {
          const b = el.getBoundingClientRect();
          return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)];
        })(),
      }));
    const canvases = [...document.querySelectorAll("canvas")].map((c) => {
      const r = c.getBoundingClientRect();
      return { width: c.width, height: c.height, cssW: Math.round(r.width), cssH: Math.round(r.height) };
    });
    return {
      url: location.href,
      title: document.title,
      viewport: { w: innerWidth, h: innerHeight, dpr: devicePixelRatio },
      touch: "ontouchstart" in window,
      canvases,
      testids,
      debugKeys: window.__JP_DEBUG__ ? Object.keys(window.__JP_DEBUG__) : null,
      storageKeys: Object.keys(localStorage),
      scroll: {
        sw: document.documentElement.scrollWidth,
        sh: document.documentElement.scrollHeight,
        cw: document.documentElement.clientWidth,
        ch: document.documentElement.clientHeight,
      },
      activeElement: document.activeElement ? `${document.activeElement.tagName}${document.activeElement.getAttribute?.("data-testid") ? `[${document.activeElement.getAttribute("data-testid")}]` : ""}` : null,
    };
  });
}

/** Debug hook helpers — the exact shape of window.__JP_DEBUG__ is documented by the lead. */
export async function debugInfo(page) {
  return page.evaluate(() => {
    const d = window.__JP_DEBUG__;
    if (!d) return null;
    let state = null;
    try {
      state = typeof d.getState === "function" ? d.getState() : d.state ?? null;
    } catch (e) {
      state = { error: String(e) };
    }
    return { keys: Object.keys(d), state: state === undefined ? null : state };
  });
}

/** Call a debug hook method, e.g. debugCall(page, "teleportToNode", "grant", 2). */
export async function debugCall(page, method, ...args) {
  return page.evaluate(
    ({ method, args }) => {
      const d = window.__JP_DEBUG__;
      if (!d) throw new Error("window.__JP_DEBUG__ not available");
      const fn = d[method];
      if (typeof fn !== "function") throw new Error(`__JP_DEBUG__.${method} is not a function (have: ${Object.keys(d).join(", ")})`);
      return fn(...args);
    },
    { method, args },
  );
}

/** Wait until a debug hook is installed (game booted) or timeout. */
export async function waitDebug(page, timeout = 12000) {
  await page.waitForFunction(() => !!window.__JP_DEBUG__, undefined, { timeout, polling: 100 });
  return true;
}

/** Simple assertion recorder with clear PASS/FAIL output and a summary. */
export function createChecker(suiteName) {
  const results = [];
  const startedAt = Date.now();
  const check = (id, cond, detail = "") => {
    const ok = !!cond;
    results.push({ id, ok, detail });
    const line = `${ok ? "PASS" : "FAIL"} [${id}]${detail ? ` — ${detail}` : ""}`;
    console.log(line);
    return ok;
  };
  const fail = (id, detail = "") => check(id, false, detail);
  const pass = (id, detail = "") => check(id, true, detail);
  const summary = () => {
    const failed = results.filter((r) => !r.ok);
    console.log(`\n== ${suiteName}: ${results.length - failed.length}/${results.length} passed, ${failed.length} failed (${Math.round((Date.now() - startedAt) / 100) / 10}s) ==`);
    if (failed.length) {
      console.log("FAILED:");
      for (const f of failed) console.log(` - ${f.id}${f.detail ? `: ${f.detail}` : ""}`);
    }
    return { total: results.length, passed: results.length - failed.length, failed: failed.length, failures: failed, results, suite: suiteName, at: new Date().toISOString() };
  };
  return { check, fail, pass, results, summary };
}

/** Write a JSON evidence file under artifacts/qa/logs (or another dir). */
export async function saveEvidence(name, data, { dir = "artifacts/qa/logs" } = {}) {
  const fs = await import("node:fs/promises");
  const safeDir = dir.startsWith("/") ? dir : `${ROOT}/${dir}`;
  await fs.mkdir(safeDir, { recursive: true });
  const path = `${safeDir}/${name}`;
  await fs.writeFile(path, JSON.stringify(data, null, 2), "utf8");
  return path;
}
