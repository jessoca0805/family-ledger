import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installImeEnterGuard } from './ime-guard';

describe('installImeEnterGuard', () => {
  let input: HTMLInputElement;
  let onEnter: ReturnType<typeof vi.fn<() => void>>;
  let uninstall: () => void;

  beforeEach(() => {
    vi.useFakeTimers();
    input = document.createElement('input');
    document.body.appendChild(input);
    onEnter = vi.fn<() => void>();
    input.addEventListener('keydown', (e) => e.key === 'Enter' && onEnter());
    uninstall = installImeEnterGuard(window);
  });

  afterEach(() => {
    uninstall();
    input.remove();
    vi.useRealTimers();
  });

  const enter = (init: KeyboardEventInit = {}, keyCode?: number) => {
    const e = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...init });
    if (keyCode !== undefined) Object.defineProperty(e, 'keyCode', { get: () => keyCode });
    input.dispatchEvent(e);
    return e;
  };

  it('擋下選字中的 Enter（Chrome：isComposing）', () => {
    const e = enter({ isComposing: true });
    expect(onEnter).not.toHaveBeenCalled();
    expect(e.defaultPrevented).toBe(true);
  });

  it('擋下選字結束後的 Enter（Safari：keyCode 229）', () => {
    enter({}, 229);
    expect(onEnter).not.toHaveBeenCalled();
  });

  it('擋下緊接在 compositionend 後面的 Enter', () => {
    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    enter();
    expect(onEnter).not.toHaveBeenCalled();
  });

  it('一般的 Enter 照常送出', () => {
    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    vi.setSystemTime(Date.now() + 200);
    const e = enter();
    expect(onEnter).toHaveBeenCalledTimes(1);
    expect(e.defaultPrevented).toBe(false);
  });
});
