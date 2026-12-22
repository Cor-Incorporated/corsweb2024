import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { DOCUMENT_REQUEST_FORM_VISIBLE } from '../../src/config/document-request';
import { COMPANY_DECK_URL } from '../../src/config/site';
import ja from '../../src/i18n/locales/ja.json';
import en from '../../src/i18n/locales/en.json';

const dist = resolve(process.env.CONTACT_GUARD_DIST_DIR || 'dist');

describe.each([
  { locale: 'ja', prefix: '', t: ja },
  { locale: 'en', prefix: '/en', t: en },
])('会社紹介資料 $locale', ({ locale, prefix, t }) => {
  const materials = `${prefix}/contact/materials/`;
  const page = (path: string) => readFileSync(resolve(dist, path.slice(1), 'index.html'), 'utf8');

  it('直接ダウンロードをいつも置き、請求のフォームは旗（DOCUMENT_REQUEST_FORM_VISIBLE）のとおりに出し入れする', () => {
    const html = page(materials);
    const doc = new JSDOM(html).window.document;
    const form = doc.querySelector('main [data-document-request]');
    if (DOCUMENT_REQUEST_FORM_VISIBLE) {
      expect(form?.getAttribute('action')).toBe('/api/contact/document-request');
      expect(form?.getAttribute('data-pdf-href')).toBe('/assets/cor-company-profile.pdf');
      expect(form?.querySelector('input[name="formToken"]')).not.toBeNull();
      expect(form?.querySelector('button[type="submit"]')?.textContent).toBe(t.documentRequest.submit);
    } else {
      expect(form).toBeNull();
      expect(doc.querySelectorAll('main form, main input')).toHaveLength(0);
    }
    expect(html).not.toMatch(/請求を記録|資料は送っていません|Record the request|were not sent/);
    expect(html).not.toMatch(/送付の依頼|request the company introduction.*by mail/i);
    expect(doc.querySelector('h1')?.textContent).toBe(t.documentRequest.title);
    const legacyPdf = doc.querySelector('main a[data-company-material="pdf"][download]');
    expect(legacyPdf?.getAttribute('href')).toBe('/assets/cor-company-profile.pdf');
    expect(legacyPdf?.hasAttribute('data-document-request')).toBe(false);
  });

  it('スライドと相談は同じ言語の窓口で受ける', () => {
    const doc = new JSDOM(page(materials)).window.document;
    const slides = doc.querySelector('main a[data-company-material="slides"]');
    expect(slides?.getAttribute('href')).toBe(COMPANY_DECK_URL);
    expect(slides?.getAttribute('target')).toBe('_blank');
    const contact = doc.querySelector('main a[href*="source=materials"]');
    expect(contact?.getAttribute('href')).toBe(`/contact/chat/?source=materials&locale=${locale}`);
    expect(contact?.hasAttribute('data-company-material')).toBe(false);
  });

  it('フッターと会社概要から資料を開ける', () => {
    const doc = new JSDOM(page(`${prefix}/company/`)).window.document;
    for (const selector of ['footer', 'nav[aria-labelledby="company-links"]']) {
      expect(doc.querySelector(`${selector} a[href="${materials}"]`)?.textContent?.trim()).toBe(t.documentRequest.entryLabel);
    }
  });
});

it('旧URLのPDF直リンクはフォームなしで同じオリジンから取得できる', () => {
  const path = 'assets/cor-company-profile.pdf';
  const pdf = readFileSync(resolve(dist, path));
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdf.equals(readFileSync(resolve(__dirname, '../../public', path)))).toBe(true);
  const pdfHtml = readFileSync(resolve(dist, 'contact/materials/index.html'), 'utf8');
  expect(pdfHtml).toMatch(/href=["']?\/assets\/cor-company-profile\.pdf["']?/);
});

// 公開する資料の上限は 35MB（目安は 10MB）。差し替えたときに、重い版や下書きの題名のまま出さない。
it.each(['cor-company-profile.pdf', 'grift-cli-overview.pdf', 'grift-product-guide-en.pdf'])('公開の資料 %s は PDF で、10MB 以下', (name) => {
  const pdf = readFileSync(resolve(dist, 'assets', name));
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdf.byteLength).toBeGreaterThanOrEqual(50 * 1024);
  expect(pdf.byteLength).toBeLessThanOrEqual(10 * 1024 * 1024);
});
