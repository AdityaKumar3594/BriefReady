import mongoose, { Document, Schema } from 'mongoose';

export type BriefViewType = 'internal' | 'client';

export interface IBriefSection {
  key: string;
  title: string;
  content: string;
  order: number;
}

export interface IBriefDraft extends Document {
  projectId: mongoose.Types.ObjectId;
  analysisVersionId?: mongoose.Types.ObjectId;
  viewType: BriefViewType;
  sections: IBriefSection[];
  revision: number;
  createdBy: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const briefSectionSchema = new Schema<IBriefSection>({
  key: { type: String, required: true },
  title: { type: String, required: true },
  content: { type: String, default: '' },
  order: { type: Number, required: true },
}, { _id: false });

const briefDraftSchema = new Schema<IBriefDraft>({
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  analysisVersionId: { type: Schema.Types.ObjectId, ref: 'AnalysisVersion' },
  viewType: {
    type: String,
    enum: ['internal', 'client'],
    required: true,
  },
  sections: [briefSectionSchema],
  revision: { type: Number, default: 1 },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, {
  timestamps: true,
});

briefDraftSchema.index({ projectId: 1, viewType: 1 });

export const BriefDraft = mongoose.model<IBriefDraft>('BriefDraft', briefDraftSchema);
