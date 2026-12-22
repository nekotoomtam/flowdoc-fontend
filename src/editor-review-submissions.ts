export type ReviewSubmission = {
  submissionId: string;
  draftId: string;
  draftRevision: number;
  sourceVersion: number;
  status: 'pending_review' | 'reviewed' | 'needs_resubmission' | 'superseded';
  submittedAt: string;
  submittedBy: string;
  submittedKeyId?: string | null;
  parentOrigin?: string | null;
  externalJobId?: string | null;
};

const statusLabels: Record<ReviewSubmission['status'], string> = {
  pending_review: 'รอตรวจ',
  reviewed: 'ตรวจแล้ว',
  needs_resubmission: 'ต้องส่งร่างใหม่',
  superseded: 'มีร่างส่งแทนแล้ว',
};

export function reviewSubmissionStatus(status: ReviewSubmission['status']) {
  return statusLabels[status];
}
