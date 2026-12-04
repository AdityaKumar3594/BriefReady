import mongoose, { Document, Schema } from 'mongoose';

export type ProposalStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn';

export interface IRequirementProposal extends Document {
  baseRequirementId: mongoose.Types.ObjectId;
  projectId: mongoose.Types.ObjectId;
  proposedValue: string;
  reason: string;
  createdBy: mongoose.Types.ObjectId;
  supportingEvidenceRecordIds: mongoose.Types.ObjectId[];
  status: ProposalStatus;
  approvedByOwnerId?: mongoose.Types.ObjectId;
  approvedAt?: Date;
  resultingRequirementId?: mongoose.Types.ObjectId;
  createdAt: Date;
}

const requirementProposalSchema = new Schema<IRequirementProposal>({
  baseRequirementId: { type: Schema.Types.ObjectId, ref: 'Requirement', required: true },
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  proposedValue: { type: String, required: true },
  reason: { type: String, required: true },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  supportingEvidenceRecordIds: [{ type: Schema.Types.ObjectId, ref: 'EvidenceRecord' }],
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'withdrawn'],
    default: 'pending',
  },
  approvedByOwnerId: { type: Schema.Types.ObjectId, ref: 'User' },
  approvedAt: { type: Date },
  resultingRequirementId: { type: Schema.Types.ObjectId, ref: 'Requirement' },
}, {
  timestamps: { createdAt: true, updatedAt: false },
});

requirementProposalSchema.index({ projectId: 1, status: 1 });

export const RequirementProposal = mongoose.model<IRequirementProposal>('RequirementProposal', requirementProposalSchema);
