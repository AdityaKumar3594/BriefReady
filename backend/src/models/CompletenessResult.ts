/**
 * CompletenessResult — the outcome of evaluating a domain checklist item
 * against the requirements extracted in a specific analysis version.
 *
 * A missing CompletenessResult does NOT mean the feature is required.
 * It is a gap-identification signal only.
 */
import mongoose, { Document, Schema } from 'mongoose';
import { CompletenessStatus } from '../services/ai/domainChecklists.js';

export interface ICompletenessResult extends Document {
  projectId: mongoose.Types.ObjectId;
  analysisVersionId: mongoose.Types.ObjectId;
  checklistItemKey: string;         // e.g. 'payment-provider'
  checklistCategory: string;        // e.g. 'E-commerce'
  evaluationStatus: CompletenessStatus;
  supportingRequirementIds: mongoose.Types.ObjectId[];
  explanation: string;
  notApplicableReason?: string;     // set when user marks N/A
  markedNotApplicableBy?: mongoose.Types.ObjectId;
  markedNotApplicableAt?: Date;
  createdAt: Date;
  updatedAt?: Date;
}

const completenessResultSchema = new Schema<ICompletenessResult>({
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  analysisVersionId: { type: Schema.Types.ObjectId, ref: 'AnalysisVersion', required: true },
  checklistItemKey: { type: String, required: true },
  checklistCategory: { type: String, required: true },
  evaluationStatus: {
    type: String,
    enum: ['satisfied', 'mentioned_unclear', 'in_conflict', 'missing', 'not_applicable'],
    required: true,
  },
  supportingRequirementIds: [{ type: Schema.Types.ObjectId, ref: 'Requirement' }],
  explanation: { type: String, required: true },
  notApplicableReason: { type: String },
  markedNotApplicableBy: { type: Schema.Types.ObjectId, ref: 'User' },
  markedNotApplicableAt: { type: Date },
}, {
  timestamps: { createdAt: true, updatedAt: true },
});

completenessResultSchema.index({ projectId: 1, analysisVersionId: 1 });
completenessResultSchema.index({ projectId: 1, checklistItemKey: 1 });

export const CompletenessResult = mongoose.model<ICompletenessResult>('CompletenessResult', completenessResultSchema);
