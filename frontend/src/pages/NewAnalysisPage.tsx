import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Shield, BarChart2, ChevronDown, AlertCircle, Loader2, Sparkles } from 'lucide-react';
import { workspaceApi, projectApi } from '@/lib/api';
import { Workspace } from '@/types';
import clsx from 'clsx';

const CATEGORIES = [
  'E-commerce',
  'Portfolio website',
  'SaaS',
  'Mobile app',
  'API',
  'Corporate website',
  'Marketplace',
  'Dashboard/Analytics tool',
  'Internal tool',
  'Other',
];

const MAX_REQUEST_CHARS = 50_000;
const MIN_REQUEST_CHARS = 10;

function ConfidencePill({ confidence }: { confidence: number }) {
  const pct = Math.round(confidence * 100);
  const color =
    pct >= 80 ? 'bg-confirmed-container text-confirmed-on-container' :
    pct >= 50 ? 'bg-unclear-container text-unclear-on-container' :
    'bg-missing-container text-missing-on-container';
  return (
    <span className={clsx('inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-xs', color)}>
      {pct}% confidence
    </span>
  );
}

export default function NewAnalysisPage() {
  const [title, setTitle] = useState('');
  const [originalRequest, setOriginalRequest] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [categoryConfidence, setCategoryConfidence] = useState<number | null>(null);
  const [categoryRationale, setCategoryRationale] = useState('');
  const [categoryDetecting, setCategoryDetecting] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [createdProjectId, setCreatedProjectId] = useState<string | null>(null);
  const [analysisRunning, setAnalysisRunning] = useState(false);
  const detectTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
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
  const aiEnabled = primaryWorkspace?.aiProcessingConsent?.enabled ?? false;

  // Auto-detect category when request text changes (debounced, only after project created)
  const triggerCategoryDetect = (projectId: string) => {
    if (detectTimeout.current) clearTimeout(detectTimeout.current);
    detectTimeout.current = setTimeout(async () => {
      setCategoryDetecting(true);
      try {
        const res = await projectApi.suggestCategory(projectId);
        const data = res.data as { suggestedCategory: string; confidence: number; rationale: string };
        setSelectedCategory(data.suggestedCategory);
        setCategoryConfidence(data.confidence);
        setCategoryRationale(data.rationale);
      } catch {
        // Category detection failure is non-fatal
      } finally {
        setCategoryDetecting(false);
      }
    }, 1200);
  };

  // Run category suggestion as the user types — only if AI is enabled and text is long enough
  useEffect(() => {
    if (!aiEnabled || originalRequest.length < 30 || !createdProjectId) return;
    triggerCategoryDetect(createdProjectId);
    return () => {
      if (detectTimeout.current) clearTimeout(detectTimeout.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [originalRequest, createdProjectId]);

  function validate(): boolean {
    const errors: Record<string, string> = {};
    const trimmed = originalRequest.trim();

    if (!title.trim()) errors.title = 'Project title is required.';
    if (title.trim().length > 200) errors.title = 'Title must be 200 characters or fewer.';
    if (!trimmed) errors.request = 'Request text is required.';
    else if (trimmed.length < MIN_REQUEST_CHARS)
      errors.request = `Request must be at least ${MIN_REQUEST_CHARS} characters.`;
    else if (originalRequest.length > MAX_REQUEST_CHARS)
      errors.request = `Request must be ${MAX_REQUEST_CHARS.toLocaleString()} characters or fewer.`;
    if (!primaryWorkspace) errors.workspace = 'No workspace found. Please refresh.';

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  // Step 1 — create project (stores immutable evidence record)
  const createMutation = useMutation({
    mutationFn: async () => {
      if (!validate()) throw new Error('Validation failed');
      const res = await projectApi.create({
        workspaceId: primaryWorkspace._id,
        title: title.trim(),
        originalRequest,
      });
      return res.data as { project: { _id: string } };
    },
    onSuccess: async (data) => {
      const projectId = data.project._id;
      setCreatedProjectId(projectId);

      if (!aiEnabled) {
        navigate(`/projects/${projectId}`);
        return;
      }

      // Step 2 — if AI enabled, suggest category then run full analysis
      setCreateLoading(false);
      setAnalysisRunning(true);

      try {
        // Suggest category
        try {
          const catRes = await projectApi.suggestCategory(projectId);
          const catData = catRes.data as { suggestedCategory: string; confidence: number; rationale: string };
          setSelectedCategory(catData.suggestedCategory);
          setCategoryConfidence(catData.confidence);
          setCategoryRationale(catData.rationale);

          // Auto-confirm if confidence is high
          if (catData.confidence >= 0.75) {
            await projectApi.confirmCategory(projectId, {
              confirmedCategory: catData.suggestedCategory,
              status: 'confirmed',
            });
          }
        } catch {
          // Non-fatal
        }

        // Run analysis
        await projectApi.analyse(projectId);
        navigate(`/projects/${projectId}`);
      } catch (err: unknown) {
        setAnalysisRunning(false);
        // Analysis failed but project was created — navigate anyway so user can retry
        const msg =
          err && typeof err === 'object' && 'response' in err
            ? (err as { response?: { data?: { error?: string } } }).response?.data?.error
            : undefined;
        setError(msg || 'Analysis failed. Your request was saved — you can retry from the project page.');
        navigate(`/projects/${projectId}`);
      }
    },
    onError: (err: unknown) => {
      setCreateLoading(false);
      if (err instanceof Error && err.message === 'Validation failed') return;
      const msg =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { error?: string } } }).response?.data?.error
          : undefined;
      setError(msg || 'Failed to create project. Please try again.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!validate()) return;
    setCreateLoading(true);
    createMutation.mutate();
  };

  const isLoading = createLoading || createMutation.isPending || analysisRunning;
  const charCount = originalRequest.length;
  const charOverLimit = charCount > MAX_REQUEST_CHARS;

  return (
    <div className="max-w-4xl mx-auto px-6 py-8">
      {/* Page header */}
      <header className="mb-8">
        <h1 className="text-headline-lg mb-1">New Requirement Analysis</h1>
        <p className="text-body-md text-on-surface-variant">
          Paste raw client emails, RFPs, or meeting notes. BriefReady extracts evidence-backed requirements without inventing assumptions.
        </p>
      </header>

      {/* Global error */}
      {error && (
        <div className="mb-6 flex items-start gap-3 p-4 rounded-lg bg-conflict-container text-conflict-on-container text-body-md">
          <AlertCircle size={18} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* AI disabled warning */}
      {!aiEnabled && primaryWorkspace && (
        <div className="mb-6 p-4 rounded-lg bg-unclear-container text-unclear-on-container text-body-sm">
          <strong>AI processing is disabled</strong> for this workspace. The workspace owner must enable it in{' '}
          <a href="/settings" className="underline">Settings</a> before running analysis. You can still create the project and run analysis later.
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="p-6 rounded-lg bg-surface-container-low border border-outline-variant flex flex-col gap-6">

          {/* Row 1 — Project name + category detection */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Project name */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="title" className="text-label-md text-on-surface">
                Project name
              </label>
              <input
                id="title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. E-commerce website for Acme Ltd"
                disabled={isLoading}
                className={clsx(
                  'px-3 py-2.5 rounded bg-surface-container-lowest border text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary',
                  fieldErrors.title ? 'border-conflict' : 'border-outline-variant',
                  isLoading && 'opacity-50 cursor-not-allowed'
                )}
              />
              {fieldErrors.title && (
                <p className="text-body-sm text-conflict">{fieldErrors.title}</p>
              )}
            </div>

            {/* Category */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="category" className="text-label-md text-on-surface">
                  Detected category
                </label>
                {categoryDetecting && (
                  <span className="flex items-center gap-1 text-body-sm text-on-surface-variant">
                    <Loader2 size={12} className="animate-spin" /> Detecting…
                  </span>
                )}
                {categoryConfidence !== null && !categoryDetecting && (
                  <ConfidencePill confidence={categoryConfidence} />
                )}
              </div>

              <div className="relative">
                <select
                  id="category"
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  disabled={isLoading}
                  className={clsx(
                    'w-full appearance-none px-3 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary',
                    isLoading && 'opacity-50 cursor-not-allowed'
                  )}
                >
                  <option value="">Select or auto-detect…</option>
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>{cat}{selectedCategory === cat && categoryConfidence !== null ? ' (suggested)' : ''}</option>
                  ))}
                </select>
                <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-on-surface-variant" />
              </div>

              {categoryRationale && !categoryDetecting && (
                <p className="text-body-sm text-on-surface-variant flex items-start gap-1">
                  <Sparkles size={12} className="shrink-0 mt-0.5 text-primary" />
                  {categoryRationale}
                </p>
              )}

              {!selectedCategory && originalRequest.length > 0 && aiEnabled && (
                <p className="text-body-sm text-on-surface-variant opacity-70">
                  Category will be auto-detected when analysis runs.
                </p>
              )}
            </div>
          </div>

          {/* Client request textarea */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="request" className="text-label-md text-on-surface">
                Client request text
              </label>
              <span className={clsx(
                'font-mono text-xs tabular-nums',
                charOverLimit ? 'text-conflict font-semibold' : 'text-on-surface-variant'
              )}>
                {charCount.toLocaleString()} / {MAX_REQUEST_CHARS.toLocaleString()} characters
              </span>
            </div>
            <textarea
              id="request"
              value={originalRequest}
              onChange={(e) => setOriginalRequest(e.target.value)}
              rows={12}
              disabled={isLoading}
              placeholder="Paste the client's original message, email, brief, or RFP here…"
              className={clsx(
                'w-full px-4 py-3 rounded bg-surface-container-lowest border text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary resize-y font-mono text-sm leading-relaxed',
                (fieldErrors.request || charOverLimit) ? 'border-conflict' : 'border-outline-variant',
                isLoading && 'opacity-50 cursor-not-allowed'
              )}
            />
            {fieldErrors.request && (
              <p className="text-body-sm text-conflict">{fieldErrors.request}</p>
            )}
            <p className="text-body-sm text-on-surface-variant">
              Original wording is preserved verbatim as an immutable evidence record. It will never be modified after creation.
            </p>
          </div>

          {/* Privacy notice + CTA */}
          <footer className="pt-4 border-t border-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="flex items-start gap-2 max-w-lg text-on-surface-variant">
              <Shield size={16} className="shrink-0 mt-0.5 text-outline" />
              <p className="text-body-sm">
                Privacy: Submitted text is processed by an external AI provider solely to extract requirements and is not used for model training. Credentials are stored server-side only.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                disabled={isLoading}
                className="px-4 py-2.5 rounded border border-outline text-on-surface-variant hover:bg-surface-container transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isLoading || charOverLimit || !primaryWorkspace}
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-primary-container text-on-surface font-medium rounded hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                {isLoading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    {analysisRunning ? 'Analysing request…' : 'Creating project…'}
                  </>
                ) : (
                  <>
                    <BarChart2 size={16} />
                    {aiEnabled ? 'Create and analyse' : 'Create project'}
                  </>
                )}
              </button>
            </div>
          </footer>
        </div>
      </form>

      {/* Analysis progress card */}
      {analysisRunning && (
        <div className="mt-6 p-5 rounded-lg bg-surface-container-low border border-primary flex items-start gap-4">
          <Loader2 size={20} className="animate-spin text-primary shrink-0 mt-0.5" />
          <div>
            <p className="text-label-lg text-on-surface">Extracting requirements and mapping character offsets…</p>
            <p className="text-body-sm text-on-surface-variant mt-0.5">
              Checking for contradictions and missing specifications
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
