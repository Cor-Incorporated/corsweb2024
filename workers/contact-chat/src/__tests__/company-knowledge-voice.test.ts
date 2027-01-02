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
  it.each(['ja', 'en'] as const)('本番導入の相談を同じ工程名で案内する（%s）', (locale) => {
    const prompt = buildSystemPrompt({ mode: 'intake', locale, intent: 'local-llm-poc' });
    expect(prompt).toContain('First production deployment for one task (最初の業務への本番導入) consultation');
    expect(prompt).not.toMatch(/Self-running foundation build|Five businesses/);
  });

  it('公開済みのCLIと準備中の営業・採用向け画面を区別する', () => {
    expect(COMPANY_KNOWLEDGE).toContain('Grift CLI is free, open-source (MIT) on PyPI');
    expect(COMPANY_KNOWLEDGE).toContain('The interface for sales and hiring teams is in preparation');
    expect(COMPANY_KNOWLEDGE).toContain('Pricing for that interface has not been decided');
  });

  it('会社の知識に、Cor. が一貫して伴走し、手を離す文がある。代表個人を担い手にしない', () => {
    expect(COMPANY_KNOWLEDGE).toContain(
      'Cor. works alongside the client from start to finish and steps away',
    );
    expect(COMPANY_KNOWLEDGE).not.toContain('代表の寺田');
  });

  it('受付が案内するサービス、自社製品、内製化支援の工程と契約条件を区別する', () => {
    const lines = COMPANY_KNOWLEDGE.split('\n');
    const services = lines.find((line) => line.includes('(サービス)'));
    const products = lines.find((line) => line.includes('(自社製品)'));
    const process = lines.find((line) => line.includes('(内製化支援の進め方)'));
    expect(COMPANY_KNOWLEDGE).not.toMatch(/Five businesses|5つの事業/);
    for (const name of ['内製化コンサルティング', '業務システムの受託開発', '社内AI環境の構築', '企業研修と技術顧問']) {
      expect(services).toContain(name);
    }
    expect(products).toMatch(/Grift.*工場向けスマートグラス.*in development/);
    expect(process).toMatch(/assessment.*deployment.*社員研修と引き継ぎ.*separate contracts/);
    expect(COMPANY_KNOWLEDGE).toContain('JPY 300,000 (excluding tax), up to one month');
    expect(COMPANY_KNOWLEDGE).toContain('from JPY 3,700,000 (excluding tax), up to three months');
    expect(COMPANY_KNOWLEDGE).toContain('for assessment only, not for production use or delivery');
    expect(COMPANY_KNOWLEDGE).toContain('never state any advisory fee');
  });

  it.each(['ja', 'en'] as const)('%s の受付は3件の受託開発の目的と担当範囲を区別する', (locale) => {
    const prompt = buildSystemPrompt({ mode: 'intake', locale });
    expect(prompt).toMatch(/took over development of an AI survey.*follow-up questions.*each conversation as a single row/);
    expect(prompt).toMatch(/prototype ran on Azure.*OpenAI API directly/);
    expect(prompt).toMatch(/LangGraph.*conversation history during survey setup/);
    expect(prompt).toMatch(/membership service for creators on Google Cloud.*chat with Gemini.*AI models to generate videos/);
    expect(prompt).toMatch(/automatically generates floor plans from a site plan.*home sales staff.*family.*detached house/);
    expect(prompt).toContain('speaking or typing a request was a design goal');
    expect(prompt).not.toMatch(/real estate teams|before buying (it|the plot)|land acquisition/i);
    expect(prompt).toContain('Only name エンジニアカフェ among clients');
  });

  it.each(['ja', 'en'] as const)('%s の受付は実機での社内検証と工場での検証計画を区別し、各実績を案内する', (locale) => {
    const prompt = buildSystemPrompt({ mode: 'intake', locale });
    expect(prompt).toMatch(/internal test.*handwritten note.*checks the text against the original/);
    expect(prompt).toContain('plans to test using photos in factory inspection reports');
    const prefix = locale === 'en' ? '/en' : '';
    for (const slug of ['floor-plan-prototype', 'smart-glasses']) {
      expect(prompt).toContain(`https://cor-jp.com${prefix}/works/${slug}/`);
    }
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
