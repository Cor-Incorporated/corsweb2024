/**
 * サイト共通の JSON-LD（Organization / WebSite / FAQPage）。ADR-0017（構造化データは本文に表示している
 * 内容だけ・会社は 1 か所で定義し @id で参照）に沿って:
 * - Organization に固定の @id を付け、記事の publisher / author / copyrightHolder から参照で解決できるようにする
 * - 社名はロケール別表記 + legalName は正式名（ADR-0007）。sameAs は会社アカウントのみ
 * - FAQPage は本文に Q&A を表示しているページ（Faq.astro）だけで、表示と同じデータから出す
 * - SearchAction（Google は 2024-11 に sitelinks search box を廃止）は出さない
 */
import {
  LEGAL_NAME,
  ORGANIZATION_ID,
  ORGANIZATION_LOGO,
  ORGANIZATION_NAMES,
  ORGANIZATION_SAME_AS,
  SITE_ORIGIN,
  WEBSITE_ID,
} from '../config/organization';
import { KOUSUKE_TERADA } from '../config/author';
import { getGeneralConsultationUrl, isContactChatPrimary } from '../config/site';
import { getTranslations, type Locale } from './i18n';

export type JsonLd = Record<string, unknown>;

const SITE_LOCALES: readonly Locale[] = ['ja', 'en', 'zh', 'ko', 'es'];

/** 他ロケールの正式表記（name 以外）。同一エンティティの別名として示す。 */
function alternateNames(locale: Locale): string[] {
  return [...new Set(Object.values(ORGANIZATION_NAMES))].filter((name) => name !== ORGANIZATION_NAMES[locale]);
}

/**
 * 記事の author / publisher に入れる Organization の参照。正本のノード（buildOrganizationJsonLd）と
 * 同じ @id・同じ社名を使う（社名や @id を各所に直書きしない）。
 */
export function organizationRef(locale: Locale): JsonLd {
  return { '@type': 'Organization', '@id': ORGANIZATION_ID, name: ORGANIZATION_NAMES[locale], url: `${SITE_ORIGIN}/` };
}

export function buildOrganizationJsonLd(locale: Locale): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': ORGANIZATION_ID,
    name: ORGANIZATION_NAMES[locale],
    legalName: LEGAL_NAME,
    alternateName: alternateNames(locale),
    url: `${SITE_ORIGIN}/`,
    logo: ORGANIZATION_LOGO,
    description: getTranslations(locale).meta.home.description,
    // 問い合わせ窓口はフッターと同じURLを示す。
    ...(isContactChatPrimary() && {
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'general inquiries',
        url: `${SITE_ORIGIN}${getGeneralConsultationUrl(locale, 'footer')}`,
        availableLanguage: ['Japanese', 'English'],
      },
    }),
    // 所在地・設立・選出は会社概要ページ（/company）に表示している事実（ADR-0017・ADR-0022）
    address: {
      '@type': 'PostalAddress',
      streetAddress: '中央区天神2丁目3-10 天神パインクレスト719号',
      addressLocality: '福岡市',
      addressRegion: '福岡県',
      postalCode: '810-0001',
      addressCountry: 'JP',
    },
    foundingDate: '2023-12-19',
    slogan: getTranslations(locale).homeHero.title.replace(/<br\s*\/?>/g, locale === 'ja' || locale === 'zh' ? '' : ' ').replace(/<[^>]+>/g, ''),
    award: '福岡を代表する企業100選 2026-2027（Made In Local）',
    sameAs: [...ORGANIZATION_SAME_AS],
    // 代表者の事実は config/author.ts が正本（記事ページの Person ノードと同じ @id）
    founder: {
      '@type': 'Person',
      '@id': KOUSUKE_TERADA.personId,
      name: KOUSUKE_TERADA.names[locale],
      jobTitle: KOUSUKE_TERADA.jobTitles[locale],
    },
  };
}

export function buildWebSiteJsonLd(locale: Locale): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': WEBSITE_ID,
    name: ORGANIZATION_NAMES[locale],
    alternateName: alternateNames(locale),
    url: `${SITE_ORIGIN}/`,
    inLanguage: [...SITE_LOCALES],
    publisher: { '@id': ORGANIZATION_ID },
  };
}

export type ServiceJsonLdInput = {
  /** サイト基準のパス（例: `/en/services/local-llm-poc/`） */
  path: string;
  /** ページの見出しに表示しているサービス名 */
  name: string;
  /** ページの description（meta）と同じ文 */
  description: string;
};

/**
 * サービスのページ（ADR-0024）の Service。表示しているサービス名と説明だけを載せ、提供元は Organization の @id で
 * 参照する。価格はページに出していないので offers は付けない。対象地域もページに表示していないので書かない。
 */
export function buildServiceJsonLd(locale: Locale, { path, name, description }: ServiceJsonLdInput): JsonLd {
  const url = new URL(path, `${SITE_ORIGIN}/`).toString();
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    '@id': `${url}#service`,
    name,
    description,
    url,
    provider: organizationRef(locale),
  };
}

export type FaqItem = { question: string; answer: string };

/** 本文に表示している Q&A と同じデータから FAQPage を作る（表示していない Q&A を載せない）。 */
export function buildFaqPageJsonLd(items: readonly FaqItem[]): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  };
}
