import type { CharacterId, ChapterId, Vec2 } from '../types';
import type { MapDef } from '../world-types';
import type { MusicMood } from '../../audio';
import type { GameSession } from '../session';

export interface PhaseDef {
  id: string;
  label: string;
  objective: string;
  objectiveDetail?: string;
  /** Player spawn / checkpoint position when entering or respawning in this phase. */
  respawn: Vec2;
  target?: Vec2 | null;
  music?: MusicMood;
  rain?: number;
  /** Set up enemies, interactables, set pieces, intro dialogue. */
  enter: (ctx: GameSession) => void | Promise<void>;
  /** Per-frame scripted logic while playing. */
  update?: (ctx: GameSession, dt: number) => void;
}

export interface PersonalNodeSetup {
  kind: 'interact' | 'event';
  x?: number;
  y?: number;
  prompt?: string;
  /** Radius for interact nodes. */
  radius?: number;
}

export interface ArchivePlacement {
  id: string;
  x: number;
  y: number;
}

export interface ChapterDef {
  id: ChapterId;
  map: MapDef;
  phases: PhaseDef[];
  archives: ArchivePlacement[];
  personalNodes: Record<CharacterId, PersonalNodeSetup>;
  medkits?: Vec2[];
  baseMusic: MusicMood;
  /** Radio key played automatically when the chapter completes. */
  outroKey?: string;
  /** Optional chapter-specific hook when the selected character completes a personal node. */
  onPersonalNode?: (ctx: GameSession, index: number) => void;
}
