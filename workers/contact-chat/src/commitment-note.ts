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
    timingBudgetItems: {
      timing: '① ご希望の時期',
      budget: '① ご予算の目安',
    },
  },
  en: {
    marker: 'If you are comfortable sharing, a few more points would help (you can skip any of them and we can still proceed).',
    items: [
      '1) Your timing and rough budget',
      '2) Whether a decision-maker can join the first conversation',
      '3) Whether someone inside your company can be assigned to carry the work',
    ],
    timingBudgetItems: {
      timing: '1) Your preferred timing',
      budget: '1) Your rough budget',
    },
  },
} as const;

type CommitmentItem = 0 | 1 | 2;
type TimingBudgetItem = 'timing' | 'budget';

interface CommitmentNoteInput {
  mode: ChatMode;
  modelClassification: Classification | null;
  contactKind: ContactKind | null;
  purpose: string;
  purposeMatchesPreviousTopic: boolean;
  modelReadyForContact: boolean | null;
  readyForContact: boolean;
  messages: readonly ChatMessage[];
  reply: string;
  hasModelReply: boolean;
  timingBudget: string;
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

export function buildCommitmentNote(
  locale: ChatLocale,
  dropItems: readonly CommitmentItem[],
  timingBudgetItem?: TimingBudgetItem,
): string {
  const { marker, items, timingBudgetItems } = COMMITMENT_NOTE_TEXTS[locale];
  const lines = timingBudgetItem ? [timingBudgetItems[timingBudgetItem], items[1], items[2]] : items;
  const included = lines.filter((_, index) => !dropItems.includes(index as CommitmentItem));
  if (included.length === 0) return '';

  return NOTE_SEPARATOR + [marker, ...included].join('\n');
}

const DECLINE_SUBJECT = /予算|金額|時期|決裁|決める方|同席|担当|社内の体制|お答え|答え|回答|\b(?:budget|amount|timing|timeline|decision[- ]maker|assign(?:ed|ment)?|answer|response)\b/i;
const DECLINE = /答えたくない|控えたい|言えない|差し控え|結構です|必要ありません|スキップ|\b(?:prefer not|skip|rather not)\b/i;
const FORM = /フォーム|\bform\b/i;
const FORM_REQUEST = /お願い|出して|進みたい|進めたい|開いて|送りたい|先に|\b(?:the form,? please|take me to the form)\b/i;
const FORM_DEVELOPMENT = /開発|作り|作成|構築|導入|\b(?:develop\w*|build\w*|creat\w*|construct\w*|implement\w*|introduc\w*)\b/i;

const QUESTION = /[?？]|教えて(?:ください|いただ)|お聞かせ(?:ください|いただ)|(?:ですか|ますか|でしょうか)[。.]?$|^\s*(?:please|could you|can you|would you)\b/i;
const TIMING_QUESTION = /時期|いつ頃|\b(?:timing|timeline)\b/i;
const BUDGET_QUESTION = /予算|\bbudget\b/i;
const DECISION_MAKER = /決裁|決める(?:方|のはどなた)|同席|\bdecision[- ]maker\b/i;
const INTERNAL_OWNER = /担当者を置|社内で担|\bassign(?:ed|ing|ment)?\b/i;
const TIMING_VALUE = /時期|いつ頃|[今来翌](?:年|月|週)|再来(?:年|月|週)|(?:春|夏|秋|冬)(?:頃|ごろ|まで|に|から)|\d{1,4}\s*(?:年|月|日|週)|\b(?:timing|timeline|deadline|(?:next|this)\s+(?:week|month|year|spring|summer|fall|autumn|winter)|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i;
const BUDGET_VALUE = /予算|金額|費用|見積|[\d一二三四五六七八九十百千万億兆]\s*円|[¥￥$€£]\s*\d|\b(?:budget|costs?|usd|jpy|yen|dollars?|euros?|pounds?)\b/i;

function sentences(text: string): string[] {
  return text.match(/[^.!?。！？\n]+[.!?。！？]?/g) ?? [];
}

interface CommitmentNoteDecision {
  add: boolean;
  dropItems: CommitmentItem[];
  timingBudgetItem?: TimingBudgetItem;
}

function hasOptedOut(users: readonly ChatMessage[]): boolean {
  return users.some(({ content }) => sentences(content).some((sentence) => (
    (DECLINE_SUBJECT.test(sentence) && DECLINE.test(sentence))
    || (FORM.test(sentence) && FORM_REQUEST.test(sentence) && !FORM_DEVELOPMENT.test(sentence))
  )));
}

function findAnsweredQuestions(messages: readonly ChatMessage[]): string[] {
  return messages.flatMap(({ role, content }, index) => (
    role === 'assistant' && messages[index + 1]?.role === 'user'
      ? sentences(content).filter((sentence) => QUESTION.test(sentence))
      : []
  ));
}

function selectTimingBudgetItem(
  timingBudget: string,
  answeredQuestions: readonly string[],
  currentQuestions: readonly string[],
): TimingBudgetItem | 'drop' | undefined {
  const extractedTiming = TIMING_VALUE.test(timingBudget);
  const extractedBudget = BUDGET_VALUE.test(timingBudget);
  const timingAnswered = extractedTiming || answeredQuestions.some((sentence) => TIMING_QUESTION.test(sentence));
  const budgetAnswered = extractedBudget || answeredQuestions.some((sentence) => BUDGET_QUESTION.test(sentence));

  // Keep the whole item out when the existing intake value cannot be split safely.
  if (
    (timingAnswered && budgetAnswered)
    || (timingBudget.trim() && !extractedTiming && !extractedBudget)
    || currentQuestions.some((sentence) => TIMING_QUESTION.test(sentence) || BUDGET_QUESTION.test(sentence))
  ) {
    return 'drop';
  }
  if (timingAnswered) return 'budget';
  if (budgetAnswered) return 'timing';
  return undefined;
}

function selectCommitmentItems({ messages, reply, timingBudget, users }: CommitmentNoteContext): CommitmentNoteDecision {
  const answeredQuestions = findAnsweredQuestions(messages);
  const currentQuestions = sentences(reply).filter((sentence) => QUESTION.test(sentence));
  const timingBudgetItem = selectTimingBudgetItem(timingBudget, answeredQuestions, currentQuestions);
  const dropItems: CommitmentItem[] = [];
  if (timingBudgetItem === 'drop') dropItems.push(0);

  const discussed = [reply, ...users.map(({ content }) => content), ...answeredQuestions].join('\n');
  if (DECISION_MAKER.test(discussed)) dropItems.push(1);
  if (INTERNAL_OWNER.test(discussed)) dropItems.push(2);
  return {
    add: dropItems.length < COMMITMENT_NOTE_TEXTS.ja.items.length,
    dropItems,
    timingBudgetItem: timingBudgetItem === 'drop' ? undefined : timingBudgetItem,
  };
}

export function shouldAddCommitmentNote(
  input: CommitmentNoteInput,
  conditions: readonly CommitmentNoteCondition[] = COMMITMENT_NOTE_CONDITIONS,
): CommitmentNoteDecision {
  const context = { ...input, users: input.messages.filter(({ role }) => role === 'user') };
  if (!conditions.every(({ matches }) => matches(context)) || hasOptedOut(context.users)) {
    return { add: false, dropItems: [] };
  }
  return selectCommitmentItems(context);
}
