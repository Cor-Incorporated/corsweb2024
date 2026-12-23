// @vitest-environment node
/**
 * 受付（AI 受付）が答える会社の説明で、仕事の主語は「Cor.」にする（2026-12-23 の代表の指摘。ADR-0022 の改訂）。
 * 以前の「専任エンジニア」（a dedicated engineer）が Worker の source に残っていないことも照らす。
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { COMPANY_KNOWLEDGE } from '../company-knowledge';
import { buildSystemPrompt } from '../llm';

const SRC_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const OLD_SUBJECT = /dedicated engineer|専任エンジニア/i;

function sourceFiles(): { name: string; text: string }[] {
  return readdirSync(SRC_DIR, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.ts'))
    .map((e) => ({ name: e.name, text: readFileSync(join(SRC_DIR, e.name), 'utf8') }));
}

describe('会社の説明で、仕事の主語は Cor.', () => {
  it('会社の知識に、Cor. が一貫して伴走し、手を離す文がある。代表個人を担い手にしない', () => {
    expect(COMPANY_KNOWLEDGE).toContain(
      'Cor. works alongside the client from start to finish and steps away',
    );
    expect(COMPANY_KNOWLEDGE).not.toContain('代表の寺田');
  });

  it('会社紹介資料はフォームの入力後に渡し、LINE は日本語の会話でだけ案内する', () => {
    expect(COMPANY_KNOWLEDGE).not.toContain('without registration');
    expect(COMPANY_KNOWLEDGE).toContain('https://cor-jp.com/en/contact/materials/');
    expect(COMPANY_KNOWLEDGE).toContain('mention it only when the conversation is in Japanese');
  });

  it('Worker の source（試験を除く）に、以前の「専任エンジニア」が残っていない', () => {
    const files = sourceFiles();
    expect(files.length).toBeGreaterThan(10);
    for (const { name, text } of files) expect(text.match(OLD_SUBJECT)?.[0], name).toBeUndefined();
    expect(OLD_SUBJECT.test('a dedicated engineer works alongside the client')).toBe(true);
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
