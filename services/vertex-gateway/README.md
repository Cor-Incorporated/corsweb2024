# Cloudia Vertex Gateway

Cloud Run のサービスアカウントで認証し、`cor-jp-web` の `global` にある `gemini-4-hydrogen`（既定）と `gemini-3.5-flash`（戻し先）を呼び出します。
Cloudflare Workerからのリクエストは `VERTEX_GATEWAY_SECRET` によるHMAC-SHA256、
30秒のtimestamp、nonceで検証する。サービスアカウントJSON鍵は使用しない。

Cloud Runは `service.yaml` の専用サービスアカウントで実行し、Secret Managerの
`cloudia-gateway-hmac` だけを参照させる。Worker側にはGateway URLと同じsecretを
`wrangler secret put` で設定する。

## Deploy

Gateway は、`gcloud run deploy --source` で配ります（今の本番の配り方です）。image は Cloud Run が `cloud-run-source-deploy` の repository に作ります。`service.yaml` は今の本番の設定の記録で、image の版（タグ・ダイジェスト）を持たないため、`gcloud run services replace` では配りません（流すと、どの image を使うかが決まらず、失敗するか、設定が意図せず変わります）。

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

前提: service account `cloudia-vertex-gateway@cor-jp-web.iam.gserviceaccount.com`（`roles/aiplatform.user`）と、Secret Manager の `cloudia-gateway-hmac`（HMAC の値）が、先に作ってあること。この手順は、この 2 つを作りません。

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

Gateway は、許可リストにあるモデル（gemini-4-hydrogen、gemini-3.5-flash）だけを、署名付きで受け付けます。許可以外のモデルは、署名が正しくても HTTP 400 で止め、Vertex への通信を行いません。

Worker の既定値、本番設定、プレビュー設定は、すべて `gemini-4-hydrogen` です（`workers/contact-chat/src/llm.ts` の `DEFAULT_VERTEX_MODEL` と `wrangler.toml` の `VERTEX_MODEL`）。戻し先の `gemini-3.5-flash` は、`VERTEX_MODEL` で明示したときだけ使います。`wrangler.toml` の `VERTEX_MODEL` は、この 2 つのどちらでも、設定の試験が通ります。

**配る順は、Gateway が先、Worker が後です。** `gemini-4-hydrogen` を許可する前の Gateway（許可リストが `gemini-3.5-flash` だけの版）に、Hydrogen を既定にした Worker を向けると、署名が正しくても Gateway が HTTP 400（`invalid model configuration`）を返し、Worker は `llm_gateway_http_failed` で全部の会話を 503 にします。

1. 合成の検証をします。署名付きローカルリクエストで、両モデルの Vertex 行き URL と、未許可モデルの外向通信ゼロを試験で確かめます。
2. Gateway を配ります（上の Deploy）。
3. **Worker を配る前に、繋ぐ先の Gateway が Hydrogen を受けることを確かめます。** 署名付きの 1 本を流して、`ok: true`（HTTP 200）を確かめます。200 でなければ、Worker を配りません。

   ```bash
   VERTEX_GATEWAY_URL="$(gcloud run services describe cloudia-vertex-gateway --project cor-jp-web --region asia-northeast1 --format='value(status.url)')/generateContent" \
   VERTEX_GATEWAY_SECRET="$(gcloud secrets versions access latest --secret cloudia-gateway-hmac --project cor-jp-web)" \
   node services/vertex-gateway/scripts/probe-model.mjs gemini-4-hydrogen
   ```

   preview の Worker が繋ぐ Gateway の URL が本番と違うときは、`VERTEX_GATEWAY_URL` をその URL にして、同じ 1 本を流します。1 本につき Vertex を 1 回呼びます（要求の形は Worker と同じで、出力の上限は 4096 token です。短い JSON を返す問いなので、実際の出力は数 token から数十 token です）。
4. Worker を配ります。

gemini-4-hydrogen は temperature・topP・topK の指定値を無視します（固定値）。Worker は temperature を送らず、`generationConfig.thinkingConfig.thinkingLevel` に LOW を送ります。`thinkingBudget`・`thinkingLevel: MINIMAL`・`frequencyPenalty`・`presencePenalty`・1 より大きい `candidateCount` は HTTP 400 になります（Google の移行の案内）。思考の分も `maxOutputTokens` に数えます。

履歴が model の発話で終わる要求は、Hydrogen が受け付けません。Hydrogen を使う設定のときだけ、Worker は `POST /api/contact/chat` の入口で、最後が訪問者の発話でない会話を HTTP 400 で止めます（`src/validate.ts`・`src/llm.ts` の `requiresUserLastTurn`）。`VERTEX_MODEL` を `gemini-3.5-flash` に戻すと、この検査も従来に戻ります。

## Rollback

**順番の決まり: Worker を先に戻し、Gateway は後です。** Worker が Hydrogen を送っている間に、Hydrogen を許可しない revision へ Gateway の traffic を戻すと、全部の会話が 503 になります。

1. **Worker を先に戻す**: `workers/contact-chat/wrangler.toml` の `VERTEX_MODEL` を `gemini-3.5-flash` に書き換えて、Worker だけを配り直す。Gateway は、両方を許可したままにする。配った後に、会話が通ることを確かめる。
2. **Gateway を戻す必要があるときだけ**、手順 1 が済んだ後で、前の revision へ traffic を向ける。revision の名前は `gcloud run revisions list` で読む。

   ```bash
   gcloud run services update-traffic cloudia-vertex-gateway --project cor-jp-web --region asia-northeast1 \
     --to-revisions <戻す revision の名前>=100
   ```

   Hydrogen を許可する前に作られた revision（許可リストが `gemini-3.5-flash` だけの版）へ戻すと、Hydrogen は受け付けられません。Worker が `gemini-3.5-flash` に戻っていれば、戻し先が Hydrogen を許可しなくても会話は通ります。**Worker を Hydrogen のままにして Gateway を戻すとき**は、戻す前に、戻し先の revision にタグを付けて、そのタグ付きの URL へ上の probe を流し、`ok: true` を確かめます（`gcloud run services update-traffic cloudia-vertex-gateway --project cor-jp-web --region asia-northeast1 --update-tags check=<戻す revision の名前>` の出力に、タグ付きの URL が出ます。`VERTEX_GATEWAY_URL` をその URL（末尾に `/generateContent`）にします。確かめ終わったら `--remove-tags check` で外します。`--set-tags` は、既にあるタグを全部置き換えるので使いません。タグを使っている場合は、タグの名前を `check` と別にします）。
3. **Gateway を前の revision へ戻した後は、traffic がその revision に固定されます。** 次に `gcloud run deploy --source` で新しい revision を作っても、流れは固定された古い revision に残ります。新しい revision に流すときは、次の 1 行で、固定を外して最新に向けます。

   ```bash
   gcloud run services update-traffic cloudia-vertex-gateway --project cor-jp-web --region asia-northeast1 --to-latest
   ```

4. Gateway ごと使えないとき: Workerを先に `LLM_PROVIDER = "anthropic"` へ戻し、`ANTHROPIC_API_KEY` を設定して `npx wrangler deploy` する。Gatewayは後から停止する。
