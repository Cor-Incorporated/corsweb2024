export const COMMITMENT_STATE_KEYS = {
  askedAt: '_cq',
  nonConsultationPurposeHash: '_np',
} as const;

type CommitmentStateKey = (typeof COMMITMENT_STATE_KEYS)[keyof typeof COMMITMENT_STATE_KEYS];

export type CommitmentState = Partial<Record<CommitmentStateKey, unknown>>;
