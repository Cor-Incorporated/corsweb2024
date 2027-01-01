// ビルド済み dist の業種のページ（5 業種 × 2 言語 = 10 ページ）の検査（設定: vitest.dist.config.ts）。
// `npm run build` の後に `npm run test:dist`。
// PROPOSAL_LOCALES（src/components/industry/proposal-locales.ts）の言語のページは、issue #525 の本文とその訳
// （locale の industry<Name>.proposal、ProposalPage が描く）。一覧に無い言語のページは、旧い本文
// （industry<Name> の hero・challenges・support・cta、*Body.astro）のまま。
// #525 の本文のページで確かめること:
// - H1 は 1 つで、その言語の industry<Name>.proposal.title と同じ
// - 署名の区画は 1 つ。肩書と名前の行が 1 つあり、会社の提供の条件（ISMS の欄・問い合わせ）を含まない
// - 出典の表示が、参考資料の数だけある（本文の [n] と、CTA の後の参考資料の欄。教育は本文の近くのリンク）
// - 問い合わせの入口が業種の source を持ち、行き先（path・source・locale）が浮きボタンと同じ。
//   本文の中に問い合わせページ（/contact と /<lang>/contact）への link が無い
// - 問い合わせのボタンの文は、同じ Cloudia の画面へ進む浮きボタンの文（CloudiaLauncher）と同じ
// - 会社紹介資料は相談と分けて、同じ言語の資料ページへ進む
// - Markdown の記号やコメントが本文に出ていない。サイト内の link はその言語のページを指し、dist に在る
// 10 ページで確かめること:
// - 本文（<main>）が Grift に触れず、Grift へ誘わない
// - 浮きボタンの相談の link が業種の source を持つ
// 旧い本文のままのページで確かめること（一覧から外した言語があるとき）:
// - H1 は 1 つで、その言語の industry<Name>.hero.title と同じ。サービスへの道（IndustryPaths）がある
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { PROPOSAL_LINKS } from '../../src/components/industry/proposal-links';
import { PROPOSAL_LOCALES } from '../../src/components/industry/proposal-locales';
import en from '../../src/i18n/locales/en.json';
import ja from '../../src/i18n/locales/ja.json';

const DIST_DIR = path.resolve(process.env.CONTACT_GUARD_DIST_DIR || 'dist');
const LOCALES = { ja, en } as const;
type LocaleKey = keyof typeof LOCALES;
const PAGE_KEYS = {
  medical: 'industryMedical',
  shigyo: 'industryShigyo',
  construction: 'industryConstruction',
  manufacturing: 'industryManufacturing',
  education: 'industryEducation',
} as const;
type Slug = keyof typeof PAGE_KEYS;
const SLUGS = Object.keys(PAGE_KEYS) as Slug[];
const ALL_CASES = (Object.keys(LOCALES) as LocaleKey[]).flatMap((locale) =>
  SLUGS.map((slug) => ({ locale, slug, name: `${locale}/${slug}` })),
);
const PROPOSAL_CASES = ALL_CASES.filter(({ locale }) => PROPOSAL_LOCALES.includes(locale));
const OLD_CASES = ALL_CASES.filter(({ locale }) => !PROPOSAL_LOCALES.includes(locale));
const CONTACT_PAGE = /^(?:\/(?:en|zh|ko|es))?\/contact\/?(?:[?#]|$)/;

function prefix(locale: LocaleKey): string {
  return locale === 'ja' ? '' : `/${locale}`;
}

function load(locale: LocaleKey, slug: Slug): Document {
  const file = path.join(DIST_DIR, prefix(locale), 'industries', slug, 'index.html');
  expect(existsSync(file), `${file} が無い。先に npm run build を実行する`).toBe(true);
  return new JSDOM(readFileSync(file, 'utf8')).window.document;
}

function main(doc: Document): Element {
  const element = doc.querySelector('main');
  expect(element, '<main> が無い').not.toBeNull();
  return element as Element;
}

function squash(text: string | null | undefined): string {
  return (text ?? '').replace(/\s+/g, ' ').trim();
}

function distHas(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '');
  return [path.join(DIST_DIR, clean, 'index.html'), path.join(DIST_DIR, `${clean}.html`)].some((f) => existsSync(f));
}

const PROPOSAL_PARTS = '[data-proposal-hero], [data-proposal-body], [data-proposal-cta], [data-proposal-sources]';

describe.each(PROPOSAL_CASES)('#525 の本文の業種のページ $name', ({ locale, slug }) => {
  const page = LOCALES[locale][PAGE_KEYS[slug]].proposal;
  const links = PROPOSAL_LINKS[slug];

  it('日々の仕事の例を先に示し、長い説明は項目ごとに開ける', () => {
    const doc = load(locale, slug);
    const example = doc.querySelector('[data-industry-example]');
    expect(example?.closest('details')).toBeNull();
    expect(example?.querySelectorAll('li')).toHaveLength(3);
    const panels = [...doc.querySelectorAll('[data-proposal-body] details')];
    const headings = page.sections.flatMap((block) => 'h2' in block ? [block.h2] : []);
    const titles = panels.map((panel) => squash(panel.querySelector('summary')?.textContent));
    for (const heading of headings) expect(titles).toContain(squash(heading));
    for (const panel of panels) {
      expect(panel.hasAttribute('open')).toBe(false);
      expect(panel.querySelector('summary + div')?.textContent?.trim()).toBeTruthy();
    }
  });

  it('H1 は 1 つで、本文の題と同じ', () => {
    const h1s = [...load(locale, slug).querySelectorAll('h1')].map((h) => squash(h.textContent));
    expect(h1s).toEqual([page.title]);
  });

  it('署名の区画は 1 つで、肩書と名前の行が 1 つ。会社の提供の条件を含まない', () => {
    const voices = load(locale, slug).querySelectorAll('[data-founder-voice]');
    expect(voices.length).toBe(1);
    const voice = voices[0];
    expect(voice.querySelectorAll('[data-founder-byline]').length).toBe(1);
    expect(voice.querySelector('[data-company-note], [data-proposal-cta], [data-industry-inquiry]')).toBeNull();
    expect(voice.textContent ?? '').not.toContain('27001');
  });

  it('出典の表示が参考資料の数だけあり、リンク先がそろう', () => {
    const doc = load(locale, slug);
    const count = links.sources.length;
    const cites = [...doc.querySelectorAll('[data-source-cite]')].map((a) => Number(a.getAttribute('data-source-cite')));
    const nearLinks = [...doc.querySelectorAll('[data-source-link]')].map((a) => Number(a.getAttribute('data-source-link')));
    const cards = doc.querySelectorAll('[data-source-card]');
    const numbers = Array.from({ length: count }, (_, i) => i + 1);
    if (page.sources.length === 0) {
      expect(nearLinks.sort((a, b) => a - b)).toEqual(numbers);
      expect(cards.length).toBe(0);
    } else {
      expect([...new Set(cites)].sort((a, b) => a - b)).toEqual(numbers);
      expect(cards.length).toBe(count);
      [...cards].forEach((card, index) => {
        const href = card.querySelector('a')?.getAttribute('href') ?? '';
        const expected = links.sources[index].startsWith('/') ? `${prefix(locale)}${links.sources[index]}` : links.sources[index];
        expect(href, `参考資料 ${index + 1}`).toBe(expected);
      });
    }
  });

  it('問い合わせの入口が業種の source を持ち、行き先が浮きボタンと同じ。本文に問い合わせページへの link が無い', () => {
    const doc = load(locale, slug);
    const inquiry = doc.querySelectorAll(`[data-industry-inquiry="industry-${slug}"]`);
    expect(inquiry.length).toBe(2);
    expect(inquiry[0].closest('[data-proposal-hero]')).not.toBeNull();
    expect(inquiry[1].closest('[data-proposal-cta]')).not.toBeNull();
    expect(inquiry[1].getAttribute('href')).toBe(inquiry[0].getAttribute('href'));
    expect(squash(inquiry[1].textContent)).toBe(squash(inquiry[0].textContent));
    const url = new URL(inquiry[0].getAttribute('href') ?? '', 'https://cor-jp.com');
    expect(url.searchParams.get('source')).toBe(`industry-${slug}`);
    const chat = new URL(doc.querySelector('#cloudia-launcher')?.getAttribute('data-chat-path') ?? '', url);
    const where = (u: URL) => ({ path: u.pathname, source: u.searchParams.get('source'), locale: u.searchParams.get('locale') });
    expect(where(url), '主ボタンと浮きボタンの行き先').toEqual(where(chat));
    const viaContact = [...main(doc).querySelectorAll(PROPOSAL_PARTS)]
      .flatMap((part) => [...part.querySelectorAll('a[href]')])
      .map((a) => a.getAttribute('href') ?? '')
      .filter((href) => CONTACT_PAGE.test(href));
    expect(viaContact).toEqual([]);
  });

  it('問い合わせのボタンの文は、同じ Cloudia の画面へ進む浮きボタンの文と同じ', () => {
    const doc = load(locale, slug);
    const button = squash(doc.querySelector(`[data-industry-inquiry="industry-${slug}"]`)?.textContent);
    const launcher = doc.querySelector('#cloudia-launcher-open')?.getAttribute('data-label-open') ?? '';
    expect(launcher, '浮きボタンの文が無い').not.toBe('');
    expect({ button, launcher }).toEqual({ button: launcher, launcher });
    expect(button).toBe(page.cta.primary);
  });

  it('会社紹介資料は、相談とは別のリンクで同じ言語の資料ページへ進む', () => {
    const cta = load(locale, slug).querySelector('[data-proposal-cta]');
    const entry = cta?.querySelector('[data-company-materials-entry]');
    const copy = LOCALES[locale].documentRequest;
    expect(entry?.querySelector('a')?.getAttribute('href')).toBe(`${prefix(locale)}/contact/materials/`);
    expect(squash(entry?.querySelector('a')?.textContent)).toBe(copy.entryLabel);
    expect(squash(entry?.textContent)).toContain(copy.entryNote);
    expect(cta?.textContent).not.toMatch(/お申し込み時の連絡先|follow up using the contact details/i);
    expect(cta?.textContent).toContain(locale === 'ja' ? '1営業日以内に内容を確認' : 'review inquiries within one business day');
  });

  it('本文に Markdown の記号・コメントが出ず、サイト内の link は dist に在る', () => {
    const parts = [...main(load(locale, slug)).querySelectorAll(PROPOSAL_PARTS)];
    expect(parts.length).toBeGreaterThanOrEqual(3);
    for (const part of parts) {
      expect(part.textContent ?? '').not.toMatch(/\*\*|##|<!--|\]\(/);
      expect(part.innerHTML).not.toContain('<!--');
      const internal = [...part.querySelectorAll('a[href^="/"]')]
        .map((a) => a.getAttribute('href') ?? '')
        .filter((href) => !href.startsWith('/contact/chat/'));
      for (const href of internal) {
        const pathname = href.split(/[?#]/)[0];
        if (locale !== 'ja') expect(pathname, href).toMatch(new RegExp(`^/${locale}(?:/|$)`));
        expect(distHas(pathname), `${href} が dist に無い`).toBe(true);
      }
    }
  });
});

describe.each(ALL_CASES)('業種のページ $name', ({ locale, slug }) => {
  it('本文が Grift に触れず、Grift へ誘わない', () => {
    const body = main(load(locale, slug));
    expect(body.textContent ?? '', '本文が Grift に触れている').not.toMatch(/grift/i);
    const hrefs = [...body.querySelectorAll('a[href]')].map((a) => a.getAttribute('href') ?? '');
    expect(hrefs.filter((href) => /grift/i.test(href))).toEqual([]);
  });

  it('浮きボタンの相談の link が業種の source を持つ', () => {
    const launcher = load(locale, slug).querySelector('#cloudia-launcher');
    expect(launcher, '浮きボタンが無い').not.toBeNull();
    const chatPath = launcher?.getAttribute('data-chat-path') ?? '';
    const url = new URL(chatPath, 'https://cor-jp.com');
    expect(url.searchParams.get('source')).toBe(`industry-${slug}`);
    expect(url.searchParams.get('locale')).toBe(locale);
  });
});

// 今は 5 言語とも #525 の本文なので空。PROPOSAL_LOCALES から言語を外すと、その言語の 5 ページを見る。
if (OLD_CASES.length > 0) {
  describe.each(OLD_CASES)('旧い本文のままの業種のページ $name', ({ locale, slug }) => {
    it('H1 は 1 つで、その言語の hero.title と同じ。サービスへの道がある', () => {
      const doc = load(locale, slug);
      const h1s = [...doc.querySelectorAll('h1')].map((h) => squash(h.textContent));
      expect(h1s).toEqual([squash(LOCALES[locale][PAGE_KEYS[slug]].hero.title)]);
      expect(doc.querySelector(`[data-industry-paths="industry-${slug}"]`)).not.toBeNull();
    });
  });
}
