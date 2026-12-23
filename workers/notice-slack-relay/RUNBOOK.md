# 資料請求の Slack 通知の送り役

`workers/notice-slack-relay`（Worker 名 `cor-notice-slack-relay`）の説明と、有効にする手順です。cor-jp.com（`contact-chat`）と griftai.org（Pages Functions）が service binding で呼びます。公開ルートはありません。

本番への migration の適用、deploy、秘密の値の登録、Slack のチャンネルと送信用 URL の作成は、権限のある人が行います。この変更では、どれも実行していません。

## すること

| いつ | すること |
|---|---|
| 受付が保存されたとき | サイトが控え（`document_notice`）を D1 に残し、`POST /notify` を 1 回呼ぶ。送り役が Slack へ送る（10 秒で打ち切り） |
| 15 分ごと | 届かなかった控えを、15 分・30 分・1 時間・3 時間後に送り直す。Slack が 429 で待ち時間を返したら、それに従う |
| 5 回失敗したとき | 担当のメールへ「Slackに届かなかった請求」を送り、控えを `emailed` にする |
| 毎朝 9 時（日本時間） | 前の 24 時間の受付と通知を突き合わせ、差があれば受付番号の一覧を Slack とメールの両方へ送る。申込者への自動返信（7 日間使えるリンク）が届いていない受付も知らせる。griftai.org の 90 日を過ぎた受付も消す |
| 月曜 9 時 | 0 件でも、前の週の件数を送る |

結果がはっきりしないときは送り直します。同じ請求が 2 通届くことがありますが、受付番号で同じものと分かります。

## Slack に出すもの、出さないもの

- 出す: 会社名、立場、目的、資料の名前、言語、サイト、来たページ、受付番号、時刻。立場と目的は、フォームに欄ができるまで行を出しません
- 出さない: 氏名、メールアドレス。受け取るキーに無く、余分なキーがあれば 400 で拒みます。連絡先は、件名に同じ受付番号が入った通知メールで見ます
- 控えには会社名も残しません。再送の本文は「会社：（受付のメールにあります）」になります
- 会社名は 1 行にし、`&` `<` `>` を実体参照に、`@` を全角に、`://` をリンクにならない形に変えます。`<!channel>` と書かれても、全員への呼び出しにはなりません

## 控えの状態

| `state` | 意味 |
|---|---|
| `pending` | まだ届いていない。`next_attempt_at` を過ぎたら送り直す |
| `sent` | Slack が受け取った |
| `emailed` | Slack に届かず、代わりのメールを送った |
| `failed` | Slack にもメールにも届かなかった。毎朝の点検に出る。担当が手で対応する |
| `off` | griftai.org だけ。Slack の通知を有効にする前に受け付けた |

## 自動返信が届いていないと知らされたとき

- 「自動返信の送り直し待ち」: 次の 15 分ごとの処理が送る。翌朝も同じ受付番号が出たら、下と同じに対応する
- 「自動返信が届いていない」: 自動では送り直さない。件名に同じ受付番号が入った通知メールに返信し、資料を渡す。画面でのダウンロードはできているので、急ぎではない
- 自動返信を送らなかった受付（ボットの確認を通らない、24 時間以内に送った）は、控えが無いので知らせない

点検は両サイトの `document_applicant_mail` を読む。cor-jp.com の migration 0019 と、griftai.org の `0004_applicant_mail.sql` を先に当てる。表が無い間は、この点検だけを飛ばす。

## 有効にする順番

順番を守ってください。プライバシーポリシーより先に通知を始めると、書いていない委託先へ情報が渡ります。

1. cor-jp.com で、Slack と通知メールを書いたプライバシーポリシーを公開する。griftai.org のポリシーは、手順 6 で通知と同じリリースに入れる
2. Slack で、対応する人だけの非公開チャンネルを用意し、Incoming Webhook の URL を作る
3. cor-jp.com の D1 に migration 0017 を、griftai.org の D1 に `migrations/document-request/0002_notice.sql` を当てる。0017 は、この変更の入った `contact-chat` を配備する前に当てる（毎日の期限切れの削除が、この表を使う）

   ```bash
   cd workers/contact-chat
   npx wrangler d1 migrations list cor-contact-chat-prod --remote    # 当たっていないものを見る
   npx wrangler d1 migrations apply cor-contact-chat-prod --remote
   ```

4. griftai.org の D1 は `wrangler.toml` の `GRIFT_DB` につないである。**手順 3 の `0002_notice.sql` を当ててから送り役を deploy する。** 当てる前だと、griftai.org の再送・毎朝の点検・90 日の削除が失敗する
5. 最新の `main` から送り役を deploy し、秘密の値をまとめて登録する。`scripts/setup-secrets.command` を Mac で 1 回実行すると、送り役、`contact-chat`、griftai.org の Pages の 3 か所に入る（手順 6 と 7 の値も含む）。聞かれるのは Slack の URL と Resend の API キーだけで、残りの値はその場で作る。`PII_ENCRYPTION_KEY` は Bitwarden に控える

   ```bash
   cd workers/notice-slack-relay && npm ci --ignore-scripts && npx wrangler deploy --env=""
   DRY_RUN=1 ./scripts/setup-secrets.command   # 登録せずに、送る項目の名前だけを見る
   ./scripts/setup-secrets.command
   ```

   ここから手順 7 までの間は、毎朝の点検が「控えなし」と知らせることがある。通知を始める前の受付なので、受付番号を見て手で対応する
6. griftai.org の Pages に、暗号化の鍵、binding `NOTICE_RELAY`（送り役）、秘密の値、宛先の変数が入っていることを確かめ、そのあとでポリシーと通知を同じリリースで公開する。手順は griftai の `docs/document-request-form-release.md`
7. cor-jp.com の `contact-chat` に `DOCUMENT_REQUEST_NOTICE_SLACK_RELAY_SECRET`（`SLACK_RELAY_SECRET` と同じ値）が入っていることを確かめてから、`wrangler.toml` の mode と binding を有効にする PR を出して deploy する
8. 両サイトから 1 件ずつ、会社名「テスト」で申し込む。2 分以内に Slack と通知メールへ届くことを確かめ、テストの行を消す

## 止め方

- cor-jp.com: `DOCUMENT_REQUEST_NOTICE_SLACK_MODE` を消して deploy する
- griftai.org: Pages の binding `NOTICE_RELAY` を外して deploy し直す
- 送り役の全部: 秘密の値 `SLACK_WEBHOOK_URL` を消す。控えは `pending` のまま待ち、入れ直すと送る

どれも、cor-jp.com の通知メールと、両サイトの受付には影響しません。

## 秘密の値

- 送信用 URL は送り役の `SLACK_WEBHOOK_URL` にだけ置きます。両サイトには渡しません
- 呼び出しは `authorization: Bearer <SLACK_RELAY_SECRET>` で確かめます
- 担当者が抜けたときと、年に 1 回、送信用 URL を作り直します

## 合成の通知（つながりの確認用）

`label` が `document-notice-synthetic` で、`receiptId` が `SLACK_SYNTHETIC_ALLOWLIST_RECEIPT` と一致するときだけ送ります。HTTP の入口はありません。`COR-20261214-ABCDEF12` は使用済みで、使えません。

## 試験

```bash
cd workers/notice-slack-relay && npm ci --ignore-scripts && npm run typecheck && npm test
npm run test:local-integration
cd ../contact-chat && npm ci --ignore-scripts && npm test && npm run test:workerd
```

Slack、Resend、griftai.org の代わりに記録用の受け口を使います。実 Slack には 1 通も出ません。Slack への打ち切りは `AbortSignal.timeout(10_000)` です。サイトの側の入口は `notifyDocumentIntakeSlack`（`contact-chat`）です。
