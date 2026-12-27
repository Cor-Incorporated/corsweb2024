/**
 * ブログ著者（Person）の正本（ADR-0017: 著者は 1 か所で定義し @id で参照する / Epic #330）。
 * 著者ボックス・About の #founder-story・Article.author・Organization.founder がここを読む。
 * 写真と経歴の再掲載は CEO 承認済み（2026-09-27）。
 *
 * 事実の出典（推測で足さない。変えるときは出典側も確認する）:
 * - 日本語名「寺田 康佑」/ 役職: privacy.businessTable・security.basicPolicy.signatureName（2 言語）
 * - 英字名「Kousuke Terada」: i18n teamData.name（2 言語）。Git の作者名 "Terada Kousuke"、LinkedIn / Facebook の
 *   URL（kousuketerada / kousuke.terada）とも一致するため、en/es の "Kosuke" 表記はこちらに統一した
 * - 韓国語表記「데라다 코스케」: 構造化データの別名として残す（韓国語の page は廃止したが、過去の表記と同一人物であることを示す別名は変えない）
 * - 写真 /assets/k-terada-2026.avif（Person.image）と紹介文: i18n teamData（紹介文は teamData の id で引く）。
 *   著者ボックスは 64px の円で表示するため、同じ写真を顔の周りで切り抜いて 128×128 に縮小した avatar（/assets/k-terada-2026-128.avif）を使う。
 *   画像は firebase.json で 1 年 immutable にキャッシュされる。写真を替えるときは同じ名前に上書きせず、新しいファイル名にする
 *   （旧名 k-terada.avif / k-terada-128.avif は外部からの参照用に新しい写真で上書きして残す。サイト内からは参照しない）
 * - ハンドル「Terisuke」: 全記事の frontmatter author。X アカウント cor_terisuke
 * - sameAs: 代表個人のアカウント。x.com/cor_terisuke は個人アカウント（CEO 判断 2026-09-27）のため
 *   Organization.sameAs には入れず、ここにだけ置く（フッター表示用の定義 FOUNDER_SOCIAL_URLS から読む）。
 *   LinkedIn は kousuketerada（CEO 確認済み。旧記事側の teradakousuke は誤り）
 */
import { getLocalizedUrl, getTranslations, type Locale } from '../utils/i18n';
import { FOUNDER_SOCIAL_URLS, ORGANIZATION_ID, SITE_ORIGIN } from './organization';

export type AuthorProfile = {
  /** URL / @id 用の識別子 */
  id: string;
  /** schema.org の @id（https://cor-jp.com/#person-<id>） */
  personId: string;
  /** frontmatter の author に書かれる値（大文字小文字は区別しない） */
  handles: readonly string[];
  /** 画面表示と JSON-LD の name（ロケール別） */
  names: Record<Locale, string>;
  jobTitles: Record<Locale, string>;
  /** 同一人物の別表記（JSON-LD の alternateName） */
  alternateNames: readonly string[];
  /** 構造化データ用の写真（原寸） */
  image: string;
  /** 著者ボックス用の縮小写真（128×128。64px 表示の 2x） */
  avatar: string;
  /** プロフィールのあるページ（ロケールで接頭辞を付ける） */
  profilePath: string;
  sameAs: readonly string[];
};

export const KOUSUKE_TERADA: AuthorProfile = {
  id: 'kousuke-terada',
  personId: `${SITE_ORIGIN}/#person-kousuke-terada`,
  handles: ['terisuke'],
  names: {
    ja: '寺田 康佑',
    en: 'Kousuke Terada',
  },
  jobTitles: {
    ja: '代表取締役',
    en: 'Representative Director',
  },
  // 'Kosuke Terada' は統一前の旧表記。過去の言及と同一人物であることを示すため別名として残す
  alternateNames: ['寺田康佑', '寺田 康佑', 'テラダコウスケ', 'Kousuke Terada', 'Kosuke Terada', '데라다 코스케', 'terisuke'],
  image: '/assets/k-terada-2026.avif',
  avatar: '/assets/k-terada-2026-128.avif',
  profilePath: '/about/#founder-story',
  sameAs: [
    ...FOUNDER_SOCIAL_URLS,
    'https://www.linkedin.com/in/kousuketerada/',
    'https://www.facebook.com/kousuke.terada.35',
    'https://qiita.com/terisuke',
    // 代表本人の note と GitHub（2026-10-23 追加。note は代表が本人の記事と確認済み、GitHub は PR の作者の
    // アカウント）。著者ボックスにもこの順で出す
    'https://note.com/cor_instrument',
    'https://github.com/terisuke',
  ],
};

const AUTHORS: readonly AuthorProfile[] = [KOUSUKE_TERADA];

/** frontmatter の author（例: "Terisuke"）から著者プロフィールを引く。未登録なら undefined。 */
export function findAuthor(handle: string | undefined): AuthorProfile | undefined {
  const key = (handle ?? '').trim().toLowerCase();
  return AUTHORS.find((author) => author.handles.includes(key));
}

/** 紹介文は i18n の teamData から、著者と同じ id のエントリーを読む（翻訳の正本は i18n。二重管理しない）。 */
export function authorBio(author: AuthorProfile, locale: Locale): string | undefined {
  const members = getTranslations(locale).teamData as readonly { id?: string; description?: string }[];
  return members.find((member) => member.id === author.id)?.description;
}

/** 著者ボックスに出すリンク名（sameAs のホスト名から決める。未知のホストは出さない）。 */
const SAME_AS_LABELS: readonly [RegExp, string][] = [
  [/^https:\/\/(?:www\.)?x\.com\//, 'X'],
  [/^https:\/\/note\.com\//, 'note'],
  [/^https:\/\/qiita\.com\//, 'Qiita'],
  [/^https:\/\/github\.com\//, 'GitHub'],
  [/^https:\/\/(?:www\.)?linkedin\.com\//, 'LinkedIn'],
  [/^https:\/\/(?:www\.)?facebook\.com\//, 'Facebook'],
];

export function authorLinks(author: AuthorProfile): { label: string; href: string }[] {
  return author.sameAs.flatMap((href) => {
    const label = SAME_AS_LABELS.find(([pattern]) => pattern.test(href))?.[1];
    return label ? [{ label, href }] : [];
  });
}

export function authorProfileUrl(author: AuthorProfile, locale: Locale): string {
  return `${SITE_ORIGIN}${getLocalizedUrl(author.profilePath, locale)}`;
}

/** Person JSON-LD（記事ページに出し、Article.author から @id で参照する）。 */
export function buildPersonJsonLd(author: AuthorProfile, locale: Locale): Record<string, unknown> {
  const bio = authorBio(author, locale);
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    '@id': author.personId,
    name: author.names[locale],
    alternateName: author.alternateNames.filter((name) => name !== author.names[locale]),
    jobTitle: author.jobTitles[locale],
    worksFor: { '@id': ORGANIZATION_ID },
    image: `${SITE_ORIGIN}${author.image}`,
    url: authorProfileUrl(author, locale),
    ...(bio && { description: bio }),
    sameAs: [...author.sameAs],
  };
}
