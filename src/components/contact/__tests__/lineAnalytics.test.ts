import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { recordLineAddClick } from '../lineAnalytics';

function click(selector: string): boolean {
  return document.querySelector(selector)!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}

describe('LINEの友だち追加の計測', () => {
  beforeEach(() => {
    document.body.innerHTML = '<a data-line-add href="#line"><span>追加</span></a><a href="#chat">チャット</a>';
    document.addEventListener('click', recordLineAddClick);
  });

  afterEach(() => {
    document.removeEventListener('click', recordLineAddClick);
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it('友だち追加だけを数え、行き先などの値を渡さない', () => {
    const gtag = vi.fn();
    vi.stubGlobal('gtag', gtag);
    click('a span');
    click('a[href="#chat"]');
    expect(gtag.mock.calls).toEqual([['event', 'line_add_click']]);
  });

  it('計測タグがないときや例外が起きたときもリンクが使える', () => {
    expect(click('a span')).toBe(true);
    vi.stubGlobal('gtag', () => { throw new Error('Unavailable'); });
    expect(click('a span')).toBe(true);
  });
});
