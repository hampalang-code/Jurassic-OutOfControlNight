/**
 * v2.0 narrative content pack — public entry point.
 *
 * Exports:
 *  - `CONTENT: ContentPack` (aggregate consumed by engine/UI/voice/QA)
 *  - re-exports of every per-domain module:
 *      title.ts       TITLE_COPY, PROLOGUE_COPY
 *      chapters.ts    CHAPTER_COPY, MAIN_OBJECTIVES
 *      characters.ts  CHARACTER_COPY
 *      script.ts      SCRIPT, RADIO
 *      archives.ts    ARCHIVES
 *      logs.ts        LOGS
 *      nodes.ts       NODES, PERSONAL_NODES (alias)
 *      endings.ts     ENDINGS
 *      npcs.ts        NPCS
 *      sidequests.ts  SIDE_QUESTS
 *      events.ts      EVENTS
 *      tutorial.ts    TUTORIAL
 *
 * The individual modules only use `import type`, so build scripts (Node with
 * type stripping) can import them file-by-file; this index uses extensionless
 * re-exports for Vite/TypeScript.
 *
 * Voice coverage: 33 long-form clips (prologue + 3 chapter cards + 9 archives +
 * 12 nodes + 8 endings) plus one clip per SCRIPT key (radio + NPC + events).
 * Tests: ./content.test.ts.
 */
import type { ContentPack } from './types';
import { TITLE_COPY, PROLOGUE_COPY } from './title';
import { CHAPTER_COPY, MAIN_OBJECTIVES } from './chapters';
import { CHARACTER_COPY } from './characters';
import { SCRIPT, RADIO } from './script';
import { ARCHIVES } from './archives';
import { LOGS } from './logs';
import { NODES } from './nodes';
import { ENDINGS } from './endings';
import { NPCS } from './npcs';
import { SIDE_QUESTS } from './sidequests';
import { EVENTS } from './events';
import { TUTORIAL } from './tutorial';

export { TITLE_COPY, PROLOGUE_COPY } from './title';
export { CHAPTER_COPY, MAIN_OBJECTIVES } from './chapters';
export { CHARACTER_COPY } from './characters';
export { SCRIPT, RADIO } from './script';
export { ARCHIVES } from './archives';
export { LOGS } from './logs';
export { NODES, PERSONAL_NODES } from './nodes';
export { ENDINGS } from './endings';
export { NPCS } from './npcs';
export { SIDE_QUESTS } from './sidequests';
export { EVENTS } from './events';
export { TUTORIAL } from './tutorial';
export type * from './types';

export const CONTENT: ContentPack = {
  title: TITLE_COPY,
  prologue: PROLOGUE_COPY,
  chapters: CHAPTER_COPY,
  characters: CHARACTER_COPY,
  script: SCRIPT,
  radio: RADIO,
  archives: ARCHIVES,
  logs: LOGS,
  nodes: NODES,
  endings: ENDINGS,
  npcs: NPCS,
  sideQuests: SIDE_QUESTS,
  events: EVENTS,
  tutorial: TUTORIAL,
};
