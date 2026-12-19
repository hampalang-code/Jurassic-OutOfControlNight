/** Shared domain types used by the engine, UI, narration and artwork. */

export type CharacterId = 'grant' | 'sattler' | 'malcolm' | 'muldoon';
export const CHARACTER_IDS: readonly CharacterId[] = ['grant', 'sattler', 'malcolm', 'muldoon'];

export type ChapterId = 1 | 2 | 3;
export const CHAPTER_IDS: readonly ChapterId[] = [1, 2, 3];

export type EndingTier = 'dawn' | 'survivor';
export const ENDING_TIERS: readonly EndingTier[] = ['dawn', 'survivor'];

export type DinoSpecies =
  | 'trex'
  | 'raptor'
  | 'dilophosaurus'
  | 'gallimimus'
  | 'brachiosaurus'
  | 'triceratops';

export type GroundTheme = 'jungle' | 'visitor' | 'perimeter';

export interface Vec2 {
  x: number;
  y: number;
}

/** Center-anchored rectangle: (x, y) is the center, (w, h) are full extents. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RadioLine {
  speaker: string;
  text: string;
}

export interface ArchiveDef {
  id: string;
  chapter: ChapterId;
  index: number;
  title: string;
  source: string;
  body: string;
}

export interface PersonalNodeDef {
  character: CharacterId;
  chapter: ChapterId;
  title: string;
  hint: string;
  completeText: string;
}

export interface EndingDef {
  character: CharacterId;
  tier: EndingTier;
  title: string;
  subtitle: string;
  quote?: string;
  body: string[];
}

export interface CharacterCopy {
  name: string;
  enName: string;
  role: string;
  tagline: string;
  difficultyLabel: string;
  attackName: string;
  attackDesc: string;
  skillName: string;
  skillDesc: string;
  passiveName: string;
  passiveDesc: string;
  personalGoal: string;
  quote: string;
}

export interface ChapterMeta {
  id: ChapterId;
  title: string;
  enTitle: string;
  tagline: string;
  location: string;
}

export interface TitleCopy {
  title: string;
  enTitle: string;
  tagline: string;
}

export interface PrologueCopy {
  title: string;
  enTitle: string;
  body: string[];
}

export interface EndingUnlockState {
  dawn: boolean;
  survivor: boolean;
}

export interface RunSave {
  version: number;
  character: CharacterId;
  chapter: ChapterId;
  checkpointId: string;
  checkpointLabel: string;
  archives: string[];
  personalNodes: [boolean, boolean, boolean];
  timeMs: number;
  deaths: number;
  updatedAt: number;
}

export interface MetaSave {
  version: number;
  endings: Record<CharacterId, EndingUnlockState>;
  lastCharacter?: CharacterId;
  muted?: boolean;
  volume?: number;
  /** Voice-over switch (default true). */
  voice?: boolean;
}

/** Result returned by the pure ending evaluator. */
export interface EndingResult {
  tier: EndingTier;
  completedNodes: number;
  totalNodes: number;
  isNewUnlock: boolean;
}
