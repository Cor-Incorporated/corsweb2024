import type { APIRoute } from 'astro';
import { GRIFT_CLI_RELEASE } from '../config/grift-cli';
import { GRIFT_CLI_GITHUB_URL, getGeneralConsultationUrl, getGriftBaseUrl } from '../config/site';
import { getOfferingGroups } from '../config/offerings';
import { getJaTranslations } from '../utils/i18n';

/**
 * llms.txt — 回答エンジン・LLM 向けのサイト要約（https://llmstxt.org/ の形式）。
 *
 * 会社の事実（サービス・自社製品・所在地・設立・情報セキュリティの状況）と主要ページを Markdown で渡す。
 * 本文はページに表示している事実だけにする（ADR-0017・ADR-0022）。未確定の予定は「予定」「構想」と書く。
 * ISMS は登録済みの事実（範囲・登録番号・有効期間）を、会社概要と同じ文（ja.json の companyPage.securityBody）で書き、
 * 範囲を広げない（ADR-0007）。内容を変えたら CONTENT_AS_OF も更新する。
 * Grift CLI の版は正本（src/config/grift-cli.ts、ADR-0023）から入れ、行に公開日を書く。版だけが変わったときは
 * CONTENT_AS_OF を変えない。
 */
const CONTENT_AS_OF = '2027-01-01';

export const GET: APIRoute = () => {
  const site = (import.meta.env.SITE || 'https://cor-jp.com').replace(/\/$/, '');
  const grift = getGriftBaseUrl();
  const consultation = getGeneralConsultationUrl('ja', 'llms-txt');
  const ja = getJaTranslations();
  // ナビと同じ行き先にそろえ、サイト内のパスだけを末尾 / の絶対 URL にする。
  const pageUrl = (href: string) => {
    const url = new URL(href, site);
    if (!url.pathname.endsWith('/')) url.pathname += '/';
    return url.href;
  };
  const [services, products, process] = getOfferingGroups('ja', 'llms');
  const lines = (group: typeof services | typeof process) =>
    group.links.map(({ name, description, href, isExternal }) =>
      `- [${name}](${isExternal ? href : pageUrl(href)}): ${description}`,
    ).join('\n');
  const productLines = products.links.map(({ id, name, description, href, isExternal }, index) => {
    const link = isExternal ? href : pageUrl(href);
    if (id !== 'grift') return `${index + 1}. [${name}](${link}): ${description}`;
    return `${index + 1}. ${name} ${ja.griftBridge.title} [製品ページ](${link})
   ${description}`;
  }).join('\n');
  const fees = ja.homeJourney.prices.map(({ label, price, term }) =>
    `- ${label}は${price}（${ja.homeJourney.tax}）、${term}です。`,
  ).join('\n');
  const cases = ja.works.items.map(({ name, href, tag }) =>
    `- [${name}](${pageUrl(href)}): ${tag}`,
  ).join('\n');
  const body = `# Cor.株式会社（Cor.Inc.）

> ${ja.meta.home.description}

Cor.株式会社（読み: コー株式会社、英文表記: Cor.Inc.）は福岡市に本社を置く。情報は${CONTENT_AS_OF}時点。

## 会社概要

- 社名: Cor.株式会社（Cor.Inc.）
- 設立: 2023年12月19日（資本金100万円）
- 代表者: 代表取締役 寺田 康佑
- 所在地: 〒810-0001 福岡県福岡市中央区天神2丁目3-10 天神パインクレスト719号
- 対応地域: 福岡を拠点に全国対応（オンライン可）
- 業種別の相談: ${site}${consultation}
- 情報セキュリティ: ${ja.companyPage.securityBody}
- 選出: 福岡を代表する企業100選 2026-2027（Made In Local）

## ${services.title}

${lines(services)}

## ${products.title}

${productLines}

### Griftの提供状況

エンジニア本人がGrift CLIで手元のGit履歴を計測し、共有する記録を選びます。計測に生成AIは使いません。uv tool install grift-cli で導入し、grift me で要点を表示します。
Grift CLIはMITライセンスで無償公開しています。企業向けのテスト導入（PoC）は個別にご相談いただけます。営業・採用向けの画面は2027年の提供開始を目指して準備中です。

## ${process.title}

${lines(process)}

${ja.homeJourney.terms}
${fees}
- 全社への展開や対象業務の追加は、個別にお見積もりします。

内製化支援では実証実験（PoC）だけのご依頼は受けていません。${ja.homeJourney.conditions}

## ${ja.companyPage.community.name}

${ja.companyPage.community.description}
${ja.companyPage.community.status}

## 実績・事例

${cases}

## 主要ページ

- [トップ](${site}/): 製造業での内製化支援の例、社員への引き継ぎ、支援の条件と実績、サービスと自社製品、FAQ
- [料金と契約条件](${site}/#fees): 事前調査と本番導入は別契約。調査時の試作品は検証用で、本番運用・納品の対象外
- [公式LINEで相談する](${site}/line/): 友だち追加のあと、トークで会社名と相談したいことを送ると、担当者が返信する
- [会社紹介資料](${site}/contact/materials/): 会社名・お名前・メールアドレスを入力すると、PDFをその場でダウンロードできる
- [会社概要](${site}/company/): 所在地・設立・資本金・代表者・サービス・自社製品・情報セキュリティ・選出・お付き合いしたい方とCor.が負う4つの責任
- [Cor.株式会社について](${site}/about/): ミッション・ビジョン・バリュー・代表の想い
- [実績・事例](${site}/works/): ${ja.works.intro}
- [事前調査・見極めの進め方](${site}/works/confidential-data-ai-assessment/)
- [最初の業務への本番導入の進め方](${site}/works/local-llm-poc/)
- [セキュリティ方針](${site}/security/)
- [ニュース](${site}/news/)
- [ブログ](${site}/blog/)
- [業種別の相談](${site}${consultation})
- English: ${site}/en/

## 関連サイト・一次情報

- Grift: ${grift}/
- Grift CLI（GitHub）: ${GRIFT_CLI_GITHUB_URL}
- Grift CLI（PyPI）: https://pypi.org/project/grift-cli/
- Grift CLI の安定版: v${GRIFT_CLI_RELEASE.version}（${GRIFT_CLI_RELEASE.releasedOn} 公開。変更点: ${GRIFT_CLI_RELEASE.releaseNotesUrl}）
- Grift の思想（Qiita）: https://qiita.com/terisuke/items/c6bb68b3af0db3d43bb1
- Grift の思想（note）: https://note.com/cor_instrument/n/nd58ba0955317
`;

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
};
