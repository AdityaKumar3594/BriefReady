/**
 * AI Suggestions & Human Review — Phase 3
 *
 * Displays AI-proposed interpretations for Unclear requirements.
 * Users can Accept as Proposal, Edit, Reject, or escalate to Ask Client.
 *
 * Invariants enforced by this UI:
 *  - Suggestions are visually distinct from confirmed requirements.
 *  - Accepting creates a RequirementProposal (pending owner approval).
 *  - The original requirement evidence is always shown.
 *  - No suggestion auto-confirms anything.
 */
import { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Sparkles, ChevronDown, ChevronUp, Check, X, MessageSquare,
  Pencil, Loader2, AlertCircle, RefreshCw, Info,
} from 'lucide-react';
import { projectApi } from '@/lib/api';
import { AISuggestion, Requirement, Project } from '@/types';
import clsx from 'clsx';

// ─── Confidence pill ─────────────────────────────────────────────────────────

function ConfidencePill({ confidence }: { confidence: number }) {
  const pct = Math.round(confidence * 100);
  const color =
    pct >= 80 ? 'bg-confirmed-container text-confirmed-on-container' :
    pct >= 60 ? 'bg-unclear-container text-unclear-on-container' :
    'bg-missing-container text-missing-on-container';
  return (
    <span className={clsx('font-mono text-xs px-2 py-0.5 rounded-full shrink-0', color)}>
      ~{pct}% model estimate
    </span>
  );
}

// ─── Review state badge ───────────────────────────────────────────────────────

function ReviewBadge({ state }: { state: AISuggestion['reviewState'] }) {
  const styles: Record<AISuggestion['reviewState'], string> = {
    pending: 'bg-unclear-container text-unclear-on-container',
    accepted: 'bg-confirmed-container text-confirmed-on-container',
    rejected: 'bg-conflict-container text-conflict-on-container',
    ask_client: 'bg-missing-container text-missing-on-container',
  };
  const labels: Record<AISuggestion['reviewState'], string> = {
    pending: 'Pending review',
    accepted: 'Accepted as proposal',
    rejected: 'Rejected',
    ask_client: 'Ask client',
  };
  return (
    <span className={clsx('font-mono text-xs px-2.5 py-1 rounded-full', styles[state])}>
      {labels[state]}
    </span>
  );
}

// ─── Single suggestion card ──────────────────────────────────────────────────

function SuggestionCard({
  suggestion,
  index,
  onReview,
  onEdit,
  reviewing,
}: {
  suggestion: AISuggestion;
  index: number;
  onReview: (id: string, action: string, note?: string, proposed?: string) => void;
  onEdit: (id: string, text: string) => void;
  reviewing: string | null;
}) {
  const [showAssumptions, setShowAssumptions] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(suggestion.suggestedInterpretation);
  const [rejectNote, setRejectNote] = useState('');
  const [showRejectInput, setShowRejectInput] = useState(false);

  const isPending = suggestion.reviewState === 'pending';
  const isProcessing = reviewing === suggestion._id;

  const handleAccept = () => {
    onReview(suggestion._id, 'accepted', undefined, editing ? editText : undefined);
    setEditing(false);
  };

  const handleReject = () => {
    if (!showRejectInput) { setShowRejectInput(true); return; }
    onReview(suggestion._id, 'rejected', rejectNote);
    setShowRejectInput(false);
  };

  const handleSaveEdit = () => {
    onEdit(suggestion._id, editText);
    setEditing(false);
  };

  return (
    <article
      className={clsx(
        'rounded-lg border flex flex-col gap-4 p-5',
        suggestion.reviewState === 'pending'
          ? 'border-ai-suggestion bg-surface-container-low'
          : 'border-outline-variant bg-surface-container-low opacity-75'
      )}
    >
      {/* Header */}
      <header className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-ai-suggestion">SUG-{String(index + 1).padStart(2, '0')}</span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-ai-suggestion-container text-ai-suggestion-on-container text-xs font-medium">
              <Sparkles size={11} />
              AI-Proposed
            </span>
          </div>
          {editing ? (
            <div className="flex flex-col gap-2 mt-1">
              <textarea
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                rows={3}
                className="px-3 py-2 rounded border border-outline-variant bg-surface-container-lowest text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary resize-y"
              />
              <div className="flex gap-2">
                <button
                  onClick={handleSaveEdit}
                  className="px-3 py-1.5 bg-primary-container text-on-surface text-label-md rounded hover:opacity-90"
                >
                  Save
                </button>
                <button
                  onClick={() => { setEditing(false); setEditText(suggestion.suggestedInterpretation); }}
                  className="px-3 py-1.5 border border-outline-variant text-on-surface-variant text-label-md rounded hover:bg-surface-container"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <p className="text-body-md text-on-surface">{suggestion.suggestedInterpretation}</p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <ConfidencePill confidence={suggestion.confidence} />
          <ReviewBadge state={suggestion.reviewState} />
        </div>
      </header>

      {/* Explanation */}
      <p className="text-body-sm text-on-surface-variant">{suggestion.explanation}</p>

      {/* Assumptions */}
      {suggestion.assumptions.length > 0 && (
        <div>
          <button
            onClick={() => setShowAssumptions(!showAssumptions)}
            className="flex items-center gap-1 text-body-sm text-on-surface-variant hover:text-on-surface"
          >
            <Info size={12} />
            {showAssumptions ? 'Hide' : 'Show'} assumptions ({suggestion.assumptions.length})
            {showAssumptions ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
          {showAssumptions && (
            <ul className="mt-2 ml-4 list-disc space-y-1">
              {suggestion.assumptions.map((a, i) => (
                <li key={i} className="text-body-sm text-on-surface-variant italic">{a}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Reject note input */}
      {showRejectInput && (
        <div className="flex flex-col gap-2">
          <textarea
            value={rejectNote}
            onChange={(e) => setRejectNote(e.target.value)}
            placeholder="Optional: reason for rejection"
            rows={2}
            className="px-3 py-2 rounded border border-outline-variant bg-surface-container-lowest text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary resize-y"
          />
        </div>
      )}

      {/* Actions — only shown for pending suggestions */}
      {isPending && !editing && (
        <footer className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-outline-variant">
          <span className="font-mono text-xs text-on-surface-variant">
            {isProcessing ? 'Processing…' : 'Awaiting human review'}
          </span>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleAccept}
              disabled={!!isProcessing}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-primary-container text-on-surface text-label-md rounded hover:opacity-90 disabled:opacity-50"
            >
              {isProcessing ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
              Accept as Proposal
            </button>
            <button
              onClick={() => setEditing(true)}
              disabled={!!isProcessing}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-container-high border border-outline-variant text-on-surface text-label-md rounded hover:bg-surface-container disabled:opacity-50"
            >
              <Pencil size={13} />
              Edit
            </button>
            <button
              onClick={handleReject}
              disabled={!!isProcessing}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-container-high border border-outline-variant text-conflict text-label-md rounded hover:bg-surface-container disabled:opacity-50"
            >
              {showRejectInput ? <Check size={13} /> : <X size={13} />}
              {showRejectInput ? 'Confirm Reject' : 'Reject'}
            </button>
            <button
              onClick={() => onReview(suggestion._id, 'ask_client')}
              disabled={!!isProcessing}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-container-high border border-outline-variant text-on-surface text-label-md rounded hover:bg-surface-container disabled:opacity-50"
            >
              <MessageSquare size={13} />
              Ask Client
            </button>
          </div>
        </footer>
      )}
    </article>
  );
}

// ─── Unclear requirement block ────────────────────────────────────────────────

function RequirementBlock({
  requirement,
  suggestions,
  onReview,
  onEdit,
  reviewing,
}: {
  requirement: Requirement;
  suggestions: AISuggestion[];
  onReview: (id: string, action: string, note?: string, proposed?: string) => void;
  onEdit: (id: string, text: string) => void;
  reviewing: string | null;
}) {
  const [expanded, setExpanded] = useState(true);

  return (
    <section className="flex flex-col gap-4">
      {/* Original evidence block */}
      <div className="p-5 rounded-lg bg-surface-container-low border border-unclear flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-on-surface-variant">{requirement._id.slice(-6)}</span>
            <h2 className="text-headline-sm text-on-surface">Client Evidence (Verbatim)</h2>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-unclear-container text-unclear-on-container text-label-sm font-medium">
            Unclear
          </span>
        </div>
        <div className="p-3 rounded bg-surface-container-lowest border border-outline-variant">
          <p className="font-mono text-sm text-on-surface">"{requirement.text}"</p>
          {requirement.evidenceTraces.length > 0 && (
            <p className="font-mono text-xs text-on-surface-variant mt-1">
              chars [{requirement.evidenceTraces[0].startOffset}–{requirement.evidenceTraces[0].endOffset}] ·{' '}
              "{requirement.evidenceTraces[0].evidenceQuote}"
            </p>
          )}
        </div>
        {requirement.classificationReason && (
          <p className="text-body-sm text-on-surface-variant italic">{requirement.classificationReason}</p>
        )}
      </div>

      {/* Suggestions */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-ai-suggestion-container text-ai-suggestion-on-container text-label-sm font-medium">
              <Sparkles size={13} />
              AI-Proposed Interpretations ({suggestions.length})
            </span>
            <span className="text-body-sm text-on-surface-variant">Not client commitments</span>
          </div>
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-body-sm text-on-surface-variant flex items-center gap-1 hover:text-on-surface"
          >
            {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            {expanded ? 'Collapse' : 'Expand'}
          </button>
        </div>

        {expanded && suggestions.map((s, i) => (
          <SuggestionCard
            key={s._id}
            suggestion={s}
            index={i}
            onReview={onReview}
            onEdit={onEdit}
            reviewing={reviewing}
          />
        ))}

        {expanded && suggestions.length === 0 && (
          <p className="text-body-sm text-on-surface-variant px-1">
            No suggestions generated for this requirement yet.
          </p>
        )}
      </div>
    </section>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function AISuggestionsPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Data
  const { data: projectData } = useQuery({
    queryKey: ['project', projectId],
    queryFn: async () => {
      const r = await projectApi.get(projectId!);
      return r.data as { project: Project; role: string };
    },
    enabled: !!projectId,
  });

  const { data: requirementsData } = useQuery({
    queryKey: ['requirements', projectId, 'unclear'],
    queryFn: async () => {
      const r = await projectApi.getRequirements(projectId!, { status: 'unclear' });
      return r.data as { requirements: Requirement[] };
    },
    enabled: !!projectId,
  });

  const { data: suggestionsData, isLoading: loadingSuggestions } = useQuery({
    queryKey: ['suggestions', projectId],
    queryFn: async () => {
      const r = await projectApi.getSuggestions(projectId!);
      return r.data as { suggestions: AISuggestion[] };
    },
    enabled: !!projectId,
  });

  const { data: questionsData } = useQuery({
    queryKey: ['questions', projectId],
    queryFn: async () => {
      const r = await projectApi.getQuestions(projectId!);
      return r.data as { questions: Array<{ status: string }> };
    },
    enabled: !!projectId,
  });

  const project = projectData?.project;
  const role = projectData?.role;
  const unclearRequirements = requirementsData?.requirements ?? [];
  const suggestions = suggestionsData?.suggestions ?? [];

  // Group suggestions by requirementId
  const suggestionsByReq = suggestions.reduce<Record<string, AISuggestion[]>>((acc, s) => {
    if (!acc[s.requirementId]) acc[s.requirementId] = [];
    acc[s.requirementId].push(s);
    return acc;
  }, {});

  const pendingCount = suggestions.filter((s) => s.reviewState === 'pending').length;
  const questionsCount = (questionsData?.questions ?? []).filter((q) => q.status === 'open').length;
  const generateMutation = useMutation({
    mutationFn: () => projectApi.generateSuggestions(projectId!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suggestions', projectId] });
      setError('');
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setError(msg ?? 'Failed to generate suggestions');
    },
  });

  const reviewMutation = useMutation({
    mutationFn: ({ suggestionId, action, note, proposed }: {
      suggestionId: string; action: string; note?: string; proposed?: string;
    }) => projectApi.reviewSuggestion(projectId!, suggestionId, {
      action,
      reviewNote: note,
      proposedValue: proposed,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suggestions', projectId] });
      setReviewing(null);
      setError('');
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setError(msg ?? 'Review action failed');
      setReviewing(null);
    },
  });

  const editMutation = useMutation({
    mutationFn: ({ suggestionId, text }: { suggestionId: string; text: string }) =>
      projectApi.editSuggestion(projectId!, suggestionId, { suggestedInterpretation: text }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suggestions', projectId] });
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setError(msg ?? 'Edit failed');
    },
  });

  const handleReview = (id: string, action: string, note?: string, proposed?: string) => {
    setReviewing(id);
    reviewMutation.mutate({ suggestionId: id, action, note, proposed });
  };

  const handleEdit = (id: string, text: string) => {
    editMutation.mutate({ suggestionId: id, text });
  };

  // Sub-nav — questionsCount is now fetched above

  return (
    <div className="max-w-4xl mx-auto px-6 py-6">
      {/* Sub-navigation */}
      <nav className="flex flex-wrap items-center gap-1 mb-6 -mx-2 px-2 border-b border-outline-variant pb-3">
        <Link
          to={`/projects/${projectId}`}
          className="px-3 py-1 rounded text-on-surface-variant hover:text-on-surface text-label-md"
        >
          Analysis Workspace
        </Link>
        <Link
          to={`/projects/${projectId}/suggestions`}
          className="px-3 py-1 rounded bg-surface-container-high text-on-surface text-label-md"
        >
          AI Review {pendingCount > 0 && `(${pendingCount})`}
        </Link>
        <Link
          to={`/projects/${projectId}/questions`}
          className="px-3 py-1 rounded text-on-surface-variant hover:text-on-surface text-label-md"
        >
          Client Questions {questionsCount > 0 && `(${questionsCount})`}
        </Link>
        <Link
          to={`/projects/${projectId}/brief`}
          className="px-3 py-1 rounded text-on-surface-variant hover:text-on-surface text-label-md"
        >
          Project Brief
        </Link>
        <Link
          to={`/projects/${projectId}/history`}
          className="px-3 py-1 rounded text-on-surface-variant hover:text-on-surface text-label-md"
        >
          History
        </Link>
      </nav>

      {/* Header */}
      <header className="flex flex-col gap-1 mb-6">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-headline-lg">AI Suggestions &amp; Human Review</h1>
            <p className="text-body-md text-on-surface-variant mt-0.5">
              {project?.title ?? 'Loading…'} · AI-proposed interpretations for ambiguous requirements.
            </p>
          </div>
          {role !== 'viewer' && (
            <button
              onClick={() => generateMutation.mutate()}
              disabled={generateMutation.isPending}
              className="flex items-center gap-2 px-4 py-2 bg-primary-container text-on-surface text-label-md rounded hover:opacity-90 disabled:opacity-50"
            >
              {generateMutation.isPending
                ? <><Loader2 size={14} className="animate-spin" /> Generating…</>
                : <><RefreshCw size={14} /> Generate Suggestions</>
              }
            </button>
          )}
        </div>
        <div className="flex items-center gap-2 mt-1">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-ai-suggestion-container text-ai-suggestion-on-container text-label-sm">
            <Sparkles size={12} />
            Suggestions never become confirmed requirements without human review and owner approval
          </span>
        </div>
      </header>

      {/* Error */}
      {error && (
        <div className="mb-4 flex items-start gap-2 p-3 rounded-lg bg-conflict-container text-conflict-on-container text-body-sm">
          <AlertCircle size={15} className="shrink-0 mt-0.5" />
          {error}
        </div>
      )}

      {/* Loading state */}
      {loadingSuggestions && (
        <div className="flex items-center gap-2 text-on-surface-variant p-8 justify-center">
          <Loader2 size={18} className="animate-spin" />
          Loading suggestions…
        </div>
      )}

      {/* Empty state — no unclear requirements */}
      {!loadingSuggestions && unclearRequirements.length === 0 && (
        <div className="p-8 rounded-lg bg-surface-container-low border border-outline-variant text-center">
          <p className="text-body-md text-on-surface-variant">
            No unclear requirements in this project. AI suggestions are only generated for requirements with Unclear status.
          </p>
          <button
            onClick={() => navigate(`/projects/${projectId}`)}
            className="mt-4 px-4 py-2 bg-primary-container text-on-surface text-label-md rounded hover:opacity-90"
          >
            View Analysis Workspace
          </button>
        </div>
      )}

      {/* Empty state — unclear requirements but no suggestions generated */}
      {!loadingSuggestions && unclearRequirements.length > 0 && suggestions.length === 0 && (
        <div className="p-8 rounded-lg bg-surface-container-low border border-outline-variant text-center">
          <Sparkles size={24} className="mx-auto text-ai-suggestion mb-3" />
          <p className="text-body-md text-on-surface mb-1">
            {unclearRequirements.length} unclear requirement{unclearRequirements.length > 1 ? 's' : ''} found.
          </p>
          <p className="text-body-sm text-on-surface-variant mb-4">
            Click "Generate Suggestions" to get AI-proposed interpretations. These are starting points, not client decisions.
          </p>
          {role !== 'viewer' && (
            <button
              onClick={() => generateMutation.mutate()}
              disabled={generateMutation.isPending}
              className="flex items-center gap-2 px-4 py-2 bg-primary-container text-on-surface text-label-md rounded hover:opacity-90 mx-auto disabled:opacity-50"
            >
              {generateMutation.isPending
                ? <><Loader2 size={14} className="animate-spin" /> Generating…</>
                : <><Sparkles size={14} /> Generate Suggestions</>
              }
            </button>
          )}
        </div>
      )}

      {/* Requirement blocks with their suggestions */}
      {!loadingSuggestions && unclearRequirements.length > 0 && suggestions.length > 0 && (
        <div className="flex flex-col gap-8">
          {unclearRequirements.map((req) => (
            <RequirementBlock
              key={req._id}
              requirement={req}
              suggestions={suggestionsByReq[req._id] ?? []}
              onReview={handleReview}
              onEdit={handleEdit}
              reviewing={reviewing}
            />
          ))}
        </div>
      )}
    </div>
  );
}
