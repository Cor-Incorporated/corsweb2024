import type {
  ChatLocale,
  ChatMessage,
  ChatMode,
  ChatResult,
  Classification,
  ContactIntent,
  ContactKind,
  Env,
  InquiryInput,
  NormalizedInquiry,
  NotificationMessage,
  NotificationType,
  StructuredLead,
} from './types';
import { publicGuide } from './public-guide';
import { CONTACT_KINDS } from './types';
import {
  MAX_MESSAGE_LEN,
  normalizeInquiry,
  normalizeIntent,
  normalizeMessages,
  buildDeterministicSummary,
  canonicalizeSummaryText,
  buildConversationExcerpt,
  containsTranscriptRoleLine,
  maskMessagesForLlm,
  maskSensitiveContent,
  mergeStructuredLead,
  normalizeStructuredLead,
} from './validate';
import {
  CHAT_LIMIT,
  SUBMIT_LIMIT,
  clientIp,
  consumeRateLimit,
  isSameOrigin,
  TURNSTILE_ACTION_DOCUMENT,
  TURNSTILE_ACTION_SUBMIT,
  verifyTurnstile,
} from './security';
import { MAX_BODY_BYTES, readJsonBody, type JsonBodyFailure } from './body';
import { syncStoredDocumentRequest } from './case-sync';
import { sendInquiryDigest } from './inquiry-digest';
import { chatDailyModelCallLimit, jstDay, recordModelUsage, reserveDailyModelCall, type ModelUsage } from './daily-cap';
import { logCommitmentNoteAdded, logCommitmentStateFailed, logContactFailure, notificationFailureCode } from './log';
import {
  EMPTY_SELECTION,
  industryStartReply,
  readConsultationSelection,
  readTrafficSource,
  selectionLead,
  selectionStartReply,
  selectionSummary,
  type ConsultationSelection,
  type TrafficReading,
} from './industry-context';
import { classifyFromModel, unclassified } from './inquiry-classification';
import { readEntryRoute } from './entry-route';
import { entryContextFromTraffic } from './inquiry-context';
import { buildSystemPrompt, getProvider, requiresUserLastTurn, VertexResponseError } from './llm';
import { buildCommitmentNote, commitmentQuestionsEnabled, shouldAddCommitmentNote, stripCommitmentNote } from './commitment-note';
import { COMMITMENT_STATE_KEYS, type CommitmentState } from './commitment-state';
import { restoreEscapedLineBreaks, restoreEscapedLineBreaksInValues } from './reply-text';
import { getEmailProvider, sendInquiryEmail, sendReceiptEmail } from './email';
import {
  claimDocumentNotificationEnqueue,
  claimOutbox,
  createDocumentRequest,
  createSubmission,
  documentNotificationEnqueueLastError,
  gateDocumentNoticeProviderSend,
  getSubmissionForNotification,
  isDocumentNotificationEnqueueCommitted,
  NOTIFY_ENQUEUE_IN_PROGRESS,
  listStrandedDocumentNotices,
  markDocumentNotificationEnqueueCommitted,
  markOutboxFailed,
  markOutboxHeld,
  markOutboxNotEnqueued,
  markOutboxRequeued,
  markOutboxResendAmbiguous,
  markOutboxResendExpired,
  markOutboxResendStorageUnavailable,
  markOutboxSent,
  newSessionId,
  normalizeIdempotencyKey,
  normalizeSessionId,
  newReceiptId,
  SUBMISSION_TTL_SECONDS,
  purgeExpiredData,
  queueMessage,
  readTrustedSession,
  recordNonConsultationPurpose,
  reserveCommitmentNote,
  textHmac,
  upsertContactSession,
  type InquiryRecordContext,
} from './storage';
import {
  buildDocumentNoticeSendPlan,
  createMockEmailProvider,
  sendDocumentRequestEmail,
  type DocumentNotice,
  type EmailProvider,
} from './email';
import {
  DOCUMENT_REQUEST_CONSENT_VERSION,
  DOCUMENT_REQUEST_ID,
  DOCUMENT_REQUEST_VERSION,
  NOTICE_MAX_ATTEMPTS,
  NOTICE_REQUEUE_AFTER_SECONDS,
  decideDocumentNotice,
  documentNotifyMode,
  documentLocaleFrom,
  documentResultBody,
  htmlResponse,
  readDocumentRequestBody,
  renderDocumentConfirm,
  renderDocumentDownloadError,
  renderDocumentHtml,
  renderHoneypotHtml,
  validateDocumentRequest,
} from './document-request';
import {
  createDocumentDownloadUrl,
  DOCUMENT_DOWNLOAD_HEADERS,
  DOCUMENT_DOWNLOAD_PATH,
  openDocumentDownload,
} from './document-link';
import { queueApplicantMail, purgeExpiredApplicantMails, retryDueApplicantMails } from './document-mail';
import type { StoredSubmission } from './storage';
import {
  attemptDocumentNoticeSyntheticSlack,
  notifyDocumentIntakeSlack,
  purgeExpiredDocumentNotices,
  type DocumentNoticeSyntheticSlackAttemptOutcome,
} from './document-notice-slack';

/** 合成 Slack（allowlist のみ）。HTTP・Queue からは呼ばない。既定 OFF。 */
export type { DocumentNoticeSyntheticSlackAttemptOutcome };
export { attemptDocumentNoticeSyntheticSlack };

const json = (data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      // 認証なしの公開エンドポイントだがキャッシュさせない（応答に分類等が含まれるため）。
      'cache-control': 'no-store',
      ...extraHeaders,
    },
  });

function logBodyRejection(reason: JsonBodyFailure): void {
  switch (reason) {
    case 'too_large':
      logContactFailure('body_too_large');
      return;
    case 'timeout':
      logContactFailure('body_timeout');
      return;
    case 'not_json':
    case 'invalid':
      return;
    default: {
      const unexpected: never = reason;
      return unexpected;
    }
  }
}

function tooManyRequests(retryAfterSeconds: number): Response {
  return json(
    { error: 'リクエストが多すぎます。少し待ってから再試行してください' },
    429,
    { 'retry-after': String(retryAfterSeconds) },
  );
}

// LLM の出力（JSON文字列のはず）を厳格にパースし、ChatResult へ正規化する。
// 形式が崩れていても安全側に倒す（reply はテキストとして扱い、分類は genuine 既定）。
const VALID_CLASS: readonly Classification[] = ['genuine', 'sales', 'spam'];
const MAX_CHAT_SUMMARY_LEN = 1500;
const EMPTY_SUMMARY = {
  ja: '要約未生成（受付内容を担当者が確認します）',
  en: 'Summary unavailable; the team will review the inquiry.',
} as const;
const SUMMARY_ROLE_LINE = /(?:^|\n)\s*(?:user|assistant|system|human|you|visitor|cloudia|ai\s+assistant|ユーザー|あなた|アシスタント|AI\s*アシスタント|クラウディア|お客様|訪問者|人間)\s*(?:[:：]|[-—–])\s*/im;
const SUMMARY_SECRET_RE = /(?:AIza[0-9A-Za-z_-]{20,}|(?:sk|ghp|xox[baprs]?)-[A-Za-z0-9_-]{16,}|-----BEGIN(?: [A-Z]+)* PRIVATE KEY-----)/;

function isSafeChatSummary(candidate: string): boolean {
  return candidate.length > 0
    && candidate.length <= MAX_CHAT_SUMMARY_LEN
    && !SUMMARY_ROLE_LINE.test(candidate)
    && !containsTranscriptRoleLine(candidate)
    && !SUMMARY_SECRET_RE.test(candidate)
    && candidate === maskSensitiveContent(candidate);
}

const COMPANY_DETAIL_TERMS = /(?:コー株式会社|Cor\.inc|ブランド|読み|ふりがな|正式名称|read\s+as|pronounc|legal\s+name|brand)/i;
const COMPANY_DETAIL_QUESTION = /(?:[?？]|教えて|知りたい|とは|どう読む|読み方|what|how|which|tell me)/i;

/**
 * Keep ordinary model replies on the short company name even when the model
 * volunteers a parenthetical reading/brand explanation. Details remain
 * available when the visitor explicitly asks about the company name.
 */
export function normalizeCompanyNameReply(reply: string, messages: ChatMessage[]): string {
  const latestUser = [...messages].reverse().find((message) => message.role === 'user')?.content || '';
  const allowsDetail = COMPANY_DETAIL_TERMS.test(latestUser) && COMPANY_DETAIL_QUESTION.test(latestUser);
  if (allowsDetail) return reply;
  return reply.replace(/\bCor(?:\.株式会社|\.\s*Inc\.?)\s*[（(]([^）)]{0,180})[）)]/gi, (whole, detail: string) => {
    return COMPANY_DETAIL_TERMS.test(detail) ? 'Cor.株式会社' : whole;
  });
}

// 文字列リテラルを尊重しながら、最初のトップレベル `{...}` を抜き出す。
// 散文に包まれた JSON（"Sure!\n{...}"）や、reply 値に ``` を含むケースでも、
// JSON 部分だけを正しく取り出せる（フェンス正規表現では取りこぼす）。
export function extractJsonObject(s: string): string | null {
  const start = s.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) return s.slice(start, i + 1);
  }
  return null;
}

// LLM の出力（JSON文字列のはず）を厳格にパースし、ChatResult へ正規化する。
// 形式が崩れていても安全側に倒す（生のモデル出力を reply として漏らさない）。
// 試行順: (a) フェンスブロック → (b) trim 全体 → (c) extractJsonObject。
// 全て失敗したときのみ素のテキストへフォールバックする。
export function parseChatResult(raw: string, fallbackIntent: ContactIntent | '' = '', locale: ChatLocale = 'ja'): ChatResult {
  return parseChatResultDetailed(raw, fallbackIntent, locale).result;
}

/**
 * 表示できるモデルの返答と有効な分類があったかを返す。
 * 応答の classification は読めないとき genuine に倒すが、受付の記録はそれを相談と数えない。
 */
export function parseChatResultDetailed(
  raw: string,
  fallbackIntent: ContactIntent | '' = '',
  locale: ChatLocale = 'ja',
): {
  result: ChatResult;
  modelClassification: Classification | null;
  hasModelReply: boolean;
  contactKind: ContactKind | null;
  modelReadyForContact: boolean | null;
} {
  if (new TextEncoder().encode(raw).length > 16 * 1024) raw = '';
  const trimmed = raw.trim();
  let classification: Classification = 'genuine';
  let modelClassification: Classification | null = null;
  let contactKind: ContactKind | null = null;
  let modelReadyForContact: boolean | null = null;
  let intent: ContactIntent | '' = fallbackIntent;
  let structuredLead: StructuredLead | undefined;
  let summary = '';

  // 候補を優先順で構築（最初に parse 成功したものを採用）。
  const candidates: string[] = [];
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenced) candidates.push(fenced[1].trim());
  candidates.push(trimmed);
  const extracted = extractJsonObject(trimmed);
  if (extracted) candidates.push(extracted);

  let reply = '';
  for (const candidate of candidates) {
    try {
      const obj = JSON.parse(candidate);
      // 配列/数値/null も JSON.parse は通すため、オブジェクトのみ採用する。
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) continue;
      const o = obj as Partial<ChatResult> & { contactKind?: unknown };
      // model が改行を二重に escape した 2 字（バックスラッシュ + n）は、ここで本物の改行に戻す。
      // 要約の検査（行ごとの役割ラベル・PII）に渡す前に戻す。2 字のままだと検査が行を分けられない。
      if (typeof o.reply === 'string') reply = restoreEscapedLineBreaks(o.reply).trim();
      if (typeof o.classification === 'string' && VALID_CLASS.includes(o.classification)) {
        classification = o.classification;
        modelClassification = o.classification;
      }
      if (typeof o.readyForContact === 'boolean') modelReadyForContact = o.readyForContact;
      contactKind = CONTACT_KINDS.find((kind) => kind === o.contactKind) ?? null;
      if (typeof o.summary === 'string') {
        const candidate = canonicalizeSummaryText(restoreEscapedLineBreaks(o.summary));
        // A model-produced summary containing detected PII is discarded rather
        // than partially redacted; the deterministic structured fallback is safer.
        // Oversized and role-labelled values are rejected as untrusted transcripts.
        if (isSafeChatSummary(candidate)) {
          summary = candidate;
        }
      }
      // LLM が返した intent を正規化。空ならクライアント初期値を維持。
      const llmIntent = normalizeIntent(o.intent);
      // URL/UI で明示された intent はルーティングの正本。モデル推定で上書きしない。
      if (!fallbackIntent && llmIntent) intent = llmIntent;
      const lead = normalizeStructuredLead(restoreEscapedLineBreaksInValues(o.structuredLead));
      if (Object.keys(lead).length > 0) structuredLead = lead;
      break;
    } catch {
      // 次の候補へ。
    }
  }

  const hasModelReply = reply.length > 0;
  if (!reply) reply = locale === 'en'
    ? 'Sorry, could you please tell me that again?'
    : '申し訳ありません、もう一度お聞かせいただけますか？';
  const result: ChatResult = { reply, classification, readyForContact: modelReadyForContact ?? false, summary: '' };
  if (intent) result.intent = intent;
  if (structuredLead) result.structuredLead = structuredLead;
  if (summary) {
    result.summary = summary;
  } else {
    // Structured fields are model output too. Refuse a fallback that would
    // re-introduce PII or a transcript, and use a fixed non-sensitive message.
    const deterministic = canonicalizeSummaryText(buildDeterministicSummary({ classification, intent, structuredLead: structuredLead || {} }));
    const fallbackSummary = deterministic.startsWith('要約未生成')
      ? deterministic
      : `要約未生成（決定的fallback）: ${deterministic}`;
    result.summary = isSafeChatSummary(deterministic)
      ? fallbackSummary
      : EMPTY_SUMMARY[locale];
  }
  return { result, modelClassification, hasModelReply, contactKind, modelReadyForContact };
}

function leadMissingFields(lead: StructuredLead | undefined): string[] {
  const fields: Array<keyof StructuredLead> = ['purpose', 'industryRole', 'dataSensitivity', 'stage', 'timingBudget'];
  return fields.filter((field) => !lead?.[field]);
}

function requestedInquiryForm(message: ChatMessage | undefined): boolean {
  if (message?.role !== 'user') return false;
  const text = message.content.normalize('NFKC').trim();
  return /^(?:お?問い合わせ(?:を)?したい|お?問い合わせたい)(?:です)?[。.!！]?$/u.test(text)
    || /^I (?:want|would like) to (?:send an inquiry|contact your team)[.!]?$/i.test(text);
}

function resultStage(result: ChatResult): string {
  if (result.readyForContact) return 'ready';
  return result.structuredLead && Object.keys(result.structuredLead).length > 0 ? 'qualifying' : 'intent';
}

function startReply(
  mode: ChatMode,
  locale: ChatLocale,
  intent: ContactIntent | '' = '',
  traffic: TrafficReading = { kind: 'other', stored: '' },
  selection: ConsultationSelection = EMPTY_SELECTION,
): string {
  if (mode === 'ambassador') {
    return locale === 'en'
      ? 'Hello. I am Cloudia from Cor. This is the casual conversation mode. Please ask about our services or technology, and I can guide you to the formal inquiry flow when a concrete project comes up.'
      : 'こんにちは。Cor.株式会社のCloudiaです。こちらは雑談モードです。会社やAI技術についてご質問があればお聞かせください。具体的なご相談になった場合は、受付モードへご案内します。';
  }
  // 業種の入口では、業種の案内と目的ごとの 1 問だけを返す（取材・登壇も業種の問いが主題を聞く）。
  // 一般の取材の文を前に足すと、問いが 2 つになる。
  // 相談内容を選んでいれば、目的ごとの問いの代わりに、その内容の問いを返す。
  if (traffic.kind === 'industry') return industryStartReply(traffic.industry, intent, locale, selection.topic);
  // 一般の入口で業種と相談内容の両方を選んだときは、その組み合わせに合う 1 問を返す。
  const selected = selectionStartReply(selection, locale);
  if (selected) return selected;
  if (intent === 'press-speaking-other') {
    return locale === 'en'
      ? 'Thanks. This is a press, speaking, or other public-outreach request. What type of opportunity (interview, article, speaking, event participation, or something else) and topic would you like to discuss?'
      : 'ありがとうございます。取材・登壇・その他の対外相談ですね。まず、ご希望の種類（取材・記事、登壇、イベント参加など）とテーマを教えてください。';
  }
  return locale === 'en'
    ? 'Thank you. I will ask a few quick questions so we can understand your request. What would you like to achieve?'
    : 'ありがとうございます。ご相談内容を正確に把握するため、いくつか質問します。まず、今回実現したいことを教えてください。';
}

function chatModelUnavailable(): Response {
  return json({ error: 'AIが一時的に利用できません。時間をおいて再試行してください', fallback: true }, 503);
}

function readCommitmentState(json: string | null | undefined): CommitmentState {
  if (json) {
    try {
      const value = JSON.parse(json);
      if (value && typeof value === 'object' && !Array.isArray(value)) return value;
    } catch {
      // The normal session write handles malformed stored data.
    }
  }
  return {};
}

async function hashCommitmentPurpose(key: string, purpose: string): Promise<string> {
  return (await textHmac(key, purpose)).slice(0, 32);
}

// JSON can escape a UTF-16 code unit as six ASCII bytes (e.g. \u0000).
const MAX_NEXT_USER_MESSAGE_BYTES = MAX_MESSAGE_LEN * 6 + ',{"role":"user","content":""}'.length;

// POST /api/contact/chat — 会話による問い合わせの絞り込み。PIIは扱わない。
// Turnstile は付与しない（トークンは単回使用で、複数ターン会話では2ターン目以降に
// 新しいトークンが無く 403 になってしまうため）。/chat の悪用対策は
// レート制限＋同一オリジン＋（必須の）Cloudflare WAF レート制限ルールで担保する。
// PII を扱う本命の濫用点である /submit でのみ Turnstile を要求する。
async function handleChat(req: Request, env: Env, forceStart = false): Promise<Response> {
  const parsed = await readJsonBody(req);
  if (!parsed.ok) {
    logBodyRejection(parsed.reason);
    return json({ error: 'リクエストボディが不正なJSONです' }, 400);
  }
  const body = parsed.data;

  // intent/source はサーバ側で正規化して system に注入（messages は改ざんしない）。
  // 未知キーは空に落とす（400 にしない = 後方互換）。
  const initialIntent = normalizeIntent(body.intent);
  const traffic = readTrafficSource(body.source);
  const source = traffic.stored;
  const selection = readConsultationSelection(body);
  const mode: ChatMode = body.mode === 'ambassador' ? 'ambassador' : 'intake';
  if (body.mode !== undefined && body.mode !== 'intake' && body.mode !== 'ambassador') {
    return json({ error: 'mode は intake か ambassador のみ許可されます' }, 400);
  }
  const locale: ChatLocale = body.locale === 'en' ? 'en' : 'ja';
  if (body.locale !== undefined && body.locale !== 'ja' && body.locale !== 'en') {
    return json({ error: 'locale は ja か en のみ許可されます' }, 400);
  }

  // Intent選択直後は、まだユーザー発話がないため空の会話をLLMへ送らない。
  // UIがこの応答を最初のCloudiaメッセージとして表示し、続く発話から通常の
  // /chat 経路へ入る。外部プロバイダ障害でもヒアリング導線を止めない。
  const isStart = forceStart || body.start === true || body.event === 'intent_selected';
  const requestedSessionId = normalizeSessionId(body.sessionId);
  // The route comes from the first request of a server-created session.
  // A submitted body cannot reclassify it, and a stale ID cannot revive it.
  let existingSession;
  try {
    existingSession = await readTrustedSession(env, requestedSessionId);
  } catch {
    logContactFailure('session_storage_failed');
    return json({ error: 'チャットを開始できません。時間をおいて再試行してください' }, 503);
  }
  const sessionId = ((existingSession || !env.DB) && requestedSessionId) || newSessionId();
  const entryRoute = existingSession
    ? readEntryRoute(existingSession.context.entryRoute)
    : readEntryRoute(body.entryRoute);
  if (isStart) {
    const reply = startReply(mode, locale, initialIntent, traffic, selection);
    const selectedSummary = selectionSummary(selection, locale);
    const result: ChatResult = {
      reply,
      classification: 'genuine',
      readyForContact: false,
      summary: selectedSummary || (initialIntent
        ? (locale === 'en' ? `Inquiry intent: ${initialIntent}` : `相談目的: ${initialIntent}`)
        : EMPTY_SUMMARY[locale]),
      ...(initialIntent ? { intent: initialIntent } : {}),
      sessionId,
      stage: 'intent',
      missingFields: ['purpose'],
    };
    // 既存の会話への start も、従来どおり要約・回数・期限を更新する。
    // 入口の経路（entry_route）は ON CONFLICT で更新しないので、開始時の値が残る。
    try {
      await upsertContactSession(env, {
        sessionId,
        intent: initialIntent,
        mode,
        locale,
        source,
        stage: 'intent',
        turnCount: 0,
        structuredLead: selectionLead(selection, locale),
        missingFields: ['purpose'],
        classification: 'genuine',
        summary: result.summary,
        conversationExcerpt: '',
        entry: entryContextFromTraffic(traffic),
        entryRoute,
        machineClassification: unclassified('no_model_turn'),
      });
    } catch {
      logContactFailure('session_storage_failed');
      if (env.DB) return json({ error: 'チャットを開始できません。時間をおいて再試行してください' }, 503);
    }
    return json(result);
  }

  const norm = normalizeMessages(body.messages, { requireUserLast: requiresUserLastTurn(env) });
  if (!norm.ok) return json({ error: norm.error }, norm.status);
  const { messages, removed: hadCommitmentNote } = stripCommitmentNote(norm.messages, true);
  const commitmentQuestions = commitmentQuestionsEnabled(env);

  // fail closed: LLM 未設定なら 503（getProvider が投げる）。1 日の上限の数を予約する前なので、数は増えない。
  let modelUsage: ModelUsage | undefined;
  let usedStructuredGateway = false;
  let provider;
  try {
    provider = getProvider(env, (usage) => {
      modelUsage = usage;
    }, (used) => {
      usedStructuredGateway = used;
    });
  } catch {
    logContactFailure('llm_not_configured');
    return json({ error: 'AIが一時的に利用できません。時間をおいて再試行してください' }, 503);
  }

  // 1 日の呼び出しの上限。model を呼ぶ前に、その日の数を 1 つ予約する。数を読めない・書けないときも呼ばない。
  const reservedAt = Date.now();
  if (env.DB) {
    let decision;
    try {
      decision = await reserveDailyModelCall(env.DB, chatDailyModelCallLimit(env.CHAT_DAILY_MODEL_CALL_LIMIT), reservedAt);
    } catch {
      logContactFailure('daily_cap_unavailable');
      return json({ error: 'AIが一時的に利用できません。時間をおいて再試行してください' }, 503);
    }
    if (decision === 'limited') {
      logContactFailure('daily_cap_reached');
      return json({ error: 'AIが一時的に利用できません。時間をおいて再試行してください' }, 503);
    }
  } else {
    // D1 の binding が無い env（手元・試験の道）では上限を掛けられない。呼んだことだけを記録に残す。
    logContactFailure('daily_cap_without_db');
  }

  const system = buildSystemPrompt({ intent: initialIntent, traffic, selection, mode, locale, commitmentQuestions });

  let raw: string;
  try {
    // The UI warns against PII, but the server remains the final boundary. Send
    // only masked messages to Vertex/Anthropic; the original browser transcript
    // is never persisted by the chat endpoint.
    raw = await provider.chat(system, maskMessagesForLlm(messages));
  } catch (error) {
    logContactFailure(error instanceof VertexResponseError ? error.code : 'llm_failed');
    return chatModelUnavailable();
  } finally {
    if (env.DB && modelUsage) {
      try {
        await recordModelUsage(env.DB, jstDay(reservedAt), modelUsage);
      } catch {
        logContactFailure('usage_storage_failed');
      }
    }
  }

  const parsedChat = parseChatResultDetailed(raw, initialIntent, locale);
  if (!parsedChat.hasModelReply) {
    logContactFailure('llm_output_unreadable');
    return chatModelUnavailable();
  }
  const result = parsedChat.result;
  result.reply = normalizeCompanyNameReply(result.reply, messages);
  result.sessionId = sessionId;
  // 選んだ業種を model が書き漏らしても、担当者へ渡る欄に残す。model が聞き取った値があればそちらを使う。
  // purpose は埋めない。会話で聞き取る前に「項目がそろった」と判定しないため。
  if (mode === 'intake' && selection.industry) {
    result.structuredLead = mergeStructuredLead(result.structuredLead ?? {}, {
      industryRole: selectionLead(selection, locale).industryRole,
    });
  }
  result.missingFields = leadMissingFields(result.structuredLead);
  // A direct request for the form takes precedence over optional intake questions.
  if (
    mode === 'intake'
    && traffic.kind === 'industry'
    && parsedChat.modelClassification === 'genuine'
    && !result.readyForContact
    && requestedInquiryForm(messages.at(-1))
  ) {
    result.readyForContact = true;
    result.reply = locale === 'ja'
      ? 'お問い合わせフォームに進み、用件を確認してください。'
      : 'Please continue to the inquiry form to review your request.';
  }
  // Keep the model free to choose its questioning path, but do not leave the
  // visitor stranded when every non-PII intake field is already present and
  // the model under-reports readiness. This is a completeness gate, not a
  // fixed question count; press-specific flows can still hand off earlier.
  if (
    !result.readyForContact
    && Boolean(initialIntent)
    && Boolean(result.structuredLead && Object.keys(result.structuredLead).length > 0)
    && result.missingFields.length === 0
  ) {
    result.readyForContact = true;
  }

  if (mode === 'intake' && result.classification === 'genuine') {
    const guide = publicGuide(messages, result.reply);
    if (guide) result.guide = guide;
  }

  const purpose = result.structuredLead?.purpose ?? '';
  const { contactKind } = parsedChat;
  const purposeHash = commitmentQuestions && env.DB && env.PII_HMAC_KEY && contactKind && purpose
    ? await hashCommitmentPurpose(env.PII_HMAC_KEY, purpose)
    : undefined;
  const commitmentState = commitmentQuestions ? readCommitmentState(existingSession?.structuredLeadJson) : {};
  const commitment = shouldAddCommitmentNote({
    mode,
    modelClassification: parsedChat.modelClassification,
    contactKind,
    purpose,
    // The SQL in storage.ts enforces this at reservation time. This check skips the attempt.
    purposeMatchesPreviousTopic: purposeHash !== undefined && commitmentState[COMMITMENT_STATE_KEYS.nonConsultationPurposeHash] === purposeHash,
    modelReadyForContact: parsedChat.modelReadyForContact,
    readyForContact: result.readyForContact,
    messages,
    hasModelReply: parsedChat.hasModelReply,
    usedStructuredGateway,
    alreadyAsked: hadCommitmentNote || commitmentState[COMMITMENT_STATE_KEYS.askedAt] != null,
    enabled: commitmentQuestions,
  });
  result.stage = resultStage(result);
  try {
    await upsertContactSession(env, {
      sessionId,
      intent: initialIntent,
      mode,
      locale,
      source,
      stage: result.stage,
      turnCount: messages.length,
      structuredLead: result.structuredLead || {},
      missingFields: result.missingFields,
      classification: result.classification,
      summary: result.summary,
      conversationExcerpt: buildConversationExcerpt(messages),
      entry: entryContextFromTraffic(traffic),
      entryRoute,
      machineClassification: classifyFromModel(parsedChat.modelClassification),
    });
  } catch {
    logContactFailure('session_storage_failed');
    if (env.DB) return json({ error: 'チャットを保存できません。時間をおいて再試行してください' }, 503);
  }
  if (env.DB && purposeHash) {
    try {
      if (contactKind === 'existing-matter' || contactKind === 'other') {
        await recordNonConsultationPurpose(env.DB, sessionId, purposeHash);
      } else if (commitment.add && Array.isArray(body.messages)) {
        const reply = result.reply + buildCommitmentNote(locale);
        const nextBody = JSON.stringify({
          ...body,
          sessionId,
          messages: [...body.messages, { role: 'assistant', content: reply }],
        });
        if (new TextEncoder().encode(nextBody).byteLength + MAX_NEXT_USER_MESSAGE_BYTES <= MAX_BODY_BYTES
            && await reserveCommitmentNote(env.DB, sessionId, purposeHash)) {
          result.reply = reply;
          logCommitmentNoteAdded();
        }
      }
    } catch {
      logCommitmentStateFailed();
    }
  }
  return json(result);
}

const NO_SESSION_CONTEXT: InquiryRecordContext = {
  entry: { industry: '', entryPath: '' },
  classification: unclassified('no_session'),
};

/**
 * submit の時に、サーバー側の会話の状態で問い合わせを組み直す。
 * 要約・構造化の欄・分類・業種・path はブラウザが送った値で置き換えさせない。
 * ただし session の lead に値が無い欄（会話の抽出が取りこぼした項目）だけは、
 * 正規化を通したブラウザの structuredLead で埋める。
 * 会話が見つからないときは構造化の欄だけで要約を作り、分類は unknown（no_session）にする。
 */
async function readTrustedInquiry(
  env: Env,
  inquiry: NormalizedInquiry,
  sessionId: string | null,
  declaredRoute: unknown,
): Promise<{ inquiry: NormalizedInquiry; context: InquiryRecordContext }> {
  const session = await readTrustedSession(env, sessionId);
  // サーバー上の分類・業種は処理に使う。確認画面から提出されなかった会話内容は引き渡さない。
  // Keep already-open industry tabs on the same disclosure policy as the new form.
  // Only a stored, validated industry can identify those legacy submissions.
  if (inquiry.shareConversation === false || session?.context.entry.industry) {
    // The legacy industry form prepended one routing tag on the wire. New forms send the reviewed text verbatim.
    let message = inquiry.message;
    if (inquiry.shareConversation === undefined && inquiry.intent) {
      const legacyPrefix = `[intent:${inquiry.intent}] `;
      if (message.startsWith(legacyPrefix)) message = message.slice(legacyPrefix.length);
    }
    return {
      inquiry: {
        ...inquiry,
        shareConversation: false,
        message,
        summaryText: '',
        conversationSummary: '',
        structuredLead: {},
        classification: session?.classification ?? '',
      },
      context: session?.context ?? { ...NO_SESSION_CONTEXT, entryRoute: readEntryRoute(declaredRoute) },
    };
  }
  const sessionLead = session ? parseTrustedLead(session.structuredLeadJson) : undefined;
  const structuredLead = sessionLead
    ? mergeStructuredLead(sessionLead, inquiry.structuredLead)
    : undefined;
  const summary = session?.summary || buildDeterministicSummary({
    classification: inquiry.classification,
    intent: inquiry.intent,
    structuredLead: structuredLead ?? inquiry.structuredLead,
  });
  return {
    inquiry: {
      ...inquiry,
      summaryText: summary,
      conversationSummary: summary,
      ...(structuredLead ? { structuredLead } : {}),
      ...(session ? { classification: session.classification } : {}),
    },
    context: session?.context ?? { ...NO_SESSION_CONTEXT, entryRoute: readEntryRoute(declaredRoute) },
  };
}

function parseTrustedLead(json: string | null): StructuredLead | undefined {
  if (json === null) return undefined;
  try {
    return normalizeStructuredLead(JSON.parse(json));
  } catch {
    return {};
  }
}

// POST /api/contact/submit — 最終送信。PIIはここで扱い、LLMには絶対渡さずメールにのみ送る。
async function handleSubmit(req: Request, env: Env): Promise<Response> {
  const parsed = await readJsonBody(req);
  if (!parsed.ok) {
    logBodyRejection(parsed.reason);
    return json({ error: 'リクエストボディが不正なJSONです' }, 400);
  }
  const body = parsed.data;

  // Turnstile（シークレットがあれば検証）。
  const ip = clientIp(req);
  const ts = await verifyTurnstile(env, body.turnstileToken, ip, { action: TURNSTILE_ACTION_SUBMIT });
  if (!ts.ok) return json({ error: ts.error, code: ts.code }, ts.status);

  const norm = normalizeInquiry(body as InquiryInput);
  if (!norm.ok) {
    // ハニーポット命中時は bot に成功を装って 200（実際には送信しない）。
    if (norm.honeypot) return json({ ok: true });
    return json({ error: norm.error }, norm.status);
  }

  // fail closed: メール未設定なら 503（本物の問い合わせを握り潰さない）。
  const emailProvider = getEmailProvider(env);
  if (!emailProvider.ok) {
    logContactFailure('email_unconfigured');
    return json({ error: emailProvider.error }, emailProvider.status);
  }

  // The server-side session summary is the email source of truth. Do not let a
  // stale or forged browser payload replace it; when the session is unavailable,
  // fall back to structured fields only. Structured lead fields are restored
  // from the same server-side session so the browser cannot replace the values
  // the session already has (including discoverySource/contactReason); fields
  // the conversation missed are filled from the normalized submission lead
  // (mergeStructuredLead) instead of being dropped.
  // 会話の状態を読めない（D1 の障害、migration を当てる前の版の D1 など）ときは、保存できないときと同じ 503 にそろえる。
  let trusted: { inquiry: NormalizedInquiry; context: InquiryRecordContext } | null = null;
  if (env.DB) {
    try {
      trusted = await readTrustedInquiry(env, norm.inquiry, normalizeSessionId(body.sessionId), body.entryRoute);
    } catch {
      logContactFailure('submission_storage_failed');
      return json({ error: 'お問い合わせを受け付けられません。時間をおいて再試行してください' }, 503);
    }
  }
  const inquiry = trusted ? trusted.inquiry : norm.inquiry;

  // 本番（D1 bindingあり）は、PIIを暗号化してD1へ保存し、QueueのID payload
  // だけを発行する。メール送信はqueue consumerだけが行う。
  if (env.DB) {
    const sessionId = normalizeSessionId(body.sessionId);
    const idempotencyKey = normalizeIdempotencyKey(body.idempotencyKey);
    let created;
    try {
      created = await createSubmission(env, inquiry, {
        idempotencyKey,
        sessionId,
        context: trusted?.context ?? NO_SESSION_CONTEXT,
      });
    } catch {
      logContactFailure('submission_storage_failed');
      return json({ error: 'お問い合わせを受け付けられません。時間をおいて再試行してください' }, 503);
    }
    if (!env.CONTACT_NOTIFICATIONS) {
      logContactFailure('notification_queue_unconfigured');
      return json({ error: 'お問い合わせを受け付けられません。時間をおいて再試行してください' }, 503);
    }
    try {
      // 重複リクエストも同じIDを再送する。consumer側のclaimで送信済みを無害化する。
      // queue payload は submission ID と種別だけで、名前・メール・本文は含めない。
      await Promise.all([
        env.CONTACT_NOTIFICATIONS.send(queueMessage(created.submissionId, 'internal')),
        env.CONTACT_NOTIFICATIONS.send(queueMessage(created.submissionId, 'receipt')),
      ]);
    } catch {
      logContactFailure('notification_enqueue_failed');
      return json({ error: 'お問い合わせをキューへ登録できません。時間をおいて再試行してください' }, 503);
    }
    return json({ ok: true, receiptId: created.receiptId, status: 'queued', duplicate: created.duplicate });
  }

  try {
    const receiptId = newReceiptId();
    await sendInquiryEmail(env, emailProvider.provider, inquiry, receiptId);
    await sendReceiptEmail(env, emailProvider.provider, inquiry, receiptId);
    return json({ ok: true, receiptId, status: 'sent' });
  } catch {
    logContactFailure('email_send_failed');
    return json({ error: 'お問い合わせの送信に失敗しました。時間をおいて再試行してください' }, 502);
  }

  return json({ ok: true });
}

function documentResponse(form: boolean, status: number, data: unknown, html: string): Response {
  return form ? htmlResponse(html, status) : json(data, status);
}

async function handleDocumentRequest(req: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
  const parsed = await readDocumentRequestBody(req);
  if (!parsed.ok) {
    logBodyRejection(parsed.reason);
    return json({ error: 'invalid' }, 400);
  }
  const locale = documentLocaleFrom(parsed.data);
  const norm = validateDocumentRequest(parsed.data);
  if (!norm.ok) {
    if (norm.honeypot) {
      return documentResponse(parsed.form, 200, { ok: true, delivered: false }, renderHoneypotHtml(locale));
    }
    return documentResponse(
      parsed.form,
      400,
      { error: norm.code },
      renderDocumentHtml({ locale, code: norm.code }),
    );
  }

  let created;
  try {
    created = await createDocumentRequest(env, {
      name: norm.value.name,
      email: norm.value.email,
      company: norm.value.company,
      industry: norm.value.industry,
      discoverySource: norm.value.discoverySource,
      discoveryOther: norm.value.discoveryOther,
      documentId: DOCUMENT_REQUEST_ID,
      consentVersion: DOCUMENT_REQUEST_CONSENT_VERSION,
      documentVersion: DOCUMENT_REQUEST_VERSION,
      // 元のページの path とトークンは、画面が送ったものを検査した値（検査を通らなければ ''）。
      entryPath: norm.value.entryPath,
      formToken: norm.value.formToken,
      locale: norm.value.locale,
    });
  } catch {
    logContactFailure('submission_storage_failed');
    return documentResponse(
      parsed.form,
      503,
      { error: 'storage' },
      renderDocumentHtml({ locale, code: 'storage' }),
    );
  }

  // 通知の投入に失敗しても保存は残す。応答は stored + pending。行には notify_not_enqueued を残し、
  // cron が Queue へ入れ直す。照会 SQL（RUNBOOK-document-request-notice.md）が未通知として見つける。
  // formToken 付きの同一申込（#537）は、投入済み（notify_enqueued）なら再投入しない。
  // 初回投入に失敗したときだけ、同一トークンの再送が claim で再投入できる。トークンなしは従来どおり毎回投入する。
  if (!created.duplicate) {
    await notifyDocumentIntakeSlack(ctx, env, {
      receiptId: created.receiptId,
      document: DOCUMENT_REQUEST_ID,
      locale: norm.value.locale,
      company: norm.value.company,
      entryPath: norm.value.entryPath,
      requestedAt: Math.floor(Date.now() / 1000),
    });
  }
  const notification = await enqueueDocumentRequestInternalNotification(
    env,
    created.submissionId,
    created.duplicate && !!norm.value.formToken,
  );
  // 自動返信は、ボットの確認を通った請求にだけ送る。他人のアドレスを入れて送らせる使い方を減らすため。
  const human = norm.value.turnstileToken
    ? await verifyTurnstile(env, norm.value.turnstileToken, clientIp(req), { action: TURNSTILE_ACTION_DOCUMENT })
    : null;
  const mail = human?.ok === true && !human.skipped && await queueApplicantMail(env, ctx, {
    receiptId: created.receiptId,
    email: norm.value.email,
    locale: norm.value.locale,
  });
  const body = documentResultBody({
    mail,
    receiptId: created.receiptId,
    notification,
    duplicate: created.duplicate,
    downloadUrl: await createDocumentDownloadUrl(env, created.receiptId, norm.value.locale),
  });
  if (!body.downloadUrl) logContactFailure('document_link_unavailable');
  await syncStoredDocumentRequest(env, created.receiptId);
  return documentResponse(
    parsed.form,
    created.duplicate ? 202 : 200,
    body,
    renderDocumentHtml({ locale, result: body }),
  );
}

/** 鍵のついた URL から PDF を渡す。渡せないときは、もう一度の入力へ案内する。 */
async function handleDocumentDownload(method: 'GET' | 'POST', url: URL, env: Env): Promise<Response> {
  const download = await openDocumentDownload(env, url.searchParams.get('t') ?? '', method);
  if (download.ok === true) return download.response;
  if (download.ok === 'confirm') return privateDocumentPage(renderDocumentConfirm(download.locale), 200);
  if (download.reason === 'unavailable') logContactFailure('document_download_unavailable');
  const status = { invalid: 404, expired: 410, unavailable: 503 }[download.reason];
  return privateDocumentPage(renderDocumentDownloadError(download.locale, download.reason), status);
}

function privateDocumentPage(html: string, status: number): Response {
  const response = htmlResponse(html, status);
  for (const [name, value] of Object.entries(DOCUMENT_DOWNLOAD_HEADERS)) response.headers.set(name, value);
  return response;
}

async function enqueueDocumentRequestInternalNotification(
  env: Env,
  submissionId: string,
  formTokenKeyedDuplicate: boolean,
): Promise<'queued' | 'pending'> {
  if (!env.CONTACT_NOTIFICATIONS) {
    logContactFailure('notification_queue_unconfigured');
    await markNotEnqueued(env, submissionId);
    return 'pending';
  }
  if (formTokenKeyedDuplicate) {
    if (await isDocumentNotificationEnqueueCommitted(env, submissionId)) {
      return 'queued';
    }
    if (!await claimDocumentNotificationEnqueue(env, submissionId)) {
      if (await isDocumentNotificationEnqueueCommitted(env, submissionId)) {
        return 'queued';
      }
      const lastError = await documentNotificationEnqueueLastError(env, submissionId);
      if (lastError === NOTIFY_ENQUEUE_IN_PROGRESS) {
        return 'pending';
      }
      return 'queued';
    }
    try {
      await env.CONTACT_NOTIFICATIONS.send(queueMessage(submissionId, 'internal'));
      await markDocumentNotificationEnqueueCommitted(env, submissionId);
      return 'queued';
    } catch {
      logContactFailure('notification_enqueue_failed');
      await markNotEnqueued(env, submissionId);
      return 'pending';
    }
  }
  // 初回受付とトークンなしの再送は従来どおり毎回 Queue へ入れる（メールの二重は deliver の claim が防ぐ）。
  try {
    await env.CONTACT_NOTIFICATIONS.send(queueMessage(submissionId, 'internal'));
    await markDocumentNotificationEnqueueCommitted(env, submissionId);
    return 'queued';
  } catch {
    logContactFailure('notification_enqueue_failed');
    await markNotEnqueued(env, submissionId);
    return 'pending';
  }
}

/** 印が付けられなくても受付は壊さない。印が無くても cron は pending/queued を拾う。 */
async function markNotEnqueued(env: Env, submissionId: string): Promise<void> {
  try {
    await markOutboxNotEnqueued(env, submissionId);
  } catch {
    logContactFailure('notification_enqueue_failed');
  }
}

function documentNoticeFrom(stored: StoredSubmission): DocumentNotice {
  return {
    name: stored.inquiry.name,
    email: stored.inquiry.email,
    company: stored.inquiry.company,
    industry: stored.industry,
    documentId: stored.documentId,
    consentVersion: stored.consentVersion,
    receiptId: stored.receiptId,
    locale: stored.locale,
  };
}

/**
 * キュー到着の社内通知。live で、解放時刻以降に作られた行だけを送る。それ以外は held に戻す。
 * 送れたら provider_accepted（outbox sent/accepted）。担当が読んだことでも、資料が渡ったことでもない。
 * 送信器が使えない・失敗したときは throw し、queue consumer が failed にして Queue の再試行に任せる。
 */
async function deliverDocumentNotice(env: Env, stored: StoredSubmission): Promise<void> {
  const decision = decideDocumentNotice(
    documentNotifyMode(env.DOCUMENT_REQUEST_NOTIFY_MODE),
    env.DOCUMENT_REQUEST_NOTIFY_RELEASED_AT,
    stored.createdAt,
  );
  if (decision === 'hold') {
    await markOutboxHeld(env, stored.submissionId, stored.messageType);
    return;
  }
  const emailProvider = getEmailProvider(env);
  if (!emailProvider.ok) throw new Error('email provider unavailable');
  await sendDocumentNoticeEmail(env, emailProvider.provider, stored);
}

async function sendDocumentNoticeEmail(
  env: Env,
  provider: EmailProvider,
  stored: StoredSubmission,
): Promise<void> {
  const plan = await buildDocumentNoticeSendPlan(env, documentNoticeFrom(stored), stored.submissionId);
  const gate = await gateDocumentNoticeProviderSend(env, stored.submissionId, plan.payloadDigest);
  if (gate === 'already_recorded') return;
  if (gate === 'ambiguous') {
    logContactFailure('document_notice_resend_ambiguous');
    await markOutboxResendAmbiguous(env, stored.submissionId);
    return;
  }
  if (gate === 'expired') {
    logContactFailure('document_notice_resend_expired');
    await markOutboxResendExpired(env, stored.submissionId);
    return;
  }
  if (gate === 'storage_unavailable') {
    logContactFailure('document_notice_resend_storage_unavailable');
    await markOutboxResendStorageUnavailable(env, stored.submissionId);
    return;
  }
  const sent = await sendDocumentRequestEmail(env, provider, plan);
  await markOutboxSent(env, stored.submissionId, 'internal', sent.messageId, sent.deliveryStatus, {
    updateSubmission: false,
    clearError: true,
  });
}

/**
 * 再処理の関数。この波では呼ぶ入口が無い（HTTP にも、wrangler の CLI にも出していない。試験からだけ呼ぶ）。
 * 呼べるようにするなら、別の変更で入口を足す。呼ぶこと自体が実送信になるので、足すときは人間ゲートにする。
 * mock は擬似送信、live は実送信（解放時刻は見ない）、hold は何もしない。claim を通すので、同じ行は二重に送られない。
 */
export async function replayHeldDocumentNotice(env: Env, submissionId: string): Promise<'replayed' | 'left-held'> {
  const mode = documentNotifyMode(env.DOCUMENT_REQUEST_NOTIFY_MODE);
  if (mode === 'hold') return 'left-held';
  let provider;
  if (mode === 'live') {
    const emailProvider = getEmailProvider(env);
    if (!emailProvider.ok) return 'left-held';
    provider = emailProvider.provider;
  } else {
    provider = createMockEmailProvider();
  }
  if (!await claimOutbox(env, submissionId, 'internal')) return 'left-held';
  try {
    const stored = await getSubmissionForNotification(env, submissionId, 'internal');
    if (!stored || stored.requestKind !== 'document') {
      await markOutboxHeld(env, submissionId, 'internal');
      return 'left-held';
    }
    await sendDocumentNoticeEmail(env, provider, stored);
    const outbox = await env.DB?.prepare(
      "SELECT provider_message_id FROM notification_outbox WHERE submission_id=? AND message_type='internal' LIMIT 1",
    ).bind(submissionId).first<{ provider_message_id: string | null }>();
    if (outbox?.provider_message_id) return 'replayed';
    return 'left-held';
  } catch {
    await markOutboxHeld(env, submissionId, 'internal');
    return 'left-held';
  }
}

/**
 * Queue へ投入できなかった（または失敗が上限に達していない）資料請求の社内通知を入れ直す。
 * 重複して入っても、consumer 側の claim が二重送信を止める。
 */
async function requeueStrandedDocumentNotices(env: Env): Promise<void> {
  if (!env.DB || !env.CONTACT_NOTIFICATIONS) return;
  const ids = await listStrandedDocumentNotices(env, {
    olderThanSeconds: NOTICE_REQUEUE_AFTER_SECONDS,
    maxAttempts: NOTICE_MAX_ATTEMPTS,
  });
  for (const submissionId of ids) {
    try {
      await env.CONTACT_NOTIFICATIONS.send(queueMessage(submissionId, 'internal'));
      await markOutboxRequeued(env, submissionId);
    } catch {
      logContactFailure('notification_enqueue_failed');
    }
  }
}

export default {
  async fetch(req: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname;

    // 死活確認（認証不要・PIIなし）。
    if (req.method === 'GET' && path === '/api/contact/health') {
      return json({ ok: true });
    }

    try {
      // 資料の受け渡しは、署名つきの鍵だけで決める。確認ページは Referrer-Policy: no-referrer なので、
      // ボタンの POST は Origin が null になる。そのため、下の同一オリジンの検査より前に置く。
      if ((req.method === 'GET' || req.method === 'POST') && path === DOCUMENT_DOWNLOAD_PATH) {
        return await handleDocumentDownload(req.method, url, env);
      }

      // 同一オリジン強制（CORSは開けない。cor-jp.com 上のウィジェットのみ）。
      // POST など状態を変えるメソッドは Origin が無いと拒否する（#362）。
      if (!isSameOrigin(req)) {
        return json({ error: 'origin not allowed' }, 403);
      }

      if (req.method === 'POST' && (path === '/api/contact/chat' || path === '/api/contact/chat/start')) {
        const ip = clientIp(req);
        const chatLimit = consumeRateLimit(`chat:${ip}`, CHAT_LIMIT);
        if (chatLimit.limited) return tooManyRequests(chatLimit.retryAfterSeconds);
        return await handleChat(req, env, path === '/api/contact/chat/start');
      }

      if (req.method === 'POST' && path === '/api/contact/submit') {
        const ip = clientIp(req);
        const submitLimit = consumeRateLimit(`submit:${ip}`, SUBMIT_LIMIT);
        if (submitLimit.limited) return tooManyRequests(submitLimit.retryAfterSeconds);
        return await handleSubmit(req, env);
      }

      if (req.method === 'POST' && path === '/api/contact/document-request') {
        const ip = clientIp(req);
        const documentLimit = consumeRateLimit(`document:${ip}`, SUBMIT_LIMIT);
        if (documentLimit.limited) {
          const form = /application\/x-www-form-urlencoded/i.test(req.headers.get('content-type') || '');
          if (form) {
            return htmlResponse(renderDocumentHtml({ locale: 'ja', code: 'rate' }), 429);
          }
          return tooManyRequests(documentLimit.retryAfterSeconds);
        }
        return await handleDocumentRequest(req, env, ctx);
      }

      return json({ error: 'Not Found' }, 404);
    } catch {
      // 詳細はサーバー側ログのみ。クライアントには汎用メッセージ（内部情報の漏洩防止）。
      logContactFailure('unhandled');
      return json({ error: '処理中にエラーが発生しました' }, 500);
    }
  },

  async queue(batch: MessageBatch<NotificationMessage>, env: Env): Promise<void> {
    for (const message of batch.messages) {
      const submissionId = typeof message.body?.submissionId === 'string'
        ? normalizeSessionId(message.body.submissionId)
        : null;
      if (!submissionId || !env.DB) {
        message.ack();
        continue;
      }
      const messageType: NotificationType = message.body?.messageType === 'receipt' ? 'receipt' : 'internal';
      try {
        if (!await claimOutbox(env, submissionId, messageType)) {
          message.ack();
          continue;
        }
        const stored = await getSubmissionForNotification(env, submissionId, messageType);
        if (!stored) {
          message.ack();
          continue;
        }
        if (stored.requestKind === 'document') {
          await deliverDocumentNotice(env, stored);
          message.ack();
          continue;
        }
        const emailProvider = getEmailProvider(env);
        if (!emailProvider.ok) throw new Error('email provider unavailable');
        const sent = messageType === 'receipt'
          ? await sendReceiptEmail(env, emailProvider.provider, stored.inquiry, stored.receiptId)
          : await sendInquiryEmail(env, emailProvider.provider, stored.inquiry, stored.receiptId);
        await markOutboxSent(env, submissionId, messageType, sent.messageId, sent.deliveryStatus);
        message.ack();
      } catch (error) {
        logContactFailure('notification_failed');
        await markOutboxFailed(
          env,
          submissionId,
          messageType,
          notificationFailureCode(error),
        );
        // Queue controls exponential retry and eventually routes to the configured DLQ.
        message.retry();
      }
    }
  },

  async scheduled(_event: ScheduledEvent, env: Env): Promise<void> {
    try {
      await purgeExpiredData(env);
      await purgeExpiredDocumentNotices(env, SUBMISSION_TTL_SECONDS);
      await purgeExpiredApplicantMails(env, SUBMISSION_TTL_SECONDS);
    } catch {
      logContactFailure('retention_cleanup_failed');
    }
    try {
      await requeueStrandedDocumentNotices(env);
    } catch {
      logContactFailure('notification_enqueue_failed');
    }
    try {
      await retryDueApplicantMails(env);
    } catch {
      logContactFailure('document_applicant_mail_storage_failed');
    }
    try {
      await sendInquiryDigest(env);
    } catch {
      logContactFailure('inquiry_digest_failed');
    }
  },
};
