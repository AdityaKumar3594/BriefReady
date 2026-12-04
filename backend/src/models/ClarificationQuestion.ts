import mongoose, { Document, Schema } from 'mongoose';

export type QuestionPriority = 'blocker' | 'important' | 'optional';
export type QuestionStatus = 'open' | 'answered' | 'resolved' | 'dismissed';

export interface IClarificationQuestion extends Document {
  projectId: mongoose.Types.ObjectId;
  questionText: string;
  linkedRequirementIds: mongoose.Types.ObjectId[];
  conflictGroupId?: mongoose.Types.ObjectId;
  priority: QuestionPriority;
  priorityReason: string;
  status: QuestionStatus;
  createdAt: Date;
}

const clarificationQuestionSchema = new Schema<IClarificationQuestion>({
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  questionText: { type: String, required: true },
  linkedRequirementIds: [{ type: Schema.Types.ObjectId, ref: 'Requirement' }],
  conflictGroupId: { type: Schema.Types.ObjectId, ref: 'ConflictGroup' },
  priority: {
    type: String,
    enum: ['blocker', 'important', 'optional'],
    required: true,
  },
  priorityReason: { type: String, required: true },
  status: {
    type: String,
    enum: ['open', 'answered', 'resolved', 'dismissed'],
    default: 'open',
  },
}, {
  timestamps: { createdAt: true, updatedAt: false },
});

clarificationQuestionSchema.index({ projectId: 1, priority: 1 });

export const ClarificationQuestion = mongoose.model<IClarificationQuestion>('ClarificationQuestion', clarificationQuestionSchema);
