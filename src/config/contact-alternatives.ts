/**
 * AI チャットが使えないときにだけ案内する、メールと電話の値。
 * contact-edge の Worker の bundle にも入るので、import と import.meta.env を持たない。
 * 電話の表示の値は locale の `contactInfo.phone.value` と同じ（contact-alternatives.test.ts が照らす）。
 */
export const CONTACT_ALTERNATIVE_EMAIL = 'company@cor-jp.com';
export const CONTACT_ALTERNATIVE_TEL_HREF = 'tel:+815017929351';
export const CONTACT_ALTERNATIVE_TEL_DISPLAY = { ja: '050-1792-9351', en: '+81 50-1792-9351' } as const;
