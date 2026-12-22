import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getTranslations } from '../../utils/i18n';
import { CALL_CENTER_PHONE_VISIBLE, CALL_CENTER_TEL_HREF } from '../contact';
import { CONTACT_ALTERNATIVE_EMAIL, CONTACT_ALTERNATIVE_TEL_DISPLAY, CONTACT_ALTERNATIVE_TEL_HREF } from '../contact-alternatives';

describe('AI チャットが使えないときの連絡先', () => {
  it.each(['ja', 'en'] as const)('%s の電話の表示は、locale の値と同じ', (locale) => {
    expect(CONTACT_ALTERNATIVE_TEL_DISPLAY[locale]).toBe(getTranslations(locale).contactInfo.phone.value);
    expect(CONTACT_ALTERNATIVE_TEL_DISPLAY[locale].replace(/\D/g, '').slice(-10)).toBe(CONTACT_ALTERNATIVE_TEL_HREF.slice(-10));
    expect(CALL_CENTER_TEL_HREF).toBe(CONTACT_ALTERNATIVE_TEL_HREF);
  });

  it('メールアドレスは、特商法のページに載せているものと同じ', () => {
    for (const page of ['src/pages/legal/tokushoho.astro', 'src/pages/en/legal/tokushoho.astro']) {
      expect(readFileSync(page, 'utf8')).toContain(CONTACT_ALTERNATIVE_EMAIL);
    }
  });

  it('通常の /contact に電話を出す旗は false のまま', () => {
    expect(CALL_CENTER_PHONE_VISIBLE).toBe(false);
  });
});
