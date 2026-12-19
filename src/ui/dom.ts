/**
 * Small DOM + formatting helpers shared by the UI modules.
 * Owned by the ui teammate; no dependencies beyond the browser DOM.
 */
import type { CharacterId, EndingTier } from '../game/types';
import { CHARACTER_IDS } from '../game/types';

export function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Query a required element inside a freshly rendered fragment. */
export function qs<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const node = root.querySelector<T>(selector);
  if (!node) throw new Error(`[ui] missing element: ${selector}`);
  return node;
}

export function qsa<T extends Element = HTMLElement>(root: ParentNode, selector: string): T[] {
  return Array.from(root.querySelectorAll<T>(selector));
}

export function setText(el: Element | null | undefined, text: string): void {
  if (el && el.textContent !== text) el.textContent = text;
}

export function setHidden(el: HTMLElement | null | undefined, hidden: boolean): void {
  if (!el) return;
  if (hidden) {
    if (!el.hidden) el.hidden = true;
  } else if (el.hidden) {
    el.hidden = false;
  }
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return value < min ? min : value > max ? max : value;
}

export const CHAPTER_CN: Record<number, string> = {
  1: '第一章',
  2: '第二章',
  3: '第三章',
};

export const CHAPTER_EN: Record<number, string> = {
  1: 'CHAPTER 01',
  2: 'CHAPTER 02',
  3: 'CHAPTER 03',
};

export function chapterCn(chapter?: number): string {
  return (chapter && CHAPTER_CN[chapter]) || '章节';
}

export function chapterEn(chapter?: number): string {
  return (chapter && CHAPTER_EN[chapter]) || 'CHAPTER';
}

export interface TierCopy {
  cn: string;
  en: string;
  short: string;
  tone: 'dawn' | 'survivor';
}

export function tierCopy(tier: EndingTier): TierCopy {
  return tier === 'dawn'
    ? { cn: '黎明结局', en: 'DAWN', short: '黎明', tone: 'dawn' }
    : { cn: '幸存者结局', en: 'SURVIVOR', short: '幸存者', tone: 'survivor' };
}

/** Format elapsed run time as mm:ss (or h:mm:ss past one hour). */
export function fmtTime(ms: number): string {
  const total = Math.max(0, Math.round((Number.isFinite(ms) ? ms : 0) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Compact save timestamp, e.g. "12/19 21:30". */
export function fmtStamp(ts?: number): string {
  if (!ts || !Number.isFinite(ts)) return '';
  try {
    const d = new Date(ts);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return '';
  }
}

export function characterIndex(id: CharacterId): number {
  const i = CHARACTER_IDS.indexOf(id);
  return i < 0 ? 0 : i;
}

export function characterNo(id: CharacterId): string {
  return String(characterIndex(id) + 1).padStart(2, '0');
}

export function endingNo(character: CharacterId, tier: EndingTier): string {
  return String(characterIndex(character) * 2 + (tier === 'dawn' ? 1 : 2)).padStart(2, '0');
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export type IconName =
  | 'play'
  | 'pause'
  | 'soundOn'
  | 'soundOff'
  | 'arrowLeft'
  | 'arrowRight'
  | 'close'
  | 'check'
  | 'lock'
  | 'heart'
  | 'compass'
  | 'claw'
  | 'dash'
  | 'spark'
  | 'hand'
  | 'eye'
  | 'leaf'
  | 'flame'
  | 'info'
  | 'book'
  | 'rotate'
  | 'clock'
  | 'restart'
  | 'mic'
  | 'micOff'
  | 'stop'
  | 'exit'
  | 'users'
  | 'tape'
  | 'star'
  | 'warning'
  | 'chevron';

const ICON_PATHS: Record<IconName, string> = {
  play: '<path d="M8.5 5.2v13.6L19 12z" fill="currentColor" stroke="none"/>',
  pause:
    '<rect x="7" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.4" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" stroke="none"/>',
  soundOn:
    '<path d="M4 9.5h3.4L12 5.6v12.8L7.4 14.5H4z"/><path d="M15.4 8.6a4.8 4.8 0 010 6.8"/><path d="M18 6a8.2 8.2 0 010 12"/>',
  soundOff:
    '<path d="M4 9.5h3.4L12 5.6v12.8L7.4 14.5H4z"/><path d="M15.6 9.4l4.8 5.2M20.4 9.4l-4.8 5.2"/>',
  arrowLeft: '<path d="M15 5l-7 7 7 7"/>',
  arrowRight: '<path d="M9 5l7 7-7 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M4.8 12.6l4.7 4.8L19.4 6.6"/>',
  lock: '<rect x="5.5" y="10.5" width="13" height="9" rx="1.6"/><path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5"/>',
  heart:
    '<path d="M12 20.2S4.2 15.6 4.2 9.6A4.2 4.2 0 0112 7.4a4.2 4.2 0 017.8 2.2c0 6-7.8 10.6-7.8 10.6z"/>',
  compass: '<path d="M12 2.6l6.8 16.8L12 15.2 5.2 19.4z" fill="currentColor" stroke="none"/>',
  claw: '<path d="M4.5 5.5c5 2.2 8.6 5.8 10.4 11.4"/><path d="M9.5 3.8c4.6 2 8 5.4 9.9 10.6"/><path d="M14.8 3.6c3.4 1.4 5.6 4 6.7 7.6"/>',
  dash: '<path d="M4.5 6.5L10 12l-5.5 5.5"/><path d="M11.5 6.5L17 12l-5.5 5.5"/><path d="M19 6.5v11"/>',
  spark:
    '<path d="M12 2.2l2.4 7.4 7.4 2.4-7.4 2.4L12 21.8l-2.4-7.4L2.2 12l7.4-2.4z" fill="currentColor" stroke="none"/>',
  hand:
    '<path d="M9 11.5V5.6a1.5 1.5 0 013 0v5.2"/><path d="M12 10.8V9.2a1.5 1.5 0 013 0v2"/><path d="M15 11.2v-.8a1.5 1.5 0 013 0v5.2c0 3.2-2.4 5.6-5.8 5.6-2.8 0-4.6-1.4-5.8-3.6L4.6 14a1.5 1.5 0 012.5-1.6L9 15"/>',
  eye: '<path d="M2.6 12S6 5.8 12 5.8 21.4 12 21.4 12 18 18.2 12 18.2 2.6 12 2.6 12z"/><circle cx="12" cy="12" r="3"/>',
  leaf: '<path d="M20 4C11 4 4.8 8 4.8 15.2c0 1.6.4 3 1.1 4.2C8 15 12.4 11.8 17 10.6c-4 2.2-7.8 5.4-9.8 10 1.4.6 3 1 4.6 1C19 21.6 20.6 13 20 4z"/>',
  flame:
    '<path d="M12 2.8c1 3.4 4.8 5.2 4.8 9.6a4.8 4.8 0 01-9.6 0c0-2 1-3.4 2-4.6.3 1.6 1 2.6 2 3.2-.6-2.8.2-5.8.8-8.2z"/><path d="M12 21.6a5.2 5.2 0 01-2.2-9.8"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 10.6V17"/><circle cx="12" cy="7.4" r=".9" fill="currentColor" stroke="none"/>',
  book: '<path d="M4 5.2c2.8-.8 5.4-.6 8 .8 2.6-1.4 5.2-1.6 8-.8v13.4c-2.8-.8-5.4-.6-8 .8-2.6-1.4-5.2-1.6-8-.8z"/><path d="M12 6v13.4"/>',
  rotate:
    '<path d="M20 12a8 8 0 11-2.6-5.9"/><path d="M20 4v4.6h-4.6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.2V12l3.2 2"/>',
  restart:
    '<path d="M4.4 12a7.6 7.6 0 111.9 5"/><path d="M4.4 6.6V12h5.4"/>',
  mic: '<rect x="9" y="2.8" width="6" height="11" rx="3"/><path d="M5.4 11.2a6.6 6.6 0 0013.2 0"/><path d="M12 17.8V21"/><path d="M8.6 21h6.8"/>',
  micOff:
    '<rect x="9" y="2.8" width="6" height="11" rx="3"/><path d="M5.4 11.2a6.6 6.6 0 0013.2 0"/><path d="M12 17.8V21"/><path d="M8.6 21h6.8"/><path d="M4 3.6l16 16.8"/>',
  stop: '<rect x="6.4" y="6.4" width="11.2" height="11.2" rx="1.6" fill="currentColor" stroke="none"/>',
  exit:
    '<path d="M10 4H5.4A1.4 1.4 0 004 5.4v13.2A1.4 1.4 0 005.4 20H10"/><path d="M9 12h11"/><path d="M16 8l4 4-4 4"/>',
  users:
    '<circle cx="9" cy="8" r="3.2"/><path d="M2.8 20c.4-3.4 2.8-5.4 6.2-5.4s5.8 2 6.2 5.4"/><path d="M16 5.2a3 3 0 010 5.8"/><path d="M17.2 14.9c2.2.7 3.5 2.4 3.8 5.1"/>',
  tape:
    '<rect x="4" y="5.4" width="16" height="13.2" rx="2.2"/><circle cx="9" cy="12" r="2.2"/><circle cx="15" cy="12" r="2.2"/><path d="M9 12h6"/><path d="M7 15.8h10"/>',
  star: '<path d="M12 3l2.7 5.7 6.2.8-4.6 4.3 1.2 6.2L12 17l-5.5 3 1.2-6.2L3.1 9.5l6.2-.8z"/>',
  warning: '<path d="M12 3.4L22 20H2z"/><path d="M12 9.4v4.8"/><circle cx="12" cy="17" r=".9" fill="currentColor" stroke="none"/>',
  chevron: '<path d="M9 5l7 7-7 7"/>',
};

export function icon(name: IconName, size = 20, className = ''): string {
  return `<svg class="ui-ico ${className}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICON_PATHS[name]}</svg>`;
}

/**
 * `SCREEN_ART.portraits` are inline SVG markup (3:4 busts), while some preview
 * assets may be data URLs. Render either without breaking, and make inline SVGs
 * crop like `object-fit: cover` anchored to the top (faces stay visible).
 */
export function portraitMarkup(value: string | null | undefined, imgClass = 'ui-portrait-img'): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const src = raw.startsWith('<') ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(raw)}` : raw;
  return `<img class="${imgClass}" src="${esc(src)}" alt="" draggable="false" onerror="this.classList.add('is-broken')" />`;
}

export function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** Defers a callback to the next animation frame; returns a canceller. */
export function nextFrame(fn: () => void): () => void {
  const id = window.requestAnimationFrame(fn);
  return () => window.cancelAnimationFrame(id);
}
