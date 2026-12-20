/**
 * v2.0 realistic UI — shared DOM / icon / image helpers.
 * Pure DOM + CSS; system fonts only; no external URLs.
 */
import type { CharacterId, ChapterId, Difficulty, Settings, TimePhase } from './contract';

export type Images = Record<string, string>;

/* ------------------------------- escaping -------------------------------- */

export function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function fmtSavedAt(ts: number): string {
  if (!ts || !Number.isFinite(ts)) return '—';
  try {
    const d = new Date(ts);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  } catch {
    return '—';
  }
}

export function isoDate(ts: number): string {
  if (!ts || !Number.isFinite(ts)) return '';
  try {
    const d = new Date(ts);
    return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`;
  } catch {
    return '';
  }
}

/* ------------------------------ static labels ---------------------------- */

export const DIFF_INFO: Record<Difficulty, { name: string; en: string; desc: string; tag: string }> = {
  survival: {
    name: '生存',
    en: 'SURVIVAL',
    desc: '初始 2 支应急针（医疗台可升至 3）；生命归零时自动消耗一支，在最近安全屋醒来。',
    tag: 'STANDARD',
  },
  hardcore: {
    name: '硬核单命',
    en: 'HARDCORE',
    desc: '0 支应急针；生命归零即本局失败、无法复活。存档保留，死亡即结束。',
    tag: 'PERMADEATH',
  },
};

export const PHASE_INFO: Record<TimePhase, { label: string; en: string; icon: string }> = {
  day: { label: '白昼', en: 'DAY', icon: 'ui:clock' },
  dusk: { label: '黄昏', en: 'DUSK', icon: 'ui:clock' },
  night: { label: '深夜', en: 'NIGHT', icon: 'ui:night' },
  predawn: { label: '黎明前', en: 'PREDAWN', icon: 'ui:night' },
  dawn: { label: '破晓', en: 'DAWN', icon: 'ui:clock' },
};

export const CHARACTER_BY_ID: Record<CharacterId, { name: string; en: string; role: string }> = {
  grant: { name: '艾伦·格兰特', en: 'ALAN GRANT', role: '古生物学家' },
  sattler: { name: '艾莉·萨特勒', en: 'ELLIE SATTLER', role: '古植物学家' },
  malcolm: { name: '伊恩·马尔科姆', en: 'IAN MALCOLM', role: '混沌学家' },
  muldoon: { name: '罗伯特·穆尔多', en: 'ROBERT MULDOON', role: '猎场看守' },
};

export const CHAPTER_LABEL: Record<ChapterId, string> = { 1: '第一章', 2: '第二章', 3: '第三章' };
export const CHAPTER_EN: Record<ChapterId, string> = { 1: 'CHAPTER I', 2: 'CHAPTER II', 3: 'CHAPTER III' };

export const DIFFICULTY_SHORT: Record<Difficulty, string> = { survival: '生存', hardcore: '硬核单命' };

/* --------------------------------- icons --------------------------------- */

/** Minimal inline fallbacks used until the procedural icon set is ready. */
function fallbackSvg(key: string): string {
  const k = key.toLowerCase();
  const open = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  const close = '</svg>';
  if (k.startsWith('weapon:pistol')) return `${open}<path d="M3 8h13l2 3h2v3h-6l-1 2H9l-1 5H5l1-5H3z"/><path d="M9 11h4"/></svg>`;
  if (k.startsWith('weapon:shotgun')) return `${open}<path d="M2 9h17l2 2-2 2H9l-2 7H4l2-7H2z"/><path d="M13 13v3"/></svg>`;
  if (k.startsWith('weapon:rifle')) return `${open}<path d="M2 10h20v3H9l-1 6H5l1-6H2z"/><path d="M12 10V7h4"/><path d="M18 13v2"/></svg>`;
  if (k.startsWith('weapon:tranq')) return `${open}<path d="M3 9h15l3 3-3 3H3z"/><path d="M7 15v5h3v-5"/><circle cx="8" cy="12" r="1"/><path d="M16 4h4v4"/></svg>`;
  if (k.startsWith('weapon:flare')) return `${open}<path d="M4 10h10l4 2-4 2H4z"/><path d="M8 14v5h3v-5"/><path d="M19 6l2-2M20 9h2M16 4l1-2"/></svg>`;
  if (k.startsWith('weapon:stun') || k.startsWith('tool:stun')) return `${open}<path d="M5 4l8 7-3 2 4 7-7-5 2-2z"/><path d="M17 5l2-2M19 9h2M14 4l-1-2"/></svg>`;
  if (k.startsWith('tool:hammer')) return `${open}<path d="M14 4l6 6-3 3-6-6z"/><path d="M11 9L3 20l2 1 9-9"/></svg>`;
  if (k.startsWith('ammo:')) return `${open}<path d="M6 21V9l3-5 3 5v12z"/><path d="M14 21V11l2-4 2 4v10z"/><path d="M6 18h6"/></svg>`;
  if (k.startsWith('item:medkit')) return `${open}<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M9 6V4h6v2M12 10v6M9 13h6"/></svg>`;
  if (k.startsWith('item:battery')) return `${open}<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M10 3V2h4v1M11 8l-1 4h3l-1 4"/></svg>`;
  if (k.startsWith('item:decoy')) return `${open}<path d="M12 3l2.2 4.8L19 9l-4 3.2.8 5.3L12 15l-3.8 2.5L9 12 5 9l4.8-1.2z"/><path d="M12 18v3"/></svg>`;
  if (k.startsWith('item:trap')) return `${open}<path d="M4 17h16M6 17l3-5h6l3 5"/><path d="M9 12l-1-3M15 12l1-3M12 12V8"/><circle cx="12" cy="8" r="1.4"/></svg>`;
  if (k.startsWith('item:part_barricade')) return `${open}<path d="M3 7h18v4H3zM3 15h18v4H3z"/><path d="M7 7v4M12 7v4M17 7v4M7 15v4M12 15v4M17 15v4"/></svg>`;
  if (k.startsWith('item:part_light')) return `${open}<path d="M9 3h6l2 7H7z"/><path d="M12 10v4M8 14h8l2 6H6z"/><path d="M5 5L3 3M19 5l2-2M12 1v2"/></svg>`;
  if (k.startsWith('item:emergency_syringe') || k.startsWith('ui:syringe')) return `${open}<path d="M17 3l4 4M19 5l-9 9-4 1-1 4 4-1 9-9"/><path d="M11 11l2 2M14 8l2 2"/></svg>`;
  if (k.startsWith('material:electronics')) return `${open}<rect x="6" y="6" width="12" height="12" rx="1"/><path d="M9 3v3M12 3v3M15 3v3M9 18v3M12 18v3M15 18v3M3 9h3M3 12h3M3 15h3M18 9h3M18 12h3M18 15h3"/><circle cx="12" cy="12" r="2"/></svg>`;
  if (k.startsWith('material:metal')) return `${open}<path d="M4 8l8-4 8 4-8 4z"/><path d="M4 8v8l8 4 8-4V8"/><path d="M12 12v8"/></svg>`;
  if (k.startsWith('material:cloth')) return `${open}<path d="M4 6c3 2 5 2 8 0s5-2 8 0v12c-3-2-5-2-8 0s-5 2-8 0z"/><path d="M8 8v9M12 8v9M16 8v9"/></svg>`;
  if (k.startsWith('material:chemicals')) return `${open}<path d="M9 3h6M10 3v6L5 18a2 2 0 002 3h10a2 2 0 002-3l-5-9V3"/><path d="M8 15h8"/><circle cx="11" cy="18" r=".6"/></svg>`;
  if (k.startsWith('material:wood')) return `${open}<path d="M4 7h16v10H4z"/><path d="M8 7v10M12 7v10M16 7v10"/><path d="M4 11h16"/></svg>`;
  if (k.startsWith('upgrade:')) return `${open}<path d="M14 6a4 4 0 00-5.5 5.5L3 17l2 2 5.5-5.5A4 4 0 0016 8l-2.2 2.2-2-2z"/><path d="M17 13l4 4-2 2-4-4"/></svg>`;
  if (k.startsWith('skill:')) return `${open}<path d="M12 2l2.2 6.3L21 9l-5.2 3.9L17.4 20 12 16.2 6.6 20l1.6-7.1L3 9l6.8-.7z"/></svg>`;
  if (k === 'ui:hp') return `${open}<path d="M12 20s-7-4.4-7-9.6A3.9 3.9 0 0112 7a3.9 3.9 0 017 3.4C19 15.6 12 20 12 20z"/></svg>`;
  if (k === 'ui:stamina') return `${open}<path d="M13 2L4 14h6l-1 8 9-12h-6z"/></svg>`;
  if (k === 'ui:flashlight') return `${open}<path d="M8 3h8l2 5H6z"/><path d="M12 8v4M8 12h8l2 8H6z"/><path d="M4 6L2 4M20 6l2-2"/></svg>`;
  if (k === 'ui:danger') return `${open}<path d="M12 3L2 20h20z"/><path d="M12 9v5M12 17v.5"/></svg>`;
  if (k === 'ui:objective') return `${open}<path d="M12 2l7 10-7 10-7-10z"/><circle cx="12" cy="12" r="2.4"/></svg>`;
  if (k === 'ui:clock') return `${open}<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`;
  if (k === 'ui:night') return `${open}<path d="M20 14.5A8.5 8.5 0 019.5 4 8.5 8.5 0 1020 14.5z"/><path d="M17 4l.6 1.6L19 6l-1.4.5L17 8l-.6-1.5L15 6l1.4-.4z"/></svg>`;
  if (k === 'ui:map') return `${open}<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/></svg>`;
  if (k === 'ui:quest') return `${open}<path d="M6 3h12v18l-6-4-6 4z"/><path d="M9 8h6M9 12h4"/></svg>`;
  if (k === 'ui:archive') return `${open}<path d="M4 4h16v16H4z"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>`;
  if (k === 'ui:save') return `${open}<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/></svg>`;
  if (k === 'ui:storm') return `${open}<path d="M7 16a4 4 0 01-.6-8 6 6 0 0111.4 1.5A3.5 3.5 0 0117 16z"/><path d="M12 13l-2 4h3l-2 4"/></svg>`;
  if (k === 'ui:radio') return `${open}<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M7 8l10-5"/><circle cx="8" cy="14" r="2"/><path d="M13 12h5M13 16h4"/></svg>`;
  if (k === 'ui:exit') return `${open}<path d="M10 4H4v16h6"/><path d="M14 8l4 4-4 4M8 12h10"/></svg>`;
  if (k === 'ui:boss') return `${open}<path d="M3 18c0-5 3-9 9-9 5 0 8 3 8 7l1 2H3z"/><path d="M7 7L5 3M12 6V2M17 7l2-4"/><path d="M8 15h2M14 15h2"/></svg>`;
  return `${open}<path d="M12 2l8 5v10l-8 5-8-5V7z"/><circle cx="12" cy="12" r="2.5"/></svg>`;
}

/** Inner markup for an icon key (`weapon:pistol`, `ui:hp`, ...). */
export function iconInner(images: Images, key: string, alt = ''): string {
  const url = images[`icon:${key}`] || images[key];
  if (url) return `<img src="${esc(url)}" alt="${esc(alt)}" draggable="false" />`;
  return fallbackSvg(key);
}

/** Wrapper span so `refreshIcons` can swap fallbacks to real art once images arrive. */
export function iconHtml(images: Images, key: string, size = 18, cls = '', alt = ''): string {
  return `<span class="v2-ico-wrap ${cls}" data-ico="${esc(key)}" data-ico-size="${size}" data-ico-alt="${esc(alt)}" style="width:${size}px;height:${size}px" aria-hidden="true">${iconInner(images, key, alt)}</span>`;
}

/** Refresh every icon placeholder under `root` (after setImages). */
export function refreshIcons(root: ParentNode, images: Images): void {
  root.querySelectorAll<HTMLElement>('[data-ico]').forEach((el) => {
    const key = el.dataset.ico || '';
    const alt = el.dataset.icoAlt || '';
    el.innerHTML = iconInner(images, key, alt);
  });
}

/** Portrait image with a text fallback plate. */
export function portraitHtml(url: string | undefined, name: string, cls = '', fallback?: string): string {
  if (url) return `<img class="v2-portrait ${cls}" src="${esc(url)}" alt="${esc(name)}" draggable="false" />`;
  const ch = (fallback ?? name ?? '?').trim().slice(0, 1) || '?';
  return `<span class="v2-portrait v2-portrait-fb ${cls}" role="img" aria-label="${esc(name)}"><span>${esc(ch)}</span></span>`;
}

/**
 * Full-bleed screen artwork: data URL when available, otherwise a moody
 * procedural gradient plate (never a broken image).
 */
export function artLayer(images: Images, key: string, cls = '', alt = ''): string {
  const url = key ? images[key] : '';
  if (url) return `<img class="v2-art ${cls}" src="${esc(url)}" alt="${esc(alt)}" draggable="false" />`;
  return `<div class="v2-art v2-art-fb ${cls}" data-art="${esc(key)}" role="img" aria-label="${esc(alt)}"></div>`;
}

/** Wrap a quote in “” only when the copy doesn't already carry its own quotation marks. */
export function quoteHtml(q: string | undefined | null): string {
  const text = (q ?? '').trim();
  if (!text) return '';
  if ((text.startsWith('“') && text.endsWith('”')) || (text.startsWith('「') && text.endsWith('」')) || (text.startsWith('"') && text.endsWith('"'))) {
    return esc(text);
  }
  return `“${esc(text)}”`;
}

export function orDash(v: string | undefined | null): string {
  return v && v.trim() ? v : '—';
}

export function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  const tag = el.tagName.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return !!el.isContentEditable;
}

export function prefersReducedMotion(): boolean {
  try {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function settingsSnapshot(s: Settings): Settings {
  return {
    volume: clamp(Number(s.volume) || 0, 0, 1),
    muted: !!s.muted,
    voiceEnabled: s.voiceEnabled !== false,
    aimAssist: s.aimAssist !== false,
  };
}
