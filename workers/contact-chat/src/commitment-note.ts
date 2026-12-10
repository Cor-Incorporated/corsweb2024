import type { ChatLocale, ChatMessage, ChatMode, Classification } from './types';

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

type CommitmentItem = 0 | 1 | 2;

interface CommitmentNoteInput {
  mode: ChatMode;
  modelClassification: Classification | null;
  contactKind: 'new-consultation' | 'existing-matter' | 'other' | null;
  purpose: string;
  userTurnCount: number;
  modelReadyForContact: boolean | null;
  readyForContact: boolean;
  userHistory: readonly string[];
  reply: string;
  hasModelReply: boolean;
  timingBudget: string;
  usedStructuredGateway: boolean;
  alreadyAsked: boolean;
  enabled: boolean;
  locale: ChatLocale;
}

export function commitmentQuestionsEnabled(_env: { COMMITMENT_QUESTIONS_ENABLED?: string }): boolean {
  return false;
}

export function stripCommitmentNote(messages: ChatMessage[]): ChatMessage[] {
  return messages;
}

export function buildCommitmentNote(_locale: ChatLocale, _dropItems: ReadonlyArray<CommitmentItem>): string {
  return '';
}

export function shouldAddCommitmentNote(_input: CommitmentNoteInput): { add: boolean; dropItems: CommitmentItem[] } {
  return { add: false, dropItems: [] };
}
