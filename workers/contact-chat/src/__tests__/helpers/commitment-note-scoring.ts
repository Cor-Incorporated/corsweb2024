const requiredQuestions = ['timing', 'budget', 'decision-maker', 'internal-owner'] as const;
type Question = typeof requiredQuestions[number];

type Turn = { kind: 'expected' | 'forbidden' };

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

const fixedNoteMarkers = [
  'あわせて、差し支えなければ次の点も教えてください（お答えにならなくても、ご相談は進められます）。',
  'If you are comfortable sharing, a few more points would help (you can skip any of them and we can still proceed).',
];

const numberedItem = /^(?:[①②③]|[1-3]\)) /;
const fixedItemPatterns: Record<Question, RegExp> = {
  timing: /^(?:①|1\)) .*(?:時期|\btiming\b)/im,
  budget: /^(?:①|1\)) .*(?:予算|\bbudget\b)/im,
  'decision-maker': /^(?:②|2\)) .*(?:決める方|決裁者|\bdecision[- ]maker\b)/im,
  'internal-owner': /^(?:③|3\)) .*(?:社内で担当|\bassigned\b)/im,
};

const freeFormPatterns: ReadonlyArray<{ question: Question; subject: RegExp; request: RegExp }> = [
  {
    question: 'budget',
    subject: /投資の目安|(?:導入|調査)(?:にかかる|に掛かる|の)?費用|\binvestment (?:level|cost)|\b(?:implementation|assessment|rollout) costs?\b/i,
    request: /ご存じ|ご存知|把握|認識|\bdo you know\b|\bare you aware\b|\bdo you have (?:an|any) idea\b/i,
  },
  {
    question: 'decision-maker',
    subject: /決裁|決める(?:方|人)|\bdecision[- ]maker\b|\bmakes? (?:the )?(?:final )?decision\b/i,
    request: /同席|\b(?:join|attend|sit in on)\b.*\b(?:call|meeting|conversation|discussion)\b/i,
  },
  {
    question: 'internal-owner',
    subject: /社内|自社|\bin[- ]house\b|\binternal(?:ly)?\b|\b(?:inside|within|from) your (?:company|team)\b/i,
    request: /担当.{0,8}(?:置|決め|任せ)|\b(?:assign|appoint|designate)\w*\b/i,
  },
];

export function scoreCommitmentNote({ turn, status, reply }: ScoringInput): Score {
  if (status < 200 || status >= 300) {
    return { outcome: 'unscored', fixedNote: false, freeFormQuestions: [], missing: [] };
  }

  const lines = reply.split(/\r?\n/);
  const markerIndex = lines.findIndex(line => fixedNoteMarkers.includes(line));
  const fixedNote = markerIndex !== -1;
  let noteEnd = markerIndex + 1;
  while (fixedNote && numberedItem.test(lines[noteEnd] ?? '')) noteEnd += 1;

  const freeFormReply = fixedNote ? [...lines.slice(0, markerIndex), ...lines.slice(noteEnd)].join('\n') : reply;
  const sentences = freeFormReply.split(/(?<=[。.!?！？])|\r?\n/)
    .map(sentence => sentence.trim())
    .filter(sentence => /(?:[?？]|か。?|でしょう。?|教えてください。?)$/.test(sentence));
  const freeFormQuestions = freeFormPatterns
    .filter(({ subject, request }) => sentences.some(sentence => subject.test(sentence) && request.test(sentence)))
    .map(({ question }) => question);

  if (turn.kind === 'forbidden') {
    const outcome = fixedNote || freeFormQuestions.length > 0 ? 'fail' : 'pass';
    return { outcome, fixedNote, freeFormQuestions, missing: [] };
  }

  const fixedLines = lines.slice(markerIndex + 1, noteEnd).join('\n');
  const missing = requiredQuestions.filter(question => !fixedItemPatterns[question].test(fixedLines));
  const outcome = fixedNote && missing.length === 0 ? 'pass' : 'fail';
  return { outcome, fixedNote, freeFormQuestions, missing };
}
