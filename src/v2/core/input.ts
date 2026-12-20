/**
 * v2 input: WASD/arrows + mouse aim/fire + keyboard-only auto-aim + touch hooks.
 * UI owns modal input; App only forwards gameplay keys/touch when no modal is open.
 */
export type InputAction =
  | 'interact' | 'reload' | 'switch' | 'dodge' | 'skill' | 'flashlight' | 'medkit'
  | 'battery' | 'decoy' | 'trap' | 'fire' | 'slot1' | 'slot2' | 'slot3';

export interface InputApi {
  setEnabled(enabled: boolean): void;
  isEnabled(): boolean;
  reset(): void;
  getMove(): { x: number; y: number };
  isSprinting(): boolean;
  isFiring(): boolean;
  /** Mouse position in client pixels + whether mouse has moved recently. */
  getMouse(): { x: number; y: number; active: boolean };
  getTouchAim(): { x: number; y: number; firing: boolean };
  /** Keyboard-only fire (K) / touch fire button. */
  isKeyFiring(): boolean;
  press(action: InputAction): void;
  consumePress(action: InputAction): boolean;
  peekPress(action: InputAction): boolean;
  clearPresses(): void;
  /* touch feeds */
  setTouchMove(x: number, y: number): void;
  setTouchAim(x: number, y: number, firing: boolean): void;
  setTouchSprint(active: boolean): void;
}

export class InputManager implements InputApi {
  private readonly keys = new Set<string>();
  private enabled = false;
  private mouseX = 0;
  private mouseY = 0;
  private mouseMovedAt = -1e9;
  private mouseDown = false;
  private keyFiring = false;
  private touchMove = { x: 0, y: 0 };
  private touchAim = { x: 0, y: 0, firing: false };
  private touchSprint = false;
  private pressed = new Map<InputAction, number>();
  private bound = false;
  private mouseTarget: HTMLElement | null = null;
  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!this.enabled) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    const k = e.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (this.keys.has(k)) return;
    this.keys.add(k);
    if (k === 'e') this.press('interact');
    if (k === 'r') this.press('reload');
    if (k === 'q') this.press('switch');
    if (k === ' ') this.press('dodge');
    if (k === 'x') this.press('skill');
    if (k === 'f') this.press('flashlight');
    if (k === 'h') this.press('medkit');
    if (k === 'b') this.press('battery');
    if (k === 'g') this.press('decoy');
    if (k === 't') this.press('trap');
    if (k === 'k') {
      this.keyFiring = true;
      this.press('fire');
    }
    if (k === '1') this.press('slot1');
    if (k === '2') this.press('slot2');
    if (k === '3') this.press('slot3');
  };
  private readonly onKeyUp = (e: KeyboardEvent): void => {
    const k = e.key.toLowerCase();
    this.keys.delete(k);
    if (k === 'k') this.keyFiring = false;
  };
  private readonly onBlur = (): void => this.reset();
  private readonly onMouseMove = (e: MouseEvent): void => {
    this.mouseX = e.clientX;
    this.mouseY = e.clientY;
    this.mouseMovedAt = performance.now();
  };
  private readonly onMouseDown = (e: MouseEvent): void => {
    if (!this.enabled || e.button !== 0) return;
    const t = e.target as HTMLElement | null;
    if (t && t.closest && t.closest('#ui-root')) return;
    this.mouseX = e.clientX;
    this.mouseY = e.clientY;
    this.mouseMovedAt = performance.now();
    this.mouseDown = true;
  };
  private readonly onMouseUp = (): void => {
    this.mouseDown = false;
  };
  private readonly onContext = (e: Event): void => e.preventDefault();

  constructor(canvas: HTMLElement | null = null) {
    this.mouseTarget = canvas;
    if (typeof window !== 'undefined') this.bind();
  }

  private bind(): void {
    if (this.bound) return;
    this.bound = true;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('mousemove', this.onMouseMove);
    const target = this.mouseTarget ?? window;
    target.addEventListener('mousedown', this.onMouseDown as EventListener);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('contextmenu', this.onContext);
  }

  destroy(): void {
    if (!this.bound) return;
    this.bound = false;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('mousemove', this.onMouseMove);
    const target = this.mouseTarget ?? window;
    target.removeEventListener('mousedown', this.onMouseDown as EventListener);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('contextmenu', this.onContext);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.reset();
  }
  isEnabled(): boolean {
    return this.enabled;
  }
  reset(): void {
    this.keys.clear();
    this.mouseDown = false;
    this.keyFiring = false;
    this.touchMove = { x: 0, y: 0 };
    this.touchAim = { x: 0, y: 0, firing: false };
    this.touchSprint = false;
    this.pressed.clear();
  }
  private axis(neg: string[], pos: string[]): number {
    let v = 0;
    for (const k of neg) if (this.keys.has(k)) v -= 1;
    for (const k of pos) if (this.keys.has(k)) v += 1;
    return v;
  }
  getMove(): { x: number; y: number } {
    let x = this.axis(['a', 'arrowleft'], ['d', 'arrowright']) + this.touchMove.x;
    let y = this.axis(['w', 'arrowup'], ['s', 'arrowdown']) + this.touchMove.y;
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    return { x, y };
  }
  isSprinting(): boolean {
    return this.keys.has('shift') || this.touchSprint;
  }
  isFiring(): boolean {
    return this.mouseDown || this.keyFiring || this.touchAim.firing;
  }
  getMouse(): { x: number; y: number; active: boolean } {
    return { x: this.mouseX, y: this.mouseY, active: performance.now() - this.mouseMovedAt < 2600 };
  }
  getTouchAim(): { x: number; y: number; firing: boolean } {
    return { ...this.touchAim };
  }
  isKeyFiring(): boolean {
    return this.keyFiring;
  }
  press(action: InputAction): void {
    this.pressed.set(action, performance.now());
  }
  consumePress(action: InputAction): boolean {
    if (!this.pressed.has(action)) return false;
    this.pressed.delete(action);
    return true;
  }
  peekPress(action: InputAction): boolean {
    return this.pressed.has(action);
  }
  clearPresses(): void {
    this.pressed.clear();
  }
  setTouchMove(x: number, y: number): void {
    this.touchMove = { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) };
  }
  setTouchAim(x: number, y: number, firing: boolean): void {
    this.touchAim = { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)), firing };
  }
  setTouchSprint(active: boolean): void {
    this.touchSprint = active;
  }
}
