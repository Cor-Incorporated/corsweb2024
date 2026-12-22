# cor-contact-edge

`cor-jp.com/contact/chat` とその配下だけをCloudia Pagesへプロキシする、段階移行用のCloudflare Workerです。
`/api/contact/*` は別の `cor-contact-chat` Workerが担当し、その他のcorswebページは既存Firebase Hostingへそのまま流れます。

## 安全な切替

`CONTACT_ORIGIN` は `firebase`（既定）または `pages` のみを受け付けます。Pagesを有効化しても、Pagesが5xx・404・通信失敗の場合はFirebaseへ一度だけフォールバックします。

Pages も Firebase も応えないとき、文書の要求（`/contact/chat/` と `/contact/chat/ambassador/` の GET・HEAD）には、その場で 503 の終わりのページを返します。`/contact/` へは戻しません（`/contact/` の主ボタンも同じチャットを開くので、戻すと同じ所を回る。#352）。URL と query は残り、読み込み直せば同じ文脈で試し直せます。文は浮きボタンと代わりのページと同じ `src/components/contact/chat/cloudiaUnavailableCopy.ts` から読み、要求の値は本文に写しません。言語は query の `locale` が 1 つで、許可した 2 言語（ja・en）のどれかのときだけ採り、ほかは ja にします（代わりのページと同じ決め方）。メールと電話の案内も、同じファイルの文で出します。資産の要求は短い 503 の text のままです。

受付の文書を読み込むときは、本文のある 200 を使います。HEAD の 200 とキャッシュの再検証で返る 304 は本文がなくても通します。空の 204 や 205、転送は配信失敗として扱い、同じ窓口を回るのを防ぎます。Pages と Firebase に渡す URL には、相談の種類と元のリンクの情報を残します。JavaScript が無効のときは、Firebase の静的ページでは日英を併記し、両方の配信が止まったときは指定言語で再読み込みの手順を示します。どちらも機密情報や個人情報をチャットに書かないよう案内します。

Node.js 22.12 以上で実行する（wrangler 4 は Node.js 22 以上、vitest 5 は 22.12 以上を求める）。

```bash
cd workers/contact-edge
npm ci
npm run typecheck
npm test
# --env="" は最上位の環境（本番）を明示する。付けなくても本番に出るが、
# wrangler 4 は [env.preview] があると --env の無い deploy に警告を出す。
npx wrangler deploy --env=""

# PagesのPreview検証後に本番をCloudiaへ切替（DNS変更は不要）
npx wrangler deploy --env="" --var CONTACT_ORIGIN:pages

# 即時ロールバック
npx wrangler deploy --env="" --var CONTACT_ORIGIN:firebase
```

`CLOUDIA_PAGES_ORIGIN` はCloudia Pagesのoriginです。Pagesをルート配信する構成では、Workerが `/contact/chat` のプレフィックスを取り除いてPagesへ転送します。Cloudiaのビルド成果物が `/contact/chat/` をbaseとして生成される場合は、Pages側の公開パス設計と合わせてから切り替えてください。`FIREBASE_ORIGIN` はロールバック用の `https://cor-jp-main.web.app` を維持します。

本番切替前に、GET `/contact/chat/`、静的asset、GET `/api/contact/health`、既存 `/`・`/about`・`/contact/` の疎通を確認してください。DNSの切替やFirebase停止はこのWorkerのWaveには含めません。
