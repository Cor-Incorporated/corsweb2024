import type { Locale } from '../utils/i18n';

export interface NewsCategoryConfig {
  id: string;
  label: Record<Locale, string>;
  description: Record<Locale, string>;
}

export const NEWS_CATEGORIES = [
  {
    id: 'info',
    label: {
      ja: 'お知らせ',
      en: 'Information',
    },
    description: {
      ja: 'Cor.株式会社からのお知らせ',
      en: 'Company updates from Cor. Inc.',
    },
  },
  {
    id: 'media',
    label: {
      ja: 'メディア',
      en: 'Media',
    },
    description: {
      ja: '外部掲載・発信に関する情報',
      en: 'External coverage and publishing updates',
    },
  },
  {
    id: 'update',
    label: {
      ja: 'アップデート',
      en: 'Update',
    },
    description: {
      ja: 'サービス・サイト・公開情報の更新',
      en: 'Updates to services, the website, and public information',
    },
  },
  {
    id: 'event',
    label: {
      ja: 'イベント',
      en: 'Event',
    },
    description: {
      ja: '登壇・展示・イベント参加に関する情報',
      en: 'Talks, exhibitions, and event participation',
    },
  },
  {
    id: 'award',
    label: {
      ja: '受賞',
      en: 'Award',
    },
    description: {
      ja: '受賞・採択などの公開可能な実績',
      en: 'Awards, selections, and other publishable achievements',
    },
  },
  {
    id: 'press',
    label: {
      ja: 'プレスリリース',
      en: 'Press release',
    },
    description: {
      ja: 'Cor.株式会社が公式に発表するプレスリリース',
      en: 'Official press releases from Cor. Inc.',
    },
  },
] as const satisfies readonly NewsCategoryConfig[];

export const getNewsCategoryConfig = (categoryId: string): NewsCategoryConfig | undefined =>
  NEWS_CATEGORIES.find((category) => category.id === categoryId);

export const getNewsCategoryLabel = (categoryId: string, locale: Locale): string =>
  getNewsCategoryConfig(categoryId)?.label[locale] ?? categoryId;

export const getNewsCategoryIds = (): string[] => NEWS_CATEGORIES.map((category) => category.id);
