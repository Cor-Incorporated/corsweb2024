import type { Classification } from './types';

/**
 * 社内への知らせ方の 3 段階（ADR-0025、cloudia の ADR-0006）。受付はどの段階でも保存し、自動では捨てない。
 *
 * - immediate: 受付のたびに 1 通ずつ知らせる（既定）
 * - digest: 営業らしい連絡。翌朝 9 時（JST）のまとめに入れる
 * - quarantine: 無差別な宣伝。同じまとめの後ろへ分けて入れる
 *
 * 迷うものは immediate に倒す。本物の相談が遅れるほうが、営業が 1 通届くより困るため。
 */
export const TRIAGE_LEVELS = ['immediate', 'digest', 'quarantine'] as const;
export type TriageLevel = (typeof TRIAGE_LEVELS)[number];

export const TRIAGE_REASON_LABELS = {
  sales_phrase: '売り込みの決まり文句',
  model_sales: 'AIの分類が営業',
  model_spam: 'AIの分類が迷惑な連絡',
  spam_phrase: '無差別な宣伝の語句',
  many_links: 'リンクが3つ以上',
  repeated_message: '同じ文面が24時間に3件以上',
} as const;
export type TriageReason = keyof typeof TRIAGE_REASON_LABELS;

export interface TriageInput {
  message: string;
  /** サーバーが会話から決めた分類。会話を経ていない伝言は ''。 */
  modelClassification: Classification | '';
  /** 24 時間以内に届いた、同じ文面のほかの受付の数。 */
  sameMessageCount: number;
}

export interface TriageResult {
  level: TriageLevel;
  reasons: TriageReason[];
}

/**
 * 「売る側」だけが書く言い回し。業種の名前（SES、人材紹介）やサービスの名前だけでは当てない。
 * Grift の相談者は人材紹介・SES の会社なので、その語で当てると本物の相談が遅れる。
 */
const SALES_PHRASES: readonly RegExp[] = [
  /(?:御社|貴社|貴店|貴サイト)(?:の|へ|に|様の|様へ|様に)[^。\n]{0,40}(?:ご提案|お役に立て|ご支援|お手伝い|貢献)/,
  /(?:ご提案|ご紹介|ご案内)(?:させて(?:頂|いただ)|したく|したい(?:と思|と考))/,
  /(?:弊社|当社)(?:では|は|が)[^。\n]{0,60}(?:を提供して(?:おり|い)|をご提供|を支援して(?:おり|い))/,
  /(?:営業代行|テレアポ|リード獲得|アポイント獲得|集客支援|被リンク|SEO対策(?:の|を)ご|助成金(?:の|を)ご案内)/i,
  /(?:完全)?成果報酬(?:型|制)?/,
  /(?:15|20|30|１５|２０|３０)分(?:ほど|程度|だけ)?[^。\n]{0,20}(?:お時間|オンライン|お打ち合わせ|お打合せ|面談)/,
  /(?:初期費用|初月)(?:が|は)?\s*(?:無料|0円|０円)/,
  /(?:エンジニア|人材|人財)(?:を|の)ご(?:紹介|提案)/,
  /(?:配信停止|配信を希望されない|今後のご案内が不要)/,
  /\bwe (?:offer|provide|specialize in|help (?:companies|businesses))\b/i,
  /\b(?:book|schedule) a (?:quick |short |15[- ]minute |30[- ]minute )?(?:call|demo)\b/i,
  /\b(?:increase|boost|grow) your (?:sales|traffic|revenue|rankings?|leads)\b/i,
];

/** Grift を使う側の言い回し。相談者の自己紹介は営業の文に似るので、ほかの相談の言い回しより重く見る。 */
const GRIFT_INQUIRY = /(?:Grift|グリフト)[^。\n]{0,30}(?:試し|導入|使(?:い|え|っ)|費用|料金|教えて|検討|興味)/i;

/** 相談する側の言い回し。営業の決まり文句と両方あるときは、すぐ知らせる側へ寄せる。 */
const INQUIRY_PHRASES: readonly RegExp[] = [
  /(?:相談|質問|見積(?:もり|り)?|導入|依頼|発注|開発)(?:を|に|が)?(?:お願い)?[^。\n]{0,12}(?:したい|したく|できます|可能でしょう|検討して|希望)/,
  /(?<!無料)(?:の|ご)相談(?:です|をお願い|。|$)/m,
  /(?:困って|悩んで|お困り|課題(?:が|は|に))/,
  /\b(?:we|i) (?:need|are looking for|am looking for|would like (?:to try|a quote|help))\b/i,
];

const SPAM_PHRASES: readonly RegExp[] = [
  /\b(?:casino|viagra|cialis|porn|escort|payday loan|forex signals?|crypto (?:investment|giveaway))\b/i,
  /\b(?:guest post|link insertion|buy backlinks|dofollow)\b/i,
  /(?:オンラインカジノ|出会い系|アダルト|必ず儲か|確実に稼げ|情報商材|当選しました)/,
];

const LINK = /https?:\/\/[^\s]+|\bwww\.[^\s]+/gi;
const REPEATED_AT = 2;

const countMatches = (patterns: readonly RegExp[], text: string): number =>
  patterns.filter((pattern) => pattern.test(text)).length;

export function triageInquiry(input: TriageInput): TriageResult {
  const text = input.message.normalize('NFKC');
  const reasons: TriageReason[] = [];
  let sales = 0;
  let spam = 0;

  const salesPhrases = countMatches(SALES_PHRASES, text);
  if (salesPhrases) {
    reasons.push('sales_phrase');
    sales += salesPhrases;
  }
  if (input.modelClassification === 'sales') {
    reasons.push('model_sales');
    sales += 2;
  }
  if (countMatches(SPAM_PHRASES, text)) {
    reasons.push('spam_phrase');
    spam += 2;
  }
  if ((text.match(LINK) ?? []).length >= 3) {
    reasons.push('many_links');
    spam += 1;
  }
  if (input.sameMessageCount >= REPEATED_AT) {
    reasons.push('repeated_message');
    // 1・2 件目はすぐ知らせているので、3 件目からは単独でもまとめへ回す。
    sales += 2;
    spam += 1;
  }
  if (input.modelClassification === 'spam') {
    reasons.push('model_spam');
    spam += 1;
  }

  // 隔離は、独立した手がかりが重なったときだけ。AI の分類だけでは隔離しない。
  if (spam >= 2) return { level: 'quarantine', reasons };
  const inquiry = (countMatches(INQUIRY_PHRASES, text) ? 1 : 0) + (GRIFT_INQUIRY.test(text) ? 2 : 0);
  if (sales + spam - inquiry >= 2 || (input.modelClassification === 'spam' && !inquiry)) return { level: 'digest', reasons };
  return { level: 'immediate', reasons };
}

/** 同じ文面を数えるための形。宛名、空白、記号の違いは無視する。 */
export function comparableMessage(message: string): string {
  return message.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '').slice(0, 2000);
}

const JST_OFFSET_SECONDS = 9 * 60 * 60;
const DAY_SECONDS = 24 * 60 * 60;
const DIGEST_HOUR = 9;

/**
 * いま送ってよいまとめの締め切り（unix 秒）。直近の朝 9 時（JST）。これより前に届いたものを入れる。
 * 送れなかった回があっても、次の定期実行が同じ締め切りで拾う。
 */
export function digestCutoff(now: number): number {
  const shifted = now + JST_OFFSET_SECONDS - DIGEST_HOUR * 60 * 60;
  return Math.floor(shifted / DAY_SECONDS) * DAY_SECONDS - JST_OFFSET_SECONDS + DIGEST_HOUR * 60 * 60;
}
