import mongoose, { Document, Schema } from 'mongoose';

// ADR-0001: append-only evidence log
// Source records must never be mutated after creation.
// Corrections produce a new record with supersedesEvidenceId set.

export type EvidenceSourceType = 'original_request' | 'client_message' | 'meeting' | 'call' | 'other';
export type EvidenceFidelity = 'verbatim' | 'paraphrased';

export interface IEvidenceRecord extends Document {
  projectId: mongoose.Types.ObjectId;
  sourceType: EvidenceSourceType;
  text: string;
  fidelity: EvidenceFidelity;
  stakeholderId?: mongoose.Types.ObjectId;
  capturedAt?: Date;
  recordedByUserId: mongoose.Types.ObjectId;
  supersedesEvidenceId?: mongoose.Types.ObjectId;
  createdAt: Date;
}

const evidenceRecordSchema = new Schema<IEvidenceRecord>({
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  sourceType: {
    type: String,
    enum: ['original_request', 'client_message', 'meeting', 'call', 'other'],
    required: true,
  },
  text: { type: String, required: true },
  fidelity: {
    type: String,
    enum: ['verbatim', 'paraphrased'],
    required: true,
  },
  stakeholderId: { type: Schema.Types.ObjectId, ref: 'Stakeholder' },
  capturedAt: { type: Date },
  recordedByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  supersedesEvidenceId: { type: Schema.Types.ObjectId, ref: 'EvidenceRecord' },
}, {
  // No updatedAt - append-only
  timestamps: { createdAt: true, updatedAt: false },
});

evidenceRecordSchema.index({ projectId: 1, createdAt: 1 });

export const EvidenceRecord = mongoose.model<IEvidenceRecord>('EvidenceRecord', evidenceRecordSchema);
