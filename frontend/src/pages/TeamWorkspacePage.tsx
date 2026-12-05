import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Users, UserPlus, Trash2, Loader2 } from 'lucide-react';
import { workspaceApi } from '@/lib/api';
import { WorkspaceMember } from '@/types';
import { useAuth } from '@/contexts/AuthContext';

interface MemberWithName extends WorkspaceMember {
  email?: string | null;
  displayName?: string | null;
}

interface WorkspaceDetail {
  _id: string;
  name: string;
  type: string;
  ownerUserId: string;
  aiProcessingConsent: { enabled: boolean; consentVersion: string; acceptedAt?: string };
  revision: number;
}

export default function TeamWorkspacePage() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const { data: wsData } = useQuery({
    queryKey: ['workspace', workspaceId],
    queryFn: async () => {
      const res = await workspaceApi.get(workspaceId!);
      return res.data as { workspace: WorkspaceDetail };
    },
    enabled: !!workspaceId,
  });

  // Fetch members with display names from the dedicated endpoint
  const { data: membersData } = useQuery({
    queryKey: ['workspace-members', workspaceId],
    queryFn: async () => {
      const res = await workspaceApi.getMembers(workspaceId!);
      return res.data as { members: MemberWithName[] };
    },
    enabled: !!workspaceId,
  });

  const consentMutation = useMutation({
    mutationFn: async (enabled: boolean) => {
      await workspaceApi.updateConsent(workspaceId!, { enabled });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspace', workspaceId] });
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: async (userId: string) => {
      await workspaceApi.removeMember(workspaceId!, userId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspace-members', workspaceId] });
      queryClient.invalidateQueries({ queryKey: ['workspace', workspaceId] });
    },
  });

  const workspace = wsData?.workspace;
  const members = membersData?.members ?? [];
  const isOwner = workspace?.ownerUserId === user?.id;

  return (
    <div className="max-w-3xl mx-auto px-6 py-6">
      <div className="flex items-center gap-4 mb-8">
        <Link to="/dashboard" className="p-2 rounded hover:bg-surface-container text-on-surface-variant">
          <ArrowLeft size={18} />
        </Link>
        <div>
          <h1 className="text-headline-lg">{workspace?.name || 'Workspace'}</h1>
          <p className="text-body-sm text-on-surface-variant capitalize">{workspace?.type} workspace</p>
        </div>
      </div>

      {/* Members */}
      <section className="mb-8">
        <h2 className="text-headline-sm mb-4 flex items-center gap-2">
          <Users size={18} />
          Members
        </h2>
        {members.length > 0 ? (
          <div className="space-y-2">
            {members.map((member) => (
              <div key={String(member.userId)} className="flex items-center justify-between p-4 bg-surface-container border border-outline-variant rounded-lg">
                <div>
                  <p className="text-body-md font-medium">
                    {member.displayName || member.email || String(member.userId)}
                  </p>
                  {member.email && member.displayName && (
                    <p className="text-body-sm text-on-surface-variant">{member.email}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-label-md px-2.5 py-1 rounded-full capitalize ${
                    member.role === 'owner' ? 'bg-primary-container text-on-surface' :
                    member.role === 'editor' ? 'bg-ai-suggestion-container text-ai-suggestion-on-container' :
                    'bg-missing-container text-missing-on-container'
                  }`}>
                    {member.role}
                  </span>
                  {isOwner && member.role !== 'owner' && (
                    <button
                      onClick={() => removeMemberMutation.mutate(String(member.userId))}
                      disabled={removeMemberMutation.isPending}
                      className="p-1.5 rounded text-on-surface-variant hover:text-conflict hover:bg-conflict-container transition-colors disabled:opacity-50"
                      title="Remove member"
                    >
                      {removeMemberMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-body-md text-on-surface-variant">No members found.</p>
        )}
        {isOwner && (
          <p className="mt-3 text-body-sm text-on-surface-variant flex items-center gap-1.5">
            <UserPlus size={14} />
            To add a member, use the API: <code className="bg-surface-container px-1 rounded">POST /api/workspaces/{workspaceId}/members</code> with their email address.
          </p>
        )}
      </section>

      {/* AI Processing Consent */}
      <section>
        <h2 className="text-headline-sm mb-4">AI processing consent</h2>
        <div className="p-5 bg-surface-container border border-outline-variant rounded-lg">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-body-md font-medium">
                {workspace?.aiProcessingConsent?.enabled ? 'AI processing enabled' : 'AI processing disabled'}
              </p>
              <p className="text-body-sm text-on-surface-variant mt-1">
                {workspace?.aiProcessingConsent?.enabled
                  ? 'Project content is sent to the configured AI provider for analysis. Revoking consent blocks future AI requests.'
                  : 'Enable AI processing to allow the AI provider to analyse project requests and extract requirements.'}
              </p>
              {workspace?.aiProcessingConsent?.acceptedAt && (
                <p className="text-body-sm text-on-surface-variant mt-1">
                  Enabled on {new Date(workspace.aiProcessingConsent.acceptedAt).toLocaleDateString()}
                </p>
              )}
            </div>
            {isOwner && (
              <button
                onClick={() => consentMutation.mutate(!workspace?.aiProcessingConsent?.enabled)}
                disabled={consentMutation.isPending}
                className={`shrink-0 px-4 py-2 rounded font-medium text-label-lg ${
                  workspace?.aiProcessingConsent?.enabled
                    ? 'bg-conflict-container text-conflict-on-container hover:opacity-90'
                    : 'bg-confirmed-container text-confirmed-on-container hover:opacity-90'
                }`}
              >
                {consentMutation.isPending
                  ? 'Updating…'
                  : workspace?.aiProcessingConsent?.enabled
                  ? 'Revoke consent'
                  : 'Enable AI processing'}
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
