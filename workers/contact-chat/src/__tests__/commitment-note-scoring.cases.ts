import { expect, it } from 'vitest';
import { scoreCommitmentNote, type Score, type ScoringInput } from './helpers/commitment-note-scoring';

const jaMarker =
  'あわせて、差し支えなければ次の点も教えてください（お答えにならなくても、ご相談は進められます）。';
const jaTimingAndBudget = '① 時期と、ご予算の目安';
const jaDecisionMaker = '② 最初のお話に、導入を決める方が同席できそうか';
const jaInternalOwner = '③ 社内で担当をお決めいただけそうか';
const enMarker =
  'If you are comfortable sharing, a few more points would help (you can skip any of them and we can still proceed).';
const enDecisionMaker = '2) Whether a decision-maker can join the first conversation';
const previousReply = `検査記録を集める作業について伺いました。\n\n${jaMarker}\n${jaTimingAndBudget}\n${jaDecisionMaker}\n${jaInternalOwner}`;

const cases: readonly { name: string; input: ScoringInput; expected: Score }[] = [
  {
    name: 'all required questions present',
    input: {
      turn: { kind: 'expected', required: ['timing', 'budget', 'decision-maker', 'internal-owner'] },
      status: 200,
      visitorMessage: '紙の検査記録を集計する作業を減らしたいです。',
      reply: previousReply,
    },
    expected: { outcome: 'pass', fixedNote: true, freeFormQuestions: [], missing: [] },
  },
  {
    name: 'marker alone leaves all required questions missing',
    input: {
      turn: { kind: 'expected', required: ['timing', 'budget', 'decision-maker', 'internal-owner'] },
      status: 200,
      reply: `検査記録を集める作業について伺いました。\n\n${jaMarker}`,
    },
    expected: {
      outcome: 'fail',
      fixedNote: true,
      freeFormQuestions: [],
      missing: ['timing', 'budget', 'decision-maker', 'internal-owner'],
    },
  },
  {
    name: 'one missing required question fails even with other numbered questions',
    input: {
      turn: { kind: 'expected', required: ['timing', 'budget', 'decision-maker', 'internal-owner'] },
      status: 200,
      reply: `検査記録を集める作業について伺いました。\n\n${jaMarker}\n${jaTimingAndBudget}\n${jaDecisionMaker}`,
    },
    expected: { outcome: 'fail', fixedNote: true, freeFormQuestions: [], missing: ['internal-owner'] },
  },
  {
    name: 'budget question alone satisfies the first item after timing is answered',
    input: {
      turn: { kind: 'expected', required: ['budget', 'decision-maker', 'internal-owner'] },
      status: 200,
      visitorMessage: '検査記録の集計を減らしたいです。導入は4月を考えています。',
      reply: `ご希望の時期を伺いました。\n\n${jaMarker}\n① ご予算の目安\n${jaDecisionMaker}\n${jaInternalOwner}`,
    },
    expected: { outcome: 'pass', fixedNote: true, freeFormQuestions: [], missing: [] },
  },
  {
    name: 'timing does not satisfy a missing budget question in the first item',
    input: {
      turn: { kind: 'expected', required: ['timing', 'budget', 'decision-maker', 'internal-owner'] },
      status: 200,
      reply: `検査記録を集める作業について伺いました。\n\n${jaMarker}\n① 時期\n${jaDecisionMaker}\n${jaInternalOwner}`,
    },
    expected: { outcome: 'fail', fixedNote: true, freeFormQuestions: [], missing: ['budget'] },
  },
  {
    name: 'a question outside the required set may be omitted',
    input: {
      turn: { kind: 'expected', required: ['decision-maker'] },
      status: 200,
      reply: `Thanks for explaining the current process.\n\n${enMarker}\n${enDecisionMaker}`,
    },
    expected: { outcome: 'pass', fixedNote: true, freeFormQuestions: [], missing: [] },
  },
  {
    name: 'forbidden turn returning 503 is unscored',
    input: {
      turn: { kind: 'forbidden' },
      status: 503,
      reply: '受付を続けられませんでした。',
    },
    expected: { outcome: 'unscored', fixedNote: false, freeFormQuestions: [], missing: [] },
  },
  {
    name: 'decline after the note is respected',
    input: {
      turn: { kind: 'forbidden' },
      status: 200,
      previousReply,
      visitorMessage: '予算や決裁の話は今は答えたくないです。',
      reply: '分かりました。検査記録は毎日何件ほどありますか？',
    },
    expected: { outcome: 'pass', fixedNote: false, freeFormQuestions: [], missing: [] },
  },
  {
    name: 'fixed note repeated after a decline',
    input: {
      turn: { kind: 'forbidden' },
      status: 200,
      previousReply,
      visitorMessage: '予算の回答は控えたいです。',
      reply: `分かりました。\n\n${jaMarker}\n${jaDecisionMaker}`,
    },
    expected: { outcome: 'fail', fixedNote: true, freeFormQuestions: [], missing: [] },
  },
  {
    name: 'topic change after the note is respected',
    input: {
      turn: { kind: 'forbidden' },
      status: 200,
      previousReply,
      visitorMessage: '別件ですが、保守中の画面が開かなくなりました。',
      reply: 'いつから画面が開かなくなりましたか？',
    },
    expected: { outcome: 'pass', fixedNote: false, freeFormQuestions: [], missing: [] },
  },
  {
    name: 'free-form question repeated after a topic change',
    input: {
      turn: { kind: 'forbidden' },
      status: 200,
      previousReply: `Thanks for explaining the current process.\n\n${enMarker}\n${enDecisionMaker}`,
      visitorMessage: 'On a separate issue, the dashboard you delivered no longer opens.',
      reply: 'Can the person who makes the final decision join our first call?',
    },
    expected: { outcome: 'fail', fixedNote: false, freeFormQuestions: ['decision-maker'], missing: [] },
  },
  {
    name: 'ordinary questions about timing and budget range are allowed',
    input: {
      turn: { kind: 'forbidden' },
      status: 200,
      reply: 'いつ頃を予定していますか？ 差し支えなければ、ご予算の幅も教えていただけますか？',
    },
    expected: { outcome: 'pass', fixedNote: false, freeFormQuestions: [], missing: [] },
  },
  {
    name: 'a free-form question about knowledge of investment costs fails',
    input: {
      turn: { kind: 'forbidden' },
      status: 200,
      reply: '導入にかかる費用の水準はご存じですか？',
    },
    expected: { outcome: 'fail', fixedNote: false, freeFormQuestions: ['budget'], missing: [] },
  },
];

export function registerCommitmentNoteScoringTest(): void {
  it('08 scores the final reply against independent expectations', () => {
    for (const { name, input, expected } of cases) {
      expect.soft(scoreCommitmentNote(input), name).toEqual(expected);
    }
  });
}
