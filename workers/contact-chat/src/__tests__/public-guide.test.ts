import { describe, expect, it } from 'vitest';
import release from '../../../../src/config/grift-cli-release.json';
import { buildSystemPrompt } from '../llm';
import { publicGuide } from '../public-guide';
import type { ChatMessage, ChatResult } from '../types';
import { createChatHarness } from './helpers/commitment-note-harness';

const user = (content: string): ChatMessage => ({ role: 'user', content });
const ai = (content: string): ChatMessage => ({ role: 'assistant', content });

describe('受付の回答と案内先', () => {
  it.each(['ja', 'en'] as const)('%s の案内先は選択中の言語だけを使う', (locale) => {
    const prompt = buildSystemPrompt({ locale, mode: 'intake' });
    const prefix = locale === 'en' ? '/en/' : '/';
    for (const [id, path] of [
      ['consulting', 'services/ai-development/'],
      ['housing', 'works/floor-plan-prototype/'],
      ['glasses', 'works/smart-glasses/'],
    ]) {
      expect(prompt.split('\n').filter(s => s.startsWith(id + ':'))).toEqual([
        id + ': https://cor-jp.com' + prefix + path,
      ]);
    }
    expect(prompt.split('\n').filter(s => s.startsWith('grift:'))).toEqual(['grift: https://griftai.org' + prefix]);
    expect(prompt).toContain('v' + release.version);
    expect(prompt).toContain(release.releasedOn);
    expect(prompt).toContain('chooses which records to share');
    expect(prompt).toContain('Never identify, confirm, repeat or speculate about client or product names');
  });

  it.each([
    ['ja', '調査から社員が自分で運用する研修までお願いできますか？', 'consulting'],
    ['en', 'Can you investigate and train our team to maintain it?', 'consulting'],
    ['ja', '敷地図から間取りを提案したいです。', 'housing'],
    ['en', 'Can home sales staff generate a floor plan?', 'housing'],
    ['ja', '工場向けスマートグラスは販売中ですか？', 'glasses'],
    ['en', 'Have the smart glasses been tested?', 'glasses'],
    ['ja', 'Griftで候補者を比較できますか？', 'grift'],
    ['en', 'What can I share with Grift?', 'grift'],
  ] as const)('%s の質問から %s に対応するページを選ぶ', async (locale, text, guide) => {
    const harness = createChatHarness({ guide: 'ignored', reply: 'OK' });
    try {
      const response = await harness.chat({ locale, messages: [user(text)] });
      expect(response.status).toBe(200);
      const result = await response.json() as ChatResult;
      expect(result.guide).toBe(guide);
      expect(result.reply).toBe('OK');
    } finally {
      harness.close();
    }
  });

  it('直前の話題に戻るのはリンクを聞かれたときだけ。話題が変われば新しい案内を優先する', () => {
    const history = [user('間取り図の開発'), ai('住宅営業向けに開発しました。')];
    expect(publicGuide([...history, user('その記事は？')], 'こちらです。')).toBe('housing');
    expect(publicGuide([...history, user('会社の所在地は？')], '福岡市です。')).toBeUndefined();
    expect(publicGuide([...history, user('Griftについては？')], '間取りとは別の製品です。')).toBe('grift');
    expect(publicGuide([user('How do we get started?')], 'Our in-house consulting starts with an assessment.')).toBe('consulting');
    expect(publicGuide([user('What are your website plans?')], 'Please clarify.')).toBeUndefined();
  });

  it('モデルが指定した案内先は無視し、無関係な会話や雑談にリンクを付けない', async () => {
    const harness = createChatHarness({ guide: 'grift', reply: 'Hello' });
    try {
      for (const mode of ['ambassador', 'intake'] as const) {
        const messages = [user(mode === 'intake' ? 'Hello' : 'Tell me about Grift')];
        const result = await harness.chat({ locale: 'en', mode, messages });
        expect(result.status).toBe(200);
        expect(await result.json()).not.toHaveProperty('guide');
      }
    } finally {
      harness.close();
    }
  });
});
