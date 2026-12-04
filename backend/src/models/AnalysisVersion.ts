import mongoose, { Document, Schema } from 'mongoose';

export type ValidationStatus = 'valid' | 'rejected';

export interface IAnalysisVersion extends Document {
  projectId: mongoose.Types.ObjectId;
  versionNumber: number;
  evidenceRecordIds: mongoose.Types.ObjectId[];
  categoryUsed: string;
  categoryConfirmedBy?: mongoose.Types.ObjectId;
  requirementIds: mongoose.Types.ObjectId[];
  conflictGroupIds: mongoose.Types.ObjectId[];
  clarificationQuestionIds: mongoose.Types.ObjectId[];
  providerId: string;
  modelId: string;
  schemaVersion: string;
  validationStatus: ValidationStatus;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
}

const analysisVersionSchema = new Schema<IAnalysisVersion>({
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  versionNumber: { type: Number, required: true },
  evidenceRecordIds: [{ type: Schema.Types.ObjectId, ref: 'EvidenceRecord' }],
  categoryUsed: { type: String, required: true },
  categoryConfirmedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  requirementIds: [{ type: Schema.Types.ObjectId, ref: 'Requirement' }],
  conflictGroupIds: [{ type: Schema.Types.ObjectId, ref: 'ConflictGroup' }],
  clarificationQuestionIds: [{ type: Schema.Types.ObjectId, ref: 'ClarificationQuestion' }],
  providerId: { type: String, required: true },
  modelId: { type: String, required: true },
  schemaVersion: { type: String, required: true, default: 'v1.0' },
  validationStatus: {
    type: String,
    enum: ['valid', 'rejected'],
    default: 'valid',
  },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, {
  timestamps: { createdAt: true, updatedAt: false },
});

analysisVersionSchema.index({ projectId: 1, versionNumber: -1 });

export const AnalysisVersion = mongoose.model<IAnalysisVersion>('AnalysisVersion', analysisVersionSchema);
