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
  ],
  "zh": [
    "机密数据AI应用诊断",
    "Grift",
    "本地LLM / 安全AI",
    "AI受托开发 / AI导入支援",
    "AI培训 / 讲师邀请",
    "其他"
  ],
  "ko": [
    "기밀 데이터 AI 활용 진단",
    "Grift",
    "로컬 LLM / 보안 AI",
    "AI 수탁 개발 / AI 도입 지원",
    "AI 연수 / 강사 의뢰",
    "기타"
  ],
  "es": [
    "Diagnóstico de uso de IA con datos confidenciales",
    "Grift",
    "LLM local / IA segura",
    "Desarrollo por contrato con IA / soporte de adopción",
    "Formación en IA / solicitud de ponente",
    "Otros"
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
