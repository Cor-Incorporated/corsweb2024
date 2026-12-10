import { describe, expect, it } from 'vitest';
import { COMMITMENT_NOTE_CONDITIONS, shouldAddCommitmentNote } from '../commitment-note';

type NoteInput = Parameters<typeof shouldAddCommitmentNote>[0];
type ConditionName = (typeof COMMITMENT_NOTE_CONDITIONS)[number]['name'];

const eligible: NoteInput = {
  mode: 'intake',
  modelClassification: 'genuine',
  contactKind: 'new-consultation',
  purpose: '点検記録の集計を効率化する',
  purposeMatchesPreviousTopic: false,
  modelReadyForContact: false,
  readyForContact: false,
  messages: [
    { role: 'user', content: '点検記録を集計する仕組みを作りたいです。' },
    { role: 'assistant', content: '現在はどのように記録していますか？' },
    { role: 'user', content: '紙に記録してから表に転記しています。' },
  ],
  reply: '集計結果はどこで使いますか？',
  hasModelReply: true,
  timingBudget: '',
  usedStructuredGateway: true,
  alreadyAsked: false,
  enabled: true,
};

const blockedCases = {
  intake: { mode: 'ambassador' },
  'model-genuine': { modelClassification: null },
  'new-consultation': { contactKind: 'existing-matter' },
  'nonempty-purpose': { purpose: '  ' },
  'different-purpose': { purposeMatchesPreviousTopic: true },
  'two-user-turns': { messages: eligible.messages.slice(0, 2) },
  'model-not-ready': { modelReadyForContact: null },
  'server-not-ready': { readyForContact: true },
  'not-already-asked': { alreadyAsked: true },
  'readable-reply': { hasModelReply: false },
  enabled: { enabled: false },
  'structured-gateway': { usedStructuredGateway: false },
} satisfies Record<ConditionName, Partial<NoteInput>>;

describe('任意の確認事項を足す条件', () => {
  it.each(Object.entries(blockedCases))('条件 %s を外したときだけ追記する', (name, overrides) => {
    const input = { ...eligible, ...overrides };
    const remaining = COMMITMENT_NOTE_CONDITIONS.filter((condition) => condition.name !== name);

    expect(shouldAddCommitmentNote(input).add).toBe(false);
    expect(shouldAddCommitmentNote(input, remaining).add).toBe(true);
  });
});
