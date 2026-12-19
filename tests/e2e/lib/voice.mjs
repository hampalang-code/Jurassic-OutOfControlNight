/**
 * Voice-over QA helpers for《侏罗纪公园：失控之夜》.
 *
 * Independent observability (does not rely solely on app debug):
 *  - Inject an in-page probe BEFORE the app loads:
 *      * fetch wrapper: records every voice asset fetch (`voice/...`), status, bytes, timing.
 *      * AudioContext wrapper: tracks decodeAudioData success/failure and every
 *        AudioBufferSourceNode start/stop/ended + buffer duration (voice-like = non-looping,
 *        duration >= 0.8s; music is oscillator/scheduler based, noise beds are looped/short).
 *  - App debug (confirmed by lead):
 *      `window.__JP_DEBUG__.getState().audio` → { muted, volume, voiceEnabled, voicePlaying, voiceKey }
 *      `window.__JP_DEBUG__.audioDebug()` → engine debug() with `voice:{enabled,playing,key,loaded,pending,failed,ducked,lastError}`
 *      `window.__JP_DEBUG__.setVoiceEnabled(bool)`, `.stopVoice()`, `.getState().meta.voice`.
 *  - Manifest (Node side): public/voice/manifest.json (keys, source, durationMs, group, radio, speaker).
 */
import fs from "node:fs/promises";
import path from "node:path";
import * as qa from "./qa.mjs";

export const VOICE_PROBE_SOURCE = `(() => {
  try {
    if (window.__qaVoice) return;
    const probe = (window.__qaVoice = {
      fetched: [],
      sources: [],
      decodesOk: 0,
      decodesFail: 0,
      fetchErrors: [],
      installedAt: Date.now(),
    });
    // --- fetch wrapper (voice assets only) ---
    try {
      const origFetch = window.fetch ? window.fetch.bind(window) : null;
      if (origFetch) {
        window.fetch = function (input, init) {
          let url = '';
          try { url = typeof input === 'string' ? input : input && input.url ? input.url : String(input); } catch (e) {}
          const isVoice = /(^|\\/)voice\\/[^?#]+/.test(url);
          if (!isVoice) return origFetch(input, init);
          const rec = { url, t: Date.now(), status: null, ok: null, bytes: null, doneT: null };
          probe.fetched.push(rec);
          return origFetch(input, init).then(
            (res) => {
              rec.status = res.status;
              rec.ok = res.ok;
              try {
                res.clone().arrayBuffer().then((buf) => { rec.bytes = buf.byteLength; rec.doneT = Date.now(); }).catch(() => {});
              } catch (e) {}
              return res;
            },
            (err) => {
              rec.error = String(err);
              probe.fetchErrors.push({ url, error: String(err) });
              throw err;
            },
          );
        };
      }
    } catch (e) {}
    // --- AudioContext wrapper ---
    try {
      const Orig = window.AudioContext || window.webkitAudioContext;
      if (Orig) {
        const Wrapped = function (...args) {
          const ctx = new Orig(...args);
          try { (probe.contexts || (probe.contexts = [])).push(ctx); } catch (e) {}
          return ctx;
        };
        Wrapped.prototype = Orig.prototype;
        try { Object.setPrototypeOf(Wrapped, Orig); } catch (e) {}
        window.AudioContext = Wrapped;
        if (window.webkitAudioContext) window.webkitAudioContext = Wrapped;

        const proto = Orig.prototype;
        if (proto.decodeAudioData && !proto.__qaVoiceDecode) {
          const origDecode = proto.decodeAudioData;
          proto.__qaVoiceDecode = true;
          proto.decodeAudioData = function (...args) {
            const p = origDecode.apply(this, args);
            if (p && typeof p.then === 'function') {
              return p.then(
                (buf) => {
                  probe.decodesOk += 1;
                  try { (probe.buffers || (probe.buffers = [])).push({ duration: buf.duration, length: buf.length, channels: buf.numberOfChannels, t: Date.now() }); } catch (e) {}
                  return buf;
                },
                (err) => {
                  probe.decodesFail += 1;
                  probe.decodeError = String(err);
                  throw err;
                },
              );
            }
            return p;
          };
        }
        if (proto.createBufferSource && !proto.__qaVoiceSource) {
          const origCreate = proto.createBufferSource;
          proto.__qaVoiceSource = true;
          proto.createBufferSource = function () {
            const node = origCreate.call(this);
            const rec = { t: Date.now(), startT: null, endT: null, stopT: null, duration: null, loop: false, loopSet: false, stopped: false, ended: false, error: null };
            try {
              const os = node.start.bind(node);
              const op = node.stop.bind(node);
              node.start = function (...a) {
                rec.startT = Date.now();
                try { rec.duration = node.buffer ? node.buffer.duration : null; } catch (e) {}
                try { rec.loop = !!node.loop; rec.loopSet = true; } catch (e) {}
                try { return os(...a); } catch (e) { rec.error = String(e); throw e; }
              };
              node.stop = function (...a) {
                rec.stopT = Date.now();
                rec.stopped = true;
                if (rec.loopSet && !rec.loop) rec.voiceLike = true;
                try { return op(...a); } catch (e) { rec.stopError = String(e); }
              };
              if (typeof node.addEventListener === 'function') {
                node.addEventListener('ended', () => {
                  rec.ended = true;
                  rec.endT = Date.now();
                });
              }
            } catch (e) {}
            probe.sources.push(rec);
            return node;
          };
        }
      }
    } catch (e) {}
    // --- rAF sampler: lets QA relate wall-clock to game clock ---
    // session.update() clamps dt to 0.05s per frame, so below ~20fps game time
    // (HUD radio countdown, cooldowns) runs slower than wall clock. The sampler
    // records per-frame deltas so timing assertions can be evaluated in game
    // time and the measured speed reported.
    try {
      let last = performance.now();
      const frames = [];
      probe.frames = frames;
      const tick = (now) => {
        const d = Math.max(0, now - last);
        last = now;
        frames.push({ t: Date.now(), d });
        if (frames.length > 3000) frames.splice(0, frames.length - 3000);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    } catch (e) {}
  } catch (e) {}
})();`;

/** Install the voice probe BEFORE navigating (persists across reloads in this page). */
export async function installVoiceProbe(page) {
  await page.cdp("Page.addScriptToEvaluateOnNewDocument", { source: VOICE_PROBE_SOURCE });
}

/** Read the in-page voice probe state (sources started/stopped/ended, fetches, decodes). */
export async function readVoiceProbe(page) {
  return page.evaluate(() => {
    const p = window.__qaVoice;
    if (!p) return null;
    const now = Date.now();
    const sources = p.sources || [];
    const voiceSources = sources.filter((s) => s.startT && !s.loop && (s.duration == null || s.duration >= 0.8));
    const active = voiceSources.filter((s) => !s.ended && !(s.stopped && s.stopT && s.stopT <= now));
    return {
      fetched: p.fetched || [],
      fetchErrors: p.fetchErrors || [],
      decodesOk: p.decodesOk || 0,
      decodesFail: p.decodesFail || 0,
      decodeError: p.decodeError || null,
      sources: sources.map((s) => ({ ...s })),
      voiceSources: voiceSources.map((s) => ({ ...s })),
      activeVoiceCount: active.length,
      activeVoices: active.map((s) => ({ duration: s.duration, startT: s.startT })),
      contexts: (p.contexts || []).length,
      now,
    };
  });
}

/** Reset the voice probe's counters (for "no new playback" assertions). */
export async function resetVoiceProbe(page) {
  await page.evaluate(() => {
    const p = window.__qaVoice;
    if (!p) return;
    p.fetched = [];
    p.sources = [];
    p.fetchErrors = [];
    p.decodesOk = 0;
    p.decodesFail = 0;
    p.decodeError = null;
  });
}

/** Wait until the in-page probe shows a new voice-like source started after `since`. */
export async function waitProbeSource(page, { since = 0, minDuration = 0.8, timeout = 8000, count = 1 } = {}) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const pr = await readVoiceProbe(page);
    const hits = (pr?.voiceSources || []).filter((s) => s.startT > since && (s.duration ?? 0) >= minDuration);
    if (hits.length >= count) return { ok: true, probe: pr, hits };
    await qa.sleep(90);
  }
  return { ok: false, probe: await readVoiceProbe(page), hits: [] };
}

/** Wait until the in-page probe shows no active voice-like source. */
export async function waitProbeSilent(page, { timeout = 5000, quietMs = 250 } = {}) {
  const deadline = Date.now() + timeout;
  let quietSince = Date.now();
  while (Date.now() < deadline) {
    const pr = await readVoiceProbe(page);
    if (!pr || pr.activeVoiceCount === 0) {
      if (Date.now() - quietSince >= quietMs) return { ok: true, probe: pr };
    } else {
      quietSince = Date.now();
    }
    await qa.sleep(90);
  }
  return { ok: false, probe: await readVoiceProbe(page) };
}

/** Read app debug: flattened state + audio flags + engine audioDebug() (tolerant to shape). */
export async function readVoiceState(page) {
  return page.evaluate(() => {
    const dbg = window.__JP_DEBUG__;
    if (!dbg) return { ok: false, error: "no __JP_DEBUG__" };
    let state = null;
    try {
      state = dbg.getState?.() ?? null;
    } catch (e) {
      state = { error: String(e) };
    }
    let audioDebug = null;
    try {
      audioDebug = typeof dbg.audioDebug === "function" ? dbg.audioDebug() : null;
    } catch (e) {
      audioDebug = { error: String(e) };
    }
    const audio = state?.audio ?? {};
    const v = audioDebug?.voice ?? {};
    const merged = {
      enabled: v.enabled ?? audio.voiceEnabled ?? null,
      playing: v.playing ?? audio.voicePlaying ?? null,
      key: v.key ?? audio.voiceKey ?? null,
      ducked: v.ducked ?? audioDebug?.music?.ducked ?? audioDebug?.ducked ?? null,
      loaded: v.loaded ?? null,
      pending: v.pending ?? null,
      failed: v.failed ?? null,
      lastError: v.lastError ?? null,
      ctxState: audioDebug?.ctxState ?? null,
      muted: audioDebug?.muted ?? audio.muted ?? null,
      volume: audioDebug?.volume ?? audio.volume ?? null,
      metaVoice: state?.meta?.voice ?? null,
      metaMuted: state?.meta?.muted ?? null,
      metaVolume: state?.meta?.volume ?? null,
      screen: state?.screen ?? null,
      uiScreen: state?.uiScreen ?? null,
      paused: state?.paused ?? null,
      sessionMode: state?.session?.mode ?? null,
    };
    return { ok: true, state, audioDebug, merged };
  });
}

/** Wait until merged voice state satisfies predicate; returns last snapshot. */
export async function waitVoiceState(page, predicate, { timeout = 8000, interval = 100, label = "voice state" } = {}) {
  const deadline = Date.now() + timeout;
  let last = null;
  while (Date.now() < deadline) {
    last = await readVoiceState(page);
    try {
      if (last?.ok && predicate(last.merged, last)) return last;
    } catch {
      /* ignore predicate errors */
    }
    await qa.sleep(interval);
  }
  return last;
}

/** Wait until voice is playing (optionally with a key containing a token). */
export async function waitVoicePlaying(page, { keyIncludes = null, timeout = 10000 } = {}) {
  return waitVoiceState(
    page,
    (m) => m.playing === true && (keyIncludes == null || (m.key || "").includes(keyIncludes)),
    { timeout, label: `voice playing${keyIncludes ? ` (${keyIncludes})` : ""}` },
  );
}

/** Wait until voice is not playing. */
export async function waitVoiceStopped(page, { timeout = 8000, allowNull = true } = {}) {
  return waitVoiceState(page, (m) => m.playing === false || (allowNull && m.playing == null && m.key == null), { timeout, label: "voice stopped" });
}

/** Load public/voice/manifest.json (tolerant to wrapper shape) for expected durations/keys. */
export async function loadVoiceManifest() {
  const root = qa.ROOT;
  const jsonPath = path.join(root, "public", "voice", "manifest.json");
  let raw;
  try {
    raw = await fs.readFile(jsonPath, "utf8");
  } catch {
    return { ok: false, error: `manifest not found: ${jsonPath}`, clips: {}, bySource: new Map(), byKey: new Map(), stats: null };
  }
  const json = JSON.parse(raw);
  const clips = json.clips ?? json.VOICE_CLIPS ?? json;
  const bySource = new Map();
  const byKey = new Map();
  for (const [key, clip] of Object.entries(clips)) {
    if (!clip || typeof clip !== "object" || !clip.file) continue;
    byKey.set(key, { key, ...clip });
    if (clip.source) bySource.set(clip.source, { key, ...clip });
  }
  return { ok: true, json, clips, bySource, byKey, stats: json.stats ?? json.VOICE_STATS ?? null, cast: json.cast ?? json.VOICE_CAST ?? null };
}

/** Find a clip by exact source, key, or a predicate. */
export function findClip(manifest, { source = null, key = null, match = null } = {}) {
  if (!manifest?.ok) return null;
  if (key && manifest.byKey.has(key)) return manifest.byKey.get(key);
  if (source && manifest.bySource.has(source)) return manifest.bySource.get(source);
  if (match) {
    for (const [k, clip] of Object.entries(manifest.clips)) {
      if (match(k, clip)) return { key: k, ...clip };
    }
  }
  return null;
}

/** List voice asset basenames fetched so far (from probe). */
export function fetchedVoiceNames(probe) {
  return (probe?.fetched || []).map((f) => {
    try {
      return decodeURIComponent(new URL(f.url, "http://x/").pathname);
    } catch {
      return f.url;
    }
  });
}

/**
 * Compute wall vs game-clock stats over [from, to] (epoch ms) from the rAF sampler.
 * game = Σ min(50ms, frameDelta) mirrors session.update()'s `dt = min(0.05, …)` clamp.
 * speed < 1 means the page is running below ~20fps and game timers stretch vs wall clock.
 */
export async function gameStats(page, from, to) {
  return page.evaluate(
    ([a, b]) => {
      const p = window.__qaVoice;
      const frames = (p?.frames || []).filter((f) => f.t >= a && f.t <= b + 60);
      let real = 0;
      let game = 0;
      for (const f of frames) {
        real += f.d;
        game += Math.min(50, f.d);
      }
      return { frames: frames.length, real: Math.round(real), game: Math.round(game), speed: real > 0 ? Number((game / real).toFixed(3)) : 1 };
    },
    [from, to],
  );
}

/** Choose the cut timestamp of a probe source: prefer sync stopT (ended events can lag under load). */
export function cutTime(source) {
  if (!source) return null;
  if (source.stopped && source.stopT) return source.stopT;
  if (source.ended && source.endT) return source.endT;
  return null;
}

export { qa };
