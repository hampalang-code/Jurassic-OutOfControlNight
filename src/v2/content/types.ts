import type {
  AmmoId, ChapterId, CharacterId, ConsumableId, Difficulty, DinoSpecies, EndingTier,
  EventType, MaterialId, NpcId, UpgradeId, WeaponId,
} from '../game/types';

/** Display names used as voice speakers; maps to a voice profile in content/cast.ts. */
export type SpeakerId =
  | '旁白' | '哈蒙德' | '格兰特' | '萨特勒' | '穆尔多' | '马尔科姆' | '电台' | '系统广播'
  | '老周' | '小满' | '林岚' | '阿海';

export interface ScriptEntry {
  speaker: SpeakerId;
  text: string;
  /** Use light radio filter (HUD radio / radio dialogue). */
  radio?: boolean;
  /** Voice / gameplay group; informational for export & QA. */
  group?: 'radio' | 'cutscene' | 'npc' | 'quest' | 'event' | 'tutorial' | 'system';
  /** Optional TTS-only normalized text (display text stays unchanged). */
  tts?: string;
}

/** All line-level voiced text. Keys are stable IDs referenced by sequences/dialogues/events. */
export type Script = Record<string, ScriptEntry>;

/** Ordered sequences of SCRIPT keys played as HUD radio queues. */
export type RadioSequences = Record<string, string[]>;

export interface TitleCopy {
  title: string;
  enTitle: string;
  tagline: string;
  fanDisclaimer: string;
  contentWarning: string;
  aiVoiceNotice: string;
  credits: Array<{ role: string; text: string }>;
}

export interface PrologueCopy {
  title: string;
  enTitle: string;
  body: string[];
  voiceKey: string;
}

export interface ChapterCopy {
  title: string;
  enTitle: string;
  tagline: string;
  /** Voice key for the chapter card (e.g. `chapter:1`). */
  voiceKey: string;
}

export interface CharacterCopy {
  id: CharacterId;
  /** Long-form bio shown on select/ending screens; names/roles/skills come from game/data.ts. */
  bio: string;
  quote: string;
}

export interface ArchiveDef {
  /** `ch1-1` … `ch3-3`. */
  id: string;
  chapter: ChapterId;
  title: string;
  source: string;
  body: string[];
  /** `archive:<id>`. */
  voiceKey: string;
}

export interface LogDef {
  /** `log:ch1:1` … */
  id: string;
  chapter: ChapterId;
  title: string;
  body: string[];
}

export interface NodeDef {
  /** `node:<character>:<chapter>`. */
  id: string;
  character: CharacterId;
  chapter: ChapterId;
  title: string;
  prompt: string;
  completeText: string;
  voiceKey: string;
}

export interface EndingEpilogue {
  /** Added when the player killed 3+ dinosaurs. */
  hunt: string;
  /** Added when the player killed 0 dinosaurs (or only tranq/stun). */
  mercy: string;
  /** Added when at least 3 NPCs were rescued. */
  rescue: string;
  /** Added when any NPC was left/missing or a side quest failed/missed. */
  loss: string;
}

export interface EndingDef {
  character: CharacterId;
  tier: EndingTier;
  title: string;
  subtitle: string;
  quote: string;
  body: string[];
  /** `ending:<character>:<tier>`. */
  voiceKey: string;
  epilogue: EndingEpilogue;
}

export interface NpcQuestOffer {
  questId: string;
  /** SCRIPT keys played before the accept/decline choice. */
  lines: string[];
  acceptLabel?: string;
  declineLabel?: string;
}

export interface NpcDef {
  id: NpcId;
  name: string;
  role: string;
  chapter: ChapterId;
  bio: string;
  appearance: string;
  /** Default / greeting lines when no quest interaction applies. */
  greeting: string[];
  idle: string[];
  questOffers?: NpcQuestOffer[];
  /** Lines when talking while a quest from this NPC is active (keyed by quest id). */
  questActive?: Record<string, string[]>;
  /** Lines after a quest from this NPC is completed (keyed by quest id). */
  questDone?: Record<string, string[]>;
  /** Quest whose completion rescues/keeps this NPC (status rescued vs left/missing). */
  rescueQuest: string;
  /** Safehouse / ending bonus description. */
  bonus: string;
}

export interface QuestStep {
  id: string;
  /** Short objective text shown in the quest log. */
  text: string;
  kind: 'interact' | 'talk' | 'collect' | 'kill';
  /** Interactable id, NPC id, or dinosaur species (for kill). */
  target: string;
}

export interface QuestRewards {
  materials?: Partial<Record<MaterialId, number>>;
  ammo?: Partial<Record<AmmoId, number>>;
  items?: Partial<Record<ConsumableId, number>>;
  weapons?: WeaponId[];
  /** Recipe ids unlocked early (`recipe:trap` etc.). */
  blueprints?: string[];
  logs?: string[];
}

export interface SideQuestDef {
  /** `sq-ch1-01` … */
  id: string;
  chapter: ChapterId;
  giver: NpcId;
  offerMode: 'npc' | 'radio-auto';
  title: string;
  summary: string;
  steps: QuestStep[];
  rewards: QuestRewards;
  /** NPC rescued when this quest is done (for rescueQuest resolution). */
  rescueNpc?: NpcId;
  /** Optional SCRIPT keys for radio offer / completion. */
  radioOffer?: string[];
  radioDone?: string[];
}

export interface DynamicEventDef {
  id: string;
  chapter: ChapterId;
  type: EventType;
  title: string;
  /** SCRIPT key for the broadcast / announcement line(s). */
  textKey: string;
  weight: number;
  cooldownSec: number;
  durationSec: number;
  phases?: Array<'day' | 'dusk' | 'night' | 'predawn' | 'dawn'>;
  /** Optional anchor name in map.anchors (defaults to player/nearest safehouse depending on type). */
  anchor?: string;
  /** Scripted events fire only from chapter flow, not random scheduling. */
  scripted?: boolean;
}

export interface TutorialCopy {
  controls: Array<{ keys: string; action: string }>;
  touchControls: Array<{ action: string; hint: string }>;
  tips: string[];
  sections: Array<{ title: string; body: string[] }>;
}

export interface ContentPack {
  title: TitleCopy;
  prologue: PrologueCopy;
  chapters: Record<ChapterId, ChapterCopy>;
  characters: Record<CharacterId, CharacterCopy>;
  script: Script;
  radio: RadioSequences;
  archives: ArchiveDef[];
  logs: LogDef[];
  nodes: NodeDef[];
  endings: EndingDef[];
  npcs: Record<NpcId, NpcDef>;
  sideQuests: SideQuestDef[];
  events: DynamicEventDef[];
  tutorial: TutorialCopy;
}

export interface MainObjectiveCopy {
  /** Ordered copy for main steps. Index matches mainStep - 1. */
  steps: Array<{ id: string; title: string; detail: string }>;
}

export type { Difficulty, DinoSpecies, EndingTier, UpgradeId };
