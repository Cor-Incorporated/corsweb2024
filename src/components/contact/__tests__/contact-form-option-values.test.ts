import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { consultationOptionValue } from '../../../config/contact';
import { getTranslations, type Locale } from '../../../utils/i18n';

const previousValues = {
  "ja": [
    "まず課題を相談したい",
    "機密データAI活用診断について",
    "ローカルLLM / セキュアAIについて",
    "AI基盤PoCについて",
    "AI開発・導入支援について",
    "Griftについて",
    "AI研修 / 講師依頼について",
    "その他"
  ],
  "en": [
    "Confidential-data AI assessment",
    "Grift",
    "Local LLM / secure AI",
    "AI contract development / adoption support",
    "AI training / speaker request",
    "Other"
  ]
};

describe('contact form option values', () => {
  for (const locale of Object.keys(previousValues) as Locale[]) {
    it(`preserves the submitted values for ${locale}`, () => {
      const options = getTranslations(locale).contact.form.fields.consultationOptions;
      expect(options.map(consultationOptionValue)).toEqual(previousValues[locale as keyof typeof previousValues]);
    });
  }

  it('shows the new Japanese label for the existing pilot option', () => {
    const options = getTranslations('ja').contact.form.fields.consultationOptions;
    expect(options[3]).toBe('自走基盤構築（パイロット本番導入）について');
  });

  it('maps the displayed label to the submitted value in ContactForm', () => {
    const source = readFileSync('src/components/contact/ContactForm.astro', 'utf8');
    expect(source).toContain('value={consultationOptionValue(option)}');
  });
});
