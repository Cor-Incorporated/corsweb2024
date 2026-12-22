# Architecture Decision Records (ADR)

`cor-jp.com`（`Cor-Incorporated/corsweb2024`）HP刷新（C案）に関するアーキテクチャ決定の記録。

各 ADR は「背景／決定／理由／影響／代替案」を記す標準フォーマット。決定の正本は社内文書 `00.7_意思決定ログ` / `00.8_実装計画＆役割分担＆Issue・ADR設計`（いずれも 2026-06-13）および 2026-07-10 監査（`Cor_Grift_サイト刷新提案`）。

## 一覧

| ADR | タイトル | ステータス |
|---|---|---|
| [ADR-0001](./ADR-0001-cms-studiocms.md) | CMS に StudioCMS（Astroネイティブ・SSR・libSQL）を採用 | **Superseded by ADR-0017** (2026-09-27)（未導入） |
| [ADR-0002](./ADR-0002-hosting-firebase-app-hosting.md) | ホスティングを Firebase App Hosting（cor-jp-web）＋Astro SSR に移行（静的SSGから） | **Superseded by ADR-0017** (2026-09-27)（未実施・静的のまま） |
| [ADR-0003](./ADR-0003-db-supabase-postgres.md) | DB に Supabase（Postgres・東京 ap-northeast-1・既存org再利用）を採用。PII は対象外（別管理） | **Superseded by ADR-0017** (2026-09-27)（利用 0 件。プロジェクトは 2026-10-26 に削除） |
| [ADR-0004](./ADR-0004-analytics-cloudflare-clarity.md) | 計測を Cloudflare Web Analytics＋Microsoft Clarity（cookieless 優先・Clarity は PP 明記。ファネルイベント含む） | Accepted (2026-06-13) / rev 2026-07-10 / rev 2026-07-17（Clarity のタグと PP の開示）/ rev 2026-11-06（GA4 を足す。有効化は PP の公開のあと） |
| [ADR-0005](./ADR-0005-contact-phased-migration.md) | Contact 段階移行（Phase2 = Cloudia UI + contact-chat Worker） | Accepted (2026-06-13) / rev 2026-07-10 / **rev 2026-09-13（§6 撤回・Cloudia 一本化）** |
| [ADR-0006](./ADR-0006-i18n-single-source.md) | i18n source of truth を `src/utils/i18n.ts` に一本化（`*.json` 廃止） | **Superseded** (2026-09-27)（正本は `src/i18n/locales/*.json`） |
| [ADR-0007](./ADR-0007-external-expression-guardrails.md) | 対外表現ガードレール（ISMS・旧事業・社名・証拠ルール） | Accepted (2026-06-13) / rev 2026-07-10 / 一部置換 2026-10-20（ISMS の表現と Grift の項を ADR-0022 で置き換え）。ISMS の表現の項は ADR-0029 で置換（2026-11-12） |
| [ADR-0008](./ADR-0008-yomimono-ai-workflow.md) | 読みもの AI 支援ワークフロー | **Deprecated** (2026-09-27)（yomimono 退役。後継候補 ADR-0018） |
| [ADR-0009](./ADR-0009-news-cases-cms-expansion.md) | news/cases CMS 拡張 + プレスリリース運用 + OGP PNG | Accepted (2026-07-14) / **一部 Deprecated** (2026-09-27)（yomimono 部分） |
| [ADR-0010](./ADR-0010-cross-site-cta-env-and-intent.md) | Cor↔Grift CTA 環境変数・intent・Preview noindex | Accepted (2026-07-10) / 注記 2026-10-27（intent は ADR-0014、Grift の扱いは ADR-0022） |
| [ADR-0011](./ADR-0011-paid-entry-and-nav-ia.md) | 有料入口 CTA・Header IA・050 表示方針 | Accepted (2026-07-10) / rev 2026-10-24（Header IA）/ rev 2026-10-25（About 代表）/ rev 2026-10-26（トップ）/ サービスの行き先は ADR-0024 で置き換え（2026-10-26）/ rev 2026-11-13（050 の公開番号への切替えを先行） |
| [ADR-0012](./ADR-0012-cloudia-integration-and-org-transfer.md) | Cloudia を Contact フォーム代用として統合（org 移管・CF） | Accepted (2026-07-10) / **一部撤回 2026-09-13**（フォーム fallback） |
| [ADR-0013](./ADR-0013-contact-consolidation-cloudia.md) | 問い合わせ一極集中（Cloudia UI + contact-chat） | Accepted (2026-07-11) / **一部撤回 2026-09-13**（fallback フォーム恒久維持） |
| [ADR-0014](./ADR-0014-intent-7keys-and-routing.md) | intent 正本の 7 キー化と intent ルーティング | Accepted (2026-07-11) / rev 2026-10-27（キーの意味と処理を今に合わせた。`contract-dev` の自動ハンドオフは取り下げ） |
| [ADR-0015](./ADR-0015-cross-repo-adr-canon.md) | 横断 ADR の正本配置と参照方式 | Accepted (2026-07-11) |
| ADR-0016 | （欠番）Cloudia で受けた相談を旧 Grift の公開ポータルへ引き継ぐ案。develop に入らないまま、2026-10 に構想ごと取り下げた | 欠番 |
| [ADR-0017](./ADR-0017-static-astro-direction-2026q4.md) | HP の技術方針（2026Q4）: 静的 Astro を継続し、Next.js へは移行しない | Accepted (2026-09-27) |
| [ADR-0018](./ADR-0018-cms-sveltia.md) | CMS を Sveltia CMS（Git ベース・静的管理画面・PR レビュー）にする | Accepted (2026-10-27)（Proposed 2026-09-27） |
| [ADR-0019](./ADR-0019-i18n-auto-translation.md) | コンテンツ多言語化は ja 正本・他言語は CI が Gemini で差分翻訳・検証して専有（ADR-0006 の原則をコンテンツへ拡張） | Accepted (2026-09-28) / rev 2026-10-25（代表の氏名を用語集に追加・翻訳コミット後の CI を approve-checks で承認）/ rev 2026-10-26（Grift の用語を固定）/ rev 2026-10-27（Grift の記事を tags で判定） |
| [ADR-0020](./ADR-0020-blog-cta-intent.md) | ブログ記事の CTA と相談の種類（intent）の既定値 | Accepted (2026-10-27)（Proposed 2026-09-27）/ 注記 2026-10-27（決定 7 の Grift への自動引き継ぎは取り下げ） |
| [ADR-0021](./ADR-0021-contact-guard-phone-detection.md) | /contact 回帰ガードの電話検出（判定の対象・電話番号・句） | Accepted (2026-09-28) |
| [ADR-0022](./ADR-0022-business-pillars-grift-cli.md) | 事業の柱を5本にし、Grift を CLI（OSS）＋紹介会社向けテスト導入として扱う（ISMS 表現・会社概要・llms.txt を含む） | Accepted (2026-10-27)（Proposed 2026-10-20）/ rev 2026-10-26（自社開発企業の採用担当を対象に追加）/ rev 2026-12-09（福岡市の名前の扱い）。ISMS の表現の項は ADR-0029 で置換（2026-11-12） |
| [ADR-0023](./ADR-0023-grift-cli-version-source.md) | Grift CLI の版は 1 か所（`src/config/grift-cli-release.json`）に書き、記事はその時点の記録として書く。CI の検査と、PyPI との毎日の照合（Issue） | Accepted (2026-10-27)（Proposed 2026-10-26） |
| [ADR-0024](./ADR-0024-service-pages.md) | サービスのページ（事前調査・自走基盤構築・受託開発）を作り、ヘッダーの「サービス」を説明のページへ向ける（ADR-0011 のサービス導線を置き換え） | Accepted (2026-10-27)（Proposed 2026-10-26） |
| [ADR-0025](./ADR-0025-contact-channels-beyond-chat.md) | チャット以外の連絡の手段: Cloudia に「AI と話さずに伝言だけ残す」入口を足し、日程調整は測ってから足す（調査: `docs/contact-channels-research-2026-10.md`）。LINE 公式アカウントは 2026-12-22 に試験導入 | Proposed (2026-10-26、LINE の部分だけ 2026-12-22 に決定) |
| [ADR-0026](./ADR-0026-voice-skills-upkeep-and-cms.md) | 文体の仕組み（yomiyasu・cor-voice）を定期的に更新し、どのエージェントでも使え、CMS で書いた記事にも検査がかかるようにする（Epic #452） | Proposed (2026-10-28) / 改訂 2026-10-28（指示は公開の Issue、反響と文体は Grok、実装は Claude Code 以外のエージェント）/ 追記 2026-10-30（日本語の対外文の入口を 1 つの元ファイルから生成する。#477） |
| [ADR-0027](./ADR-0027-article-polish-gate.md) | 記事とニュースの推敲を、ツールに依存しないゲートにする | Proposed (2026-10-28) |
| [ADR-0028](./ADR-0028-cor-account-billing-foundation.md) | Cor. のサービスに共通のアカウントと課金の基盤: 顧客は Clerk の組織、契約は自前の Stripe、サービスは契約から作った権利（トークンの claim か webhook）で開閉する（横断。bd・XESM が従う） | Proposed (2026-11-09)（決めること 1〜11 は回答済み） |
| [ADR-0029](./ADR-0029-company-facts-record.md) | 会社の現在の事実（最初は ISMS）を `cor-voice/references/facts.json` に記録し、文体のゲートが記録と照合する（ADR-0007・0022 の ISMS の項を置き換え） | Proposed (2026-11-12) |
| [ADR-0030](./ADR-0030-published-languages-ja-en.md) | 公開する言語を日本語（ja）と英語（en）の 2 つにする（zh・ko・es を廃止。転送・自動翻訳は en だけ。ADR-0004・0018・0019・0022・0024 の 5 言語の記述を置換） | Accepted |

## フェーズ対応

- **Phase1（バックエンド土台＋公開前ガードレール）**: ADR-0001〜0003／ADR-0005 Phase1／ADR-0006／ADR-0007。
- **Phase2（C案UI刷新・新ページ）**: ADR-0004／ADR-0005 Phase2 着手。
- **Phase3（公開前・導線真実性・有料入口・証拠）**: ADR-0010／ADR-0011／ADR-0007 証拠ルール。
- **Phase4（Cloudia 統合）**: ADR-0005 rev／ADR-0012（org 移管・Cloudflare・フォーム代用カットオーバー）。
- **2026Q4（HP リニューアル、Epic #330）**: ADR-0017（静的 Astro の継続）／ADR-0018（CMS: Sveltia、2026-10-27 に Accepted）／ADR-0019（翻訳パイプライン、Accepted）／ADR-0020（ブログ CTA と intent、2026-10-27 に Accepted）。同時期に ADR-0001〜0003・0006 を Superseded、ADR-0008・0009（yomimono 部分）を Deprecated とした。
- **2026-09〜10（問い合わせの回帰ガード・事業の柱・Grift の版・サービスのページ・連絡の手段）**: ADR-0021（/contact の電話検出、Accepted）／ADR-0022（事業の柱と Grift）／ADR-0023（Grift CLI の版）／ADR-0024（サービスのページ）（3 本とも 2026-10-27 に Accepted）／ADR-0025（チャット以外の連絡の手段、Proposed。#428 で判断待ち）。ADR-0026（文体の仕組みの定期更新・ほかのエージェント・CMS の範囲、Proposed。Epic #452）。2026-10-27 に、ADR-0010・0011・0014・0020 に残っていた Team Beta・Estimate Audit・Grift への自動ハンドオフの記述を今に合わせた。

## intent 正本（他リポ共通・7 キー、ADR-0014）

| intent | 意味 |
|---|---|
| `confidential-ai-assessment` | 事前調査・見極め |
| `local-llm-poc` | ローカルLLM / セキュアAI PoC |
| `grift-team-beta` | Grift の相談（2026-10 以降は CLI・紹介会社向けのテスト導入。2026-10-26 から自社開発企業の採用担当も含む。キー名は据え置き、ADR-0022） |
| `grift-paid-trial` | Grift Paid Trial（2026-10 に取り下げ。LP からは送られない） |
| `estimate-audit` | Estimate Audit（2026-10 に取り下げ。LP からは送られない） |
| `press-speaking-other` | 取材・登壇・その他 |
| `contract-dev` | 受託開発相談（ADR-0014 で追加。Grift への自動引き継ぎは #259 で未実装） |

## 運用

- 新たな論点は ADR の改訂・追加 or children Issue で吸収する。
- ADR は `docs/adr/ADR-00xx-*.md` を Docs PR で追加・改訂する（`develop` 向け）。
