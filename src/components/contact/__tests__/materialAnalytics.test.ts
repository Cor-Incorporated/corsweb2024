import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { recordMaterialClick } from '../materialAnalytics';

const markup = `
  <a data-company-material="slides" href="#slides"><span>Slides</span></a>
  <a data-company-material="pdf" href="#pdf" download>PDF</a>
  <a href="#consult">Consult</a>
  <a data-company-material="unknown" href="#other">Other</a>`;

function click(selector: string): boolean {
  return document.querySelector(selector)!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}

describe('会社紹介資料のリンクの計測', () => {
  beforeEach(() => {
    document.body.innerHTML = markup;
    document.addEventListener('click', recordMaterialClick);
  });

  afterEach(() => {
    document.removeEventListener('click', recordMaterialClick);
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it('リンク先と入力の値を渡さず、資料の種類だけを数える。相談・送信には数えない', () => {
    const gtag = vi.fn();
    vi.stubGlobal('gtag', gtag);
    document.querySelector('a')!.href = '#slides?email=reader@example.com';
    expect(click('a span')).toBe(true);
    expect(click('a[download]')).toBe(true);
    click('a[href="#consult"]');
    click('a[data-company-material="unknown"]');
    expect(gtag.mock.calls).toEqual([['event', 'company_slides_click'], ['event', 'company_pdf_click']]);
  });

  it('ページの入れ替えで二重に記録しない', () => {
    const gtag = vi.fn();
    vi.stubGlobal('gtag', gtag);
    document.body.innerHTML = markup;
    document.addEventListener('click', recordMaterialClick);
    click('a span');
    expect(gtag).toHaveBeenCalledTimes(1);
  });

  it('計測タグがないときや例外が起きたときもリンクが使える', () => {
    expect(click('a span')).toBe(true);
    vi.stubGlobal('gtag', () => { throw new Error('Unavailable'); });
    expect(click('a[download]')).toBe(true);
  });
});
