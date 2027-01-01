import type { APIRoute } from 'astro';
import { GRIFT_CLI_RELEASE } from '../config/grift-cli';
import { GRIFT_CLI_GITHUB_URL, getGeneralConsultationUrl, getGriftBaseUrl } from '../config/site';
import { SERVICE_PAGES, getServiceBasePath } from '../config/services';
import { getJaTranslations } from '../utils/i18n';

/**
 * llms.txt — 回答エンジン・LLM 向けのサイト要約（https://llmstxt.org/ の形式）。
 *
 * 会社の事実（5つの事業・所在地・設立・情報セキュリティの状況）と主要ページを Markdown で渡す。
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
  // サービスのページ（ADR-0024）。ページ名と説明は、ページの見出しと meta description と同じ ja の文言
  const ja = getJaTranslations();
  const serviceLines = SERVICE_PAGES.map(
    (page) => `- [${ja.nav[page.key]}](${site}${getServiceBasePath(page)}/): ${ja.meta[page.key].description}`,
  ).join('\n');
  const body = `# Cor.株式会社（Cor.Inc.）

> 内製化支援に特化した福岡の開発ファーム。業務の見直しと既存システムの見極めから、社員の育成、セキュアな社内環境づくりまで一貫して伴走し、お客さまが自分の手で回せるようになったら手を離す。製造業をはじめとする中小企業を、福岡から全国に支援している。

Cor.株式会社（読み: コー株式会社、英文表記: Cor.Inc.）は福岡市に本社を置く開発ファーム。メイン見出しは「覚悟に応え、自走へ導く。内製化支援の開発ファーム、Cor.」。情報は${CONTENT_AS_OF}時点。

## 会社概要

- 社名: Cor.株式会社（Cor.Inc.）
- 設立: 2023年12月19日（資本金100万円）
- 代表者: 代表取締役 寺田 康佑
- 所在地: 〒810-0001 福岡県福岡市中央区天神2丁目3-10 天神パインクレスト719号
- 対応地域: 福岡を拠点に全国対応（オンライン可）
- 業種別の相談: ${site}${consultation}
- 情報セキュリティ: ${ja.companyPage.securityBody}
- 選出: 福岡を代表する企業100選 2026-2027（Made In Local）

## 5つの事業（内製化支援が軸）

1. Grift（自社プロダクト）— ${ja.griftBridge.title} エンジニア本人が手元でGit履歴を計測し、共有する記録を選びます。計測にLLMは使わず、点数・順位は出しません。uv tool install grift-cli で導入し、grift me で要点を表示します。CLIはMITライセンスで無償公開中です。人材紹介会社・SESの営業と自社開発企業の採用担当に向けたテスト導入は個別相談を受け付けています。営業・採用向けの画面は2027年の提供開始を目指して準備中です。
2. 社外に出さないセキュアな社内環境（ローカルAI等） — 社外に出しにくい情報のために、お客さまの社内で完結するAIの環境づくりを支援。事前調査・見極め（30万円（税別）・最長1か月）と、自走基盤構築（パイロット本番導入）（370万円〜（税別）、最長3か月）を提供。全社展開・領域拡張は個別見積もり
3. 工場向けスマートグラス — 工場向けのスマートグラスのソフトウェアを開発中。作業者の手元の動きや記録を事実として残す用途で、内製化支援の次の一手として提案
4. 内製化支援・受託開発 — 業務の見直しと既存システムの見極めから、設計・実装・運用まで伴走し、作り方とノウハウを社内に残す。既存のシステムやSaaSで足りる場合は、新しく作らない提案をする
5. 教育・地域 — 専門学校での講師（2027年4月から予定）、国際的なプログラミング資格の教育パートナー（契約締結済み）、福岡での生成AI展示会の開催準備（エンジニアカフェと構想中）

- PoC（実証実験）は行わない。事前調査・見極めで必要に応じてMVPを作って事実を確かめ、確実に必要な場合だけ自走基盤構築（パイロット本番導入）から入る

## サービス

${serviceLines}

## 主要ページ

- [トップ](${site}/): 製造業での内製化支援の例、社員への引き継ぎ、支援の条件と実績、5つの事業、FAQ
- [料金と契約条件](${site}/#fees): 事前調査と本番導入は別契約。調査時の試作品は検証用で、本番運用・納品の対象外
- [公式LINEで相談する](${site}/line/): 友だち追加のあと、トークで会社名と相談したいことを送ると、担当者が返信する
- [会社紹介資料](${site}/contact/materials/): 会社名・お名前・メールアドレスを入力すると、PDFをその場でダウンロードできる
- [会社概要](${site}/company/): 所在地・設立・資本金・代表者・5つの事業・情報セキュリティ・選出・お付き合いしたい方とCor.が負う4つの責任
- [Cor.株式会社について](${site}/about/): ミッション・ビジョン・バリュー・代表の想い
- [実績・事例](${site}/works/): 受託開発・データ整備・セキュアな社内環境・Grift などの事例
- [専門学校の記録の引き継ぎ](${site}/works/legacy-core-system-cloud-migration/): データ基盤の移行・設計・整備（2次請け）
- [アンケート基盤の刷新](${site}/works/survey-platform-renewal/): 自動テストの整備と対話機能の本番導入
- [Grift の事例と開発の経緯](${site}/works/grift/)
- [Engineer Cafe Navigator](${site}/works/engineer-cafe-navigator/): 福岡市エンジニアカフェ向け多言語音声AI受付（OSS）
- [自走基盤構築（パイロット本番導入）の進め方](${site}/works/local-llm-poc/)
- [事前調査・見極めの進め方](${site}/works/confidential-data-ai-assessment/)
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
