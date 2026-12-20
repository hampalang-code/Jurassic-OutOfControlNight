/**
 * Original WebAudio soundscape for 《侏罗纪公园：失控之夜》.
 * Every sound is synthesised at runtime; there are no samples, no network
 * requests and no film music quotations.
 *
 * Public contract: createAudioEngine(): AudioEngine (see ./types.ts).
 * Implementation: ./engine.ts (orchestration), ./music.ts (12 moods built on
 * one original 5-note "Nightfall" motif), ./sfx.ts (56 effects), ./rain.ts
 * (storm bed), ./dsp.ts (synth primitives + voice lifecycle), ./core.ts
 * (pure songbook / policy / curves, unit tested in core.test.ts).
 *
 * v2.0 additions: moods `day`, `night`, `safehouse`, `boss`, `dawn` and 25
 * realistic-leaning effects (guns, reload, impacts, creature hurt/death,
 * explosion, pickups, crafting, base/save/quest, events, wood break).
 * The original 7 moods and 31 SFX keep their names and behaviour.
 *
 * Integration notes for the game:
 *  - Call `engine.unlock()` inside the first user gesture (pointer/key/touch);
 *    the engine also listens for the first gesture itself. Calls made before
 *    unlock are remembered and applied once the context runs.
 *  - `setMusic('title' | 'select' | 'jungle' | 'chase' | 'interior' | 'climax' | 'ending' | 'day' | 'night' | 'safehouse' | 'boss' | 'dawn')`
 *    crossfades; `setMusic('silence')` fades out. `setRain(0..1)` is
 *    independent of music.
 *  - `playSfx` is fire-and-forget and throttled per sound (cooldowns and
 *    concurrency caps). `step` and `heartbeat` are one-shots meant to be
 *    called repeatedly: `step` is internally limited to ~9.5/s with random
 *    pitch/pan; `heartbeat` is a ~0.55s lub-dub best called every 0.7–1.0s
 *    for a low-HP loop (engine cooldown 450ms).
 *  - `stopAll()` stops music/rain/scheduled voices and frees nodes; any later
 *    setMusic/setRain/playSfx starts the engine again. Page hide pauses and
 *    restores the current mood/rain automatically.
 *  - Voice-over (./voice.ts): `preloadVoice(keys)` fetches + decodes local
 *    clips from `voice-manifest` (deduped, never rejects); `playVoice(key,
 *    { radio?, volume? })` ducks the music bus (~0.48x) and plays through the
 *    light radio chain or clean; `stopVoice()` is idempotent and invalidates
 *    pending loads (generation token); `setVoiceListener` receives
 *    (true, key) on start and (false, key) on end/stop/failure. Muted or
 *    volume 0 blocks new playVoice calls; mid-clip mute simply silences the
 *    master. `voiceSupported()` is false when the manifest is empty.
 */
import { createSoundscapeEngine } from './engine';
import type { AudioEngine, SoundscapeEngine } from './types';

export type {
  AudioDebugSnapshot,
  AudioEngine,
  MeterSnapshot,
  MoodId,
  MusicMood,
  SfxName,
  SfxOptions,
  SoundscapeEngine,
  VoiceDebugSnapshot,
  VoiceListener,
  VoiceOptions,
} from './types';

export {
  CHORDS,
  MOOD_COUNT,
  MOOD_IDS,
  MOOD_SPECS,
  MOTIF_LENGTHS,
  MOTIF_MAJOR,
  MOTIF_MINOR,
  MOTIF_RHYTHM,
  MUSIC_MOODS,
  SFX_COUNT,
  SFX_LABELS,
  SFX_NAMES,
  SFX_NOTES,
  SFX_POLICY,
  motifNotes,
  rainMix,
} from './core';
export type { ChordDef, MoodSpec, MotifNote, MotifOptions, RainMix, SfxPolicy } from './core';

/** Create the game's audio engine (public contract). */
export function createAudioEngine(): AudioEngine {
  return createSoundscapeEngine();
}

/** Same engine, typed with the additive debug() hook (preview / QA). */
export { createSoundscapeEngine };
