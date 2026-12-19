/**
 * Unified input layer: keyboard + touch controls write into one state object.
 * No mouse aiming is used anywhere in gameplay.
 *
 * Coordinates: x right, y up (screen up is +y). Touch UI converts screen
 * coordinates before calling setTouchAxis.
 */

export type ActionName = 'attack' | 'dodge' | 'skill' | 'interact';

export interface GameInputApi {
  setEnabled(enabled: boolean): void;
  isEnabled(): boolean;
  reset(): void;
  /** Touch joystick vector, already normalised to <= 1; y up. */
  setTouchAxis(x: number, y: number): void;
  /** Whether the touch attack button is currently held. */
  setAttackHeld(held: boolean): void;
  /** Queue a one-shot action (attack may also be queued for quick taps). */
  press(action: ActionName): void;
  consumePress(action: ActionName): boolean;
  getMove(): { x: number; y: number };
  isAttackHeld(): boolean;
}

const MOVE_KEYS: Record<string, { x: number; y: number }> = {
  w: { x: 0, y: 1 },
  arrowup: { x: 0, y: 1 },
  s: { x: 0, y: -1 },
  arrowdown: { x: 0, y: -1 },
  a: { x: -1, y: 0 },
  arrowleft: { x: -1, y: 0 },
  d: { x: 1, y: 0 },
  arrowright: { x: 1, y: 0 },
};

const ACTION_KEYS: Record<string, ActionName | 'attack'> = {
  j: 'attack',
  ' ': 'dodge',
  e: 'interact',
  k: 'skill',
};

const GAME_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'j', ' ', 'e', 'k']);

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

class InputManager implements GameInputApi {
  private enabled = false;
  private readonly keys = new Set<string>();
  private touchAxis = { x: 0, y: 0 };
  private attackTouch = false;
  private queue: Record<ActionName, number> = { attack: 0, dodge: 0, skill: 0, interact: 0 };
  private bound = false;

  constructor() {
    this.bind();
  }

  private bind(): void {
    if (this.bound || typeof window === 'undefined') return;
    this.bound = true;
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (!this.enabled || isEditableTarget(event.target)) return;
    const key = event.key.toLowerCase();
    if (!GAME_KEYS.has(key)) return;
    event.preventDefault();
    if (event.repeat) return;
    this.keys.add(key);
    const action = ACTION_KEYS[key];
    if (!action) return;
    if (action === 'attack') {
      this.queue.attack = Math.min(2, this.queue.attack + 1);
    } else {
      this.queue[action] = Math.min(2, this.queue[action] + 1);
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    const key = event.key.toLowerCase();
    this.keys.delete(key);
  };

  private onBlur = (): void => {
    this.clearHeld();
  };

  private onVisibility = (): void => {
    if (document.hidden) this.clearHeld();
  };

  private clearHeld(): void {
    this.keys.clear();
    this.touchAxis = { x: 0, y: 0 };
    this.attackTouch = false;
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    if (!enabled) this.reset();
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  reset(): void {
    this.clearHeld();
    this.queue = { attack: 0, dodge: 0, skill: 0, interact: 0 };
  }

  setTouchAxis(x: number, y: number): void {
    const len = Math.hypot(x, y);
    if (len > 1) {
      this.touchAxis = { x: x / len, y: y / len };
    } else {
      this.touchAxis = { x, y };
    }
  }

  setAttackHeld(held: boolean): void {
    this.attackTouch = held;
  }

  press(action: ActionName): void {
    this.queue[action] = Math.min(2, this.queue[action] + 1);
  }

  consumePress(action: ActionName): boolean {
    if (this.queue[action] > 0) {
      this.queue[action] -= 1;
      return true;
    }
    return false;
  }

  getMove(): { x: number; y: number } {
    if (!this.enabled) return { x: 0, y: 0 };
    let kx = 0;
    let ky = 0;
    for (const key of this.keys) {
      const vec = MOVE_KEYS[key];
      if (!vec) continue;
      kx += vec.x;
      ky += vec.y;
    }
    let x = kx + this.touchAxis.x;
    let y = ky + this.touchAxis.y;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  isAttackHeld(): boolean {
    if (!this.enabled) return false;
    return this.attackTouch || this.keys.has('j');
  }
}

export const gameInput: GameInputApi = new InputManager();
