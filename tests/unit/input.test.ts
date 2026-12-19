/**
 * 输入层单测 — src/game/input.ts。
 * 在 Node 环境下用最小 window/document/HTMLElement 桩模拟浏览器事件源，
 * 覆盖：键盘移动、动作队列、按住攻击、触控轴归一化、键盘+触控合并、禁用/重置/失焦。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Handler = (event: any) => void;

interface FakeTarget {
  handlers: Record<string, Handler[]>;
  addEventListener(type: string, fn: Handler): void;
  dispatch(type: string, event: any): void;
}

function makeTarget(): FakeTarget {
  const handlers: Record<string, Handler[]> = {};
  return {
    handlers,
    addEventListener(type, fn) {
      (handlers[type] ||= []).push(fn);
    },
    dispatch(type, event) {
      for (const fn of handlers[type] || []) fn(event);
    },
  };
}

class FakeHTMLElement {
  tagName = 'DIV';
  isContentEditable = false;
}

let win: FakeTarget;
let doc: FakeTarget & { hidden: boolean };
let gameInput: typeof import('../../src/game/input').gameInput;

function keyEvent(key: string, opts: { repeat?: boolean; target?: unknown } = {}) {
  const event = {
    key,
    repeat: opts.repeat ?? false,
    target: opts.target ?? null,
    defaultPrevented: false,
    preventDefault() {
      event.defaultPrevented = true;
    },
  };
  return event;
}

beforeEach(async () => {
  vi.resetModules();
  win = makeTarget();
  doc = Object.assign(makeTarget(), { hidden: false });
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('HTMLElement', FakeHTMLElement);
  ({ gameInput } = await import('../../src/game/input'));
  gameInput.setEnabled(true);
  gameInput.reset();
});

describe('键盘移动', () => {
  it('WASD 与方向键映射到屏幕坐标（x 右、y 上）', () => {
    win.dispatch('keydown', keyEvent('w'));
    expect(gameInput.getMove()).toEqual({ x: 0, y: 1 });
    win.dispatch('keyup', keyEvent('w'));

    win.dispatch('keydown', keyEvent('ArrowUp'));
    expect(gameInput.getMove()).toEqual({ x: 0, y: 1 });
    win.dispatch('keyup', keyEvent('ArrowUp'));

    win.dispatch('keydown', keyEvent('a'));
    win.dispatch('keydown', keyEvent('s'));
    // 对角输入同样归一化，避免斜向移动更快
    expect(gameInput.getMove().x).toBeCloseTo(-Math.SQRT1_2, 6);
    expect(gameInput.getMove().y).toBeCloseTo(-Math.SQRT1_2, 6);
    win.dispatch('keyup', keyEvent('a'));
    win.dispatch('keyup', keyEvent('s'));
    expect(gameInput.getMove()).toEqual({ x: 0, y: 0 });
  });

  it('斜向移动归一化为单位向量', () => {
    win.dispatch('keydown', keyEvent('d'));
    win.dispatch('keydown', keyEvent('w'));
    const move = gameInput.getMove();
    expect(move.x).toBeCloseTo(Math.SQRT1_2, 6);
    expect(move.y).toBeCloseTo(Math.SQRT1_2, 6);
    expect(Math.hypot(move.x, move.y)).toBeCloseTo(1, 6);
  });

  it('游戏按键调用 preventDefault，非游戏按键不拦截（Esc 留给暂停逻辑）', () => {
    const w = keyEvent('w');
    win.dispatch('keydown', w);
    expect(w.defaultPrevented).toBe(true);

    const q = keyEvent('q');
    win.dispatch('keydown', q);
    expect(q.defaultPrevented).toBe(false);

    const esc = keyEvent('Escape');
    win.dispatch('keydown', esc);
    expect(esc.defaultPrevented).toBe(false);
    expect(gameInput.getMove()).toEqual({ x: 0, y: 1 });
  });

  it('长按 repeat 事件不重复入队', () => {
    win.dispatch('keydown', keyEvent('j'));
    win.dispatch('keydown', keyEvent('j', { repeat: true }));
    win.dispatch('keydown', keyEvent('j', { repeat: true }));
    // 首次按下只入队 1 次；按住期间的 repeat 只维持按住状态，不再入队
    expect(gameInput.consumePress('attack')).toBe(true);
    expect(gameInput.consumePress('attack')).toBe(false);
    expect(gameInput.isAttackHeld()).toBe(true);

    // 松开再按一次才会产生新的队列项
    win.dispatch('keyup', keyEvent('j'));
    win.dispatch('keydown', keyEvent('j'));
    expect(gameInput.consumePress('attack')).toBe(true);
    expect(gameInput.consumePress('attack')).toBe(false);
  });

  it('输入框/可编辑元素内的按键不进入游戏输入', () => {
    const input = Object.assign(new FakeHTMLElement(), { tagName: 'INPUT' });
    const event = keyEvent('w', { target: input });
    win.dispatch('keydown', event);
    expect(event.defaultPrevented).toBe(false);
    expect(gameInput.getMove()).toEqual({ x: 0, y: 0 });
    expect(gameInput.isAttackHeld()).toBe(false);
  });
});

describe('动作队列与攻击按住', () => {
  it('J 入队 attack 并保持按住状态，松手解除', () => {
    win.dispatch('keydown', keyEvent('j'));
    expect(gameInput.consumePress('attack')).toBe(true);
    expect(gameInput.isAttackHeld()).toBe(true);
    win.dispatch('keyup', keyEvent('j'));
    expect(gameInput.isAttackHeld()).toBe(false);
  });

  it('Space→dodge、E→interact、K→skill 分别入队', () => {
    win.dispatch('keydown', keyEvent(' '));
    win.dispatch('keydown', keyEvent('e'));
    win.dispatch('keydown', keyEvent('k'));
    expect(gameInput.consumePress('dodge')).toBe(true);
    expect(gameInput.consumePress('interact')).toBe(true);
    expect(gameInput.consumePress('skill')).toBe(true);
    expect(gameInput.consumePress('dodge')).toBe(false);
    expect(gameInput.consumePress('interact')).toBe(false);
    expect(gameInput.consumePress('skill')).toBe(false);
  });

  it('队列上限为 2，超出的快速连按被丢弃', () => {
    for (let i = 0; i < 5; i += 1) win.dispatch('keydown', keyEvent('j'));
    expect(gameInput.consumePress('attack')).toBe(true);
    expect(gameInput.consumePress('attack')).toBe(true);
    expect(gameInput.consumePress('attack')).toBe(false);
  });

  it('press() 可由触控 UI 入队，同样受上限约束', () => {
    gameInput.press('dodge');
    gameInput.press('dodge');
    gameInput.press('dodge');
    expect(gameInput.consumePress('dodge')).toBe(true);
    expect(gameInput.consumePress('dodge')).toBe(true);
    expect(gameInput.consumePress('dodge')).toBe(false);
  });
});

describe('触控轴与合并', () => {
  it('setTouchAxis 归一化超长向量，getMove 返回触控方向', () => {
    gameInput.setTouchAxis(3, 4);
    const move = gameInput.getMove();
    expect(move.x).toBeCloseTo(0.6, 6);
    expect(move.y).toBeCloseTo(0.8, 6);
    gameInput.setTouchAxis(0.25, -0.5);
    expect(gameInput.getMove()).toEqual({ x: 0.25, y: -0.5 });
  });

  it('键盘 + 触控同时输入时合并并限制长度 <= 1', () => {
    win.dispatch('keydown', keyEvent('d'));
    gameInput.setTouchAxis(1, 0);
    const move = gameInput.getMove();
    expect(Math.hypot(move.x, move.y)).toBeLessThanOrEqual(1 + 1e-9);
    expect(move.x).toBeCloseTo(1, 6);
    expect(move.y).toBeCloseTo(0, 6);
  });

  it('setAttackHeld 控制触控攻击按住状态', () => {
    expect(gameInput.isAttackHeld()).toBe(false);
    gameInput.setAttackHeld(true);
    expect(gameInput.isAttackHeld()).toBe(true);
    gameInput.setAttackHeld(false);
    expect(gameInput.isAttackHeld()).toBe(false);
  });
});

describe('启用/禁用/重置/失焦', () => {
  it('禁用时忽略键盘、触控与动作队列，且 getMove 为零', () => {
    gameInput.setEnabled(false);
    win.dispatch('keydown', keyEvent('w'));
    win.dispatch('keydown', keyEvent('j'));
    gameInput.setTouchAxis(0.5, 0.5);
    gameInput.setAttackHeld(true);
    expect(gameInput.getMove()).toEqual({ x: 0, y: 0 });
    expect(gameInput.isAttackHeld()).toBe(false);
    expect(gameInput.consumePress('attack')).toBe(false);
    expect(gameInput.isEnabled()).toBe(false);
  });

  it('禁用会清空已按住的键与队列，重新启用后不残留', () => {
    win.dispatch('keydown', keyEvent('w'));
    win.dispatch('keydown', keyEvent('j'));
    gameInput.setTouchAxis(1, 0);
    gameInput.setEnabled(false);
    gameInput.setEnabled(true);
    expect(gameInput.getMove()).toEqual({ x: 0, y: 0 });
    expect(gameInput.isAttackHeld()).toBe(false);
    expect(gameInput.consumePress('attack')).toBe(false);
  });

  it('reset() 清空按住与队列，但保持启用状态', () => {
    win.dispatch('keydown', keyEvent('w'));
    win.dispatch('keydown', keyEvent('j'));
    gameInput.press('skill');
    gameInput.reset();
    expect(gameInput.isEnabled()).toBe(true);
    expect(gameInput.getMove()).toEqual({ x: 0, y: 0 });
    expect(gameInput.isAttackHeld()).toBe(false);
    expect(gameInput.consumePress('attack')).toBe(false);
    expect(gameInput.consumePress('skill')).toBe(false);
  });

  it('窗口失焦清除按住状态（防止卡键）', () => {
    win.dispatch('keydown', keyEvent('d'));
    win.dispatch('keydown', keyEvent('j'));
    gameInput.setTouchAxis(1, 0);
    win.dispatch('blur', {});
    expect(gameInput.getMove()).toEqual({ x: 0, y: 0 });
    expect(gameInput.isAttackHeld()).toBe(false);
  });

  it('页面隐藏（visibilitychange）清除按住状态', () => {
    win.dispatch('keydown', keyEvent('d'));
    gameInput.setTouchAxis(1, 0);
    doc.hidden = true;
    doc.dispatch('visibilitychange', {});
    expect(gameInput.getMove()).toEqual({ x: 0, y: 0 });
  });
});
