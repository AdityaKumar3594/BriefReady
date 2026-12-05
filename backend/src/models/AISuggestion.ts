/**
 * AISuggestion — a proposed interpretation of an Unclear requirement.
 *
 * ADR invariants:
 *  - A suggestion is NEVER a confirmed requirement.
 *  - Accepting a suggestion creates a RequirementProposal (pending owner approval).
 *  - The original requirement and its evidence traces are never modified.
 *  - originalRequirementText is stored for display; it is not an evidence quote.
 */
import mongoose, { Document, Schema } from 'mongoose';

export type SuggestionReviewState = 'pending' | 'accepted' | 'rejected' | 'ask_client';

export interface IAISuggestion extends Document {
  projectId: mongoose.Types.ObjectId;
  requirementId: mongoose.Types.ObjectId;
  originalRequirementText: string;    // copy of req.text at generation time (display only)
  suggestedInterpretation: string;    // the proposed concrete interpretation
  explanation: string;                // why this interpretation was suggested
  assumptions: string[];              // explicit assumptions made by the model
  confidence: number;                 // 0–1 model-estimated confidence
  reviewState: SuggestionReviewState;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  reviewNote?: string;                // editor's note when accepting/rejecting
  resultingProposalId?: mongoose.Types.ObjectId;  // set when accepted
  createdAt: Date;
}

const aiSuggestionSchema = new Schema<IAISuggestion>({
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  requirementId: { type: Schema.Types.ObjectId, ref: 'Requirement', required: true },
  originalRequirementText: { type: String, required: true },
  suggestedInterpretation: { type: String, required: true },
  explanation: { type: String, required: true },
  assumptions: [{ type: String }],
  confidence: { type: Number, min: 0, max: 1, required: true },
  reviewState: {
    type: String,
    enum: ['pending', 'accepted', 'rejected', 'ask_client'],
    default: 'pending',
  },
  reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  reviewedAt: { type: Date },
  reviewNote: { type: String },
  resultingProposalId: { type: Schema.Types.ObjectId, ref: 'RequirementProposal' },
}, {
  timestamps: { createdAt: true, updatedAt: false },
});

aiSuggestionSchema.index({ projectId: 1, requirementId: 1 });
aiSuggestionSchema.index({ projectId: 1, reviewState: 1 });

export const AISuggestion = mongoose.model<IAISuggestion>('AISuggestion', aiSuggestionSchema);
