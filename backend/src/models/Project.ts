import mongoose, { Document, Schema } from 'mongoose';

export type CategoryStatus = 'pending' | 'confirmed' | 'needs_clarification';

export interface IProject extends Document {
  workspaceId: mongoose.Types.ObjectId;
  title: string;
  createdBy: mongoose.Types.ObjectId;
  categorySuggestion?: string;
  categoryConfidence?: number;
  categoryRationale?: string;
  categoryStatus: CategoryStatus;
  confirmedCategory?: string;
  currentAnalysisVersionId?: mongoose.Types.ObjectId;
  /**
   * True when new evidence has been added after the last successful analysis.
   * Cleared by a successful reanalysis. Derived from evidence changes, not from
   * comparing evidenceRecordIds snapshots, so it is a soft hint for the UI.
   */
  analysisStale: boolean;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const projectSchema = new Schema<IProject>({
  workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true },
  title: { type: String, required: true, trim: true },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  categorySuggestion: { type: String, trim: true },
  categoryConfidence: { type: Number, min: 0, max: 1 },
  categoryRationale: { type: String },
  categoryStatus: {
    type: String,
    enum: ['pending', 'confirmed', 'needs_clarification'],
    default: 'pending',
  },
  confirmedCategory: { type: String, trim: true },
  currentAnalysisVersionId: { type: Schema.Types.ObjectId, ref: 'AnalysisVersion' },
  analysisStale: { type: Boolean, default: false },
  revision: { type: Number, default: 1 },
  deletedAt: { type: Date },
}, {
  timestamps: true,
});

projectSchema.index({ workspaceId: 1, createdAt: -1 });
projectSchema.index({ createdBy: 1 });

export const Project = mongoose.model<IProject>('Project', projectSchema);
