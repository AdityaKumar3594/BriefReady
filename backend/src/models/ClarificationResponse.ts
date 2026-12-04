import mongoose, { Document, Schema } from 'mongoose';

export type ResponseApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface IClarificationResponse extends Document {
  questionId: mongoose.Types.ObjectId;
  evidenceRecordId: mongoose.Types.ObjectId;
  responseFidelity: 'verbatim' | 'paraphrased';
  sourceType: string;
  stakeholderId?: mongoose.Types.ObjectId;
  recordedByUserId: mongoose.Types.ObjectId;
  receivedAt?: Date;
  approvalStatus: ResponseApprovalStatus;
  approvedByUserId?: mongoose.Types.ObjectId;
  approvedAt?: Date;
  createdAt: Date;
}

const clarificationResponseSchema = new Schema<IClarificationResponse>({
  questionId: { type: Schema.Types.ObjectId, ref: 'ClarificationQuestion', required: true },
  evidenceRecordId: { type: Schema.Types.ObjectId, ref: 'EvidenceRecord', required: true },
  responseFidelity: {
    type: String,
    enum: ['verbatim', 'paraphrased'],
    required: true,
  },
  sourceType: { type: String, required: true },
  stakeholderId: { type: Schema.Types.ObjectId, ref: 'Stakeholder' },
  recordedByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  receivedAt: { type: Date },
  approvalStatus: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending',
  },
  approvedByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
  approvedAt: { type: Date },
}, {
  timestamps: { createdAt: true, updatedAt: false },
});

clarificationResponseSchema.index({ questionId: 1 });

export const ClarificationResponse = mongoose.model<IClarificationResponse>('ClarificationResponse', clarificationResponseSchema);
