import mongoose, { Document, Schema } from 'mongoose';

export type ConflictResolutionStatus = 'unresolved' | 'resolved';

export interface IConflictGroup extends Document {
  projectId: mongoose.Types.ObjectId;
  analysisVersionId: mongoose.Types.ObjectId;
  memberRequirementIds: mongoose.Types.ObjectId[];
  explanation: string;
  clarificationQuestionIds: mongoose.Types.ObjectId[];
  resolutionStatus: ConflictResolutionStatus;
  resolutionRecordId?: mongoose.Types.ObjectId;
  createdAt: Date;
}

const conflictGroupSchema = new Schema<IConflictGroup>({
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  analysisVersionId: { type: Schema.Types.ObjectId, ref: 'AnalysisVersion', required: true },
  memberRequirementIds: [{ type: Schema.Types.ObjectId, ref: 'Requirement' }],
  explanation: { type: String, required: true },
  clarificationQuestionIds: [{ type: Schema.Types.ObjectId, ref: 'ClarificationQuestion' }],
  resolutionStatus: {
    type: String,
    enum: ['unresolved', 'resolved'],
    default: 'unresolved',
  },
  resolutionRecordId: { type: Schema.Types.ObjectId },
}, {
  timestamps: { createdAt: true, updatedAt: false },
});

conflictGroupSchema.index({ projectId: 1 });

export const ConflictGroup = mongoose.model<IConflictGroup>('ConflictGroup', conflictGroupSchema);
