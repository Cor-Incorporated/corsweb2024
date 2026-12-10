type Question = 'timing' | 'budget' | 'decision-maker' | 'internal-owner';

type Turn = { kind: 'expected'; required: readonly Question[] } | { kind: 'forbidden' };

export type ScoringInput = {
  turn: Turn;
  status: number;
  reply: string;
  previousReply?: string;
  visitorMessage?: string;
};

export type Score = {
  outcome: 'pass' | 'fail' | 'unscored';
  fixedNote: boolean;
  freeFormQuestions: Question[];
  missing: Question[];
};

export function scoreCommitmentNote(_input: ScoringInput): Score {
  return { outcome: 'unscored', fixedNote: false, freeFormQuestions: [], missing: [] };
}
