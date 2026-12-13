// @vitest-environment node
/**
 * 受付（AI 受付）が答える会社の説明で、仕事の主語は「専任エンジニア」にする（HP の言い回しの決め）。
 * 「代表・CEO」は紹介と署名にだけ使い、「代表（CEO）が支援する・担当する・伴走する」の形にしない。
 * Worker の source（試験を除く）の全 file を読み、その形が無いことと、知識に「専任エンジニア」の主語が
 * あることを照らす。
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { COMPANY_KNOWLEDGE } from '../company-knowledge';
import { buildSystemPrompt } from '../llm';

const SRC_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** 英語: CEO・president・founder が、同じ文の中で支援する・担当する・伴走する。日本語: 代表・CEO が（は）同じ文の中で同じ動詞。 */
const CEO_AS_SUBJECT = [
  /\b(?:the\s+)?(?:CEO|president|founder)\b[^.\n]{0,80}\b(?:support|supports|supporting|work|works|working|handle|handles|handling|accompany|accompanies|lead|leads)\b/i,
  /(?:代表取締役|代表|CEO)(?:が|は)[^。\n]{0,40}(?:支援|担当|伴走|対応)/,
];

function sourceFiles(): { name: string; text: string }[] {
  return readdirSync(SRC_DIR, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.ts'))
    .map((e) => ({ name: e.name, text: readFileSync(join(SRC_DIR, e.name), 'utf8') }));
}

describe('会社の説明の主語は専任エンジニア（代表・CEO は紹介と署名だけ）', () => {
  it('会社の知識に、専任エンジニアが一貫して伴走し、手を離す文がある', () => {
    expect(COMPANY_KNOWLEDGE).toContain('a dedicated engineer works alongside the client from start to finish and steps away');
  });

  it('Worker の source（試験を除く）に、「代表・CEO が支援する・担当する・伴走する」の形が無い', () => {
    const files = sourceFiles();
    expect(files.length).toBeGreaterThan(10);
    for (const { name, text } of files) {
      for (const pattern of CEO_AS_SUBJECT) {
        const hit = text.match(pattern);
        expect(hit, `${name} に「${hit?.[0]}」`).toBeNull();
      }
    }
  });

  it('検査の正規表現は、前の言い回しを実際に捕まえる（空振りしない）', () => {
    const before = 'the CEO supports the client consistently and steps away once the client can run things on its own.';
    expect(CEO_AS_SUBJECT.some((p) => p.test(before))).toBe(true);
    expect(CEO_AS_SUBJECT.some((p) => p.test('代表が一貫して支援します'))).toBe(true);
    expect(CEO_AS_SUBJECT.some((p) => p.test('a dedicated engineer works alongside the client'))).toBe(false);
  });
});

describe('会社ページと受付で伝える内容', () => {
  const { aboutPage } = JSON.parse(
    readFileSync(resolve(SRC_DIR, '../../../src/i18n/locales/ja.json'), 'utf8'),
  );

  it.each(['ja', 'en'] as const)('%s の受付で、ミッション・ビジョンと4つの価値観を順に参照できる', (locale) => {
    const prompt = buildSystemPrompt({ mode: 'intake', locale });
    expect(prompt).toContain(aboutPage.mission);
    expect(prompt).toContain(aboutPage.vision);
    expect(aboutPage.values).toHaveLength(4);
    let previous = prompt.indexOf(aboutPage.vision);
    for (const { title, description } of aboutPage.values) {
      const start = prompt.indexOf(title);
      expect(start, title).toBeGreaterThan(previous);
      previous = prompt.indexOf(description);
      expect(previous, description).toBeGreaterThan(start);
    }
  });

  it('1営業日は内容の確認期限。支援基準に合う相談から連絡し、返信期限は約束しない', () => {
    expect(COMPANY_KNOWLEDGE).toContain('reads every inquiry within one business day');
    expect(COMPANY_KNOWLEDGE).toContain('contacts first those that match its support criteria');
    expect(COMPANY_KNOWLEDGE).toContain('Do not promise a reply or a response time');
  });

  it('Griftの旧リンクが指す相談を、現在のテスト導入として説明する', () => {
    expect(COMPANY_KNOWLEDGE).toContain('テスト導入（PoC）');
    expect(COMPANY_KNOWLEDGE).toContain('Team Beta / Paid Trial / Estimate Audit plans were withdrawn');
  });
});
