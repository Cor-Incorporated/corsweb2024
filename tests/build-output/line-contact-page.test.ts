import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import QRCode from 'qrcode';
import { describe, expect, it } from 'vitest';
import { findPhoneInquiryLeads } from '../../src/config/contact-guards';
import { LINE_ADD_FRIEND_URL } from '../../src/config/line-contact';
import ja from '../../src/i18n/locales/ja.json';

const dist = resolve(process.env.CONTACT_GUARD_DIST_DIR || 'dist');

describe('LINEの窓口（日本語だけ）', () => {
  const line = '/line/';
  const page = (path: string) => readFileSync(resolve(dist, path.slice(1), 'index.html'), 'utf8');
  const open = (path: string) => new JSDOM(page(path)).window.document;

  it('ボタンとQRコードが同じ友だち追加のURLを指す', async () => {
    const doc = open(line);
    expect(doc.querySelector('h1')?.textContent).toBe(ja.lineContact.title);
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
    expect(doc.querySelector('main a[href*="source=line"]')?.getAttribute('href')).toBe('/contact/chat/?source=line&locale=ja');
    expect(doc.querySelector(`main a[href="/contact/materials/"]`)).not.toBeNull();
    expect(findPhoneInquiryLeads(doc)).toEqual([]);
  });

  it('トップの2か所、資料のページ、フッターから開ける', () => {
    expect(open('/').querySelectorAll(`main a[href="${line}"]`)).toHaveLength(2);
    expect(open('/contact/materials/').querySelector(`main a[href="${line}"]`)).not.toBeNull();
    expect(open('/company/').querySelector(`footer a[href="${line}"]`)?.textContent?.trim()).toBe(ja.lineContact.entryLabel);
  });
});

// 返信は日本語だけなので、英語のページからは LINE へつながない（ADR-0025 の 2026-12-23 の改訂）。
it('英語のページに LINE の窓口への案内を置かず、/en/line/ も作らない', () => {
  const en = resolve(dist, 'en');
  const pages = readdirSync(en, { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.html'));
  expect(pages.length).toBeGreaterThan(10);
  const linked = pages.filter((name) => /href=["']?(?:https:\/\/cor-jp\.com)?(?:\/en)?\/line\/|lin\.ee|line\.me\/R/.test(readFileSync(resolve(en, name), 'utf8')));
  expect(linked).toEqual([]);
  expect(existsSync(resolve(en, 'line'))).toBe(false);
});
