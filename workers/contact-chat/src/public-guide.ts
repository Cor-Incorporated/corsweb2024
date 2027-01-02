import type { ChatLocale, ChatMessage, PublicGuide } from './types';

// The model cannot select a URL or supply an href. Cloudia maps the key to a
// localised link outside the plain-text transcript, including in embedded mode.
const pages: Record<PublicGuide, string> = {
  consulting: 'cor-jp.com/services/ai-development/',
  housing: 'cor-jp.com/works/floor-plan-prototype/',
  glasses: 'cor-jp.com/works/smart-glasses/',
  grift: 'griftai.org/',
};

export function guidePrompt(locale: ChatLocale): string {
  const prefix = locale === 'en' ? '/en/' : '/';
  const links = Object.entries(pages).map(([id, path]) =>
    id + ': https://' + path.replace('/', prefix));
  return [
    'The chat shows a separate link for the relevant public guide. These four pages exist in the selected language:',
    ...links,
    'consulting is in-house support including staff training and handover. housing is the home sales case. glasses is the smart glasses article. grift is the official product site.',
    'Answer the question itself. For these topics do not write out a URL, deny a link exists, substitute the general works page or company PDF, or refer people to staff just to get a link. Keep reply plain text without Markdown. Use short paragraphs. Do not ask again for facts already given.',
  ].join('\n');
}

function subject(text: string): PublicGuide | undefined {
  if (/\bgrift\b|グリフト/i.test(text)) return 'grift';
  if (/スマートグラス|smart[ -]?glasses/i.test(text)) return 'glasses';
  if (/間取り|敷地図|floor[ -]?plans?|\bsite plans?\b/i.test(text)) return 'housing';
  if (/内製化|自社で運用|in[- ]house (?:systems? )?(?:support|consulting)|社員.{0,16}(?:運用|引き継)|train (?:our|your|the) (?:staff|team) to (?:run|maintain|manage|operate)/i.test(text)) return 'consulting';
}

export function publicGuide(messages: ChatMessage[], reply: string): PublicGuide | undefined {
  const last = messages.at(-1);
  if (last?.role !== 'user') return;
  // A new topic takes precedence over previous turns. Only look back on a
  // link request, never on an unrelated follow-up or a handoff.
  const current = subject(last.content) ?? subject(reply);
  if (current) return current;
  if (/リンク|ページ|記事|実績を見|\b(?:link|page|url|article|case study)\b/i.test(last.content)) {
    return subject(messages.at(-2)?.content ?? '') ?? subject(messages.at(-3)?.content ?? '');
  }
}
