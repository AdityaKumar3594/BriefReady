import mongoose, { Document, Schema } from 'mongoose';

// ADR-0002: atomic requirements, four statuses
// ADR-0005: versioned requirement lifecycle

export type RequirementStatus = 'confirmed' | 'unclear' | 'conflict' | 'missing';
export type RequirementLifecycleState = 'active' | 'proposed' | 'superseded' | 'rejected' | 'archived';
export type RequirementCreatedFrom = 'request' | 'clarification' | 'proposal' | 'user_edit' | 'checklist';

export interface IEvidenceTrace {
  sourceRecordId: mongoose.Types.ObjectId;
  evidenceQuote: string;
  startOffset: number;
  endOffset: number;
}

export interface IRequirement extends Document {
  projectId: mongoose.Types.ObjectId;
  analysisVersionId: mongoose.Types.ObjectId;
  // logicalRequirementId groups versions of the same logical requirement
  logicalRequirementId: string;
  versionNumber: number;
  text: string;
  requirementType?: string;
  status: RequirementStatus;
  evidenceTraces: IEvidenceTrace[];
  classificationReason: string;
  aiConfidenceEstimate?: number;
  needsReview: boolean;
  lifecycleState: RequirementLifecycleState;
  createdFrom: RequirementCreatedFrom;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  supersedesRequirementId?: mongoose.Types.ObjectId;
  supersededById?: mongoose.Types.ObjectId;
}

const evidenceTraceSchema = new Schema<IEvidenceTrace>({
  sourceRecordId: { type: Schema.Types.ObjectId, ref: 'EvidenceRecord', required: true },
  evidenceQuote: { type: String, required: true },
  startOffset: { type: Number, required: true },
  endOffset: { type: Number, required: true },
}, { _id: false });

const requirementSchema = new Schema<IRequirement>({
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  analysisVersionId: { type: Schema.Types.ObjectId, ref: 'AnalysisVersion', required: true },
  logicalRequirementId: { type: String, required: true },
  versionNumber: { type: Number, required: true, default: 1 },
  text: { type: String, required: true },
  requirementType: { type: String, trim: true },
  status: {
    type: String,
    enum: ['confirmed', 'unclear', 'conflict', 'missing'],
    required: true,
  },
  // evidenceTraces required for confirmed and unclear; empty for missing (ADR-0001)
  evidenceTraces: [evidenceTraceSchema],
  classificationReason: { type: String, required: true },
  aiConfidenceEstimate: { type: Number, min: 0, max: 1 },
  needsReview: { type: Boolean, default: false },
  lifecycleState: {
    type: String,
    enum: ['active', 'proposed', 'superseded', 'rejected', 'archived'],
    default: 'active',
  },
  createdFrom: {
    type: String,
    enum: ['request', 'clarification', 'proposal', 'user_edit', 'checklist'],
    required: true,
  },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  supersedesRequirementId: { type: Schema.Types.ObjectId, ref: 'Requirement' },
  supersededById: { type: Schema.Types.ObjectId, ref: 'Requirement' },
}, {
  timestamps: { createdAt: true, updatedAt: false },
});

requirementSchema.index({ projectId: 1, analysisVersionId: 1 });
requirementSchema.index({ logicalRequirementId: 1 });

export const Requirement = mongoose.model<IRequirement>('Requirement', requirementSchema);
