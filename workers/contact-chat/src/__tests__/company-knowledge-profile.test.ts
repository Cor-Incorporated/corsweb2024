// @vitest-environment node
/**
 * 受付（AI 受付）が、サイトに載せている会社の基本情報を答えられること（2026-12-23）。
 * 所在地・設立・法人番号などが会社の知識に無く、公開しているのに「公開情報に含まれない」と答えていた。
 * 値はここに写し書きせず、載せているページの元から読んで比べる（片方だけ変えたら落ちる）。
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CONTACT_ALTERNATIVE_EMAIL, CONTACT_ALTERNATIVE_TEL_DISPLAY } from '../../../../src/config/contact-alternatives';
import { COMPANY_KNOWLEDGE } from '../company-knowledge';
import { buildSystemPrompt } from '../llm';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const read = (path: string) => readFileSync(resolve(ROOT, path), 'utf8');

const ja = JSON.parse(read('src/i18n/locales/ja.json'));
const en = JSON.parse(read('src/i18n/locales/en.json'));
const tokushoho = read('src/pages/legal/tokushoho.astro');

type ProfileRow = { label: string; value: string };
const profile = ja.companyPage.profile as ProfileRow[];

// 社名・事業内容・お問い合わせは、会社の知識の別の行が自分の言葉で説明しているので、値の一致では見ない。
const DESCRIBED_ELSEWHERE = ['社名', '事業内容', 'お問い合わせ'];
const factRows = profile.filter(({ label }) => !DESCRIBED_ELSEWHERE.includes(label));

describe('会社概要に載せている基本情報を、受付の知識も持つ', () => {
  it('会社概要の項目を読めている', () => {
    expect(factRows.map(({ label }) => label)).toEqual(expect.arrayContaining(['設立', '代表者', '所在地', '法人番号']));
    expect(profile.length - factRows.length).toBe(DESCRIBED_ELSEWHERE.length);
  });

  it.each(factRows)('$label', ({ value }) => {
    expect(COMPANY_KNOWLEDGE).toContain(value);
  });

  it('英語の所在地', () => {
    const address = (en.companyPage.profile as ProfileRow[]).find(({ label }) => label === 'Address')?.value ?? '';
    const english = address.split(' (〒')[0];
    expect(english).toContain('Tenjin');
    expect(COMPANY_KNOWLEDGE).toContain(english);
  });
});

describe('特定商取引法に基づく表記に載せている連絡先と支払い', () => {
  it.each([CONTACT_ALTERNATIVE_TEL_DISPLAY.ja, CONTACT_ALTERNATIVE_EMAIL, '銀行振込', '納品月の末日締め、翌月末日払い'])('%s', (value) => {
    expect(tokushoho).toContain(value);
    expect(COMPANY_KNOWLEDGE).toContain(value);
  });

  it('電話とメールは、聞かれたときだけ答える', () => {
    expect(COMPANY_KNOWLEDGE).toContain('Give them only when the visitor asks for a phone number or an email address');
  });

  it.each(['intake', 'ambassador'] as const)('%s: 個人の連絡先を扱わない決まりが、会社の公開の連絡先を止めない', (mode) => {
    const prompt = buildSystemPrompt({ mode, locale: 'ja' });
    expect(prompt).toContain('Never request, accept, or repeat back personal contact details');
    expect(prompt).toContain("Cor.'s own published address, phone number and email address");
  });
});

describe('案内するページ', () => {
  it('案内する cor-jp.com のページが、サイトにある', () => {
    const paths = [...COMPANY_KNOWLEDGE.matchAll(/https:\/\/cor-jp\.com(\/[a-z/-]+?)\/(?=[\s;:).]|$)/g)].map((match) => match[1]);
    expect(paths.length).toBeGreaterThan(0);
    expect(paths.length).toBe((COMPANY_KNOWLEDGE.match(/https:\/\//g) ?? []).length);
    for (const path of paths) {
      // 実績記事の URL は Astro が言語別の Markdown から生成する。
      const article = /^\/(en\/)?works\/([a-z-]+)$/.exec(path);
      if (article) {
        const lang = article[1] ? 'en' : 'ja';
        const template = lang === 'en' ? '[lang]/works' : 'works';
        expect(read(`src/pages/${template}/[...slug].astro`)).toContain("getCollection('cases'");
        const page = read(`src/content/cases/${lang}/${article[2]}.md`);
        const frontmatter = page.split(/^---$/m)[1];
        expect(frontmatter, path).toMatch(/^isDraft: false$/m);
        expect(frontmatter, path).toMatch(new RegExp(`^lang: ['"]${lang}['"]$`, 'm'));
        continue;
      }
      const found = [`src/pages${path}.astro`, `src/pages${path}/index.astro`].some((file) => {
        try { return read(file).length > 0; } catch { return false; }
      });
      expect(found, path).toBe(true);
    }
  });

  it('選出の名前が、会社概要と同じ', () => {
    const name = '福岡を代表する企業100選 2026-2027';
    expect(ja.companyPage.fukuoka100Body).toContain(name);
    expect(COMPANY_KNOWLEDGE).toContain(name);
  });
});
