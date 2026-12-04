import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { workspaceApi, projectApi } from '@/lib/api';
import { Workspace } from '@/types';

export default function NewAnalysisPage() {
  const [title, setTitle] = useState('');
  const [originalRequest, setOriginalRequest] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const { data: workspacesData } = useQuery({
    queryKey: ['workspaces'],
    queryFn: async () => {
      const res = await workspaceApi.list();
      return res.data as { workspaces: Workspace[] };
    },
  });

  const workspaces = workspacesData?.workspaces || [];
  const primaryWorkspace = workspaces[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!primaryWorkspace) {
      setError('No workspace found');
      return;
    }

    setError('');
    setLoading(true);

    try {
      const res = await projectApi.create({
        workspaceId: primaryWorkspace._id,
        title,
        originalRequest,
      });
      navigate(`/projects/${res.data.project._id}`);
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'response' in err) {
        const response = (err as { response: { data?: { error?: string } } }).response;
        setError(response.data?.error || 'Failed to create project');
      } else {
        setError('Failed to create project');
      }
    } finally {
      setLoading(false);
    }
  };

  const charCount = originalRequest.length;

  return (
    <div className="max-w-3xl mx-auto px-8 py-8">
      <div className="mb-8">
        <h1 className="text-headline-lg mb-2">New analysis</h1>
        <p className="text-body-md text-on-surface-variant">
          Paste a client request to extract atomic requirements with evidence.
        </p>
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-lg bg-conflict-container text-conflict-on-container text-body-md">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label htmlFor="title" className="block text-label-lg mb-2">
            Project title
          </label>
          <input
            type="text"
            id="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            placeholder="e.g. E-commerce website for Acme Ltd"
            className="w-full px-4 py-3 rounded-lg bg-surface-container border border-outline text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div>
          <div className="flex justify-between items-center mb-2">
            <label htmlFor="request" className="text-label-lg">
              Client request
            </label>
            <span className="text-body-sm text-on-surface-variant tabular-nums">
              {charCount.toLocaleString()} characters
            </span>
          </div>
          <textarea
            id="request"
            value={originalRequest}
            onChange={(e) => setOriginalRequest(e.target.value)}
            required
            rows={12}
            placeholder="Paste the client's original message, email, or brief here…"
            className="w-full px-4 py-3 rounded-lg bg-surface-container border border-outline text-on-surface focus:outline-none focus:ring-2 focus:ring-primary resize-y font-mono text-sm"
          />
          <p className="text-body-sm text-on-surface-variant mt-2">
            This text is stored as an immutable evidence record. It will not be modified after creation.
          </p>
        </div>

        {!primaryWorkspace?.aiProcessingConsent?.enabled && primaryWorkspace && (
          <div className="p-4 rounded-lg bg-unclear-container text-unclear-on-container text-body-sm">
            <strong>AI processing is disabled</strong> for this workspace. The workspace owner must enable it in Settings before running analysis.
          </div>
        )}

        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="px-5 py-2.5 rounded border border-outline text-on-surface-variant hover:bg-surface-container transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading || !primaryWorkspace}
            className="flex-1 py-2.5 bg-primary-container text-on-surface font-medium rounded hover:bg-primary/80 transition-colors disabled:opacity-50"
          >
            {loading ? 'Creating project…' : 'Create project and analyse'}
          </button>
        </div>
      </form>
    </div>
  );
}
