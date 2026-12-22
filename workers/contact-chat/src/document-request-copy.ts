export const DOCUMENT_LOCALES = ['ja', 'en'] as const;
export type DocumentLocale = (typeof DOCUMENT_LOCALES)[number];

export interface DocumentRequestCopy {
  title: string;
  deckLink: string;
  deckNote: string;
  pdfLink: string;
  receiptLabel: string;
  success: string;
  duplicate: string;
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
    title: '会社紹介資料',
    deckLink: 'スライドを見る',
    deckNote: 'どなたでもご覧いただけるスライドです。',
    pdfLink: '会社紹介資料をダウンロード（PDF）',
    receiptLabel: '受付番号',
    success: 'ありがとうございます。資料の準備ができました。ダウンロードが始まらない場合は、「会社紹介資料をダウンロード（PDF）」を押してください。受付番号は次のとおりです。',
    duplicate: '同じメールアドレスで、本日すでに受け付けています。資料はもう一度ダウンロードできます。受付番号は次のとおりです。',
    errorName: 'お名前をご入力ください。',
    errorEmail: 'メールアドレスの形式をご確認ください。',
    errorConsent: 'プライバシーポリシーへの同意が必要です。',
    errorIndustry: '業種は、表示されている選択肢からお選びください。',
    errorDiscovery: 'どこで知ったかは、表示されている選択肢からお選びください。',
    errorInvalid: '入力内容をご確認のうえ、もう一度お試しください。',
    errorStorage: '受け付けできませんでした。時間をおいて、もう一度お試しください。',
    errorRate: '送信の回数が多いため、いまは受け付けられません。時間をおいて、もう一度お試しください。',
  },
  en: {
    title: 'Company profile',
    deckLink: 'View the slides',
    deckNote: 'Anyone can view these slides.',
    pdfLink: 'Download the company profile (PDF, in Japanese)',
    receiptLabel: 'Receipt number',
    success: 'Thank you. Your PDF is ready. If the download does not start, use “Download the company profile (PDF, in Japanese)”. Your receipt number is:',
    duplicate: 'We already received a request from this email address today. You can download the PDF again. Your receipt number is:',
    errorName: 'Enter your name.',
    errorEmail: 'Check the email address.',
    errorConsent: 'Please agree to the privacy policy.',
    errorIndustry: 'Choose one of the industries shown.',
    errorDiscovery: 'Choose one of the options shown for how you heard about us.',
    errorInvalid: 'Check your details and try again.',
    errorStorage: 'We could not accept your request. Please try again later.',
    errorRate: 'Too many requests in a short time. Please try again later.',
  },
};
