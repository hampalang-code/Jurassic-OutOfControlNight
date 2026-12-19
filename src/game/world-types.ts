import type { GroundTheme, Rect, Vec2 } from './types';

export interface PropPlacement {
  key: string;
  x: number;
  y: number;
  /** Target display height in world units (overrides default table). */
  height?: number;
  /** Target display width in world units (overrides height-derived width). */
  width?: number;
  flip?: boolean;
  alpha?: number;
  tint?: number;
  rotation?: number;
  layer?: 'ground' | 'backdrop' | 'normal' | 'foreground';
  /** Draw a warm additive glow on top of this prop. */
  glow?: boolean;
  glowColor?: number;
  glowScale?: number;
  /** Optional extra order bump within the same sort band. */
  sortBias?: number;
  /** Skip collision — purely visual (obstacles are defined separately). */
  name?: string;
}

export interface HideZone extends Rect {
  kind: 'grass' | 'shadow';
  alpha?: number;
}

export interface LightPlacement {
  x: number;
  y: number;
  color?: number;
  /** Size in world units of the additive glow. */
  size?: number;
  opacity?: number;
  /** Flicker intensity 0..1. */
  flicker?: number;
  /** Vertical offset from (x,y) in world units. */
  offsetY?: number;
  /** Render order override. */
  layer?: 'ground' | 'air';
}

export interface MapDef {
  id: string;
  theme: GroundTheme;
  title: string;
  width: number;
  height: number;
  props: PropPlacement[];
  /** Movement blockers; every obstacle blocks line of sight unless `sight: false`. */
  obstacles: Array<Rect & { sight?: boolean; tag?: string }>;
  hideZones: HideZone[];
  lights?: LightPlacement[];
  /** Camera / player clamp margin. */
  margin?: number;
  /** When true the chapter uses interior (no rain) presentation. */
  interior?: boolean;
  /** Ambient weather intensity 0..1. */
  rain?: number;
}

export interface SpawnPoint extends Vec2 {
  facing?: number;
}
