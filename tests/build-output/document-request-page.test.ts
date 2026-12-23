import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import ja from '../../src/i18n/locales/ja.json';
import en from '../../src/i18n/locales/en.json';

const dist = resolve(process.env.CONTACT_GUARD_DIST_DIR || 'dist');

describe.each([
  { locale: 'ja' as const, prefix: '', t: ja },
  { locale: 'en' as const, prefix: '/en', t: en },
])('会社紹介資料 $locale', ({ locale, prefix, t }) => {
  const materials = `${prefix}/contact/materials/`;
  const page = (path: string) => readFileSync(resolve(dist, path.slice(1), 'index.html'), 'utf8');

  it('フォームを通してだけ資料を渡し、ページには PDF の URL を書かない', () => {
    const html = page(materials);
    const doc = new JSDOM(html).window.document;
    const form = doc.querySelector('main [data-document-request]');
    expect(form?.getAttribute('action')).toBe('/api/contact/document-request');
    for (const name of ['name', 'email', 'company']) {
      expect(form?.querySelector(`input[name="${name}"]`)?.hasAttribute('required'), name).toBe(true);
    }
    expect(form?.querySelector('input[name="formToken"]')).not.toBeNull();
    expect(form?.querySelector('button[type="submit"]')?.textContent).toBe(t.documentRequest.submit);
    expect(html).not.toMatch(/請求を記録|資料は送っていません|Record the request|were not sent/);
    expect(html).not.toMatch(/送付の依頼|request the company introduction.*by mail/i);
    expect(doc.querySelector('h1')?.textContent).toBe(t.documentRequest.title);
    expect(html).not.toMatch(/\.pdf/i);
    const pdf = doc.querySelectorAll('main a[data-company-material="pdf"]');
    expect(pdf).toHaveLength(1);
    expect(pdf[0].hasAttribute('href')).toBe(false);
    expect(pdf[0].hasAttribute('hidden')).toBe(true);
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

// 資料は非公開の R2 に置き、受付のあとに期限つきの URL で渡す。サイトに PDF を戻すと、フォームなしで開けてしまう。
it('資料の PDF を公開の場所に置かない', () => {
  const files = readdirSync(dist, { recursive: true }).map(String);
  expect(files.filter((name) => /\.pdf$/i.test(name))).toEqual([]);
});

it('これまでの PDF の URL は、同じ言語の資料のページへ一時転送する', () => {
  const { hosting } = JSON.parse(readFileSync(resolve(__dirname, '../../firebase.json'), 'utf8')) as {
    hosting: { redirects: { source: string; destination: string; type: number }[] };
  };
  expect(hosting.redirects.filter(({ source }) => source.endsWith('.pdf'))).toEqual([
    { source: '/assets/cor-company-profile.pdf', destination: '/contact/materials/', type: 302 },
    { source: '/assets/cor-company-profile-en.pdf', destination: '/en/contact/materials/', type: 302 },
    { source: '/assets/grift-cli-overview.pdf', destination: 'https://griftai.org/materials/', type: 302 },
    { source: '/assets/grift-product-guide-en.pdf', destination: 'https://griftai.org/en/materials/', type: 302 },
  ]);
});
