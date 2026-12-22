#!/bin/bash
# 資料請求の通知に使う秘密の値を、1回でまとめて登録する。
# 値は画面に出さず、ファイルにも残さない。入れる先は Cloudflare だけ。
#   DRY_RUN=1 を付けると、登録せずに送る項目の名前だけを確かめる。
set -euo pipefail
umask 077
export CLOUDFLARE_ACCOUNT_ID=9973f2d2304b58a1f90d4d9409e9f8cc
RELAY=cor-notice-slack-relay
CHAT=cor-contact-chat
PAGES=griftai
DRY_RUN="${DRY_RUN:-}"

stop() { printf '\n止めました: %s\nこの文をそのままスレッドに貼ってください。秘密の値は含まれていません。\n' "$1"; exit 1; }
[ -n "$DRY_RUN" ] || trap 'pbcopy </dev/null 2>/dev/null || true' EXIT

command -v cf >/dev/null || stop "cf が見つかりません"
command -v python3 >/dev/null || stop "python3 が見つかりません"
cf auth whoami >/dev/null 2>&1 || stop "Cloudflare にサインインしていません"
if [ -z "$DRY_RUN" ]; then
  cf workers secrets list --script-name "$RELAY" >/dev/null 2>&1 || stop "送り役がまだ配備されていません"
fi

# 暗号化の鍵がもうあれば、作り直さない（作り直すと、前の受付を読めなくなる）
has_key=$(cf pages get "$PAGES" 2>/dev/null | python3 -c '
import json,sys
c=json.load(sys.stdin)["deployment_configs"]["production"]
print("yes" if "PII_ENCRYPTION_KEY" in (c.get("env_vars") or {}) else "no")') || stop "griftai の設定を読めません"

echo "貼り付けた値は画面に出ません。貼り付けて Enter を押してください。"
echo
read -rsp "1/3 Slack の Webhook URL: " WEBHOOK; echo
[[ "$WEBHOOK" =~ ^https://hooks\.slack\.com/services/[A-Za-z0-9/]+$ ]] || stop "Slack の URL の形が違います"
read -rsp "2/3 Resend の API キー: " RESEND; echo
[[ "$RESEND" =~ ^re_[A-Za-z0-9_]+$ ]] || stop "Resend のキーの形が違います"

RELAY_SECRET=$(openssl rand -base64 48)
PII=""
if [ "$has_key" = no ]; then
  PII=$(openssl rand -base64 48)
  [ -n "$DRY_RUN" ] || printf %s "$PII" | pbcopy
  echo
  echo "3/3 暗号化の鍵を作り、クリップボードに入れました。"
  echo "    Bitwarden に新しい項目「griftai PII_ENCRYPTION_KEY」を作り、貼り付けて保存してください。"
  echo "    なくすと、受け付けた内容を読めなくなります。"
  read -rp "    保存したら「ok」と入力して Enter: " ans
  [ "$ans" = ok ] || stop "鍵の保存が済んでいません（まだ何も登録していません）"
else
  echo "3/3 暗号化の鍵はもう登録されているので、そのまま使います。"
fi

export WEBHOOK RESEND RELAY_SECRET PII
json() { python3 - "$1" <<'PY'
import json, os, sys
e = os.environ
w = lambda **k: json.dumps({"secrets": {n: {"name": n, "type": "secret_text", "text": v} for n, v in k.items()}})
s = lambda v: {"type": "secret_text", "value": v}
t = lambda v: {"type": "plain_text", "value": v}
if sys.argv[1] == "relay":
    print(w(SLACK_RELAY_SECRET=e["RELAY_SECRET"], SLACK_WEBHOOK_URL=e["WEBHOOK"], RESEND_API_KEY=e["RESEND"]))
elif sys.argv[1] == "chat":
    print(w(DOCUMENT_REQUEST_NOTICE_SLACK_RELAY_SECRET=e["RELAY_SECRET"]))
else:
    v = {
        "SLACK_RELAY_SECRET": s(e["RELAY_SECRET"]),
        "RESEND_API_KEY": s(e["RESEND"]),
        "NOTICE_FROM_EMAIL": t("noreply@cor-jp.com"),
        "NOTICE_TO_EMAILS": t("cloudia@cor-jp.com,company@cor-jp.com,nagisa.terada@cor-jp.com"),
    }
    if e["PII"]:
        v["PII_ENCRYPTION_KEY"] = s(e["PII"])
    print(json.dumps({"deployment_configs": {"production": {
        "env_vars": v,
        "services": {"NOTICE_RELAY": {"service": "cor-notice-slack-relay", "environment": "production"}},
    }}}))
PY
}
# 応答には値が混じることがあるので、画面にもファイルにも出さない
send() { # 名前 コマンド...
  local label=$1; shift
  if [ -n "$DRY_RUN" ]; then
    "$@" --dry-run 2>/dev/null | python3 -c '
import json,sys
d=json.load(sys.stdin); b=d["body"]
p=(b.get("deployment_configs") or {}).get("production") or {}
print("  確認のみ:", d["method"], d["url"].split("/accounts/")[1].split("/",1)[1], sorted(b.get("secrets") or {}), sorted(p.get("env_vars") or {}), sorted(p.get("services") or {}))' || stop "$label の確認に失敗しました"
  else
    "$@" >/dev/null 2>&1 || stop "$label の登録に失敗しました（もう一度実行できます）"
    echo "  登録しました: $label"
  fi
}
echo
send "送り役" cf workers secrets bulk-edit --script-name "$RELAY" --body "$(json relay)"
send "cor-jp.com のチャット" cf workers secrets bulk-edit --script-name "$CHAT" --body "$(json chat)"
send "griftai.org" cf pages edit "$PAGES" --body "$(json pages)"
echo
echo "終わりました。この画面を閉じて、スレッドに「登録した」と書いてください。"
