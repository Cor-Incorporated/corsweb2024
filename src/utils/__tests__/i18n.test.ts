import { readFileSync, readdirSync } from 'node:fs';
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
    expect(jaLength).toBe(7);
    for (const locale of LOCALES) {
      expect(arrayLengths(locale).get('works.items')).toBe(jaLength);
    }
  });

  it('uses the href key (not link) for every works.items entry in every locale', () => {
    // `link` が残っていると WorksIndex のフォールバック頼みになり、ロケール毎に挙動がぶれる。
    // 末尾の研修・技術顧問は href を持たない。href があるのは先の 6 件だけ。
    for (const locale of LOCALES) {
      const keys = keySet(locale);
      expect([...keys].filter((k) => /^works\.items\[\d+\]\.link$/.test(k))).toEqual([]);
      expect([...keys].filter((k) => /^works\.items\[\d+\]\.href$/.test(k))).toHaveLength(6);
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

// ADR-0022: 事業の柱は5本。トップ（services2026）・会社概要・FAQ・meta で同じ並び・同じ言い回しにする。
// 柱の名前の正本は companyPage.business[].name。文中では小文字になる言語があるため大小は区別しない。
describe('business pillars keep one order and wording (ADR-0022)', () => {
  const pillarNames = (locale: Locale) =>
    getTranslations(locale).companyPage.business.map((pillar) => pillar.name);

  // 文中に出てくる順に並べ直した柱の名前。抜け・言い換え・並びの違いは、正本との差として出る。
  const pillarsInTextOrder = (text: string, names: string[]) => {
    const lower = text.toLowerCase();
    return names
      .filter((name) => lower.includes(name))
      .sort((a, b) => lower.indexOf(a) - lower.indexOf(b));
  };

  // 文に出る柱の名前を、出現順の添字にする。大小は区別しない（pillarsInTextOrder と同じ）。
  // ある柱の名前が別の柱の名前の部分文字列なら、長い名前を先に消してから短い名前を探す。
  const pillarIndexesInText = (text: string, names: string[]): number[] => {
    const lowerNames = names.map((name) => name.toLowerCase());
    const isSubstring = lowerNames.some((name, index) =>
      lowerNames.some(
        (other, otherIndex) => otherIndex !== index && name.length > 0 && other.includes(name),
      ),
    );
    if (!isSubstring) {
      return pillarsInTextOrder(text, lowerNames).map((name) => lowerNames.indexOf(name));
    }
    const longestFirst = lowerNames
      .map((name, index) => ({ name, index }))
      .sort((a, b) => b.name.length - a.name.length || a.index - b.index);
    const found = longestFirst.reduce<{ masked: string; hits: { index: number; at: number }[] }>(
      (state, { name, index }) => {
        if (name.length === 0) return state;
        const at = state.masked.indexOf(name);
        if (at < 0) return state;
        return {
          masked: state.masked.split(name).join('\u0000'.repeat(name.length)),
          hits: [...state.hits, { index, at }],
        };
      },
      { masked: text.toLowerCase(), hits: [] },
    );
    return [...found.hits].sort((a, b) => a.at - b.at).map((hit) => hit.index);
  };

  const pillarWording = (locale: Locale) => {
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

  // 実績（src/content/cases/ja/*.md の category）と柱（companyPage.business の添字）の対応。
  const CASE_CATEGORY_PILLAR: Record<string, number> = {
    grift: 0,
    'confidential-ai': 1,
    'local-llm': 1,
    'ai-contract': 3,
  };
  const CASES_DIR = path.resolve('src/content/cases/ja');
  const caseCategories = () =>
    readdirSync(CASES_DIR)
      .filter((name) => name.endsWith('.md'))
      .map((name) => {
        const category = /^category:\s*['"]?([\w-]+)['"]?\s*$/m.exec(readFileSync(path.join(CASES_DIR, name), 'utf8'));
        return category ? category[1] : `(no category in ${name})`;
      });

  it.each(LOCALES)('locale %s names the services2026 items after the pillars, in order', (locale) => {
    const names = getTranslations(locale).services2026.items.map((item) => item.name.split(/\s*[｜|]\s*/)[0]);
    expect(names).toEqual(pillarNames(locale));
  });

  // The Japanese copy below is fixed word for word; a change must be a decision, not a side effect.
  const japaneseCopy: Record<string, string> = {
    'faq.questions[0].answer': '内製化支援のご相談をお受けしています。業務の見直しと既存システムの見極めから、社員の育成、セキュアな社内環境づくりまで一貫して伴走し、御社が自分の手で回せるようになったら手を離します。受託開発や、自社プロダクトのGrift、工場向けスマートグラスについてもご相談いただけます。',
    'meta.company.description': 'Cor.株式会社（福岡市）の会社概要です。所在地、設立、資本金、代表者、事業内容、情報セキュリティの状況を載せています。',
    'meta.home.description': 'Cor.株式会社は、内製化支援に特化した福岡の開発ファームです。業務の見直しと既存システムの見極めから、社員の育成、セキュアな社内環境づくりまで一貫して伴走し、御社が自分の手で回せるようになったら手を離します。製造業をはじめとする中小企業を、福岡から全国に支援しています。',
    'meta.home.ogDescription': '業務の見直しと既存システムの見極めから、社員の育成、セキュアな社内環境づくりまで一貫して伴走し、御社が自分の手で回せるようになったら手を離します。福岡発・全国対応の開発ファームです。',
    'meta.about.description': 'Cor.株式会社は、内製化支援に特化した福岡の開発ファームです。ミッション・ビジョン・バリュー、代表の歩み、チームを載せています。',
    'companyPage.profile.business.value': '内製化支援（業務の見直しと既存システムの見極め、社員の教育、セキュアな社内環境の構築）、ソフトウエアの受託開発および運用、自社プロダクト（Grift、工場向けスマートグラスのソフトウェア）の開発、企業研修・技術顧問',
    'companyPage.lead': 'Cor.株式会社は、内製化支援に特化した福岡の開発ファームです。業務の見直しと既存システムの見極めから、社員の育成、セキュアな社内環境づくりまで一貫して伴走し、御社が自分の手で回せるようになったら手を離します。自社プロダクトとして、Griftと工場向けスマートグラスのソフトウェアを開発しています。',
  };

  it.each(LOCALES)('locale %s uses the expected wording in the FAQ, meta and company profile', (locale) => {
    const texts = pillarWording(locale);
    const jaTexts = pillarWording('ja');
    for (const [key, text] of Object.entries(texts)) {
      if (locale === 'ja') {
        expect(text, `${locale} ${key}`).toEqual(japaneseCopy[key]);
      } else {
        // 同じ key について、en の文に出る柱の添字の並びが ja の並びと一致する。
        // 名前の出ない key（meta を含む）は、ja も en も空の並びで一致する。
        expect(pillarIndexesInText(text, pillarNames(locale)), `${locale} ${key}`).toEqual(
          pillarIndexesInText(jaTexts[key], pillarNames('ja')),
        );
      }
    }
  });

  // 実績の一覧（/works）の meta は、実績のある柱だけを同じ並びと言い回しで挙げる。
  // 実績のない柱まで挙げると、ない実績があるように読めるため（ADR-0007）。
  it.each(LOCALES)('locale %s names only the pillars with case studies, in order, in meta.works.description', (locale) => {
    const categories = caseCategories();
    for (const category of categories) {
      expect(Object.keys(CASE_CATEGORY_PILLAR), `case category ${category}`).toContain(category);
    }
    const withCases = new Set(categories.map((category) => CASE_CATEGORY_PILLAR[category]));
    const names = pillarNames(locale).map((name) => name.toLowerCase());
    const description = getTranslations(locale).meta.works.description;
    if (locale === 'ja') {
      // 柱 4（内製化支援・受託開発）は、/works では実績の中身で書く（ADR-0022 の 2026-12-22 の改訂）。
      expect(description, locale).toEqual('弊社が開発したGriftと、社外に出さないセキュアな社内環境（ローカルAI等）を整える手順を紹介します。データ移行、業務システムの開発など、実際に担当した仕事と変更点も掲載しています。');
      names[CASE_CATEGORY_PILLAR['ai-contract']] = 'データ移行、業務システム';
    } else if (locale === 'en') {
      // Same as ja: pillar 4 is described by what the case studies cover.
      names[CASE_CATEGORY_PILLAR['ai-contract']] = 'data migration and business systems';
    }
    const expected = names.filter((_, index) => withCases.has(index));
    expect(pillarsInTextOrder(description, names), locale).toEqual(expected);
  });
});

// Epic #104: 業種別ページの「02」の欄の見出しは、どの業種でも「弊社は、こう伴走します。」。
// 医療だけ「こうお手伝いします。」になっていたのを 2026-10-26 のレビューで直した（#421）。
// 同じ日に、欄の導入文（support.intro）も医療の文にそろえた。ほかの 4 業種は Grift を
// 組み合わせる例に挙げていたが、ADR-0022 で業種別ページから Grift の導線を外している。
// 5 つの業種で見出しと導入文がそろっていることを、言語ごとに確かめる。
describe('industry pages share one support heading and intro, and the 伴走 wording (Epic #104)', () => {
  const INDUSTRIES = [
    'industryMedical',
    'industryShigyo',
    'industryConstruction',
    'industryManufacturing',
    'industryEducation',
  ] as const;
  // 各言語で「伴走」を言う語。hero.subtitle の結びは、5 業種ともこれを含む。
  const BANSO_WORDING: Record<Locale, string> = {
    ja: '伴走します。',
    en: 'walk with you',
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

  // hero.subtitle の結びも、5 業種とも「伴走」で言う（士業だけ「お手伝いします」だった）。
  it.each(LOCALES)('locale %s uses the 伴走 wording in every industry hero.subtitle', (locale) => {
    const t = getTranslations(locale);
    const missing = INDUSTRIES.filter((key) => !t[key].hero.subtitle.includes(BANSO_WORDING[locale]));
    expect(missing, `${locale} hero.subtitle without "${BANSO_WORDING[locale]}"`).toEqual([]);
  });

  it.each(INDUSTRIES)('%s describes our support in the first person', (key) => {
    const ja = getJaTranslations()[key];
    const en = getTranslations('en')[key];
    expect(ja.hero.subtitle).toContain('弊社');
    expect(ja.support.intro).toContain('弊社のサービス');
    expect(en.hero.subtitle).toMatch(/\bwe\b/i);
    expect(en.support.intro).toContain('our services');

    // 公開中の提案本文を確認する。代表の署名がある段落や出典の名義は対象外。
    for (const block of [...ja.proposal.lead, ...ja.proposal.sections]) {
      if ('p' in block && typeof block.p === 'string') {
        expect(block.p).not.toMatch(/Cor\.(?:は|が|では)|当社が/);
      }
    }
  });

  it('uses the 伴走 wording in ja', () => {
    const ja = getJaTranslations();
    expect(ja.industryMedical.support.title).toBe('弊社は、こう伴走します。');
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
      'services2026.items[0].description': t.services2026.items[0].description,
      'works.items[0].description': t.works.items[0].description,
      'companyPage.business[0].status': t.companyPage.business[0].status,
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
      'services2026.items[0].description': t.services2026.items[0].description,
    };
    const missing = Object.entries(hiringSentences)
      .filter(([, text]) => !text.includes('自社開発企業の採用担当が、候補者本人が共有した記録から'))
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
