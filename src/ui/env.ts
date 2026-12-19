/** Shared services passed to every UI module (avoids circular imports). */
import type { UIHooks } from './contract';

export type UiSoundName = 'click' | 'back' | 'confirm';

export interface UiEnv {
  readonly hooks: UIHooks;
  /** Play a short UI feedback sound through the engine's audio hook. */
  sound(name: UiSoundName): void;
  /** True when touch controls should be shown (coarse pointer or `?touch=1`). */
  isTouch(): boolean;
  getMuted(): boolean;
  setMuted(muted: boolean): void;
  getVolume(): number;
  setVolume(volume: number): void;
  /** Open the shared "操作说明" modal (used from the pause menu). */
  openHelp(trigger?: HTMLElement | null): void;
  /** Ask the app to open the pause menu (Esc in game / pause button). */
  requestPause(): void;
}
