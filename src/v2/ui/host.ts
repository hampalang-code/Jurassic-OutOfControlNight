/** Shared host services passed to v2 UI screen controllers. */
import type { Settings, ToastOptions, UIHooks } from './contract';
import type { Images } from './dom';

export interface ScreenHost {
  readonly hooks: UIHooks;
  readonly images: Images;
  readonly settings: Settings;
  /** Show a transient HUD/global toast (works on any screen). */
  toast(message: string, opts?: ToastOptions): void;
  /** Apply a settings patch locally and forward to the App. */
  applySettings(patch: Partial<Settings>): void;
}

/** Common shape for modal screen controllers. */
export interface ScreenController {
  readonly el: HTMLElement;
  /** Return true when the key was consumed by the screen. */
  handleKey?(e: KeyboardEvent): boolean;
  /** Called when the screen is being removed/replaced. */
  dispose?(): void;
}
