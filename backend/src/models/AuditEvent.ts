import mongoose, { Document, Schema } from 'mongoose';

export interface IAuditEvent extends Document {
  workspaceId: mongoose.Types.ObjectId;
  projectId?: mongoose.Types.ObjectId;
  actorUserId: mongoose.Types.ObjectId;
  eventType: string;
  targetType: string;
  targetId?: mongoose.Types.ObjectId;
  changeMetadata?: Record<string, any>;
  createdAt: Date;
}

const auditEventSchema = new Schema<IAuditEvent>({
  workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true },
  projectId: { type: Schema.Types.ObjectId, ref: 'Project' },
  actorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  eventType: { type: String, required: true },
  targetType: { type: String, required: true },
  targetId: { type: Schema.Types.ObjectId },
  changeMetadata: { type: Schema.Types.Mixed },
}, {
  timestamps: { createdAt: true, updatedAt: false },
});

auditEventSchema.index({ workspaceId: 1, createdAt: -1 });
auditEventSchema.index({ projectId: 1, createdAt: -1 });

export const AuditEvent = mongoose.model<IAuditEvent>('AuditEvent', auditEventSchema);
