import mongoose, { Document, Schema } from 'mongoose';

export type WorkspaceType = 'personal' | 'team';
export type WorkspaceMemberRole = 'owner' | 'editor' | 'viewer';
export type MemberStatus = 'active' | 'invited' | 'removed';

export interface IAiProcessingConsent {
  enabled: boolean;
  consentVersion: string;
  acceptedByUserId?: mongoose.Types.ObjectId;
  acceptedAt?: Date;
}

export interface IWorkspaceMember {
  userId: mongoose.Types.ObjectId;
  role: WorkspaceMemberRole;
  status: MemberStatus;
  joinedAt: Date;
}

export interface IWorkspace extends Document {
  name: string;
  type: WorkspaceType;
  ownerUserId: mongoose.Types.ObjectId;
  members: IWorkspaceMember[];
  aiProcessingConsent: IAiProcessingConsent;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
}

const workspaceMemberSchema = new Schema<IWorkspaceMember>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  role: {
    type: String,
    enum: ['owner', 'editor', 'viewer'],
    required: true,
  },
  status: {
    type: String,
    enum: ['active', 'invited', 'removed'],
    default: 'active',
  },
  joinedAt: { type: Date, default: Date.now },
}, { _id: false });

const aiProcessingConsentSchema = new Schema<IAiProcessingConsent>({
  enabled: { type: Boolean, default: false },
  consentVersion: { type: String, default: 'v1.0' },
  acceptedByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
  acceptedAt: { type: Date },
}, { _id: false });

const workspaceSchema = new Schema<IWorkspace>({
  name: { type: String, required: true, trim: true },
  type: {
    type: String,
    enum: ['personal', 'team'],
    required: true,
  },
  ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  members: [workspaceMemberSchema],
  aiProcessingConsent: {
    type: aiProcessingConsentSchema,
    default: () => ({ enabled: false, consentVersion: 'v1.0' }),
  },
  revision: { type: Number, default: 1 },
}, {
  timestamps: true,
});

workspaceSchema.index({ ownerUserId: 1 });
workspaceSchema.index({ 'members.userId': 1 });

export const Workspace = mongoose.model<IWorkspace>('Workspace', workspaceSchema);
