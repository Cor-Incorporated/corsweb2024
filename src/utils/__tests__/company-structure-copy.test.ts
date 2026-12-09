import { describe, expect, it } from 'vitest';
import { companyStructureCopy, copyEntries, japaneseCompanyStructureCopy } from '../../../tests/fixtures/company-structure-copy';
import { getTranslations } from '../i18n';

describe('会社の説明の翻訳文', () => {
  it('ja は各キーが原文と 1 字も違わない（部分一致ではなく完全一致）', () => {
    const actual = new Map(copyEntries(companyStructureCopy(getTranslations('ja'))));
    const expected = copyEntries(japaneseCompanyStructureCopy);
    expect([...actual.keys()].sort()).toEqual(expected.map(([key]) => key).sort());
    for (const [key, text] of expected) {
      expect(actual.get(key), key).toBe(text);
    }
  });

  it('en は ja と同じ翻訳キーを持ち、指定の料金表記を使う', () => {
    const ja = companyStructureCopy(getTranslations('ja'));
    const en = companyStructureCopy(getTranslations('en'));
    const enEntries = copyEntries(en);
    expect(enEntries.map(([key]) => key).sort()).toEqual(copyEntries(ja).map(([key]) => key).sort());
    for (const [key, text] of enEntries) {
      expect(text.trim(), key).not.toBe('');
    }

    const { steps } = en.companyPage.engagement;
    expect(steps[1].title).toContain('¥300k (excl. tax, up to 1 month)');
    expect(steps[2].title).toContain('From ¥3.7M (excl. tax, up to 3 months)');
    expect(steps[3].title).toContain('quoted individually');
  });
});
