/**
 * Shared visual tokens for every original illustration and runtime sprite.
 * Style: paper-cut / screen-print movie poster — limited palette, bold silhouettes,
 * warm amber practical lights against cold storm teal, visible paper grain.
 * No external fonts, images, logos or film assets are used anywhere.
 */
export const PALETTE = {
  ink: '#07110d',
  inkSoft: '#0c1915',
  night: '#0b1a18',
  deepTeal: '#102b29',
  teal: '#1c3f3e',
  tealLight: '#2f5f5c',
  mist: '#6f9892',
  fog: '#a9c2b9',
  moss: '#3d6b4a',
  leaf: '#6f9a58',
  leafBright: '#9fbd6a',
  jungleDark: '#0f2419',
  amber: '#f2b33d',
  amberDeep: '#c8781e',
  gold: '#ffd166',
  ember: '#ff8a3c',
  alarm: '#e24a32',
  alarmDark: '#a52f24',
  cream: '#f4e9cf',
  paper: '#e8d9b8',
  paperDeep: '#cbb78d',
  steel: '#9aa7a3',
  steelDark: '#4b5c59',
  white: '#fff9e9',
  black: '#030806',
  violet: '#3a2d3f',
  skin: '#d9a27a',
  skinShade: '#a86f4f',
  skinDeep: '#6e4633',
} as const;

export type PaletteKey = keyof typeof PALETTE;

export const FONTS = {
  cnDisplay:
    '"Songti SC", "STSong", "Noto Serif CJK SC", "Noto Serif SC", "Source Han Serif SC", "SimSun", serif',
  cnBody:
    '"PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif',
  enDisplay: 'Georgia, "Times New Roman", "Songti SC", serif',
  enBody: '"Avenir Next", "Helvetica Neue", "PingFang SC", sans-serif',
  mono: '"SFMono-Regular", "Menlo", "Consolas", monospace',
} as const;

/** Shared amber / alarm / teal accent tuples used across characters and UI. */
export const CHARACTER_ACCENTS = {
  grant: { accent: PALETTE.amber, deep: PALETTE.amberDeep, secondary: '#8a6a3a' },
  sattler: { accent: '#f0c35a', deep: '#b7753a', secondary: '#5f7c62' },
  malcolm: { accent: '#ff6a3d', deep: '#a52f24', secondary: '#2a2a31' },
  muldoon: { accent: '#d7b25c', deep: '#7c6b35', secondary: '#334c3f' },
} as const;

/** Standard svg data-url helper for screen artwork (UI keeps art in img/css). */
export function svgToDataUrl(svg: string): string {
  const compact = svg.trim().replace(/\s+/g, ' ');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(compact)}`;
}
