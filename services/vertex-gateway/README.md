# Cloudia Vertex Gateway

Cloud Run のサービスアカウントで認証し、`cor-jp-web` の `global` にある `gemini-4-hydrogen`（既定）と `gemini-3.5-flash`（戻し先）を呼び出します。
Cloudflare Workerからのリクエストは `VERTEX_GATEWAY_SECRET` によるHMAC-SHA256、
30秒のtimestamp、nonceで検証する。サービスアカウントJSON鍵は使用しない。

Cloud Runは `service.yaml` の専用サービスアカウントで実行し、Secret Managerの
`cloudia-gateway-hmac` だけを参照させる。Worker側にはGateway URLと同じsecretを
`wrangler secret put` で設定する。

## Deploy

Gateway は、`gcloud run deploy --source` で配ります（今の本番の配り方です）。image は Cloud Run が `cloud-run-source-deploy` の repository に作ります。`service.yaml` は今の本番の設定を書き写した記録で、この file では配りません（`gcloud run services replace` は流しません。image の置き場が `service.yaml` の書き方と違うため、設定が変わるか、image が見つからずに失敗します）。

### 稼働中の Gateway を更新する（モデルの許可を増やすときなど）

設定（service account・secret・memory・同時実行・timeout・`maxScale`）は、フラグを付けなければ今の revision から引き継がれます。image だけが替わります。

```bash
gcloud run deploy cloudia-vertex-gateway \
  --project cor-jp-web --region asia-northeast1 \
  --source services/vertex-gateway
```

配った後に、次の 3 つを確かめます。

```bash
gcloud run revisions list --service cloudia-vertex-gateway --project cor-jp-web --region asia-northeast1
gcloud run services describe cloudia-vertex-gateway --project cor-jp-web --region asia-northeast1 \
  --format='yaml(spec.template.spec.serviceAccountName,spec.template.spec.containers[0].resources,spec.template.metadata.annotations,spec.template.spec.timeoutSeconds)'
gcloud run services describe cloudia-vertex-gateway --project cor-jp-web --region asia-northeast1 --format='value(status.traffic)'
```

- 新しい revision に traffic の 100% が向いている
- 上の `describe` が `service.yaml` と同じ値（service account・memory 512Mi・cpu 1・`maxScale` 1・timeout 30 秒・startup cpu boost）になっている
- 署名付きの要求を、新しく許可したモデルで 1 本流して HTTP 200 になる

### 新規に構築する（project が空のとき）

```bash
gcloud config set project cor-jp-web
gcloud secrets add-iam-policy-binding cloudia-gateway-hmac \
  --member='serviceAccount:cloudia-vertex-gateway@cor-jp-web.iam.gserviceaccount.com' \
  --role='roles/secretmanager.secretAccessor'
gcloud run deploy cloudia-vertex-gateway --region asia-northeast1 --source services/vertex-gateway \
  --service-account cloudia-vertex-gateway@cor-jp-web.iam.gserviceaccount.com \
  --set-secrets VERTEX_GATEWAY_SECRET=cloudia-gateway-hmac:latest \
  --cpu 1 --memory 512Mi --cpu-boost --concurrency 40 --timeout 30 --max-instances 1 \
  --allow-unauthenticated
GATEWAY_URL="$(gcloud run services describe cloudia-vertex-gateway \
  --region asia-northeast1 --format='value(status.url)')/generateContent"
cd workers/contact-chat
printf '%s' "$GATEWAY_URL" | npx wrangler secret put VERTEX_GATEWAY_URL
npx wrangler secret put VERTEX_GATEWAY_SECRET
npx wrangler deploy
```

GatewayとWorkerの `VERTEX_GATEWAY_SECRET` はSecret Manager
`cloudia-gateway-hmac` の同じ値にする。nonce cacheはCloud Runプロセス内のため、
`maxScale=1` と30秒の署名有効期限でリプレイ窓を制限する。再起動をまたぐ永続nonceではない。

## モデルの切替と戻し方

Gateway は、許可リストにあるモデル（gemini-3.5-flash、gemini-4-hydrogen）だけを、署名付きで受け付けます。許可以外のモデルは、署名が正しくても HTTP 400 で止め、Vertex への通信を行いません。

Worker の既定値、本番設定、プレビュー設定は、すべて `gemini-4-hydrogen` です（`workers/contact-chat/src/llm.ts` の `DEFAULT_VERTEX_MODEL` と `wrangler.toml` の `VERTEX_MODEL`）。戻し先の `gemini-3.5-flash` は、`VERTEX_MODEL` で明示したときだけ使います。

**配る順は、Gateway が先、Worker が後です。** `gemini-4-hydrogen` を許可する前の Gateway（許可リストが `gemini-3.5-flash` だけの版）に、Hydrogen を既定にした Worker を向けると、署名が正しくても Gateway が HTTP 400（`invalid model configuration`）を返し、Worker は `llm_gateway_http_failed` で全部の会話を 503 にします。

1. 合成の検証をします。署名付きローカルリクエストで、両モデルの Vertex 行き URL と、未許可モデルの外向通信ゼロを試験で確かめます。
2. 実接続の承認を取ります。実モデルでの試験は、別の承認が必要です。
3. 互換Gatewayを先に配備します。このGatewayは、旧モデルと新モデルの両方を受け付けます。配備後に、署名付きの要求を `gemini-4-hydrogen` で 1 本流し、HTTP 200 になることを確かめます。
4. Worker を配備します（既定が `gemini-4-hydrogen`）。
5. 問題があったときは、Worker の `VERTEX_MODEL` を `gemini-3.5-flash` に書き換えて、Worker だけを配り直します。Gateway は、両方を受け付けるままにします。

gemini-4-hydrogen は temperature・topP・topK の指定値を無視します（固定値）。Worker は temperature を送らず、`generationConfig.thinkingConfig.thinkingLevel` に LOW を送ります。`thinkingBudget`・`thinkingLevel: MINIMAL`・`frequencyPenalty`・`presencePenalty`・1 より大きい `candidateCount` は HTTP 400 になります（Google の移行の案内）。思考の分も `maxOutputTokens` に数えます。

履歴が model の発話で終わる要求も受け付けられないため、Worker は `POST /api/contact/chat` の入口で、最後が訪問者の発話でない会話を HTTP 400 で止めます（`src/validate.ts`）。

## Rollback

- Worker だけを戻す（モデルの切替の取り消し）: `workers/contact-chat/wrangler.toml` の `VERTEX_MODEL` を `gemini-3.5-flash` に書き換えて、Worker だけを配り直す。Gateway は、両方を許可したままにする
- Gateway を戻す: 前の revision へ traffic を向ける。revision の名前は `gcloud run revisions list` で読む。

```bash
gcloud run services update-traffic cloudia-vertex-gateway --project cor-jp-web --region asia-northeast1 \
  --to-revisions <戻す revision の名前>=100
```

- Gateway ごと使えないとき: Workerを先に `LLM_PROVIDER = "anthropic"` へ戻し、`ANTHROPIC_API_KEY` を設定して `npx wrangler deploy` する。Gatewayは後から停止する。
