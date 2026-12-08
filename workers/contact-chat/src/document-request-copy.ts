export const DOCUMENT_LOCALES = ['ja', 'en'] as const;
export type DocumentLocale = (typeof DOCUMENT_LOCALES)[number];

export interface DocumentRequestCopy {
  title: string;
  deckLink: string;
  deckNote: string;
  receiptLabel: string;
  success: string;
  duplicate: string;
  notifyPending: string;
  errorName: string;
  errorEmail: string;
  errorConsent: string;
  errorIndustry: string;
  errorDiscovery: string;
  errorInvalid: string;
  errorStorage: string;
  errorRate: string;
}

/** 画面の i18n と同じ文。パリティテストが locales/*.json の documentRequest と照合する。 */
export const DOCUMENT_REQUEST_COPY: Record<DocumentLocale, DocumentRequestCopy> = {
  ja: {
    title: '会社紹介資料の請求',
    deckLink: '申し込みなしで見る',
    deckNote: 'このリンクは公開のスライドです。請求の記録とは別です。',
    receiptLabel: '受付番号',
    success: '請求を記録しました。受付番号は次のとおりです。資料は送っていません。',
    duplicate: '同じ日の同じメールアドレスの請求は、すでに記録があります。受付番号は次のとおりです。資料は送っていません。',
    notifyPending: '社内への連絡は、まだ送っていません。記録は残っています。',
    errorName: '氏名を入れてください。',
    errorEmail: 'メールの形式を確認してください。',
    errorConsent: '同意がないと記録できません。',
    errorIndustry: '業種は、表示されている5つのうちから選びます。',
    errorDiscovery: 'どこで知ったかは、表示されている選択肢から選んでください。',
    errorInvalid: '入力を確認して、もう一度送ってください。',
    errorStorage: '記録できませんでした。時間をおいて、もう一度送ってください。',
    errorRate: '短時間に送りすぎています。時間をおいて、もう一度送ってください。',
  },
  en: {
    title: 'Request the company introduction',
    deckLink: 'View without a request',
    deckNote: 'This link opens the public slides. It is separate from the request record.',
    receiptLabel: 'Receipt number',
    success: 'The request is recorded. The receipt number is below. The slides were not sent.',
    duplicate: 'A request with this email address is already recorded for today. The receipt number is below. The slides were not sent.',
    notifyPending: 'The internal notice has not been sent. The record remains.',
    errorName: 'Enter a name.',
    errorEmail: 'Check the email address.',
    errorConsent: 'The request cannot be recorded without consent.',
    errorIndustry: 'Choose one of the five industries shown.',
    errorDiscovery: 'Choose one of the options shown for how you heard about us.',
    errorInvalid: 'Check the form and send it again.',
    errorStorage: 'The request was not recorded. Wait and send it again.',
    errorRate: 'Too many requests in a short time. Wait and send it again.',
  },
};
