// Core BriefReady domain types — mirrors backend models

export type RequirementStatus = 'confirmed' | 'unclear' | 'conflict' | 'missing';
export type RequirementLifecycle = 'active' | 'proposed' | 'superseded' | 'rejected' | 'archived';
export type QuestionPriority = 'blocker' | 'important' | 'optional';
export type QuestionStatus = 'open' | 'answered' | 'resolved' | 'dismissed';
export type CategoryStatus = 'pending' | 'confirmed' | 'needs_clarification';
export type WorkspaceMemberRole = 'owner' | 'editor' | 'viewer';
export type EvidenceSourceType = 'original_request' | 'client_message' | 'meeting' | 'call' | 'other';

export interface User {
  id: string;
  email: string;
  displayName: string;
}

export interface WorkspaceMember {
  userId: string;
  role: WorkspaceMemberRole;
  status: 'active' | 'invited' | 'removed';
  joinedAt: string;
}

export interface Workspace {
  _id: string;
  name: string;
  type: 'personal' | 'team';
  ownerUserId: string;
  members: WorkspaceMember[];
  aiProcessingConsent: {
    enabled: boolean;
    consentVersion: string;
    acceptedAt?: string;
  };
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  _id: string;
  workspaceId: string;
  title: string;
  createdBy: string;
  categorySuggestion?: string;
  categoryConfidence?: number;
  categoryRationale?: string;
  categoryStatus: CategoryStatus;
  confirmedCategory?: string;
  currentAnalysisVersionId?: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export interface EvidenceRecord {
  _id: string;
  projectId: string;
  sourceType: EvidenceSourceType;
  text: string;
  fidelity: 'verbatim' | 'paraphrased';
  stakeholderId?: string;
  capturedAt?: string;
  recordedByUserId: string;
  createdAt: string;
}

export interface EvidenceTrace {
  sourceRecordId: string;
  evidenceQuote: string;
  startOffset: number;
  endOffset: number;
}

export interface Requirement {
  _id: string;
  projectId: string;
  analysisVersionId: string;
  logicalRequirementId: string;
  versionNumber: number;
  text: string;
  requirementType?: string;
  status: RequirementStatus;
  evidenceTraces: EvidenceTrace[];
  classificationReason: string;
  aiConfidenceEstimate?: number;
  needsReview: boolean;
  lifecycleState: RequirementLifecycle;
  createdFrom: string;
  createdAt: string;
  supersedesRequirementId?: string;
  supersededById?: string;
}

export interface ConflictGroup {
  _id: string;
  projectId: string;
  analysisVersionId: string;
  memberRequirementIds: string[];
  explanation: string;
  clarificationQuestionIds: string[];
  resolutionStatus: 'unresolved' | 'resolved';
  createdAt: string;
  // Populated by GET /conflicts endpoint
  memberRequirements?: Array<{
    _id: string;
    text: string;
    status: RequirementStatus;
    evidenceTraces: EvidenceTrace[];
    classificationReason: string;
  }>;
}

export interface ClarificationQuestion {
  _id: string;
  projectId: string;
  questionText: string;
  linkedRequirementIds: string[];
  conflictGroupId?: string;
  priority: QuestionPriority;
  priorityReason: string;
  status: QuestionStatus;
  createdAt: string;
}

export interface Stakeholder {
  _id: string;
  workspaceId: string;
  projectId: string;
  nameOrIdentifier: string;
  role: string;
  organisation?: string;
  authorityLevel?: string;
  createdAt: string;
}

export interface AnalysisVersion {
  _id: string;
  projectId: string;
  versionNumber: number;
  categoryUsed: string;
  requirementIds: string[];
  conflictGroupIds: string[];
  clarificationQuestionIds: string[];
  providerId: string;
  modelId: string;
  validationStatus: 'valid' | 'rejected';
  createdAt: string;
}

export interface BriefSection {
  key: string;
  title: string;
  content: string;
  order: number;
}

export interface BriefDraft {
  _id: string;
  projectId: string;
  viewType: 'internal' | 'client';
  sections: BriefSection[];
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export interface AuditEvent {
  _id: string;
  workspaceId: string;
  projectId?: string;
  actorUserId: string;
  eventType: string;
  targetType: string;
  targetId?: string;
  changeMetadata?: Record<string, unknown>;
  createdAt: string;
}

export interface RequirementProposal {
  _id: string;
  baseRequirementId: string;
  projectId: string;
  proposedValue: string;
  reason: string;
  createdBy: string;
  status: 'pending' | 'approved' | 'rejected' | 'withdrawn';
  createdAt: string;
}

// Analysis result with counts for the workspace UI
export interface AnalysisResults {
  analysisVersion: AnalysisVersion;
  requirements: Requirement[];
  conflictGroups: ConflictGroup[];
  clarificationQuestions: ClarificationQuestion[];
}
