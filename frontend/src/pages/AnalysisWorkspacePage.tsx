import { useState, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Play, FileText, AlertTriangle, CheckCircle, HelpCircle,
  ChevronDown, ChevronUp, Copy, Check, Loader2, Sparkles,
} from 'lucide-react';
import { projectApi } from '@/lib/api';
import {
  Project, Requirement, ClarificationQuestion, EvidenceRecord, CompletenessSummary,
} from '@/types';
import { StatusBadge, PriorityBadge } from '@/components/ui/StatusBadge';
import clsx from 'clsx';

// ─── Types ───────────────────────────────────────────────────────────────────

interface PopulatedConflict {
  _id: string;
  explanation: string;
  resolutionStatus: 'unresolved' | 'resolved';
  memberRequirements?: Array<{
    _id: string;
    text: string;
    status: string;
    evidenceTraces: Array<{ evidenceQuote: string; startOffset: number; endOffset: number }>;
    classificationReason: string;
  }>;
}

// ─── Evidence highlight helpers ──────────────────────────────────────────────

interface HighlightSpan {
  text: string;
  highlighted: boolean;
  status?: Requirement['status'];
}

function buildHighlightedSegments(
  sourceText: string,
  requirements: Requirement[]
): HighlightSpan[] {
  // Collect all validated spans
  type Span = { start: number; end: number; status: Requirement['status'] };
  const spans: Span[] = [];

  for (const req of requirements) {
    if (req.status === 'missing') continue;
    for (const trace of req.evidenceTraces ?? []) {
      const { startOffset, endOffset } = trace;
      if (
        typeof startOffset === 'number' &&
        typeof endOffset === 'number' &&
        startOffset >= 0 &&
        endOffset <= sourceText.length &&
        startOffset < endOffset
      ) {
        spans.push({ start: startOffset, end: endOffset, status: req.status });
      }
    }
  }

  if (spans.length === 0) return [{ text: sourceText, highlighted: false }];

  // Sort and merge overlapping spans (keep highest-priority status on overlap)
  spans.sort((a, b) => a.start - b.start || a.end - b.end);

  const merged: Span[] = [];
  for (const span of spans) {
    const last = merged[merged.length - 1];
    if (last && span.start < last.end) {
      last.end = Math.max(last.end, span.end);
      // conflict > unclear > confirmed for overlap priority
      const priority: Record<string, number> = { conflict: 3, unclear: 2, confirmed: 1, missing: 0 };
      if ((priority[span.status] ?? 0) > (priority[last.status] ?? 0)) {
        last.status = span.status;
      }
    } else {
      merged.push({ ...span });
    }
  }

  // Build segments
  const segments: HighlightSpan[] = [];
  let cursor = 0;
  for (const span of merged) {
    if (span.start > cursor) {
      segments.push({ text: sourceText.slice(cursor, span.start), highlighted: false });
    }
    segments.push({
      text: sourceText.slice(span.start, span.end),
      highlighted: true,
      status: span.status,
    });
    cursor = span.end;
  }
  if (cursor < sourceText.length) {
    segments.push({ text: sourceText.slice(cursor), highlighted: false });
  }
  return segments;
}

// ─── Sub-components ──────────────────────────────────────────────────────────

function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="flex items-center gap-1 px-2 py-1 text-label-sm border border-outline-variant rounded hover:bg-surface-container transition-colors"
    >
      {copied ? <Check size={12} className="text-confirmed" /> : <Copy size={12} />}
      {copied ? 'Copied' : label}
    </button>
  );
}

function HighlightedSource({
  sourceText,
  requirements,
}: {
  sourceText: string;
  requirements: Requirement[];
}) {
  const segments = useMemo(
    () => buildHighlightedSegments(sourceText, requirements),
    [sourceText, requirements]
  );

  return (
    <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed break-words">
      {segments.map((seg, i) =>
        seg.highlighted ? (
          <mark
            key={i}
            className={clsx(
              'rounded-sm px-0.5',
              seg.status === 'confirmed' && 'bg-confirmed-container/60 text-confirmed-on-container',
              seg.status === 'unclear' && 'bg-unclear-container/60 text-unclear-on-container',
              seg.status === 'conflict' && 'bg-conflict-container/60 text-conflict-on-container',
            )}
          >
            {seg.text}
          </mark>
        ) : (
          <span key={i}>{seg.text}</span>
        )
      )}
    </pre>
  );
}

function RequirementCard({ req }: { req: Requirement }) {
  const [showTrace, setShowTrace] = useState(false);

  return (
    <div
      className={clsx(
        'p-4 rounded-lg border',
        req.status === 'confirmed' && 'border-confirmed/30 bg-confirmed-container/20',
        req.status === 'unclear' && 'border-unclear/30 bg-unclear-container/20',
        req.status === 'conflict' && 'border-conflict/30 bg-conflict-container/20',
        req.status === 'missing' && 'border-missing/30 bg-missing-container/20',
      )}
    >
      <div className="flex items-start justify-between gap-3 mb-2">
        <StatusBadge status={req.status} size="sm" />
        {req.requirementType && (
          <span className="text-label-sm text-on-surface-variant border border-outline-variant rounded px-1.5 py-0.5">
            {req.requirementType}
          </span>
        )}
      </div>

      <p className="text-body-md mt-1">{req.text}</p>

      {req.classificationReason && (
        <p className="text-body-sm text-on-surface-variant mt-2 italic">{req.classificationReason}</p>
      )}

      {/* Evidence traces for confirmed/unclear/conflict */}
      {(req.status === 'confirmed' || req.status === 'unclear' || req.status === 'conflict') &&
        req.evidenceTraces.length > 0 && (
          <div className="mt-3">
            <button
              onClick={() => setShowTrace(!showTrace)}
              className="flex items-center gap-1 text-body-sm text-primary hover:underline"
            >
              {showTrace ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              {showTrace ? 'Hide' : 'Show'} source evidence
            </button>
            {showTrace && (
              <div className="mt-2 space-y-2">
                {req.evidenceTraces.map((trace, i) => (
                  <div key={i} className="bg-surface-container rounded p-2 border border-outline-variant/50">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-mono text-xs text-on-surface-variant">
                        chars [{trace.startOffset}–{trace.endOffset}]
                      </span>
                      <CopyButton text={trace.evidenceQuote} label="Copy" />
                    </div>
                    <blockquote className="font-mono text-xs text-on-surface leading-relaxed border-l-2 border-primary pl-2 mt-1">
                      "{trace.evidenceQuote}"
                    </blockquote>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      {/* Missing — no fabricated evidence */}
      {req.status === 'missing' && (
        <p className="text-body-sm text-missing mt-2">
          Not stated in the original request — no source evidence exists.
        </p>
      )}
    </div>
  );
}

// ─── Main page ───────────────────────────────────────────────────────────────

const AVAILABLE_CATEGORIES = [
  'E-commerce', 'Portfolio website', 'SaaS', 'Mobile app', 'API',
  'Corporate website', 'Marketplace', 'Dashboard/Analytics tool', 'Internal tool', 'Other',
];

export default function AnalysisWorkspacePage() {
  const { projectId } = useParams<{ projectId: string }>();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'requirements' | 'questions' | 'conflicts'>('requirements');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [analysisError, setAnalysisError] = useState('');
  const [categoryEdit, setCategoryEdit] = useState(false);
  const [categoryValue, setCategoryValue] = useState('');

  // ── Data fetching ──────────────────────────────────────────────────────────
  const { data: projectData } = useQuery({
    queryKey: ['project', projectId],
    queryFn: async () => {
      const res = await projectApi.get(projectId!);
      return res.data as { project: Project; role: string };
    },
    enabled: !!projectId,
  });

  const { data: evidenceData } = useQuery({
    queryKey: ['evidence', projectId],
    queryFn: async () => {
      const res = await projectApi.getEvidence(projectId!);
      return res.data as { evidenceRecords: EvidenceRecord[] };
    },
    enabled: !!projectId,
  });

  const { data: requirementsData } = useQuery({
    queryKey: ['requirements', projectId],
    queryFn: async () => {
      const res = await projectApi.getRequirements(projectId!);
      return res.data as { requirements: Requirement[] };
    },
    enabled: !!projectId,
  });

  const { data: questionsData } = useQuery({
    queryKey: ['questions', projectId],
    queryFn: async () => {
      const res = await projectApi.getQuestions(projectId!);
      return res.data as { questions: ClarificationQuestion[] };
    },
    enabled: !!projectId,
  });

  const { data: conflictsData } = useQuery({
    queryKey: ['conflicts', projectId],
    queryFn: async () => {
      const res = await projectApi.getConflicts(projectId!);
      return res.data as { conflicts: PopulatedConflict[] };
    },
    enabled: !!projectId,
  });

  // Phase 3: completeness summary
  const { data: completenessData } = useQuery({
    queryKey: ['completeness', projectId],
    queryFn: async () => {
      const res = await projectApi.getCompleteness(projectId!);
      return res.data as { summary: CompletenessSummary; results: unknown[] };
    },
    enabled: !!projectId,
  });

  // ── Mutations ──────────────────────────────────────────────────────────────
  const analyseMutation = useMutation({
    mutationFn: async () => {
      setAnalysisError('');
      const res = await projectApi.analyse(projectId!);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      queryClient.invalidateQueries({ queryKey: ['requirements', projectId] });
      queryClient.invalidateQueries({ queryKey: ['questions', projectId] });
      queryClient.invalidateQueries({ queryKey: ['conflicts', projectId] });
    },
    onError: (err: unknown) => {
      if (err && typeof err === 'object' && 'response' in err) {
        const response = (err as { response: { data?: { error?: string } } }).response;
        setAnalysisError(response.data?.error || 'Analysis failed');
      } else {
        setAnalysisError('Analysis failed');
      }
    },
  });

  const confirmCategoryMutation = useMutation({
    mutationFn: async ({ category, status }: { category: string; status: 'confirmed' | 'needs_clarification' }) => {
      // Try the new PATCH /category first, fall back to old route
      try {
        const res = await projectApi.updateCategory(projectId!, {
          confirmedCategory: category,
          status,
        });
        return res.data;
      } catch {
        const res = await projectApi.confirmCategory(projectId!, {
          confirmedCategory: category,
          status,
        });
        return res.data;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      setCategoryEdit(false);
    },
  });

  // ── Derived data ───────────────────────────────────────────────────────────
  const navigate = useNavigate();
  const project = projectData?.project;
  const role = projectData?.role;
  const requirements = requirementsData?.requirements ?? [];
  const questions = questionsData?.questions ?? [];
  const conflicts = conflictsData?.conflicts ?? [];
  const completeness = completenessData?.summary;
  const originalEvidence = evidenceData?.evidenceRecords?.find(
    (r) => r.sourceType === 'original_request'
  );

  const unclearCount = requirements.filter((r) => r.status === 'unclear').length;
  const openQuestionsCount = questions.filter((q) => q.status === 'open').length;

  const statuses = ['confirmed', 'unclear', 'conflict', 'missing'] as const;
  const counts = {
    confirmed: requirements.filter((r) => r.status === 'confirmed').length,
    unclear: requirements.filter((r) => r.status === 'unclear').length,
    conflict: requirements.filter((r) => r.status === 'conflict').length,
    missing: requirements.filter((r) => r.status === 'missing').length,
  };

  const filteredRequirements =
    filterStatus === 'all'
      ? requirements
      : requirements.filter((r) => r.status === filterStatus);

  const copyQuestions = () => {
    const text = questions
      .map((q) => `[${q.priority.toUpperCase()}] ${q.questionText}`)
      .join('\n');
    navigator.clipboard.writeText(text);
  };

  if (!project) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex items-center gap-2 text-on-surface-variant">
          <Loader2 size={18} className="animate-spin" /> Loading project…
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* ── Top bar ── */}
      <header className="px-6 py-4 border-b border-outline-variant bg-surface-container-low shrink-0">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-headline-md">{project.title}</h1>
            <div className="flex items-center gap-3 mt-1 text-body-sm text-on-surface-variant">
              {project.confirmedCategory && (
                <span className="bg-surface-container px-2 py-0.5 rounded">{project.confirmedCategory}</span>
              )}
              {project.categorySuggestion && !project.confirmedCategory && (
                <span className="text-on-surface-variant">Suggested: {project.categorySuggestion}</span>
              )}
              <span>•</span>
              <span>v{project.revision}</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {role !== 'viewer' && (
              <button
                onClick={() => analyseMutation.mutate()}
                disabled={analyseMutation.isPending}
                className="flex items-center gap-2 px-4 py-2 bg-primary-container text-on-surface font-medium rounded hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                {analyseMutation.isPending ? (
                  <><Loader2 size={15} className="animate-spin" /> Analysing…</>
                ) : (
                  <><Play size={15} /> {requirements.length > 0 ? 'Reanalyse' : 'Analyse request'}</>
                )}
              </button>
            )}
            <Link
              to={`/projects/${projectId}/brief`}
              className="flex items-center gap-2 px-4 py-2 border border-outline text-on-surface-variant rounded hover:bg-surface-container transition-colors"
            >
              <FileText size={15} />
              View brief
            </Link>
          </div>
        </div>
      </header>

      {/* ── Phase 3 Sub-navigation ── */}
      <nav className="px-6 py-2 bg-surface-container-low border-b border-outline-variant shrink-0 flex flex-wrap items-center gap-1">
        <span className="font-label text-label-sm text-on-surface px-3 py-1 rounded bg-surface-container-high">
          Analysis Workspace
        </span>
        <button
          onClick={() => navigate(`/projects/${projectId}/suggestions`)}
          className="flex items-center gap-1.5 px-3 py-1 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container text-label-md transition-colors"
        >
          AI Review
          {unclearCount > 0 && (
            <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-unclear-container text-unclear-on-container text-label-sm font-medium">
              {unclearCount}
            </span>
          )}
        </button>
        <button
          onClick={() => navigate(`/projects/${projectId}/questions`)}
          className="flex items-center gap-1.5 px-3 py-1 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container text-label-md transition-colors"
        >
          Client Questions
          {openQuestionsCount > 0 && (
            <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-missing-container text-missing-on-container text-label-sm font-medium">
              {openQuestionsCount}
            </span>
          )}
        </button>
        <Link
          to={`/projects/${projectId}/brief`}
          className="px-3 py-1 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container text-label-md transition-colors"
        >
          Project Brief
        </Link>
        <Link
          to={`/projects/${projectId}/history`}
          className="px-3 py-1 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container text-label-md transition-colors"
        >
          History
        </Link>
      </nav>

      {/* ── Phase 3 Completeness summary bar ── */}
      {completeness && completeness.total > 0 && (
        <div className="px-6 py-2 bg-surface-container shrink-0 border-b border-outline-variant flex flex-wrap items-center gap-3 text-label-sm">
          <span className="text-on-surface-variant font-medium">Checklist:</span>
          {completeness.satisfied > 0 && (
            <span className="flex items-center gap-1 text-confirmed">
              <CheckCircle size={12} /> {completeness.satisfied} addressed
            </span>
          )}
          {completeness.mentioned_unclear > 0 && (
            <span className="flex items-center gap-1 text-unclear">
              <HelpCircle size={12} /> {completeness.mentioned_unclear} unclear
            </span>
          )}
          {completeness.in_conflict > 0 && (
            <span className="flex items-center gap-1 text-conflict">
              <AlertTriangle size={12} /> {completeness.in_conflict} conflicting
            </span>
          )}
          {completeness.missing > 0 && (
            <span className="flex items-center gap-1 text-on-surface-variant">
              {completeness.missing} missing
            </span>
          )}
          <button
            onClick={() => navigate(`/projects/${projectId}/questions`)}
            className="ml-auto text-primary hover:underline"
          >
            View client questions →
          </button>
        </div>
      )}

      {/* ── Category confirmation banner ── */}
      {project.categorySuggestion && project.categoryStatus === 'pending' && !categoryEdit && (
        <div className="mx-6 mt-4 p-4 bg-ai-suggestion-container rounded-lg border border-ai-suggestion/30 shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-2">
              <Sparkles size={16} className="shrink-0 mt-0.5 text-ai-suggestion" />
              <div>
                <p className="text-body-md text-ai-suggestion-on-container font-medium">
                  AI suggests: <strong>{project.categorySuggestion}</strong>
                  <span className="ml-2 text-body-sm font-normal opacity-80">
                    ({Math.round((project.categoryConfidence ?? 0) * 100)}% confidence)
                  </span>
                </p>
                {project.categoryRationale && (
                  <p className="text-body-sm text-ai-suggestion-on-container opacity-80 mt-0.5">
                    {project.categoryRationale}
                  </p>
                )}
              </div>
            </div>
            {role !== 'viewer' && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setCategoryEdit(true)}
                  className="px-3 py-1.5 text-label-md border border-outline-variant rounded hover:bg-surface-container"
                >
                  Change
                </button>
                <button
                  onClick={() => confirmCategoryMutation.mutate({ category: project.categorySuggestion!, status: 'confirmed' })}
                  disabled={confirmCategoryMutation.isPending}
                  className="px-3 py-1.5 bg-confirmed-container text-confirmed-on-container text-label-md rounded hover:opacity-90 disabled:opacity-50"
                >
                  Confirm
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Category edit mode */}
      {categoryEdit && (
        <div className="mx-6 mt-4 p-4 bg-surface-container rounded-lg border border-outline-variant shrink-0">
          <p className="text-label-md mb-3">Confirm or change project category:</p>
          <div className="flex items-center gap-3">
            <select
              value={categoryValue || project.categorySuggestion || ''}
              onChange={(e) => setCategoryValue(e.target.value)}
              className="flex-1 px-3 py-2 rounded bg-surface-container-lowest border border-outline-variant text-body-md focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="">Select category…</option>
              {AVAILABLE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <button
              onClick={() =>
                confirmCategoryMutation.mutate({
                  category: categoryValue || project.categorySuggestion || '',
                  status: 'confirmed',
                })
              }
              disabled={confirmCategoryMutation.isPending || !(categoryValue || project.categorySuggestion)}
              className="px-4 py-2 bg-confirmed-container text-confirmed-on-container text-label-md rounded hover:opacity-90 disabled:opacity-50"
            >
              Confirm
            </button>
            <button
              onClick={() =>
                confirmCategoryMutation.mutate({
                  category: categoryValue || project.categorySuggestion || 'Unknown',
                  status: 'needs_clarification',
                })
              }
              className="px-4 py-2 border border-outline-variant text-label-md rounded hover:bg-surface-container"
            >
              Needs clarification
            </button>
            <button onClick={() => setCategoryEdit(false)} className="text-on-surface-variant hover:text-on-surface">
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Analysis error */}
      {analysisError && (
        <div className="mx-6 mt-4 p-4 bg-conflict-container text-conflict-on-container rounded-lg text-body-sm flex items-start gap-2 shrink-0">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" />
          {analysisError}
        </div>
      )}

      {/* ── Main two-panel layout ── */}
      <div className="flex flex-1 overflow-hidden">

        {/* LEFT PANEL — Original Request */}
        <div className="w-96 shrink-0 border-r border-outline-variant flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-outline-variant bg-surface-container-low flex items-center justify-between shrink-0">
            <h2 className="text-label-lg text-on-surface">Original Request</h2>
            {originalEvidence && (
              <CopyButton text={originalEvidence.text} label="Copy" />
            )}
          </div>

          <div className="flex-1 overflow-auto p-4">
            {originalEvidence ? (
              <div>
                {/* Highlight legend */}
                {requirements.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-3">
                    {counts.confirmed > 0 && (
                      <span className="text-xs px-1.5 py-0.5 rounded bg-confirmed-container/60 text-confirmed-on-container">
                        ■ Confirmed
                      </span>
                    )}
                    {counts.unclear > 0 && (
                      <span className="text-xs px-1.5 py-0.5 rounded bg-unclear-container/60 text-unclear-on-container">
                        ■ Unclear
                      </span>
                    )}
                    {counts.conflict > 0 && (
                      <span className="text-xs px-1.5 py-0.5 rounded bg-conflict-container/60 text-conflict-on-container">
                        ■ Conflict
                      </span>
                    )}
                  </div>
                )}

                <HighlightedSource
                  sourceText={originalEvidence.text}
                  requirements={requirements}
                />

                <div className="mt-4 pt-3 border-t border-outline-variant text-body-sm text-on-surface-variant space-y-1">
                  <p>Source: {originalEvidence.sourceType.replace('_', ' ')}</p>
                  <p>Recorded: {new Date(originalEvidence.createdAt).toLocaleString()}</p>
                  <p className="font-mono">{originalEvidence.text.length} chars</p>
                </div>
              </div>
            ) : (
              <div className="text-center py-8 text-on-surface-variant">
                <p className="text-body-sm">No original request found.</p>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANEL — Extracted Requirements */}
        <div className="flex-1 flex flex-col overflow-hidden">

          {/* Summary stats */}
          {requirements.length > 0 && (
            <div className="px-5 pt-4 pb-3 shrink-0">
              <div className="grid grid-cols-4 gap-2.5">
                {statuses.map((s) => (
                  <button
                    key={s}
                    onClick={() => setFilterStatus(filterStatus === s ? 'all' : s)}
                    className={clsx(
                      'p-2.5 rounded-lg border text-left transition-all',
                      filterStatus === s ? 'ring-2 ring-primary' : 'hover:border-outline',
                      s === 'confirmed' && 'border-confirmed/30 bg-confirmed-container/20',
                      s === 'unclear' && 'border-unclear/30 bg-unclear-container/20',
                      s === 'conflict' && 'border-conflict/30 bg-conflict-container/20',
                      s === 'missing' && 'border-missing/30 bg-missing-container/20',
                    )}
                  >
                    <div className="text-xl font-bold tabular-nums">{counts[s]}</div>
                    <div className="text-label-sm capitalize mt-0.5">{s}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Tabs */}
          <div className="px-5 border-b border-outline-variant shrink-0">
            <div className="flex gap-1">
              {(['requirements', 'questions', 'conflicts'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={clsx(
                    'px-4 py-2 text-label-lg rounded-t-lg transition-colors capitalize',
                    activeTab === tab
                      ? 'bg-surface text-on-surface border-b-2 border-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  )}
                >
                  {tab}
                  {tab === 'requirements' && requirements.length > 0 && (
                    <span className="ml-1.5 text-body-sm bg-surface-container rounded-full px-1.5">{requirements.length}</span>
                  )}
                  {tab === 'questions' && questions.length > 0 && (
                    <span className="ml-1.5 text-body-sm bg-surface-container rounded-full px-1.5">{questions.length}</span>
                  )}
                  {tab === 'conflicts' && conflicts.length > 0 && (
                    <span className="ml-1.5 text-body-sm bg-conflict-container text-conflict-on-container rounded-full px-1.5">{conflicts.length}</span>
                  )}
                </button>
              ))}

              {/* Filter pills for requirements tab */}
              {activeTab === 'requirements' && requirements.length > 0 && (
                <div className="ml-auto flex items-center gap-1 pb-1">
                  <button
                    onClick={() => setFilterStatus('all')}
                    className={clsx(
                      'px-2.5 py-1 text-label-sm rounded-full border transition-colors',
                      filterStatus === 'all'
                        ? 'bg-primary-container text-on-surface border-transparent'
                        : 'border-outline-variant text-on-surface-variant hover:border-outline'
                    )}
                  >
                    All {requirements.length}
                  </button>
                  {statuses.filter((s) => counts[s] > 0).map((s) => (
                    <button
                      key={s}
                      onClick={() => setFilterStatus(filterStatus === s ? 'all' : s)}
                      className={clsx(
                        'px-2.5 py-1 text-label-sm rounded-full border transition-colors capitalize',
                        filterStatus === s
                          ? 'ring-1 ring-primary'
                          : 'border-outline-variant text-on-surface-variant hover:border-outline',
                        s === 'confirmed' && 'bg-confirmed-container/30',
                        s === 'unclear' && 'bg-unclear-container/30',
                        s === 'conflict' && 'bg-conflict-container/30',
                        s === 'missing' && 'bg-missing-container/30',
                      )}
                    >
                      {s} {counts[s]}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Tab content */}
          <div className="flex-1 overflow-auto px-5 py-4">

            {/* Requirements */}
            {activeTab === 'requirements' && (
              <div>
                {requirements.length === 0 ? (
                  <div className="text-center py-16">
                    <Play size={40} className="mx-auto mb-4 text-on-surface-variant opacity-40" />
                    <p className="text-body-lg text-on-surface-variant mb-1">No analysis yet</p>
                    <p className="text-body-md text-on-surface-variant opacity-70">
                      {role !== 'viewer'
                        ? 'Click "Analyse request" to extract requirements from the original text.'
                        : 'The owner must run analysis first.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredRequirements.length === 0 && filterStatus !== 'all' ? (
                      <p className="text-body-md text-on-surface-variant text-center py-8">
                        No {filterStatus} requirements found.
                      </p>
                    ) : (
                      filteredRequirements.map((req) => (
                        <RequirementCard key={req._id} req={req} />
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Questions */}
            {activeTab === 'questions' && (
              <div>
                {questions.length === 0 ? (
                  <div className="text-center py-16">
                    <HelpCircle size={40} className="mx-auto mb-4 text-on-surface-variant opacity-40" />
                    <p className="text-body-lg text-on-surface-variant">No clarification questions yet</p>
                    <p className="text-body-sm text-on-surface-variant opacity-70 mt-1">Run analysis to generate questions.</p>
                  </div>
                ) : (
                  <div>
                    <div className="flex justify-between items-center mb-4">
                      <p className="text-body-md text-on-surface-variant">{questions.length} questions</p>
                      <button
                        onClick={copyQuestions}
                        className="flex items-center gap-2 px-3 py-1.5 text-label-md border border-outline rounded hover:bg-surface-container"
                      >
                        <Copy size={13} /> Copy all
                      </button>
                    </div>
                    <div className="space-y-3">
                      {questions.map((q) => (
                        <div
                          key={q._id}
                          className={clsx(
                            'p-4 rounded-lg border',
                            q.priority === 'blocker' && 'border-conflict/30 bg-conflict-container/10',
                            q.priority === 'important' && 'border-unclear/30 bg-unclear-container/10',
                            q.priority === 'optional' && 'border-outline-variant',
                          )}
                        >
                          <div className="flex items-start gap-3">
                            <PriorityBadge priority={q.priority} size="sm" />
                            <div className="flex-1">
                              <p className="text-body-md">{q.questionText}</p>
                              {q.priorityReason && (
                                <p className="text-body-sm text-on-surface-variant mt-1">{q.priorityReason}</p>
                              )}
                            </div>
                            <button
                              onClick={() => navigator.clipboard.writeText(q.questionText)}
                              className="shrink-0 p-1.5 text-on-surface-variant hover:text-on-surface rounded"
                            >
                              <Copy size={13} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Conflicts */}
            {activeTab === 'conflicts' && (
              <div>
                {conflicts.length === 0 ? (
                  <div className="text-center py-16">
                    <CheckCircle size={40} className="mx-auto mb-4 text-confirmed opacity-40" />
                    <p className="text-body-lg text-on-surface-variant">No conflicts detected</p>
                    <p className="text-body-sm text-on-surface-variant opacity-70 mt-1">No contradictory requirements were found.</p>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {conflicts.map((conflict) => (
                      <div key={conflict._id} className="p-4 rounded-lg border border-conflict/30 bg-conflict-container/10">
                        <div className="flex items-center gap-2 mb-3">
                          <AlertTriangle size={16} className="text-conflict" />
                          <span className="text-label-lg text-conflict-on-container font-medium">Conflict</span>
                          <span className="ml-auto text-body-sm text-on-surface-variant">
                            {conflict.resolutionStatus === 'unresolved' ? 'Requires manual resolution' : 'Resolved'}
                          </span>
                        </div>
                        <p className="text-body-md mb-3">{conflict.explanation}</p>

                        {/* Show all conflicting statements side by side */}
                        {conflict.memberRequirements && conflict.memberRequirements.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-label-sm text-on-surface-variant">Conflicting statements:</p>
                            {conflict.memberRequirements.map((req, i) => (
                              <div key={req._id} className="bg-surface-container rounded p-3 border border-outline-variant/50">
                                <div className="flex items-start gap-2 mb-1">
                                  <span className="text-body-sm font-medium text-conflict">Statement {i + 1}</span>
                                </div>
                                <p className="text-body-md">{req.text}</p>
                                {req.evidenceTraces?.length > 0 && (
                                  <blockquote className="mt-2 font-mono text-xs border-l-2 border-conflict pl-2 text-on-surface-variant leading-relaxed">
                                    "{req.evidenceTraces[0].evidenceQuote}"
                                    <span className="ml-2 opacity-60">
                                      [{req.evidenceTraces[0].startOffset}–{req.evidenceTraces[0].endOffset}]
                                    </span>
                                  </blockquote>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
