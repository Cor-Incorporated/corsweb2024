// @vitest-environment node
// ビルド結果の検査は tests/build-output/home-page.test.ts。
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import jaJson from '../../i18n/locales/ja.json';
import enJson from '../../i18n/locales/en.json';
import { SERVICE_PAGES } from '../../config/services';
import { isContactIntent } from '../../config/site';

const ROOT = path.resolve(__dirname, '../../..');
const LOCALES = { ja: jaJson, en: enJson } as const;
type LocaleKey = keyof typeof LOCALES;
const LOCALE_KEYS = Object.keys(LOCALES) as LocaleKey[];

// 事業と費用、FAQ と相談はそれぞれ一つの区画にまとめる。
const SECTION_ORDER = [
  'ProblemHero',
  'ChallengeGrid',
  'Handover',
  'Commitments',
  'ProofHighlights',
  'ServicesReframed',
  'FinalCta',
];

// 最初の画面に出さない言葉（技術・製品の名前）。どの言語でもラテン文字のまま書く語だけを挙げる
const FIRST_SCREEN_JARGON = /LLM|PoC|RAG|Grift/;

// ADR-0011 の有料入口 3 本
const PAID_ENTRY_INTENTS = ['confidential-ai-assessment', 'local-llm-poc', 'grift-team-beta'];

function indexFile(locale: LocaleKey): string {
  return path.join(ROOT, 'src/pages', locale === 'ja' ? '' : locale, 'index.astro');
}

// index.astro の本文に並んだ部品の名前（<Name /> の自己終了タグ）
function sectionsOf(locale: LocaleKey): string[] {
  const source = readFileSync(indexFile(locale), 'utf8');
  const body = source.slice(source.indexOf('<Layout'), source.indexOf('</Layout>'));
  return [...body.matchAll(/<([A-Z]\w*)\s*\/>/g)].map((m) => m[1]);
}

// サイト内のパスが、ja の元になるファイルとして実在するか（他言語のページは dist のテストで確かめる）
function sourceExists(link: string): boolean {
  if (link === '/security') return existsSync(path.join(ROOT, 'src/pages/security.astro'));
  if (link.startsWith('/services/')) return SERVICE_PAGES.some(({ slug }) => link === '/services/' + slug);
  const [, kind, slug] = link.match(/^\/(works|industries|blog)\/([\w-]+)$/) ?? [];
  if (kind === 'works') return existsSync(path.join(ROOT, 'src/content/cases/ja', `${slug}.md`));
  if (kind === 'industries') return existsSync(path.join(ROOT, 'src/pages/industries', `${slug}.astro`));
  if (kind === 'blog') return existsSync(path.join(ROOT, 'src/content/blog/ja', `${slug}.md`));
  return false;
}

// docs/story-spine.md の「トップとサービスの最後の問いかけは「…」にそろえます。」から締めの一文を取る
function closingLineInSpine(): string {
  const spine = readFileSync(path.join(ROOT, 'docs/story-spine.md'), 'utf8');
  const match = spine.match(/トップとサービスの最後の問いかけは「(.+?)」にそろえます。/);
  expect(match, 'docs/story-spine.md に締めの一文の決まりが見つからない').not.toBeNull();
  return match![1];
}

describe('トップのセクションの並び (#414)', () => {
  it.each(LOCALE_KEYS)('%s: index.astro が決めた並びになっている', (locale) => {
    expect(sectionsOf(locale)).toEqual(SECTION_ORDER);
  });
});

describe('最初の画面の言葉 (#414)', () => {
  it.each(LOCALE_KEYS)('%s: 電話の理由を示し、製造業の想定例を遷移先でも追える', (locale) => {
    const { homeHero, industryJourney } = LOCALES[locale];
    const ja = locale === 'ja';
    expect(homeHero.kicker).toMatch(ja ? /内製化コンサルティング/ : /in-house systems consulting/i);
    expect(homeHero.subtitle).toMatch(ja ? /原因.*作り.*導入後.*社員.*運用.*教え/ : /cause.*build.*train.*run/i);
    expect(homeHero.ask).toMatch(ja ? /手順書.*休み.*電話/ : /call.*day off.*instructions/i);
    expect(homeHero.why).toMatch(ja ? /保存先.*最新版/ : /different places.*version/i);
    expect(homeHero.result).toMatch(ja ? /練習.*検査/ : /practices.*inspection/i);
    expect(homeHero.example).toMatch(ja ? /想定例/ : /scenario/i);
    const searchKey = ja ? '品番' : 'part number';
    expect(homeHero.reply).toContain(searchKey);
    expect(homeHero.reply).toMatch(ja ? /検査記録/ : /inspection record/i);
    const steps = industryJourney.manufacturing.steps.join(' ');
    expect(steps).toContain(searchKey);
    expect(steps).toMatch(ja ? /手順書/ : /instructions/i);
    expect(steps).toMatch(ja ? /検査記録/ : /inspection records/i);
  });

  it.each(LOCALE_KEYS)('%s: ヒーローに技術・製品の名前を出さない', (locale) => {
    const hero = LOCALES[locale].homeHero;
    const texts = {
      kicker: hero.kicker,
      title: hero.title,
      subtitle: hero.subtitle,
      primaryCta: hero.primaryCta,
      secondaryCta: hero.secondaryCta,
      example: hero.example,
      ask: hero.ask,
      reply: hero.reply,
    };
    const hits = Object.entries(texts).filter(([, text]) => FIRST_SCREEN_JARGON.test(text));
    expect(hits, `ヒーローの文言に ${FIRST_SCREEN_JARGON} が入っている`).toEqual([]);
  });
});

describe('日英で同じ並び・同じリンク (#414)', () => {
  const pick = (locale: LocaleKey) => {
    const t = LOCALES[locale];
    return {
      feeCount: t.homeJourney.prices.length,
      challengeLinks: t.homeChallenges.items.map((item) => item.link),
      proofItems: t.proof.items.map((item) => item.id),
      industryLinks: t.homeIndustries.rows.map((row) => row.link),
      finalIntents: t.finalCta.items.map((item) => item.intent),
    };
  };

  it.each(LOCALE_KEYS.filter((l) => l !== 'ja'))('%s: ja と同じ id・リンクが同じ順に並ぶ', (locale) => {
    const ja = pick('ja');
    for (const [key, values] of Object.entries(pick(locale))) {
      const expected = ja[key as keyof typeof ja];
      expect(values, `${key}: ${locale}=${JSON.stringify(values)} / ja=${JSON.stringify(expected)}`).toEqual(expected);
    }
  });

  it('課題のカードのリンク先が実在する', () => {
    const missing = jaJson.homeChallenges.items.map((item) => item.link).filter((link) => !sourceExists(link));
    expect(missing).toEqual([]);
  });

  it('業種の一覧のリンク先が実在する', () => {
    const missing = jaJson.homeIndustries.rows.map((row) => row.link).filter((link) => !sourceExists(link));
    expect(missing).toEqual([]);
  });

  it('早い業種の入口は h2 を足さず、homeIndustries のラベルとリンクをそのまま使い、ヒーローの中にある', () => {
    const source = readFileSync(path.join(ROOT, 'src/components/home/IndustryEntry.astro'), 'utf8');
    expect(source).not.toMatch(/<h[12]\b/);
    expect(source).toContain('t.homeIndustries.eyebrow');
    expect(source).toContain('industryRowsInOrder(t.homeIndustries.rows');
    expect(source).toContain('row.industry');
    expect(source).toContain('getLocalizedUrl(row.link, currentLocale)');
    expect(source).toContain('data-industry-entry={row.slug}');
    expect(source).not.toMatch(/href=["']\/industries\//);
    // 見出しの文（homeIndustries.title）はトップの業種の欄の h2 だけに出す。入口に同じ文を 2 回出さない
    expect(source).not.toContain('t.homeIndustries.title');
    // 画面の下 12% に入ると演出が始まらず透明のまま残るので、入口には演出を付けない
    const template = source.slice(source.indexOf('---', 3) + 3);
    expect(template).not.toContain('data-reveal');

    const hero = readFileSync(path.join(ROOT, 'src/components/home/ProblemHero.astro'), 'utf8');
    const industryEntry = hero.indexOf('<IndustryEntry />');
    const diagnosisLink = hero.indexOf('data-hero-primary-cta');
    expect(industryEntry).toBeGreaterThanOrEqual(0);
    expect(diagnosisLink).toBeGreaterThan(industryEntry);
  });

  it('締めの入口は ADR-0011 の有料入口 3 本で、intent が契約の 7 キーに入っている', () => {
    const intents = jaJson.finalCta.items.map((item) => item.intent);
    expect(intents).toEqual(PAID_ENTRY_INTENTS);
    expect(intents.filter((intent) => !isContactIntent(intent))).toEqual([]);
  });
});

describe('意思決定に必要な情報', () => {
  it.each(LOCALE_KEYS)('%s: 課題4件、手順3点、責任4点、5段階の料金とFAQ5件', (locale) => {
    const { homeChallenges, homeJourney, faq } = LOCALES[locale];
    expect(homeChallenges.items).toHaveLength(4);
    expect(homeJourney.steps).toHaveLength(3);
    expect(homeJourney.items).toHaveLength(4);
    expect([homeJourney.intro, ...homeJourney.prices, ...homeJourney.follow]).toHaveLength(5);
    expect(faq.questions).toHaveLength(5);
  });
});

describe('締めの一文 (docs/story-spine.md)', () => {
  it('ja の締めの見出しが、物語の背骨で決めた一文と同じ', () => {
    expect(jaJson.finalCta.title).toBe(closingLineInSpine());
  });
});
