import mongoose, { Document, Schema } from 'mongoose';

export interface IStakeholder extends Document {
  workspaceId: mongoose.Types.ObjectId;
  projectId: mongoose.Types.ObjectId;
  nameOrIdentifier: string;
  role: string;
  organisation?: string;
  authorityLevel?: string;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
}

const stakeholderSchema = new Schema<IStakeholder>({
  workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true },
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  nameOrIdentifier: { type: String, required: true, trim: true },
  role: { type: String, required: true, trim: true },
  organisation: { type: String, trim: true },
  authorityLevel: { type: String, trim: true },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, {
  timestamps: { createdAt: true, updatedAt: false },
});

stakeholderSchema.index({ projectId: 1 });

export const Stakeholder = mongoose.model<IStakeholder>('Stakeholder', stakeholderSchema);
