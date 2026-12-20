/**
 * load-content.mjs — shape-tolerant loader for `src/v2/content/**`.
 *
 * The v2 narrative modules are owned by the narrative teammate and are still
 * being written while the voice pipeline is built. This loader imports the
 * individual content modules directly (Node ESM + `--experimental-strip-types`;
 * a tiny resolve hook also lets the modules use extensionless relative
 * imports such as `./ids`), locates the exported constants by a list of
 * accepted names, and normalises them into a single predictable object.
 *
 * It does NOT apply voice-pipeline rules (concatenation / normalization /
 * preload / file naming) — those live in export-spec.mjs and are re-implemented
 * independently in validate.mjs.
 *
 * Returns:
 *   {
 *     title, prologue, chapters, characters,
 *     script: { key: { speaker, text, radio?, group?, tts?, ... } },
 *     scriptOrder: string[],
 *     radio: { sequenceId: string[] },
 *     archives: ArchiveDef[],   // normalised: body is string[]
 *     nodes: NodeDef[],         // normalised: character/chapter/id/voiceKey/completeText
 *     endings: EndingDef[],     // normalised: character/tier/title/quote/body[]/voiceKey
 *     npcs, sideQuests, events,
 *     cast: { [speaker]: { speaker, voice, rate, pitch, role, note } },
 *     ids: { ...exports of src/v2/content/ids.ts },
 *     warnings: string[],
 *     sources: { [logicalName]: 'module.ts' | 'CONTENT' },
 *   }
 */
import { existsSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolvePath(HERE, '../../..');
/**
 * Content directory. Defaults to `src/v2/content`; `VOICE_V2_CONTENT_DIR`
 * (absolute or repo-relative) lets the dry-run / fixture tests point the
 * pipeline at a synthetic content pack without touching the real one.
 */
export const CONTENT_DIR = resolvePath(
  ROOT,
  process.env.VOICE_V2_CONTENT_DIR || 'src/v2/content',
);

/* --------------------------- TS resolve hook --------------------------- */
/* Let `import { X } from './ids'` inside src/v2/content resolve to ids.ts,
 * and let directory imports resolve to index.ts. Registered once, before any
 * content module is dynamically imported. */
let hooksRegistered = false;
function ensureResolveHook() {
  if (hooksRegistered) return;
  hooksRegistered = true;
  try {
    registerHooks({
      resolve(specifier, context, nextResolve) {
        if (
          context.parentURL &&
          (specifier.startsWith('./') || specifier.startsWith('../')) &&
          !/\.[a-z0-9]+$/i.test(specifier)
        ) {
          const base = resolvePath(dirname(fileURLToPath(context.parentURL)), specifier);
          for (const cand of [`${base}.ts`, `${base}.mts`, `${base}.js`, `${base}.mjs`, resolvePath(base, 'index.ts')]) {
            if (existsSync(cand)) return { url: pathToFileURL(cand).href, shortCircuit: true };
          }
        }
        return nextResolve(specifier, context);
      },
    });
  } catch (error) {
    // Older Node versions: fall back to per-file imports without extensionless resolution.
    // eslint-disable-next-line no-console
    console.warn(`[load-content] resolve hook unavailable (${error.message}); extensionless content imports may fail`);
  }
}

/* ------------------------------ helpers ------------------------------ */
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const nonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;
const asStringArray = (v) => {
  if (Array.isArray(v)) return v.filter((x) => typeof x === 'string');
  if (typeof v === 'string') return [v];
  return [];
};
const CHAR_ORDER = ['grant', 'sattler', 'malcolm', 'muldoon'];
const ARCHIVE_ORDER = ['ch1-1', 'ch1-2', 'ch1-3', 'ch2-1', 'ch2-2', 'ch2-3', 'ch3-1', 'ch3-2', 'ch3-3'];
const TIER_ORDER = ['dawn', 'survivor'];

/**
 * Import a content module; returns its namespace or null. Records failures in
 * `errors` so the caller can print a useful diagnostic if a required export is
 * missing.
 */
async function tryImport(file, errors) {
  const abs = resolvePath(CONTENT_DIR, file);
  if (!existsSync(abs)) return null;
  try {
    return await import(pathToFileURL(abs).href);
  } catch (error) {
    errors.push(`${file}: ${String(error?.message ?? error).split('\n')[0]}`);
    return null;
  }
}

/** Pick the first defined export from a module (or the CONTENT pack). */
function pick(sources, names) {
  for (const [label, mod] of sources) {
    if (!mod) continue;
    for (const name of names) {
      if (mod[name] !== undefined) return { value: mod[name], from: `${label}:${name}` };
    }
  }
  return null;
}

/* ------------------------- normalisers ------------------------- */
function normalizeScript(raw, warnings) {
  const out = {};
  const order = [];
  if (Array.isArray(raw)) {
    raw.forEach((item, i) => {
      if (!isObj(item)) return;
      const key = item.key ?? item.id ?? item.scriptKey;
      if (!nonEmptyString(key)) {
        warnings.push(`SCRIPT[${i}] has no key/id — skipped`);
        return;
      }
      if (key in out) {
        warnings.push(`SCRIPT key duplicated: ${key} — later entry skipped`);
        return;
      }
      out[key] = item;
      order.push(key);
    });
  } else if (isObj(raw)) {
    for (const [key, item] of Object.entries(raw)) {
      if (!isObj(item)) {
        warnings.push(`SCRIPT.${key} is not an object — skipped`);
        continue;
      }
      if (key in out) continue;
      out[key] = item;
      order.push(key);
    }
  }
  return { script: out, scriptOrder: order };
}

function normalizeRadio(raw, warnings) {
  const out = {};
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!isObj(item)) continue;
      const id = item.id ?? item.key ?? item.sequence;
      const keys = item.keys ?? item.lines ?? item.scriptKeys ?? item.sequenceKeys;
      if (!nonEmptyString(id) || !Array.isArray(keys)) {
        warnings.push(`RADIO entry without id/keys — skipped`);
        continue;
      }
      out[id] = keys.filter((k) => typeof k === 'string');
    }
  } else if (isObj(raw)) {
    for (const [id, lines] of Object.entries(raw)) {
      if (!Array.isArray(lines)) {
        warnings.push(`RADIO.${id} is not an array — skipped`);
        continue;
      }
      if (lines.every((x) => typeof x === 'string')) {
        out[id] = [...lines];
      } else if (lines.every((x) => isObj(x))) {
        // v1-style raw lines ({speaker,text}) cannot be mapped to SCRIPT keys;
        // surface it loudly rather than silently dropping radio clips.
        warnings.push(`RADIO.${id} contains objects instead of SCRIPT key strings — expected Record<string, string[]>`);
        out[id] = lines.map((x) => x.key ?? x.id).filter((k) => typeof k === 'string');
      } else {
        warnings.push(`RADIO.${id} mixes strings and objects — kept string entries only`);
        out[id] = lines.filter((x) => typeof x === 'string');
      }
    }
  }
  return out;
}

function normalizeArchives(raw, warnings) {
  const list = Array.isArray(raw) ? raw : isObj(raw) ? Object.values(raw) : [];
  const out = [];
  for (const item of list) {
    if (!isObj(item)) continue;
    const id = item.id ?? item.archiveId;
    if (!nonEmptyString(id)) {
      warnings.push('ARCHIVES entry without id — skipped');
      continue;
    }
    const chapter = Number(item.chapter);
    out.push({
      ...item,
      id,
      chapter,
      title: item.title ?? '',
      source: item.source ?? '',
      body: asStringArray(item.body),
      voiceKey: nonEmptyString(item.voiceKey) ? item.voiceKey : `archive:${id}`,
    });
  }
  const rank = (id) => {
    const i = ARCHIVE_ORDER.indexOf(id);
    return i === -1 ? 999 + id.localeCompare('') : i;
  };
  out.sort((a, b) => rank(a.id) - rank(b.id));
  return out;
}

function normalizeNodes(raw, warnings) {
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (isObj(raw)) {
    for (const [k, v] of Object.entries(raw)) {
      if (Array.isArray(v)) {
        for (const item of v) if (isObj(item)) list.push({ character: item.character ?? k, ...item });
      } else if (isObj(v)) {
        list.push(v);
      }
    }
  }
  const out = [];
  for (const item of list) {
    if (!isObj(item)) continue;
    let character = item.character ?? item.char;
    let chapter = Number(item.chapter);
    const id = item.id ?? item.nodeId;
    if (nonEmptyString(id)) {
      const m = /^node:([a-z]+):([123])$/.exec(id);
      if (m) {
        character = character ?? m[1];
        if (!Number.isFinite(chapter)) chapter = Number(m[2]);
      }
    }
    if (!nonEmptyString(character)) {
      warnings.push(`node ${id ?? '?'}: missing character — skipped`);
      continue;
    }
    if (![1, 2, 3].includes(chapter)) {
      warnings.push(`node ${id ?? character}: bad chapter ${item.chapter} — skipped`);
      continue;
    }
    out.push({
      ...item,
      id: nonEmptyString(id) ? id : `node:${character}:${chapter}`,
      character,
      chapter,
      title: item.title ?? '',
      prompt: item.prompt ?? '',
      completeText: item.completeText ?? '',
      voiceKey: nonEmptyString(item.voiceKey) ? item.voiceKey : `node:${character}:${chapter}`,
    });
  }
  const cRank = (c) => (CHAR_ORDER.includes(c) ? CHAR_ORDER.indexOf(c) : 99);
  out.sort((a, b) => a.chapter - b.chapter || cRank(a.character) - cRank(b.character));
  return out;
}

function normalizeEndings(raw, warnings) {
  const list = Array.isArray(raw) ? raw : isObj(raw) ? Object.values(raw) : [];
  const out = [];
  for (const item of list) {
    if (!isObj(item)) continue;
    const character = item.character ?? item.char;
    const tier = item.tier;
    if (!nonEmptyString(character) || !nonEmptyString(tier)) {
      warnings.push('ENDINGS entry without character/tier — skipped');
      continue;
    }
    out.push({
      ...item,
      character,
      tier,
      title: item.title ?? '',
      subtitle: item.subtitle ?? '',
      quote: item.quote ?? '',
      body: asStringArray(item.body),
      voiceKey: nonEmptyString(item.voiceKey) ? item.voiceKey : `ending:${character}:${tier}`,
    });
  }
  const cRank = (c) => (CHAR_ORDER.includes(c) ? CHAR_ORDER.indexOf(c) : 99);
  const tRank = (t) => (TIER_ORDER.includes(t) ? TIER_ORDER.indexOf(t) : 99);
  out.sort((a, b) => cRank(a.character) - cRank(b.character) || tRank(a.tier) - tRank(b.tier));
  return out;
}

function normalizeChapters(raw, warnings) {
  const out = {};
  if (!isObj(raw)) {
    warnings.push('CHAPTER_COPY is not an object');
    return out;
  }
  for (const id of [1, 2, 3]) {
    const item = raw[id] ?? raw[String(id)];
    if (!isObj(item)) {
      warnings.push(`CHAPTER_COPY.${id} missing`);
      continue;
    }
    out[id] = {
      ...item,
      title: item.title ?? '',
      tagline: item.tagline ?? '',
      enTitle: item.enTitle ?? '',
      voiceKey: nonEmptyString(item.voiceKey) ? item.voiceKey : `chapter:${id}`,
    };
  }
  return out;
}

/* ------------------------------ main ------------------------------ */
export async function loadContent() {
  ensureResolveHook();
  const errors = [];
  const warnings = [];

  // Import every content module by name; index last (it may re-export).
  const moduleNames = [
    'cast', 'ids', 'title', 'chapters', 'characters', 'script', 'radio',
    'archives', 'nodes', 'endings', 'npcs', 'sidequests', 'events', 'tutorial', 'index',
  ];
  const mods = {};
  for (const name of moduleNames) {
    mods[name] = await tryImport(`${name}.ts`, errors);
  }
  // Also pick up any additional .ts module in the directory (e.g. a renamed file).
  try {
    for (const entry of readdirSync(CONTENT_DIR)) {
      if (!entry.endsWith('.ts') || entry.endsWith('.test.ts')) continue;
      const base = entry.slice(0, -3);
      if (mods[base] !== undefined) continue;
      mods[base] = await tryImport(entry, errors);
    }
  } catch {
    /* directory listing best-effort */
  }

  const pack = mods.index && isObj(mods.index.CONTENT) ? mods.index.CONTENT : null;
  const packSources = pack ? [['CONTENT', pack]] : [];
  const sources = {};
  const resolveField = (label, moduleNames2, exportNames, packField) => {
    const sourcesList = [
      ...moduleNames2.map((m) => [m, mods[m]]),
      ...packSources,
      ['index', mods.index],
      ...moduleNames.map((m) => [m, mods[m]]),
    ];
    // Preserve order but drop duplicate labels.
    const seen = new Set();
    const unique = [];
    for (const s of sourcesList) {
      if (seen.has(s[0])) continue;
      seen.add(s[0]);
      unique.push(s);
    }
    let hit = pick(unique, exportNames);
    if (!hit && pack && packField && pack[packField] !== undefined) {
      hit = { value: pack[packField], from: `CONTENT:${packField}` };
    }
    if (!hit) return null;
    sources[label] = hit.from;
    return hit.value;
  };

  const cast = resolveField('cast', ['cast'], ['CAST'], null) ?? null;
  const ids = {
    ARCHIVE_IDS: mods.ids?.ARCHIVE_IDS,
    LOG_IDS: mods.ids?.LOG_IDS,
    NODE_IDS: mods.ids?.NODE_IDS,
    SAVEDHOUSE_IDS: mods.ids?.SAFEHOUSE_IDS,
    MAIN_INTERACTABLES: mods.ids?.MAIN_INTERACTABLES,
    QUEST_TARGETS: mods.ids?.QUEST_TARGETS,
    NPC_CHAPTER: mods.ids?.NPC_CHAPTER,
    NPC_RESCUE_QUEST: mods.ids?.NPC_RESCUE_QUEST,
    RADIO_SEQUENCE_IDS: mods.ids?.RADIO_SEQUENCE_IDS,
    ENDING_KEYS: mods.ids?.ENDING_KEYS,
  };

  const title = resolveField('title', ['title'], ['TITLE_COPY'], 'title');
  const prologue = resolveField('prologue', ['title', 'script', 'prologue'], ['PROLOGUE_COPY', 'PROLOGUE'], 'prologue');
  const chaptersRaw = resolveField('chapters', ['chapters'], ['CHAPTER_COPY', 'CHAPTERS'], 'chapters');
  const characters = resolveField('characters', ['characters'], ['CHARACTER_COPY', 'CHARACTERS'], 'characters');
  const scriptRaw = resolveField('script', ['script', 'radio', 'dialogue'], ['SCRIPT', 'SCRIPT_LINES', 'LINES'], 'script');
  const radioRaw = resolveField('radio', ['radio', 'script'], ['RADIO', 'RADIO_SEQUENCES', 'SEQUENCES'], 'radio');
  const archivesRaw = resolveField('archives', ['archives'], ['ARCHIVES', 'ARCHIVE_LIST'], 'archives');
  const nodesRaw = resolveField(
    'nodes',
    ['nodes'],
    ['PERSONAL_NODES', 'NODES', 'NODE_DEFS', 'PERSONAL_NODE_LIST'],
    'nodes',
  );
  const endingsRaw = resolveField('endings', ['endings'], ['ENDINGS', 'ENDING_LIST'], 'endings');
  const npcs = resolveField('npcs', ['npcs'], ['NPCS', 'NPC_DEFS', 'NPC_COPY'], 'npcs');
  const sideQuests = resolveField('sideQuests', ['sidequests', 'quests'], ['SIDE_QUESTS', 'SIDEQUESTS', 'QUESTS'], 'sideQuests');
  const events = resolveField('events', ['events'], ['EVENTS', 'DYNAMIC_EVENTS'], 'events');
  const logsRaw = resolveField('logs', ['logs'], ['LOGS', 'LOG_DEFS'], 'logs');
  const logs = Array.isArray(logsRaw) ? logsRaw : isObj(logsRaw) ? Object.values(logsRaw) : [];

  const { script, scriptOrder } = normalizeScript(scriptRaw, warnings);
  const radio = normalizeRadio(radioRaw, warnings);
  const archives = normalizeArchives(archivesRaw, warnings);
  const nodes = normalizeNodes(nodesRaw, warnings);
  const endings = normalizeEndings(endingsRaw, warnings);
  const chapters = normalizeChapters(chaptersRaw, warnings);

  const missing = [];
  if (!prologue) missing.push('PROLOGUE_COPY');
  if (Object.keys(chapters).length !== 3) missing.push('CHAPTER_COPY (1..3)');
  if (!isObj(characters)) missing.push('CHARACTER_COPY');
  if (scriptOrder.length === 0) missing.push('SCRIPT');
  if (archives.length === 0) missing.push('ARCHIVES');
  if (nodes.length === 0) missing.push('PERSONAL_NODES / NODES');
  if (endings.length === 0) missing.push('ENDINGS');
  if (Object.keys(radio).length === 0) missing.push('RADIO');
  if (!isObj(cast)) missing.push('CAST (cast.ts)');

  return {
    title,
    prologue,
    chapters,
    characters,
    script,
    scriptOrder,
    radio,
    archives,
    nodes,
    endings,
    npcs,
    sideQuests,
    events,
    logs,
    cast,
    ids,
    missing,
    errors,
    warnings,
    sources,
  };
}

/** Human-readable diagnostic when content is not ready yet. */
export function describeMissing(content) {
  const lines = [];
  if (content.missing.length) lines.push(`missing exports: ${content.missing.join(', ')}`);
  if (content.errors.length) lines.push(`import errors:\n  - ${content.errors.join('\n  - ')}`);
  if (content.warnings.length) lines.push(`warnings:\n  - ${content.warnings.join('\n  - ')}`);
  return lines.join('\n');
}
