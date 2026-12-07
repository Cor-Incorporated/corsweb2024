# ADR-0019 コンテンツの多言語化は ja を正本とし、他言語は CI が Gemini で差分翻訳・検証して専有する

## ステータス: Accepted (2026-09-28)（Proposed 2026-09-27。既存記事の初回移行を develop で実施した: PR #353・#354。2026-10-25 に決定 6 の、翻訳コミット後の CI の動かし方を改めた。2026-10-26 に決定 9 を足し、2026-10-27 に決定 9 の Grift の記事の判定を tags に改めた）

**一部置換**: 公開する言語を ja・en の 2 つにした（ADR-0030）。この ADR の「5 言語」「zh / ko / es」の記述は、ADR-0030 に置き換えられている。翻訳の対象が en だけになり、決定 6 の削除上限の下限も 1 件になった（`MIN_DELETE_ALLOWANCE`）。

## 背景
- CEO 決定: ブログ・ニュース・実績の全記事を 5 言語（ja / en / zh / ko / es）で出す。以前 Gemini を手動で呼んでいたスクリプトを活かし、自動翻訳にする。CMS は Sveltia CMS（Git ベース）を採用予定で、CMS は ja だけを編集する。
- 現状（2026-09-27 実測）: blog は ja 20 本に対して他言語は各 10 本で、翻訳は 2025-10-16 で止まっている。news 2 本・cases 6 本は 5 言語そろっているが、どの ja から作った訳なのかの記録が無い（`npm run i18n:check` で `missing=40` / `untracked=72`）。
- 旧スクリプト（`scripts/translate-blog*.js` ほか 6 本）の問題:
  - SDK `@google/generative-ai` は 2025-11-30 でサポート終了（<https://github.com/google-gemini/deprecated-generative-ai-js>）。モデル ID はプレビュー版 `gemini-2.5-flash-lite-preview-06-17` の直書き。
  - 手動実行・全文上書きで、ja が変わったかどうかの判定（鮮度）が無い。
  - 出力の検証が無い（コードブロック・URL・画像パスも訳文に含めて送り、壊れても気づけない。frontmatter は "Title:" 行の文字列解析）。
- UI 文言の i18n は ADR-0006 で正本を 1 つにした（現在の正本は `src/i18n/locales/*.json`。ADR-0006 は 2026-09-27 に Superseded）が、Content Collections（`src/content/<collection>/<lang>/*.md`）には同等の「正本と派生物」の取り決めが無かった。

## 決定
1. **正本は ja**。`src/content/{blog,news,cases}/ja/*.md` だけを人（CMS）が編集し、`en / zh / ko / es` は翻訳 CI が生成・更新・削除する派生物とする。
2. **鮮度はハッシュで判定する**。ja の翻訳対象部分（コレクション別の翻訳フィールド・訳すコレクションの tags・本文）の SHA-256 を翻訳先 frontmatter の `translationSourceHash` に記録し、`translatedAt` / `translationModel` を併記する。状態は `missing / stale / untracked / meta-drift / orphan / invalid / source-error / ok` の 8 つ。
3. **検証に落ちた翻訳は書かない**。コード・URL・数式・HTML・画像パス等をプレースホルダで保護して完全復元し、見出し・コードブロック・リンク・画像・表・段落・リスト項目などの構造パリティ（表は各行のセルの数も、リンク・画像などの行き先は、見出し・表のセル・リスト項目・段落ごとの出現順も）、未翻訳の検出、`src/content/config.ts` と機械照合した Zod ミラーでの frontmatter 検証、書き込み前の自己検査（読み戻して `ok`）をすべて通ったものだけを書き込む。
   ja で `title` と本文の最初の H1 が同じ文言なら、訳文の H1 を訳した `title` にそろえる（そろえると構造が崩れる場合は書かない）。
   削除と採用は、根拠が確認できたものだけにする: ja の無い翻訳（orphan）は、差分で ja の削除が確認でき（`--since` のとき）、来歴がある（無ければ `--prune-untracked` 明示）もので、件数が上限内のときだけ削除する。来歴の無い旧翻訳は、ja が翻訳より後に変わった記事（`--since` の差分で ja が変わった記事と、git の履歴で ja の最後のコミットが、翻訳を最後に作成・訳し直したコミットの祖先でない記事。翻訳の改名と社名の表記・空白だけの変更は訳し直しとみなさない。履歴で確かめられないときも含む）では採用（`--adopt`）を拒否し再翻訳を案内する。上書きは `--force-adopt` だけ。
4. **実装は `scripts/i18n/`（ESM）**。`npm run i18n:check`（API 不要、問題があれば exit 1）/ `npm run i18n:translate`（`--dry-run` `--only` `--since` `--adopt` `--retranslate-untracked`）。旧スクリプト 6 本と `translate` / `translate:all` を削除する。
5. **SDK は `@google/genai`（2.24.0 に固定）、既定モデルは `gemini-3.8-flash`**（Stable、<https://ai.google.dev/gemini-api/docs/models> 2026-09-27 確認。新規プロジェクトには 3.5 Flash-Lite / 3.8 Flash が推奨、2.5 系は既存ユーザー限定）。`GEMINI_MODEL` で差し替え可能（コスト重視の代替は `gemini-3.5-flash-lite`）。429 / 5xx は指数バックオフで再試行し、並列度は 1〜2。
6. **CI（`.github/workflows/translate-content.yml`）は、書き込みトークンと信頼しないコードを同じジョブに置かない**:
   - `translate`（contents: read、`GEMINI_API_KEY`）が PR head のコードを `npm ci --ignore-scripts` で動かして翻訳し、結果を `git diff --binary --no-renames` のパッチとして artifact に渡す（ja の改名は、旧 slug の翻訳の削除と新 slug の翻訳の追加になる）。
   - `push`（contents: write）は npm もリポジトリのコードも実行せず、パッチの変更パス（`src/content/<collection>/{en,zh,ko,es}/*.md` だけ）とファイル種別（通常ファイルだけ）・大きさ・削除件数（翻訳ファイル数 × 25%、最低 4 件）を検査してから適用し、stage された内容を 1 行ずつ照合して（追加・変更・削除だけ、mode 100644 だけ、同じ許可パスだけ、追加・変更した `.md` は NUL を含まず 1 行目が厳密に `---`）から、hooks を無効にして commit / push する。
   - `approve-checks`（actions: write と、PR の今の head を読む pull-requests: read だけ）は、GITHUB_TOKEN で push したとき、翻訳コミットで承認待ちになった pull_request の実行を同じ GITHUB_TOKEN で承認する（2026-10-25 から。それまでの `dispatch-check` は、必須チェックを workflow_dispatch で起動し直していたが、その結果は PR の必須チェックとして数えられなかった。代替案を参照）。承認するのは、翻訳コミット（head_sha が一致するもの）・pull_request のイベント・このリポジトリ・PR の head ブランチの実行だけで、このワークフロー自身の実行は最後に承認する。人が新しいコミットを積んでいたら承認しない。翻訳コミットの実行では translate を動かさない（承認 → 翻訳 → push → 承認が人の手を通らずに繰り返されるのを防ぐ）。`i18n-check` は push した場合は新しい HEAD 側の実行に検査を委ねる。統合ブランチ（develop / main / master）が head の PR には push しない。
   - push トークンは既定で `GITHUB_TOKEN`。`TRANSLATION_BOT_TOKEN`（fine-grained PAT / GitHub App）は任意とし、登録すると push 後の CI が承認なしで再実行されるが、有効期間と権限が GITHUB_TOKEN より広い（漏えい時の影響が大きい）ことを運用文書に明記する。
   - `workflow_dispatch`: 既存記事のバックフィル（`chore/i18n-backfill-<日付>`）と既存翻訳の採用（`chore/i18n-adopt-<日付>`）も同じ 2 段で、ブランチの push まで。PR は人が作る。
   - 1 回の翻訳件数は `I18N_MAX_ITEMS`（PR もバックフィルも 500。2026-10-23 までは PR が 20）まで。
7. **社名は決定的に扱う**（ADR-0007）: 「Cor.株式会社」とその表記ゆれは翻訳前に保護トークンにしてモデルに渡さず、翻訳後に翻訳先言語の正式表記（ja / zh `Cor.株式会社`、ko `Cor.주식회사`、en / es `Cor.Inc.`）へ置き換える。モデルが書いた表記ゆれも正式表記にそろえる。用語集 `scripts/i18n/glossary.mjs` の正本は `src/config/organization.ts` の `ORGANIZATION_NAMES`（PR #335）で、両者はリンクテストで照合する（正本が無い間は skip）。代表の氏名も同じ扱いにする（ja / zh `寺田 康佑`、ko `데라다 코스케`、en / es `Kousuke Terada`。正本は `src/config/author.ts` の `KOUSUKE_TERADA.names` で、リンクテスト `founder-link.test.mjs` で照合する）。PR #405 の訳で旧表記が出たため、2026-10-25 に足した。
8. **frontmatter の慣習は既存翻訳に合わせる**: blog の tags は訳さない（タグページの言語切替が同一文字列前提）、cases / news の tags と news の `source` は訳す。
9. **Grift の用語も決定的に扱う**（2026-10-26）: Grift の記事（ja の tags に「Grift」がある記事。2026-10-27 に、訳す部分に「Grift」が出るかで決めるのをやめた）では、Grift の用語（検査値・テスト併修率・手戻り率・磨き直し・コードの新しさ・作業領域・変更リズム・検証の形）を翻訳前に保護トークンにしてモデルに渡さず、翻訳後に翻訳先言語の正式表記へ置き換える。表は `scripts/i18n/grift-terms.mjs` の 1 か所で、ja の正本は griftai の `src/config/tep.ts`、en の正本は grift-cli の `docs/en/metrics-guide.md` と `docs/metrics-guide.md` の対応表。es / ko / zh は正本が無いので事例ページの訳を固定し、決められない語は（未決）として en の表記を使う。リンクテスト `grift-terms-link.test.mjs` が、別のリポジトリの正本（値と出典の commit をテストに写す）と事例ページの対応表に照合する。記事に出る用語とその表記は来歴のハッシュに入れ、表を変えるとその記事の訳だけが stale になるようにした（HASH_VERSION は上げない。用語の出ない記事のハッシュは変わらない）。サイトの用語「定着率」を「コードの新しさ」（英語 Code recency）に改めた PR #437 の訳で、en が「Code freshness」になり、grift-cli の英語の文書とずれたため足した。

## 理由
- 「ja を 1 本マージすれば 5 言語が揃う」には、翻訳の要否を機械的に決める鮮度判定と、人の介在なく走るトリガー（PR 上の CI）が必要。ハッシュを翻訳ファイル自身に持たせれば、別の状態ファイルや DB が要らない（ADR-0008 / 0009 の「静的・DB なし」方針と整合）。
- 公開ページを壊すリスク（コードや URL の改変、見出しの欠落、frontmatter 不正によるビルド失敗）は翻訳品質の低さより重い。構造パリティとスキーマ検証を満たさない出力は書かず、次の実行で再挑戦させる方が安全。
- UI 文言（ADR-0006）とコンテンツで「正本は 1 つ、他は派生物」という同じ原則を適用でき、編集者の運用が単純になる（ja だけを見ればよい）。
- 翻訳ジョブは PR のコードと npm 依存（install script を含む）を動かすため、同じジョブに書き込みトークンがあると、`.git/hooks` の仕込みやランナー上のプロセスからトークンが漏れうる（PR #339 レビュー H1）。ジョブを分けて、書き込むジョブではコードを一切実行しない形にすれば、漏れうるのは読み取り専用の GITHUB_TOKEN と `GEMINI_API_KEY` に限られる。
- `GITHUB_TOKEN` による push は後続の CI を通常起動しない（PR 更新時は承認待ちの実行になる。GitHub Docs「Triggering a workflow from a workflow」。本リポジトリでも 2026-09-27 に実測: 翻訳コミット後の run 36329708078 が action_required）。追加操作なしで回すには別トークンが必要だが、PAT / App トークンはジョブ終了後も有効で権限も広いため、既定にはせず任意とした。
- 承認待ちの実行は承認の API（`POST /repos/{owner}/{repo}/actions/runs/{run_id}/approve`）を `actions: write` の GITHUB_TOKEN で呼べば動く（2026-10-25、使い捨ての PR #407 で実測: HTTP 201 が返り、実行が動き出した。run 40153178620）。承認して動くのは、PR の元の実行と同じワークフローだけで、翻訳コミットは push ジョブが翻訳ディレクトリの `.md` だけだと照合済み。別トークンを持たずに、人の操作を無くせる。

## 影響
- 翻訳ファイルに `translationSourceHash` / `translatedAt` / `translationModel` が増える。`src/content/config.ts` の `z.object` は未知キーを捨てるため、ビルド・型に影響しない（2026-09-27、既存 72 翻訳に付与した状態で `npm run build` 成功を確認）。
- 既存の 72 翻訳は `untracked`（うち 1 記事 4 件は、旧スクリプトへのリンク修正と同時に PR #339 で採用済み。残り 68 件）。移行時に `--adopt`（そのまま採用）か `--retranslate-untracked`（再翻訳）を選ぶ。手順は `docs/i18n-translation.md`。
- 初回移行（2026-09-28、develop）: 採用（run 36385011470 → PR #353、68 ファイル。本文と値は来歴の 3 キー以外は変えていない）と、未翻訳の翻訳（run 36386199640 → PR #354、blog 9 本 × 4 言語の 36 ファイル。残りの 1 本 × 4 言語は PR #344 の実 API 検証で翻訳済み）。両方のマージ後の `npm run i18n:check` は `ok=112`（それ以外の状態は 0）。
- 人が翻訳ファイルを直接直しても、ja が次に変わった時点で CI が上書きする（派生物のため）。訳の手直しが必要なら ja 側の表現を調整する。
- 機械翻訳による対外表現の変化（ADR-0007）: `blog-guardrails.mjs` は日本語表現を検査するため訳文には効かない。プロンプトで「主張の確度を強めも弱めもしない」を指示し、PR の差分で人が確認する。訳文向けの機械検査は今後の課題。
- 運用に必要な設定: secret `GEMINI_API_KEY`（必須）、secret `TRANSLATION_BOT_TOKEN`（任意。リスクは運用文書 6 章）、variable `GEMINI_MODEL`（任意）。
- 残るリスク: 翻訳ジョブは PR head のコードを `GEMINI_API_KEY` 付きで実行する（同一リポジトリの PR だけ）。書き込み権限者は PR でワークフローを書き換えれば secrets を読み出せる（GitHub の仕様）。キー漏えい時は AI Studio で削除・再発行する。
- 実 API での確認（2026-09-27、PR #344、1 記事 × 4 言語）: translate（run 36329614066、75 秒）→ 検査済みパッチの push（翻訳コミット 6883105）→ dispatch-check による i18n-check の起動（run 36329711063）までは動いた。その i18n-check は、テストの一時 git リポジトリの後片付けが git の自動メンテナンスと競合する flaky なテスト（`ENOTEMPTY`）で failure になった（テストは PR #339 で修正）。修正後の run 36359737684（2026-09-27）では translate → push（翻訳コミット d967a78、4 ファイル）→ dispatch-check → i18n-check がすべて success。翻訳コミット後の pull_request の実行（run 36329708078）は action_required。見つかった社名の表記ゆれ・H1 と title の不一致は、決定 7 と決定 3 の対応で決定的にそろえる。
- Gemini API の従量課金が発生する（未翻訳 40 件の一括翻訳で数ドル以内の見込み・推定）。
- 関連: ADR-0006（UI 文言の正本を 1 つにする原則。Superseded 後も正本は `src/i18n/locales/*.json` の 1 つ。本 ADR はそれを置き換えず、同じ原則をコンテンツへ拡張する）、ADR-0017（静的 Astro の継続）、ADR-0018（CMS は ja だけを編集する）、ADR-0007（対外表現ガードレール）、ADR-0008 / ADR-0009（記事 bot・静的 SSG 方針。bot トークンに GitHub App を使う場合は同様の最小権限にする）。hreflang の出し分けは別途対応する。

## 代替案
- **Grift の用語をプロンプトの用語集だけで伝える（決定 9 の代替）**: モデルが従うかは保証されず、言い換えに際限が無いので後から正式表記にそろえることもできない。社名と同じく、トークンで送って決定的に戻す方式にした。
- **Grift の用語を全記事で固定する（決定 9 の代替）**: 「作業領域」「検査値」などは一般の言葉でもあり、Grift 以外の記事では別の意味で使いうる。Grift の記事に限った。
- **訳す部分に「Grift」が出る記事を Grift の記事とする（決定 9 の当初の判定。2026-10-27 に改めた）**: 記事の末尾の事業の一覧で Grift に触れるだけの一般の記事（2026-10-27 時点で 8 本）まで当たり、そこで一般の意味で書いた「手戻り率」なども Grift の訳に固定されてしまう。ja の tags に「Grift」がある記事に改め、タイトルに「Grift」がある記事が tag を持つことを `grift-terms-link.test.mjs` で確かめる。
- **手動スクリプトの継続（旧方式）**: 実行漏れで翻訳が止まった実績があり、SDK もサポート終了。鮮度判定と検証が無く、壊れた訳が混入しても気づけないため却下。
- **ビルド時にオンザフライで翻訳**: ビルドのたびに API 呼び出し・費用・非決定性が発生し、訳がレビューされないまま公開されるため却下。
- **翻訳管理 SaaS / 人手翻訳**: 品質は高いが、記事ごとの費用とリードタイムが「ja を書けば揃う」要件に合わない。重要ページのみ人手で整え `--adopt` で取り込む運用は併用可能。
- **状態を別ファイル（マニフェスト）で管理**: 翻訳ファイルと状態の二重管理になり、片方だけ更新される事故が起きうる。来歴を翻訳ファイル自身の frontmatter に持たせる方式を採用。
- **翻訳と push を 1 つのジョブで行う（当初案）**: 実装は簡単だが、書き込みトークンと信頼しないコード（PR の scripts/i18n、npm の install script）が同じジョブに同居する。H1 の指摘により却下し、翻訳（読み取りのみ）と push（コードを実行しない）に分けた。
- **ボットトークン（PAT / GitHub App）を既定にする**: push 後の CI（required check を含む）が承認なしで再実行される利点はあるが、トークンの有効期間・権限が広く、漏えい時の影響が大きい。既定は GITHUB_TOKEN（承認待ちの実行は approve-checks が承認する）とし、ボットトークンは運用者がリスクを理解して選ぶ任意設定にした。
- **必須チェックを workflow_dispatch で起動し直す（2026-10-23〜10-25 の `dispatch-check`）**: workflow_dispatch は GITHUB_TOKEN からでも承認なしで動くが、その実行のチェックは PR の必須チェックとして数えられない（GitHub Docs「Troubleshooting required status checks」: PR で評価されるのは push・pull_request・pull_request_review・pull_request_target・deployment・deployment_status の実行のチェックだけ）。PR #405 の翻訳コミット 6952b08 では、dispatch した verify・Chromium visual text audit・h5-admission・i18n-check はすべて success だったが、コミットの `statusCheckRollup` に入ったのは pull_request の実行だけで、PR は BLOCKED のままだった。人が承認するまで merge できなかったため、承認の API で承認する方式に置き換えた。
