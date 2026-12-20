/**
 * v2.0 QA harness for ego-browser nodejs scripts (independent of v1.1 tests/e2e/**).
 *
 * Usage inside an ego-browser script:
 *   const { pathToFileURL } = await import("node:url");
 *   const qa = await import(pathToFileURL("/Users/adon/.../tests/v2/lib/qa.mjs").href);
 *   const task = await qa.openSpace();
 *   const page = task.page("p1");
 *
 * Servers (confirmed with lead):
 *   - 5174 = QA integration server, no HMR (`./scripts/pnpm qa:v2`) → DEFAULT BASE
 *   - 5175 = vite dev used by art/UI previews (not for timed QA)
 *   - 4174 = v2 preview (`build:v2` + `preview:v2`, dist-v2)
 *   - 4173 = final build preview (dist), switched at the very end
 * 5175/4174/4173 can be probed with qa.probeServers().
 *
 * Notes:
 *  - Device emulation overrides do NOT reliably persist across rounds; call applyViewport() at the
 *    start of every round before interacting.
 *  - Scripts do not inherit shell env vars; absolute paths only.
 *  - This file is plain ESM, imported dynamically by ego-browser's Node runtime.
 */

export const ROOT = "/Users/adon/Documents/hampalang-code/恐龙乱斗";
export const BASES = {
  integration: "http://127.0.0.1:5174",
  dev: "http://127.0.0.1:5175",
  preview: "http://127.0.0.1:4174",
  final: "http://127.0.0.1:4173",
};
// Optional QA base override (ego scripts do not inherit shell env): write a URL to /tmp/v2-qa-base.txt
// e.g. `echo http://127.0.0.1:4173 > /tmp/v2-qa-base.txt` to run the same suites against the final build.
// (5174 shares the browser origin with other agents' manual pages → localStorage can be overwritten;
// 4173/4174 are dedicated preview origins and are preferred for persistence/meta assertions.)
export let BASE = BASES.integration;
try {
  const _fs = await import("node:fs");
  const _override = _fs.readFileSync("/tmp/v2-qa-base.txt", "utf8").trim();
  if (/^http:\/\/127\.0\.0\.1:\d+$/.test(_override)) BASE = _override;
} catch {
  /* no override file */
}
export const PREVIEW_BASE = BASES.preview;
export const ARTIFACTS = `${ROOT}/artifacts/qa-v2`;
export const SHOTS = `${ROOT}/docs/screenshots`;
export const SPACE_NAME = "jp-qa-v2";

export function setBase(url) {
  BASE = url;
  return BASE;
}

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

/** Probe the known local servers; returns reachable ones. */
export async function probeServers() {
  const out = {};
  for (const [name, url] of Object.entries(BASES)) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 1500);
      const res = await fetch(url + "/", { signal: ctrl.signal });
      clearTimeout(timer);
      out[name] = { url, status: res.status, ok: res.ok };
    } catch {
      out[name] = { url, status: 0, ok: false };
    }
  }
  return out;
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
    vp.width > vp.height ? { type: "landscapePrimary", angle: 90 } : { type: "portraitPrimary", angle: 0 };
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

/** Enable diagnostics: console/exception events + network events. */
export async function instrument(page) {
  try {
    await page.cdp("egoAutomated.disable");
  } catch {
    /* ignore if already disabled */
  }
  await page.cdp("Runtime.enable");
  await page.cdp("Network.enable");
  try {
    await page.cdp("Log.enable");
  } catch {
    /* optional */
  }
  try {
    await page.cdp("Page.enable");
  } catch {
    /* optional */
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

/** Screenshot helper. dir relative to project root, e.g. "artifacts/qa-v2/shots" or "docs/screenshots". */
export async function shot(page, name, { dir = "artifacts/qa-v2/shots", fullPage = false, clip, retries = 2 } = {}) {
  const safeDir = dir.startsWith("/") ? dir : `${ROOT}/${dir}`;
  const path = `${safeDir}/${name}`;
  const opts = { path };
  if (fullPage) opts.fullPage = true;
  if (clip) opts.clip = clip;
  let lastErr = null;
  for (let i = 0; i <= retries; i += 1) {
    try {
      await page.screenshot(opts);
      return path;
    } catch (e) {
      lastErr = e;
      // Heavy procedural art can starve the compositor; wait for a frame and retry once/twice.
      await sleep(1000 + i * 800);
    }
  }
  console.warn(`[qa] screenshot failed after ${retries + 1} attempts: ${name}: ${String(lastErr?.message || lastErr).slice(0, 140)}`);
  return path;
}

/** Viewport info + page info. */
export async function pageInfo(page) {
  return page.info();
}

/** Scroll an element into the viewport if it is (partly) outside. */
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

/** What element is actually on top at a selector's center? Used for occlusion / hit-target QA. */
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
        chain.push({
          tag: cur.tagName,
          id: cur.id || null,
          testid: cur.getAttribute?.("data-testid") || null,
          cls: (cur.className && String(cur.className).slice(0, 60)) || null,
        });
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
 * Drag a virtual stick (v2: `[data-testid="touch-stick-move"]` / `[data-testid="touch-stick-aim"]`,
 * which use pointer events; CDP touch generates pointer events under touch emulation).
 * dir: { x, y } screen coords (+x right, +y down; up = negative y). Magnitude <= 1.
 */
export async function stick(page, selector, dir, holdMs = 600, { id = 2, release = true } = {}) {
  const r = await getRect(page, selector);
  if (!r.visible) throw new Error(`stick not visible: ${selector}`);
  const len = Math.hypot(dir.x, dir.y) || 1;
  const mag = Math.min(1, Math.hypot(dir.x, dir.y));
  const radius = Math.min(r.w, r.h) * 0.36;
  const dx = (dir.x / len) * mag * radius;
  const dy = (dir.y / len) * mag * radius;
  await page.cdp("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: r.cx, y: r.cy, id, radiusX: 10, radiusY: 10, force: 1 }],
  });
  await sleep(50);
  const steps = 6;
  for (let i = 1; i <= steps; i += 1) {
    await page.cdp("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: r.cx + (dx * i) / steps, y: r.cy + (dy * i) / steps, id, radiusX: 10, radiusY: 10, force: 1 }],
    });
    await sleep(16);
  }
  await sleep(holdMs);
  if (release) {
    await page.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(60);
  }
  return { rect: r, offset: { x: dx, y: dy }, end: { x: r.cx + dx, y: r.cy + dy } };
}

/**
 * Hold up to two sticks simultaneously with real touch points (move + aim/fire).
 * Each item: { selector, dir, id }. All points stay down for holdMs, then release.
 */
export async function sticks(page, items, holdMs = 700) {
  const points = [];
  for (const it of items) {
    const r = await getRect(page, it.selector);
    if (!r.visible) throw new Error(`stick not visible: ${it.selector}`);
    const len = Math.hypot(it.dir.x, it.dir.y) || 1;
    const mag = Math.min(1, Math.hypot(it.dir.x, it.dir.y));
    const radius = Math.min(r.w, r.h) * 0.36;
    points.push({
      start: { x: r.cx, y: r.cy },
      end: { x: r.cx + (it.dir.x / len) * mag * radius, y: r.cy + (it.dir.y / len) * mag * radius },
      id: it.id ?? 2,
    });
  }
  const tp = (p) => ({ x: p.x, y: p.y, id: p.id, radiusX: 10, radiusY: 10, force: 1 });
  await page.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points.map((p) => tp(p.start)) });
  await sleep(60);
  for (let i = 1; i <= 6; i += 1) {
    await page.cdp("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: points.map((p) => tp({ x: p.start.x + ((p.end.x - p.start.x) * i) / 6, y: p.start.y + ((p.end.y - p.start.y) * i) / 6, id: p.id })),
    });
    await sleep(16);
  }
  await sleep(holdMs);
  await page.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(60);
  return points;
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

/** Keyboard helpers. key names: "w","a","s","d","j","e","k","Space","Escape","Enter","Shift","ArrowUp",... */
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

/** Discard buffered CDP events (e.g. console history replayed from a previous document on Runtime.enable). */
export async function flushEvents(page) {
  try {
    return await page.events();
  } catch {
    return [];
  }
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
 * URL allowlist for "no external network requests": only http(s)/ws(s) non-loopback hosts count.
 * Browser-internal schemes (chrome://, data:, blob:, about:, file:) are ignored.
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

/** Snapshot of visible testids + canvas + viewport + storage keys + overflow (for evidence & debugging). */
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
      scroll: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, cw: document.documentElement.clientWidth, ch: document.documentElement.clientHeight },
      activeElement: document.activeElement ? `${document.activeElement.tagName}${document.activeElement.getAttribute?.("data-testid") ? `[${document.activeElement.getAttribute("data-testid")}]` : ""}` : null,
    };
  });
}

/** Horizontal overflow / document scroll vs viewport. */
export async function overflow(page) {
  return page.evaluate(() => {
    const de = document.documentElement;
    return {
      x: de.scrollWidth - innerWidth,
      y: de.scrollHeight - innerHeight,
      sw: de.scrollWidth,
      sh: de.scrollHeight,
      iw: innerWidth,
      ih: innerHeight,
    };
  });
}

/** Debug hook helpers — v2 `window.__JP_DEBUG__` API (see docs/V2_DESIGN.md §9 + src/v2/main.ts). */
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

/** Call a debug hook method, e.g. debugCall(page, "teleport", 100, 200). */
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
export async function waitDebug(page, timeout = 20000) {
  await page.waitForFunction(() => !!window.__JP_DEBUG__, undefined, { timeout, polling: 100 });
  return true;
}

/** Read `__JP_DEBUG__.getState()` (returns null if not ready). */
export async function v2State(page) {
  return page.evaluate(() => {
    try {
      return window.__JP_DEBUG__?.getState?.() ?? null;
    } catch (e) {
      return { error: String(e) };
    }
  });
}

/** Current app screen ('title' | 'select' | 'prologue' | 'chapter' | 'game' | 'ending' | 'gameover' | 'loading'). */
export async function appScreen(page) {
  return page.evaluate(() => {
    try {
      return window.__JP_DEBUG__?.getState?.()?.appScreen ?? window.__JP_DEBUG__?.getScreen?.() ?? null;
    } catch {
      return null;
    }
  });
}

/** Wait for a specific app screen. */
export async function waitScreen(page, screen, timeout = 20000) {
  await page.waitForFunction(
    (want) => {
      try {
        const s = window.__JP_DEBUG__?.getState?.()?.appScreen ?? window.__JP_DEBUG__?.getScreen?.();
        return s === want;
      } catch {
        return false;
      }
    },
    screen,
    { timeout, polling: 100 },
  );
  return true;
}

/** Wait for boot: debug hook installed + title screen (or given screen) visible. */
export async function waitAppReady(page, { timeout = 40000, screen = "title", selector = '[data-testid="title-start"]' } = {}) {
  await waitDebug(page, timeout);
  await waitScreen(page, screen, timeout);
  if (selector) await waitVisible(page, selector, timeout);
  return true;
}

/** Wait for the title screen. */
export async function waitTitle(page, timeout = 20000) {
  await waitScreen(page, "title", timeout);
  await waitVisible(page, '[data-testid="title-start"]', timeout);
  return true;
}

/** Wait for select screen. */
export async function waitSelect(page, timeout = 15000) {
  await waitScreen(page, "select", timeout);
  await waitVisible(page, '[data-testid="select-start"]', timeout);
  return true;
}

/** Wait for in-game HUD (engine running, app screen 'game'). */
export async function waitGame(page, { timeout = 25000 } = {}) {
  await waitScreen(page, "game", timeout);
  await waitVisible(page, '[data-testid="hud"]', timeout);
  await page.waitForFunction(
    () => {
      try {
        const s = window.__JP_DEBUG__?.getState?.();
        return !!s && s.player && s.appScreen === "game";
      } catch {
        return false;
      }
    },
    undefined,
    { timeout, polling: 100 },
  );
  return true;
}

/** Wait for ending screen. */
export async function waitEnding(page, timeout = 20000) {
  await waitScreen(page, "ending", timeout);
  return true;
}

/** Wait for game-over screen. */
export async function waitGameOver(page, timeout = 20000) {
  await waitScreen(page, "gameover", timeout);
  return true;
}

/** Wait until predicate on getState() holds; returns last state. */
export async function waitState(page, predicate, { timeout = 15000, interval = 100 } = {}) {
  const deadline = Date.now() + timeout;
  let last = null;
  while (Date.now() < deadline) {
    last = await v2State(page);
    try {
      if (last && predicate(last)) return last;
    } catch {
      /* ignore predicate errors */
    }
    await sleep(interval);
  }
  return last;
}

/** Read all interactables (id, x, y, active) from the running engine. */
export async function listInteractables(page) {
  return debugCall(page, "listInteractables");
}

/** Audio snapshot via `__JP_DEBUG__.audioDebug()` + getState().audio. */
export async function audioState(page) {
  return page.evaluate(() => {
    let dbg = null;
    try {
      dbg = window.__JP_DEBUG__?.audioDebug?.() ?? null;
    } catch (e) {
      dbg = { error: String(e) };
    }
    let st = null;
    try {
      st = window.__JP_DEBUG__?.getState?.() ?? null;
    } catch {
      /* ignore */
    }
    const voice = dbg?.voice ?? {};
    const a = st?.audio ?? {};
    return {
      dbg,
      merged: {
        enabled: voice.enabled ?? a.voiceEnabled ?? null,
        playing: voice.playing ?? a.voicePlaying ?? null,
        key: voice.key ?? a.voiceKey ?? null,
        ducked: voice.ducked ?? null,
        loaded: voice.loaded ?? a.loaded ?? null,
        pending: voice.pending ?? null,
        failed: voice.failed ?? null,
        lastError: voice.lastError ?? null,
        manifest: voice.manifest ?? a.manifest ?? null,
        ctxState: dbg?.ctxState ?? a.ctxState ?? null,
        unlocked: dbg?.unlocked ?? a.unlocked ?? null,
        muted: dbg?.muted ?? null,
        volume: dbg?.volume ?? null,
      },
    };
  });
}

/** Wait until voice state satisfies predicate (uses audioState). */
export async function waitVoice(page, predicate, { timeout = 12000, interval = 100 } = {}) {
  const deadline = Date.now() + timeout;
  let last = null;
  while (Date.now() < deadline) {
    last = await audioState(page);
    try {
      if (last?.merged && predicate(last.merged, last)) return last;
    } catch {
      /* ignore */
    }
    await sleep(interval);
  }
  return last;
}

/** Convert world coords → client pixels via the live renderer (for real mouse aim at a world target). */
export async function worldToClient(page, x, y) {
  return page.evaluate(
    ({ x, y }) => {
      const e = window.__JP_DEBUG__?.getEngine?.();
      const r = e?.renderer;
      if (!r || typeof r.worldToScreen !== "function") return null;
      return r.worldToScreen(x, y);
    },
    { x, y },
  );
}

/** Move the real mouse to a world position and (optionally) hold left button to fire. */
export async function aimMouseAtWorld(page, x, y, { holdMs = 0, moveDelay = 30 } = {}) {
  const c = await worldToClient(page, x, y);
  if (!c) throw new Error("worldToClient unavailable (renderer/camera not ready)");
  await page.mouse.move(c.x, c.y, { steps: 3 });
  await sleep(moveDelay);
  if (holdMs > 0) {
    await page.mouse.down();
    await sleep(holdMs);
    await page.mouse.up();
    await sleep(60);
  }
  return c;
}

/** Mouse move to a client pixel position. */
export async function mouseMove(page, x, y, { steps = 3 } = {}) {
  await page.mouse.move(x, y, { steps });
  await sleep(30);
}

/** Simple debug-state diff helper for evidence. */
export function pickState(s) {
  if (!s) return null;
  return {
    appScreen: s.appScreen,
    modal: s.modal,
    character: s.character,
    difficulty: s.difficulty,
    chapter: s.chapter,
    phase: s.phase,
    mainStep: s.mainStep,
    objective: s.objective,
    player: s.player,
    hp: s.player?.hp,
    stamina: s.player?.stamina,
    syringes: s.syringes ?? s.player?.syringes,
    weapon: s.player?.weapon,
    ammo: s.player?.ammo,
    killCount: s.totalKills,
    kills: s.kills,
    trexKilled: s.trexKilled,
    archives: s.archives,
    nodes: s.nodes,
    sideQuests: s.sideQuests,
    npcs: s.npcs,
    baseOpen: s.baseOpen,
    paused: s.paused,
    screen: s.screen,
    endingKey: s.endingKey,
    meta: s.meta,
    voice: s.audio,
    dinos: s.dinos?.length,
  };
}

/** Simple assertion recorder with clear PASS/FAIL output and a summary. */
export function createChecker(suiteName) {
  const results = [];
  const startedAt = Date.now();
  const check = (id, cond, detail = "") => {
    const ok = !!cond;
    results.push({ id, ok, detail });
    console.log(`${ok ? "PASS" : "FAIL"} [${id}]${detail ? ` — ${detail}` : ""}`);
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

/** Write a JSON evidence file under artifacts/qa-v2/logs (or another dir). */
export async function saveEvidence(name, data, { dir = "artifacts/qa-v2/logs" } = {}) {
  const fs = await import("node:fs/promises");
  const safeDir = dir.startsWith("/") ? dir : `${ROOT}/${dir}`;
  await fs.mkdir(safeDir, { recursive: true });
  const path = `${safeDir}/${name}`;
  await fs.writeFile(path, JSON.stringify(data, null, 2), "utf8");
  return path;
}
