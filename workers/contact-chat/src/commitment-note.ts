import type { ChatLocale, ChatMessage, ChatMode, Classification, ContactKind } from './types';
import { MAX_MESSAGE_LEN } from './validate';

export const COMMITMENT_NOTE_TEXTS = {
  ja: {
    marker: 'あわせて、差し支えなければ次の点も教えてください（お答えにならなくても、ご相談は進められます）。',
    items: [
      '① 時期と、ご予算の目安',
      '② 最初のお話に、導入を決める方が同席できそうか',
      '③ 社内で担当をお決めいただけそうか',
    ],
  },
  en: {
    marker: 'If you are comfortable sharing, a few more points would help (you can skip any of them and we can still proceed).',
    items: [
      '1) Your timing and rough budget',
      '2) Whether a decision-maker can join the first conversation',
      '3) Whether someone inside your company can be assigned to carry the work',
    ],
  },
} as const;

interface CommitmentNoteInput {
  mode: ChatMode;
  modelClassification: Classification | null;
  contactKind: ContactKind | null;
  purpose: string;
  purposeMatchesPreviousTopic: boolean;
  modelReadyForContact: boolean | null;
  readyForContact: boolean;
  messages: readonly ChatMessage[];
  hasModelReply: boolean;
  usedStructuredGateway: boolean;
  alreadyAsked: boolean;
  enabled: boolean;
}

interface CommitmentNoteContext extends CommitmentNoteInput {
  users: readonly ChatMessage[];
}

interface CommitmentNoteCondition {
  name: string;
  matches: (input: CommitmentNoteContext) => boolean;
}

export const COMMITMENT_NOTE_CONDITIONS = [
  { name: 'intake', matches: ({ mode }) => mode === 'intake' },
  { name: 'model-genuine', matches: ({ modelClassification }) => modelClassification === 'genuine' },
  { name: 'new-consultation', matches: ({ contactKind }) => contactKind === 'new-consultation' },
  { name: 'nonempty-purpose', matches: ({ purpose }) => purpose.trim() !== '' },
  { name: 'different-purpose', matches: ({ purposeMatchesPreviousTopic }) => !purposeMatchesPreviousTopic },
  { name: 'two-user-turns', matches: ({ users }) => users.length >= 2 },
  { name: 'model-not-ready', matches: ({ modelReadyForContact }) => modelReadyForContact === false },
  { name: 'server-not-ready', matches: ({ readyForContact }) => !readyForContact },
  { name: 'not-already-asked', matches: ({ alreadyAsked }) => !alreadyAsked },
  { name: 'readable-reply', matches: ({ hasModelReply }) => hasModelReply },
  { name: 'enabled', matches: ({ enabled }) => enabled },
  { name: 'structured-gateway', matches: ({ usedStructuredGateway }) => usedStructuredGateway },
] as const satisfies readonly CommitmentNoteCondition[];

export function commitmentQuestionsEnabled(env: { COMMITMENT_QUESTIONS_ENABLED?: string }): boolean {
  return env.COMMITMENT_QUESTIONS_ENABLED === 'true';
}

const NOTE_SEPARATOR = '\n\n';
const NUMBERED_LINE = /^(?:(?:[①②③]|[1-3]\))(?:[ \t].*)?|[1-3])$/;
const MIN_MARKER_FRAGMENT_LENGTH = 12;
const markers: readonly string[] = Object.values(COMMITMENT_NOTE_TEXTS).map(({ marker }) => marker);

function endsWithCommitmentNote(suffix: string, atMessageLimit: boolean): boolean {
  const [firstLine, ...lines] = suffix.split('\n');
  if (markers.includes(firstLine)) {
    // The last line can be empty when the message ends at the line break.
    if (atMessageLimit && lines.at(-1) === '') lines.pop();
    return lines.length === 0 ? atMessageLimit : lines.every((line) => NUMBERED_LINE.test(line));
  }

  return atMessageLimit
    && lines.length === 0
    && firstLine.length >= MIN_MARKER_FRAGMENT_LENGTH
    && markers.some((marker) => marker.startsWith(firstLine));
}

interface StrippedHistory {
  messages: ChatMessage[];
  removed: boolean;
}

export function stripCommitmentNote(messages: ChatMessage[]): ChatMessage[];
export function stripCommitmentNote(messages: ChatMessage[], withStatus: true): StrippedHistory;
export function stripCommitmentNote(messages: ChatMessage[], withStatus?: true): ChatMessage[] | StrippedHistory {
  let removed = false;
  const stripped = messages.map((message) => {
    if (message.role !== 'assistant') return message;
    const start = message.content.lastIndexOf(NOTE_SEPARATOR);
    if (start < 0) return message;

    const suffix = message.content.slice(start + NOTE_SEPARATOR.length);
    if (!endsWithCommitmentNote(suffix, message.content.length === MAX_MESSAGE_LEN)) return message;

    removed = true;
    return { ...message, content: message.content.slice(0, start) };
  });

  const history = removed ? stripped : messages;
  return withStatus ? { messages: history, removed } : history;
}

export function buildCommitmentNote(locale: ChatLocale): string {
  const { marker, items } = COMMITMENT_NOTE_TEXTS[locale];
  return NOTE_SEPARATOR + [marker, ...items].join('\n');
}

const DECLINE_SUBJECT = /予算|金額|時期|決裁|決める方|同席|担当|社内の体制|お答え|答え|回答|\b(?:budget|amount|timing|timeline|decision[- ]maker|assign(?:ed|ment)?|answer|response)\b/i;
const DECLINE = /答えたくない|控えたい|言えない|差し控え|結構です|必要ありません|スキップ|\b(?:prefer not|skip|rather not)\b/i;
const FORM = /フォーム|\bform\b/i;
const FORM_REQUEST = /お願い|出して|進みたい|進めたい|開いて|送りたい|先に|\b(?:the form,? please|take me to the form)\b/i;
const FORM_DEVELOPMENT = /開発|作り|作成|構築|導入|\b(?:develop\w*|build\w*|creat\w*|construct\w*|implement\w*|introduc\w*)\b/i;

function sentences(text: string): string[] {
  return text.match(/[^.!?。！？\n]+[.!?。！？]?/g) ?? [];
}

function hasOptedOut(users: readonly ChatMessage[]): boolean {
  return users.some(({ content }) => sentences(content).some((sentence) => (
    (DECLINE_SUBJECT.test(sentence) && DECLINE.test(sentence))
    || (FORM.test(sentence) && FORM_REQUEST.test(sentence) && !FORM_DEVELOPMENT.test(sentence))
  )));
}

export function shouldAddCommitmentNote(
  input: CommitmentNoteInput,
  conditions: readonly CommitmentNoteCondition[] = COMMITMENT_NOTE_CONDITIONS,
): { add: boolean } {
  const context = { ...input, users: input.messages.filter(({ role }) => role === 'user') };
  return { add: conditions.every(({ matches }) => matches(context)) && !hasOptedOut(context.users) };
}
