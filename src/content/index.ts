/**
 * Narrative content for 《侏罗纪公园：失控之夜》.
 * Owned by the narrative teammate; every export below is part of the contract
 * consumed by the engine, UI and ending screens.
 *
 * The copy lives in per-domain modules; this file aggregates the public
 * exports and keeps every exported name, ID and RADIO key stable:
 *   - title.ts       TITLE_COPY, FAN_DISCLAIMER, CREDITS, PROLOGUE_COPY
 *   - characters.ts  CHARACTER_COPY
 *   - chapters.ts    CHAPTER_COPY
 *   - archives.ts    ARCHIVES
 *   - nodes.ts       PERSONAL_NODES
 *   - endings.ts     ENDINGS
 *   - radio.ts       RADIO
 *
 * Editorial rules, the timeline and the RADIO key map are documented in
 * artifacts/narrative/NARRATIVE_BIBLE.md. Content-level checks live in
 * ./content.test.ts; black-box contract checks live in tests/unit/content.test.ts.
 */
export { TITLE_COPY, FAN_DISCLAIMER, CREDITS, PROLOGUE_COPY } from './title';
export { CHARACTER_COPY } from './characters';
export { CHAPTER_COPY } from './chapters';
export { ARCHIVES } from './archives';
export { PERSONAL_NODES } from './nodes';
export { ENDINGS } from './endings';
export { RADIO } from './radio';
