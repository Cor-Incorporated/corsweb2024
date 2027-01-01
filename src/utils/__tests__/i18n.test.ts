import { getOfferingGroups } from '../../config/offerings';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  getCurrentLocale,
  getLocalizedUrl,
  getOtherLocale,
  emphasizeKyousou,
  getTranslations,
  getJaTranslations,
  type Locale,
} from '../i18n';
import jaJson from '../../i18n/locales/ja.json';
import enJson from '../../i18n/locales/en.json';

const makeUrl = (pathname: string): URL => new URL(`https://example.com${pathname}`);

describe('getCurrentLocale', () => {
  it('returns "ja" for the root path', () => {
    expect(getCurrentLocale(makeUrl('/'))).toBe('ja');
  });

  it('returns "ja" for a non-prefixed path', () => {
    expect(getCurrentLocale(makeUrl('/about'))).toBe('ja');
    expect(getCurrentLocale(makeUrl('/blog/post'))).toBe('ja');
  });

  it.each([
    ['/en', 'en'],
  ] as const)('detects bare prefix %s as %s', (pathname, expected) => {
    expect(getCurrentLocale(makeUrl(pathname))).toBe(expected);
  });

  it.each([
    ['/en/', 'en'],
    ['/en/blog', 'en'],
  ] as const)('detects prefixed sub-path %s as %s', (pathname, expected) => {
    expect(getCurrentLocale(makeUrl(pathname))).toBe(expected);
  });

  it('treats the retired /zh, /ko and /es prefixes as "ja" (those languages are no longer published)', () => {
    expect(getCurrentLocale(makeUrl('/zh'))).toBe('ja');
    expect(getCurrentLocale(makeUrl('/ko/contact'))).toBe('ja');
    expect(getCurrentLocale(makeUrl('/es/blog/post'))).toBe('ja');
  });

  it('treats a false prefix like /english as "ja" (word boundary required)', () => {
    expect(getCurrentLocale(makeUrl('/english'))).toBe('ja');
    expect(getCurrentLocale(makeUrl('/endpoint'))).toBe('ja');
    expect(getCurrentLocale(makeUrl('/esperanto'))).toBe('ja');
    expect(getCurrentLocale(makeUrl('/korean'))).toBe('ja');
  });

  it('does not match a locale that appears mid-path', () => {
    expect(getCurrentLocale(makeUrl('/blog/en'))).toBe('ja');
    expect(getCurrentLocale(makeUrl('/blog/en/post'))).toBe('ja');
    expect(getCurrentLocale(makeUrl('/docs/es/guide'))).toBe('ja');
  });
});

describe('getLocalizedUrl', () => {
  it('returns the path unchanged for "ja"', () => {
    expect(getLocalizedUrl('/about', 'ja')).toBe('/about');
    expect(getLocalizedUrl('/', 'ja')).toBe('/');
  });

  it.each([
    ['/about', 'en', '/en/about'],
    ['/blog/post', 'en', '/en/blog/post'],
  ] as const)('prefixes %s for locale %s', (path, locale, expected) => {
    expect(getLocalizedUrl(path, locale)).toBe(expected);
  });

  it('maps root "/" to the bare locale prefix (no trailing slash)', () => {
    expect(getLocalizedUrl('/', 'en')).toBe('/en');
  });

  it('round-trips with getCurrentLocale for root and non-root paths', () => {
    for (const locale of ['en'] as const) {
      for (const path of ['/', '/blog']) {
        const localized = getLocalizedUrl(path, locale);
        expect(getCurrentLocale(makeUrl(localized))).toBe(locale);
      }
    }
  });
});

describe('getOtherLocale', () => {
  it('cycles through the locale order ja -> en -> ja', () => {
    expect(getOtherLocale('ja')).toBe('en');
    expect(getOtherLocale('en')).toBe('ja');
  });

  it('visits every locale exactly once over a full cycle', () => {
    const visited: Locale[] = [];
    let current: Locale = 'ja';
    for (let i = 0; i < LOCALES.length; i++) {
      current = getOtherLocale(current);
      visited.push(current);
    }
    expect([...visited].sort()).toEqual([...LOCALES].sort());
    expect(current).toBe('ja'); // returns to the start
  });
});

describe('emphasizeKyousou', () => {
  const WRAPPED = '<span class="nowrap">「きょうそう」</span>';

  it('wraps a bracketed occurrence in a nowrap span', () => {
    expect(emphasizeKyousou('「きょうそう」')).toBe(WRAPPED);
  });

  it('leaves text without the bracketed term untouched', () => {
    expect(emphasizeKyousou('きょうそう')).toBe('きょうそう');
    expect(emphasizeKyousou('普通のテキスト')).toBe('普通のテキスト');
    expect(emphasizeKyousou('')).toBe('');
  });

  it('wraps every occurrence when the term appears multiple times', () => {
    const input = '「きょうそう」と「きょうそう」';
    expect(emphasizeKyousou(input)).toBe(`${WRAPPED}と${WRAPPED}`);
  });

  it('wraps the term even when followed by a definition parenthesis', () => {
    // Current behaviour: the regex matches the bracketed term regardless of
    // the following character, so the definition form is also wrapped.
    expect(emphasizeKyousou('「きょうそう」（共創）')).toBe(`${WRAPPED}（共創）`);
  });

  it('does not mutate the original input string', () => {
    const input = '「きょうそう」';
    const copy = input;
    emphasizeKyousou(input);
    expect(input).toBe(copy);
  });
});

const LOCALES: Locale[] = ['ja', 'en'];

describe('getTranslations / getJaTranslations', () => {
  it.each(LOCALES)('returns a non-empty object for locale %s', (locale) => {
    const t = getTranslations(locale);
    expect(t).toBeTypeOf('object');
    expect(t).not.toBeNull();
    expect(Object.keys(t).length).toBeGreaterThan(0);
  });

  it('returns identical top-level keys across both locales, except the ja-only LINE page', () => {
    // LINE の返信は日本語だけなので、窓口の文は ja にだけ置く（ADR-0025 の 2026-12-23 の改訂）。
    expect(getTranslations('en')).not.toHaveProperty('lineContact');
    const reference = Object.keys(getTranslations('ja')).filter((key) => key !== 'lineContact').sort();
    for (const locale of LOCALES) {
      expect(Object.keys(getTranslations(locale)).filter((key) => key !== 'lineContact').sort()).toEqual(reference);
    }
  });

  it('getJaTranslations() is the same object as getTranslations("ja")', () => {
    expect(getJaTranslations()).toBe(getTranslations('ja'));
  });

  it('wires each locale to its own JSON module (no cross-wiring)', () => {
    // Assert identity against the directly-imported JSON so that a mistake like
    // returning ja for en in the translations map is caught. Object identity
    // (toBe) fails if a locale is pointed at the wrong module.
    expect(getTranslations('ja')).toBe(jaJson);
    expect(getTranslations('en')).toBe(enJson);
    expect(getJaTranslations()).toBe(jaJson);
  });
});

// Index-aware recursive key set: objects contribute dotted paths, arrays
// descend into each element with a concrete "[i]" index segment. Using the
// index (rather than a union "[]") means a per-index divergence — e.g. a `link`
// key that moves to a different array position, or a locale gaining/losing an
// array element — surfaces as a distinct path and fails the comparison.
function collectKeys(value: unknown, prefix: string, acc: Set<string>): void {
  if (Array.isArray(value)) {
    value.forEach((el, i) => collectKeys(el, `${prefix}[${i}]`, acc));
  } else if (value !== null && typeof value === 'object') {
    for (const key of Object.keys(value as Record<string, unknown>)) {
      const path = prefix ? `${prefix}.${key}` : key;
      acc.add(path);
      collectKeys((value as Record<string, unknown>)[key], path, acc);
    }
  }
}

function keySet(locale: Locale): Set<string> {
  const acc = new Set<string>();
  collectKeys(getTranslations(locale), '', acc);
  return acc;
}

// Collect the length of every array reachable in the tree, keyed by its
// index-preserving path (e.g. privacy.sections[0].body). Keeping the concrete
// index means a length change in a nested array at ONE position produces a
// distinct Map key, so it cannot be masked by a same-named sibling at another
// index (which a normalized "[]" key would overwrite).
function collectArrayLengths(
  value: unknown,
  prefix: string,
  acc: Map<string, number>,
): void {
  if (Array.isArray(value)) {
    acc.set(prefix, value.length);
    value.forEach((el, i) => collectArrayLengths(el, `${prefix}[${i}]`, acc));
  } else if (value !== null && typeof value === 'object') {
    for (const key of Object.keys(value as Record<string, unknown>)) {
      const path = prefix ? `${prefix}.${key}` : key;
      collectArrayLengths((value as Record<string, unknown>)[key], path, acc);
    }
  }
}

function arrayLengths(locale: Locale): Map<string, number> {
  const acc = new Map<string, number>();
  collectArrayLengths(getTranslations(locale), '', acc);
  return acc;
}

describe('locale JSON key-structure consistency (regression guard M-2)', () => {
  it('has no index-aware key that en carries but ja lacks', () => {
    const en = keySet('en');
    const ja = keySet('ja');
    // かつて works.items は ja が `href`・非ja が `link` で、さらに非ja だけ件数が違うという
    // 食い違いがあった。#313 でキーを `href` にそろえた。いまは両言語とも 7 件で、差分はゼロが正。
    const enNotJa = [...en].filter((k) => !ja.has(k)).sort();
    expect(enNotJa).toEqual([]);
  });

  it('gives every FAQ question the same link in ja and en (ja → en direction)', () => {
    // en → ja だけを見る上の検査では、ja にあって en に無い linkHref を落とせない。
    // 設問ごとに、リンクの有無が同じで、en の行き先が ja の行き先に /en を付けた形であることを見る。
    const ja = getTranslations('ja').faq.questions as Array<{ linkHref?: string; linkLabel?: string }>;
    const en = getTranslations('en').faq.questions as Array<{ linkHref?: string; linkLabel?: string }>;
    expect(en).toHaveLength(ja.length);
    ja.forEach((question, index) => {
      const target = en[index];
      expect(Boolean(target.linkHref), `faq.questions[${index}] linkHref (ja=${question.linkHref}, en=${target.linkHref})`).toBe(
        Boolean(question.linkHref),
      );
      expect(Boolean(target.linkLabel), `faq.questions[${index}] linkLabel`).toBe(Boolean(question.linkLabel));
      if (question.linkHref) expect(target.linkHref).toBe(`/en${question.linkHref}`);
    });
  });

  it('gives works.items the same length in every locale', () => {
    const jaLength = arrayLengths('ja').get('works.items');
    expect(jaLength).toBe(8);
    for (const locale of LOCALES) {
      expect(arrayLengths(locale).get('works.items')).toBe(jaLength);
    }
  });

  it('uses the href key (not link) for every works.items entry in every locale', () => {
    // `link` が残っていると WorksIndex のフォールバック頼みになり、ロケール毎に挙動がぶれる。
    for (const locale of LOCALES) {
      const keys = keySet(locale);
      expect([...keys].filter((k) => /^works\.items\[\d+\]\.link$/.test(k))).toEqual([]);
      expect([...keys].filter((k) => /^works\.items\[\d+\]\.href$/.test(k))).toHaveLength(8);
      const urls = getTranslations(locale).works.items.map((work) => work.href);
      expect(urls).toEqual(getTranslations('ja').works.items.map((work) => work.href));
      expect(new Set(urls).size).toEqual(8);
      for (const url of urls) {
        expect(url).toMatch(/^\/works\/[a-z0-9-]+$/);
        const slug = url.split('/').pop();
        const article = readFileSync(path.resolve('src/content/cases', locale, slug + '.md'), 'utf8');
        expect(article).not.toMatch(/^isDraft:\s*true/m);
        expect(article).toMatch(/^category: /m);
      }
    }
  });
});

// #313: /works・/news・/news/press を全言語で出すために、これらのキーが全ロケールに
// 揃っていることを保証する。1つでも欠けると当該言語のページが undefined を描画する。
describe('works / news / press keys required by every locale (#313)', () => {
  const REQUIRED_PATHS = [
    'nav.press',
    'works.title',
    'works.intro',
    'works.note',
    'works.ndaNote',
    'meta.works.title',
    'meta.works.description',
    'meta.news.title',
    'meta.news.description',
    'meta.press.title',
    'meta.press.description',
    'news.title',
    'news.intro',
    'news.rssLabel',
    'news.empty',
    'news.pressLink',
    'news.prev',
    'news.next',
    'news.countTemplate',
    'news.externalLabel',
    'news.titleSuffix',
    'news.backToList',
    'news.updatedLabel',
    'press.title',
    'press.intro',
    'press.newsListLabel',
    'press.rssLabel',
    'press.empty',
    'press.contactLabel',
    'caseStudy.titleSuffix',
    'caseStudy.breadcrumbWorks',
    'caseStudy.ndaHeading',
    'caseStudy.updatedLabel',
    'caseStudy.nextHeading',
    'caseStudy.nextLead',
    'caseStudy.relatedHeading',
    'caseStudy.categories.grift',
    'caseStudy.categories.confidential-ai',
    'caseStudy.categories.local-llm',
    'caseStudy.categories.ai-contract',
    'caseStudy.categories.tech-culture',
    'caseStudy.ctas.grift',
    'caseStudy.ctas.confidential-ai',
    'caseStudy.ctas.local-llm',
    'caseStudy.ctas.ai-contract',
    'caseStudy.ctas.techCultureAbout',
    'caseStudy.ctas.techCultureContact',
    'nextStep.works.heading',
    'nextStep.works.lead',
    'nextStep.works.ctaLabel',
  ];

  const read = (locale: Locale, path: string): unknown =>
    path
      .split('.')
      .reduce<unknown>(
        (node, key) =>
          node !== null && typeof node === 'object'
            ? (node as Record<string, unknown>)[key]
            : undefined,
        getTranslations(locale),
      );

  it.each(LOCALES)('locale %s defines every required key as a non-empty string', (locale) => {
    const missing = REQUIRED_PATHS.filter((path) => {
      const value = read(locale, path);
      return typeof value !== 'string' || value.trim() === '';
    });
    expect(missing).toEqual([]);
  });

  it.each(LOCALES)('locale %s keeps every placeholder in news.countTemplate', (locale) => {
    // プレースホルダが欠けると「N件中 …」の数字が黙って消える。
    const template = read(locale, 'news.countTemplate') as string;
    for (const placeholder of ['{total}', '{start}', '{end}', '{current}', '{last}']) {
      expect(template).toContain(placeholder);
    }
  });

  it('translates nav.press away from the ja wording in every other locale', () => {
    // 「全言語にキーはあるが中身が ja のコピー」という未翻訳の取りこぼしを検出する。
    const ja = read('ja', 'nav.press');
    for (const locale of LOCALES.filter((l) => l !== 'ja')) {
      expect(read(locale, 'nav.press')).not.toBe(ja);
    }
  });
});

describe('services, products and consulting process (ADR-0022)', () => {
  it.each(LOCALES)('locale %s separates the offer from the stages of consulting', (locale) => {
    const groups = getOfferingGroups(locale, 'test');
    expect(groups.map((group) => [group.id, ...group.links.map((item) => item.id)])).toEqual([
      ['services', 'consulting', 'development', 'internal-ai', 'training'],
      ['products', 'grift', 'smart-glasses'],
      ['process', 'assessment', 'deployment', 'handover'],
    ]);
    for (const group of groups) {
      expect(group.title.trim()).not.toBe('');
      for (const item of group.links) {
        expect(item.name.trim()).not.toBe('');
        expect(item.description.trim()).not.toBe('');
        expect(item.href).not.toContain('/contact');
        expect(item.isExternal).toBe(item.id === 'grift');
      }
    }
    const t = getTranslations(locale);
    expect(JSON.stringify(t)).not.toMatch(/5つの事業|five business (?:lines|areas|pillars)/i);
    expect(t.servicePages.common.costNote).toMatch(locale === 'ja' ? /30万円.*1業務.*370万円〜.*別契約/ : /¥300k.*separate contract.*¥3.7M/);
    expect(t.meta.works.description).toMatch(locale === 'ja'
      ? /Grift.*音声案内.*動画制作.*アンケート.*学生.*間取り.*研修.*技術顧問/
      : /Grift.*voice.*video.*survey.*student.*floor plan.*training.*advice/);
  });

  const profileWording = (locale: Locale) => {
    const t = getTranslations(locale);
    const businessLabels = {
      en: 'Business',
      zh: '业务内容',
      ko: '사업 내용',
      es: 'Actividad',
    } as const;
    const businessLabel = locale === 'ja' ? '事業内容' : businessLabels[locale];
    return {
      'faq.questions[0].answer': t.faq.questions[0].answer,
      'meta.company.description': t.meta.company.description,
      'meta.home.description': t.meta.home.description,
      'meta.home.ogDescription': t.meta.home.ogDescription,
      'meta.about.description': t.meta.about.description,
      'companyPage.profile.business.value':
        t.companyPage.profile.find(({ label }) => label === businessLabel)?.value ?? '',
      'companyPage.lead': t.companyPage.lead,
    };
  };

  // The Japanese copy below is fixed word for word; a change must be a decision, not a side effect.
  const japaneseCopy: Record<string, string> = {
    'faq.questions[0].answer': '毎日の仕事で困っていることをお聞かせください。原因を調べ、必要な仕組みを作り、社員の方が運用できるまで教えます。受託開発や社内でのAI利用、社員研修、Grift、工場向けスマートグラス用ソフトウェアのご相談も承ります。',
    'meta.company.description': 'Cor.株式会社（福岡市）の会社概要です。所在地、設立、資本金、代表者、事業内容、情報セキュリティの状況を載せています。',
    'meta.home.description': '福岡のCor.株式会社は、全国の中小企業に内製化コンサルティングを提供しています。現場で仕事が止まる原因を調べ、必要な仕組みを開発し、導入後は社員の方が自分で運用できるまで教えます。',
    'meta.home.ogDescription': '日々の困りごとの原因を探り、必要な仕組みを作ります。社員の方が運用できるまで、実際の仕事を通して教えます。',
    'meta.about.description': '福岡から全国の中小企業の内製化を支援するCor.株式会社。会社の考え方、代表の歩み、チームを紹介します。',
    'companyPage.profile.business.value': '内製化コンサルティング、業務システムの受託開発、社内AI環境の構築、企業研修と技術顧問。自社製品はGriftと工場向けスマートグラスのソフトウェアです。',
    'companyPage.lead': 'Cor.株式会社は、福岡で内製化コンサルティングを行っています。現場の方と仕事が滞る原因を調べ、今の仕組みで何ができるかを確かめます。必要な開発と情報を守る環境づくりを担い、社員の方が運用できるように教えます。自社製品として、Griftと工場向けスマートグラスのソフトウェアを開発しています。',
  };

  it.each(LOCALES)('locale %s uses the expected wording in the FAQ, meta and company profile', (locale) => {
    const texts = profileWording(locale);
    const jaTexts = profileWording('ja');
    for (const [key, text] of Object.entries(texts)) {
      if (locale === 'ja') {
        expect(text, `${locale} ${key}`).toEqual(japaneseCopy[key]);
      } else {
        expect(text.trim(), key).not.toBe('');
        expect(text, key).not.toEqual(jaTexts[key]);
      }
    }
    expect(texts['faq.questions[0].answer']).toMatch(locale === 'ja'
      ? /受託開発.*AI.*社員研修.*Grift.*スマートグラス用ソフトウェア/
      : /custom software.*AI.*training.*Grift.*software for factory smart glasses/i);
  });
});

// Epic #104: 業種別ページの「02」の欄の見出しは、どの業種でも「相談から、職場での練習まで」。
// 医療だけ「こうお手伝いします。」になっていたのを 2026-10-26 のレビューで直した（#421）。
// 同じ日に、欄の導入文（support.intro）も医療の文にそろえた。ほかの 4 業種は Grift を
// 組み合わせる例に挙げていたが、ADR-0022 で業種別ページから Grift の導線を外している。
// 5 つの業種で見出しと導入文がそろっていることを、言語ごとに確かめる。
describe('industry pages share one support heading and intro, and the 練習 wording (Epic #104)', () => {
  const INDUSTRIES = [
    'industryMedical',
    'industryShigyo',
    'industryConstruction',
    'industryManufacturing',
    'industryEducation',
  ] as const;
  // 各言語で「練習」を言う語。hero.subtitle の結びは、5 業種ともこれを含む。
  const TRAINING_WORDING: Record<Locale, string> = {
    ja: '使い方を練習します。',
    en: 'practice',
  };

  it.each(LOCALES)('locale %s uses the same support.eyebrow, title and intro on every industry page', (locale) => {
    const t = getTranslations(locale);
    for (const field of ['eyebrow', 'title', 'intro'] as const) {
      const observed = Object.fromEntries(INDUSTRIES.map((key) => [key, t[key].support[field]]));
      const expected = Object.fromEntries(INDUSTRIES.map((key) => [key, t.industryShigyo.support[field]]));
      expect(observed, `${locale} support.${field}`).toEqual(expected);
    }
  });

  it.each(LOCALES)('locale %s does not offer Grift in any industry support.intro (ADR-0022)', (locale) => {
    const t = getTranslations(locale);
    const offending = INDUSTRIES.filter((key) => /grift/i.test(t[key].support.intro));
    expect(offending, `${locale} support.intro mentions Grift`).toEqual([]);
  });

  // hero.subtitle の結びも、5 業種とも「練習」で言う（士業だけ「お手伝いします」だった）。
  it.each(LOCALES)('locale %s uses the 練習 wording in every industry hero.subtitle', (locale) => {
    const t = getTranslations(locale);
    const missing = INDUSTRIES.filter((key) => !t[key].hero.subtitle.includes(TRAINING_WORDING[locale]));
    expect(missing, `${locale} hero.subtitle without "${TRAINING_WORDING[locale]}"`).toEqual([]);
  });

  it.each(INDUSTRIES)('%s describes our support in the first person', (key) => {
    const ja = getJaTranslations()[key];
    const en = getTranslations('en')[key];
    expect(ja.hero.subtitle).toContain('私たち');
    expect(ja.support.intro).toContain('私たち');
    expect(en.hero.subtitle).toMatch(/\bwe\b/i);
    expect(en.support.intro).toContain('We');

    // 公開中の提案本文を確認する。代表の署名がある段落や出典の名義は対象外。
    for (const block of [...ja.proposal.lead, ...ja.proposal.sections]) {
      if ('p' in block && typeof block.p === 'string') {
        expect(block.p).not.toMatch(/Cor\.(?:は|が|では)|当社が|弊社/);
      }
    }
  });

  it('uses the 練習 wording in ja', () => {
    const ja = getJaTranslations();
    expect(ja.industryMedical.support.title).toBe('相談から、職場での練習まで');
    const helping = INDUSTRIES.filter((key) => ja[key].hero.subtitle.includes('お手伝いします'));
    expect(helping, 'ja hero.subtitle still says お手伝いします').toEqual([]);
  });
});

// ADR-0022 の改訂（2026-10-26）: Grift の対象は「人材紹介会社・SES の営業」と「自社開発企業の採用担当」。
// Grift の対象を書く文は、2 言語とも採用担当を含める。Grift の利用規範（grift-cli の docs/norms.md）は
// 順位・合否を出す利用を非準拠にしているので、ja の文に「合否」「選考」を書かない。
describe('Grift copy names both audiences (ADR-0022 revision 2026-10-26)', () => {
  const IN_HOUSE_HIRING: Record<Locale, string> = {
    ja: '自社開発企業',
    en: 'build their own software',
  };
  const griftAudienceTexts = (locale: Locale) => {
    const t = getTranslations(locale);
    return {
      'offerings.grift.description': t.offerings.grift.description,
      'works.items[0].description': t.works.items[0].description,
      'offerings.grift.status': t.offerings.grift.status,
    };
  };

  it.each(LOCALES)('locale %s mentions in-house hiring teams wherever it names the Grift audience', (locale) => {
    const missing = Object.entries(griftAudienceTexts(locale))
      .filter(([, text]) => !text.includes(IN_HOUSE_HIRING[locale]))
      .map(([path]) => path);
    expect(missing, `${locale} Grift audience without "${IN_HOUSE_HIRING[locale]}"`).toEqual([]);
  });

  // 採用担当向けの文は、同意の条件（候補者本人が共有した記録から）を必ず書く（grift-cli の docs/norms.md §4）。
  it('says the hiring team reads only what the candidate shares (ja)', () => {
    const t = getJaTranslations();
    const hiringSentences = {
      'offerings.grift.description': t.offerings.grift.description,
    };
    const missing = Object.entries(hiringSentences)
      .filter(([, text]) => !/採用担当.*候補者本人が共有したGitの記録/.test(text))
      .map(([path]) => path);
    expect(missing, 'ja hiring sentence without the consent condition').toEqual([]);
  });

  it.each(LOCALES)('locale %s labels the Grift entry for both placing and hiring', (locale) => {
    const marker: Record<Locale, string> = { ja: '紹介や採用', en: 'place or hire' };
    const audience = getTranslations(locale).finalCta.items[2].audience;
    expect(audience, `${locale} finalCta.items[2].audience`).toContain(marker[locale]);
  });

  it('does not offer Grift for pass/fail screening in ja', () => {
    const offending = Object.entries(griftAudienceTexts('ja'))
      .filter(([, text]) => /合否|選考/.test(text))
      .map(([path]) => path);
    expect(offending, 'ja Grift copy mentions 合否 or 選考').toEqual([]);
  });
});

// 法人番号と適格請求書発行事業者の登録番号は、会社概要の同じ表に 2 言語とも同じ値で載せる。
// 値は 1 か所ずつ。片方の locale だけ直すと、どの locale の・期待の値と実際の値が違うかで落ちる。
describe('company profile lists the corporate number and the qualified invoice issuer registration number', () => {
  const CORPORATE_NUMBER = '6290001104162';
  const INVOICE_REGISTRATION_NUMBER = 'T6290001104162';
  // 足す位置の目印にする「事業内容」の項目名。2 言語とも今の label をそのまま使う。
  const BUSINESS_LABEL: Record<Locale, string> = {
    ja: '事業内容',
    en: 'Business',
  };

  it.each(LOCALES)('locale %s places both company IDs once, after the business item', (locale) => {
    const profile = getTranslations(locale).companyPage.profile;
    const values = profile.map((row) => row.value).join(' | ');
    const businessIndex = profile.findIndex((row) => row.label === BUSINESS_LABEL[locale]);
    expect(
      businessIndex,
      `${locale}: 「事業内容」の要素が見つかりません（label=${BUSINESS_LABEL[locale]}）。実際の label: ${profile
        .map((row) => row.label)
        .join(' | ')}`,
    ).toBeGreaterThanOrEqual(0);

    for (const expected of [CORPORATE_NUMBER, INVOICE_REGISTRATION_NUMBER]) {
      const indexes = profile.flatMap((row, index) => (row.value === expected ? [index] : []));
      expect(
        indexes.length,
        `${locale}: 値 ${expected} の要素が ${indexes.length} 個あります（1 個であるべき）。実際の値: ${values}`,
      ).toBe(1);
      expect(
        indexes[0],
        `${locale}: 値 ${expected} の要素（位置 ${indexes[0]}）が「事業内容」（位置 ${businessIndex}）より前にあります`,
      ).toBeGreaterThan(businessIndex);
    }
  });
});
