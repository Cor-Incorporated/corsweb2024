import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import QRCode from 'qrcode';
import { describe, expect, it } from 'vitest';
import { findPhoneInquiryLeads } from '../../src/config/contact-guards';
import { LINE_ADD_FRIEND_URL } from '../../src/config/line-contact';
import ja from '../../src/i18n/locales/ja.json';
import en from '../../src/i18n/locales/en.json';

const dist = resolve(process.env.CONTACT_GUARD_DIST_DIR || 'dist');

describe.each([
  { locale: 'ja', prefix: '', t: ja },
  { locale: 'en', prefix: '/en', t: en },
])('LINEの窓口 $locale', ({ locale, prefix, t }) => {
  const line = `${prefix}/line/`;
  const page = (path: string) => readFileSync(resolve(dist, path.slice(1), 'index.html'), 'utf8');
  const open = (path: string) => new JSDOM(page(path)).window.document;

  it('ボタンとQRコードが同じ友だち追加のURLを指す', async () => {
    const doc = open(line);
    expect(doc.querySelector('h1')?.textContent).toBe(t.lineContact.title);
    const add = doc.querySelector('main a[data-line-add]');
    expect(add?.getAttribute('href')).toBe(LINE_ADD_FRIEND_URL);
    expect(add?.getAttribute('rel')).toContain('noopener');
    const drawn = [...doc.querySelectorAll('main [role="img"] svg path')].map((node) => node.getAttribute('d'));
    const expected = new JSDOM(await QRCode.toString(add!.getAttribute('href')!, {
      type: 'svg', margin: 4, errorCorrectionLevel: 'M',
    })).window.document;
    expect(drawn).toEqual([...expected.querySelectorAll('path')].map((node) => node.getAttribute('d')));
  });

  it('LINEを使わない人の行き先があり、電話の案内は出さない', () => {
    const doc = open(line);
    expect(doc.querySelector('main a[href*="source=line"]')?.getAttribute('href')).toBe(`/contact/chat/?source=line&locale=${locale}`);
    expect(doc.querySelector(`main a[href="${prefix}/contact/materials/"]`)).not.toBeNull();
    expect(findPhoneInquiryLeads(doc)).toEqual([]);
  });

  it('トップの2か所、資料のページ、フッターから開ける', () => {
    expect(open(`${prefix}/`).querySelectorAll(`main a[href="${line}"]`)).toHaveLength(2);
    expect(open(`${prefix}/contact/materials/`).querySelector(`main a[href="${line}"]`)).not.toBeNull();
    expect(open(`${prefix}/company/`).querySelector(`footer a[href="${line}"]`)?.textContent?.trim()).toBe(t.lineContact.entryLabel);
  });
});
