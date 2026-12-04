import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { workspaceApi } from '@/lib/api';
import { Workspace } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import { Users } from 'lucide-react';

export default function SettingsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: workspacesData } = useQuery({
    queryKey: ['workspaces'],
    queryFn: async () => {
      const res = await workspaceApi.list();
      return res.data as { workspaces: Workspace[] };
    },
  });

  const workspaces = workspacesData?.workspaces || [];

  const consentMutation = useMutation({
    mutationFn: async ({ workspaceId, enabled }: { workspaceId: string; enabled: boolean }) => {
      await workspaceApi.updateConsent(workspaceId, { enabled });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['workspaces'] }),
  });

  return (
    <div className="max-w-2xl mx-auto px-6 py-8">
      <h1 className="text-headline-lg mb-8">Settings</h1>

      {/* Account */}
      <section className="mb-8">
        <h2 className="text-headline-sm mb-4">Account</h2>
        <div className="p-5 bg-surface-container border border-outline-variant rounded-lg">
          <p className="text-body-md font-medium">{user?.displayName}</p>
          <p className="text-body-md text-on-surface-variant">{user?.email}</p>
        </div>
      </section>

      {/* Workspaces */}
      <section className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-headline-sm">Workspaces</h2>
        </div>
        <div className="space-y-3">
          {workspaces.map((ws) => {
            const isOwner = ws.members.find((m) => m.userId === user?.id && m.role === 'owner');
            return (
              <div key={ws._id} className="p-5 bg-surface-container border border-outline-variant rounded-lg">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-body-md font-medium">{ws.name}</p>
                    <p className="text-body-sm text-on-surface-variant capitalize">{ws.type} workspace</p>
                  </div>
                  {ws.type === 'team' && (
                    <Link
                      to={`/workspace/${ws._id}/team`}
                      className="flex items-center gap-1.5 text-label-md text-primary hover:underline"
                    >
                      <Users size={14} />
                      Manage team
                    </Link>
                  )}
                </div>

                {isOwner && (
                  <div className="mt-4 pt-4 border-t border-outline-variant">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-label-lg">AI processing</p>
                        <p className="text-body-sm text-on-surface-variant">
                          {ws.aiProcessingConsent.enabled ? 'Enabled' : 'Disabled'}
                        </p>
                      </div>
                      <button
                        onClick={() => consentMutation.mutate({ workspaceId: ws._id, enabled: !ws.aiProcessingConsent.enabled })}
                        className={`px-4 py-2 rounded text-label-md font-medium ${
                          ws.aiProcessingConsent.enabled
                            ? 'bg-conflict-container text-conflict-on-container'
                            : 'bg-confirmed-container text-confirmed-on-container'
                        }`}
                      >
                        {ws.aiProcessingConsent.enabled ? 'Disable' : 'Enable'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
