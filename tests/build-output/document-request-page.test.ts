import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { COMPANY_PROFILE_PDF_PATHS, DOCUMENT_REQUEST_FORM_VISIBLE } from '../../src/config/document-request';
import ja from '../../src/i18n/locales/ja.json';
import en from '../../src/i18n/locales/en.json';

const dist = resolve(process.env.CONTACT_GUARD_DIST_DIR || 'dist');

describe.each([
  { locale: 'ja' as const, prefix: '', t: ja },
  { locale: 'en' as const, prefix: '/en', t: en },
])('会社紹介資料 $locale', ({ locale, prefix, t }) => {
  const materials = `${prefix}/contact/materials/`;
  const page = (path: string) => readFileSync(resolve(dist, path.slice(1), 'index.html'), 'utf8');

  it('フォームを通して、その言語の PDF を渡す。フォームを出さない設定のときだけ直接のリンクを置く', () => {
    const html = page(materials);
    const doc = new JSDOM(html).window.document;
    const form = doc.querySelector('main [data-document-request]');
    if (DOCUMENT_REQUEST_FORM_VISIBLE) {
      expect(form?.getAttribute('action')).toBe('/api/contact/document-request');
      expect(form?.getAttribute('data-pdf-href')).toBe(COMPANY_PROFILE_PDF_PATHS[locale]);
      for (const name of ['name', 'email', 'company']) {
        expect(form?.querySelector(`input[name="${name}"]`)?.hasAttribute('required'), name).toBe(true);
      }
      expect(form?.querySelector('input[name="formToken"]')).not.toBeNull();
      expect(form?.querySelector('button[type="submit"]')?.textContent).toBe(t.documentRequest.submit);
    } else {
      expect(form).toBeNull();
      expect(doc.querySelectorAll('main form, main input')).toHaveLength(0);
    }
    expect(html).not.toMatch(/請求を記録|資料は送っていません|Record the request|were not sent/);
    expect(html).not.toMatch(/送付の依頼|request the company introduction.*by mail/i);
    expect(doc.querySelector('h1')?.textContent).toBe(t.documentRequest.title);
    const pdf = doc.querySelectorAll('main a[data-company-material="pdf"][download]');
    expect(pdf).toHaveLength(1);
    expect(pdf[0].getAttribute('href')).toBe(COMPANY_PROFILE_PDF_PATHS[locale]);
    expect(pdf[0].hasAttribute('hidden')).toBe(DOCUMENT_REQUEST_FORM_VISIBLE);
  });

  it('公開スライドへつながず、相談は同じ言語の窓口で受ける', () => {
    const doc = new JSDOM(page(materials)).window.document;
    expect(doc.querySelector('a[href*="docs.google.com/presentation"]')).toBeNull();
    const contact = doc.querySelector('main a[href*="source=materials"]');
    expect(contact?.getAttribute('href')).toBe(`/contact/chat/?source=materials&locale=${locale}`);
    expect(contact?.hasAttribute('data-company-material')).toBe(false);
  });

  it('会社のページの資料の案内は、同じ言語の資料のページへつなぐ', () => {
    const html = page(`${prefix}/about/`);
    expect(html).not.toContain('docs.google.com/presentation');
    expect(new JSDOM(html).window.document.querySelector(`main a[href="${materials}"]`)?.textContent).toContain(t.nextStep.about.materialsLabel);
  });

  it('フッターと会社概要から資料を開ける', () => {
    const doc = new JSDOM(page(`${prefix}/company/`)).window.document;
    for (const selector of ['footer', 'nav[aria-labelledby="company-links"]']) {
      expect(doc.querySelector(`${selector} a[href="${materials}"]`)?.textContent?.trim()).toBe(t.documentRequest.entryLabel);
    }
  });
});

it('言語ごとのPDFを同じオリジンから取得できる', () => {
  for (const path of Object.values(COMPANY_PROFILE_PDF_PATHS).map((value) => value.slice(1))) {
    const pdf = readFileSync(resolve(dist, path));
    expect(pdf.equals(readFileSync(resolve(__dirname, '../../public', path))), path).toBe(true);
  }
});

// 公開する資料の上限は 35MB（目安は 10MB）。差し替えたときに、重い版や下書きの題名のまま出さない。
it.each(['cor-company-profile.pdf', 'cor-company-profile-en.pdf', 'grift-cli-overview.pdf', 'grift-product-guide-en.pdf'])('公開の資料 %s は PDF で、10MB 以下', (name) => {
  const pdf = readFileSync(resolve(dist, 'assets', name));
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdf.byteLength).toBeGreaterThanOrEqual(50 * 1024);
  expect(pdf.byteLength).toBeLessThanOrEqual(10 * 1024 * 1024);
});
