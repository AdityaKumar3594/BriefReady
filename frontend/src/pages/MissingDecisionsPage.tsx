/**
 * Missing Decisions & Client Questions — Phase 3
 *
 * Shows prioritised clarification questions grouped by Blocker/Important/Optional.
 * Also shows completeness results for domain checklist items.
 */
import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Copy, Check, Loader2, AlertCircle, RefreshCw, MessageSquare,
  ChevronDown, ChevronUp, CheckCircle, AlertTriangle,
} from 'lucide-react';
import { projectApi } from '@/lib/api';
import {
  Project, ClarificationQuestion, CompletenessResult, CompletenessSummary,
  ChecklistItem, QuestionPriority,
} from '@/types';
import clsx from 'clsx';

// ─── Copy button ─────────────────────────────────────────────────────────────

function CopyBtn({ text, label = 'Copy Question' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-container-high border border-outline-variant text-on-surface text-label-md rounded hover:bg-surface-container"
    >
      {copied ? <Check size={13} className="text-confirmed" /> : <Copy size={13} />}
      {copied ? 'Copied!' : label}
    </button>
  );
}

// ─── Priority badge ───────────────────────────────────────────────────────────

function PriorityGroup({
  priority,
  questions,
  onRecordResponse,
  recordingId,
}: {
  priority: QuestionPriority;
  questions: ClarificationQuestion[];
  onRecordResponse: (q: ClarificationQuestion) => void;
  recordingId: string | null;
}) {
  if (questions.length === 0) return null;

  const styles: Record<QuestionPriority, { badge: string; header: string }> = {
    blocker: {
      badge: 'bg-conflict-container text-conflict-on-container',
      header: 'Prevents architecture or scope sign-off',
    },
    important: {
      badge: 'bg-unclear-container text-unclear-on-container',
      header: 'Affects compliance, architecture, or key decisions',
    },
    optional: {
      badge: 'bg-missing-container text-missing-on-container',
      header: 'Clarifies details without blocking the core build',
    },
  };

  const style = styles[priority];
  const label = priority.charAt(0).toUpperCase() + priority.slice(1);

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <span className={clsx('inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-label-sm font-medium', style.badge)}>
          {label} ({questions.length})
        </span>
        <span className="text-body-sm text-on-surface-variant">{style.header}</span>
      </div>

      {questions.map((q, idx) => (
        <QuestionCard
          key={q._id}
          question={q}
          index={idx}
          priority={priority}
          onRecordResponse={onRecordResponse}
          isRecording={recordingId === q._id}
        />
      ))}
    </section>
  );
}

// ─── Question card ────────────────────────────────────────────────────────────

function QuestionCard({
  question,
  index,
  onRecordResponse,
  isRecording,
}: {
  question: ClarificationQuestion;
  index: number;
  priority: QuestionPriority;
  onRecordResponse: (q: ClarificationQuestion) => void;
  isRecording: boolean;
}) {
  const qNum = `Q-${String(index + 1).padStart(2, '0')}`;
  const isAnswered = question.status === 'answered' || question.status === 'resolved';

  return (
    <article className="p-5 rounded-lg bg-surface-container-low border border-outline-variant flex flex-col gap-3">
      <header className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-on-surface-variant">{qNum}</span>
            {question.linkedRequirementIds.length > 0 && (
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-surface-container text-on-surface-variant">
                Related: {question.linkedRequirementIds.length} req.
              </span>
            )}
          </div>
          <h3 className="text-headline-sm text-on-surface">{question.questionText}</h3>
        </div>
        <span className={clsx(
          'px-2.5 py-1 rounded-full text-label-sm shrink-0',
          isAnswered
            ? 'bg-confirmed-container text-confirmed-on-container'
            : 'bg-unclear-container text-unclear-on-container'
        )}>
          {isAnswered ? 'Answered' : 'Awaiting Client'}
        </span>
      </header>

      {question.priorityReason && (
        <p className="text-body-sm text-on-surface-variant">
          <span className="font-medium text-on-surface">Why this matters:</span> {question.priorityReason}
        </p>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-outline-variant">
        <CopyBtn text={question.questionText} />
        {!isAnswered && (
          <button
            onClick={() => onRecordResponse(question)}
            disabled={isRecording}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-primary-container text-on-surface text-label-md rounded hover:opacity-90 disabled:opacity-50"
          >
            {isRecording ? <Loader2 size={13} className="animate-spin" /> : <MessageSquare size={13} />}
            Record Client Response
          </button>
        )}
      </footer>
    </article>
  );
}

// ─── Completeness summary panel ───────────────────────────────────────────────

function CompletenessSummaryPanel({
  summary,
  results,
  checklist,
  onMarkNA,
}: {
  summary: CompletenessSummary;
  results: CompletenessResult[];
  checklist: ChecklistItem[];
  projectId: string;
  onMarkNA: (key: string, reason: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [naKey, setNaKey] = useState('');
  const [naReason, setNaReason] = useState('');

  if (summary.total === 0) return null;

  const pct = summary.total > 0 ? Math.round((summary.satisfied / summary.total) * 100) : 0;
  const getItemMeta = (key: string) => checklist.find((c) => c.key === key);

  return (
    <div className="p-5 rounded-lg bg-surface-container-low border border-outline-variant flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-headline-sm text-on-surface">Domain Checklist Completeness</h2>
          <p className="text-body-sm text-on-surface-variant">{pct}% of checklist areas addressed</p>
        </div>
        <button
          onClick={() => setExpanded(!expanded)}
          className="flex items-center gap-1 text-body-sm text-on-surface-variant hover:text-on-surface"
        >
          {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          {expanded ? 'Collapse' : 'View details'}
        </button>
      </div>

      {/* Summary pills */}
      <div className="flex flex-wrap gap-2">
        {summary.satisfied > 0 && (
          <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-confirmed-container text-confirmed-on-container text-label-sm">
            <CheckCircle size={12} /> {summary.satisfied} addressed
          </span>
        )}
        {summary.mentioned_unclear > 0 && (
          <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-unclear-container text-unclear-on-container text-label-sm">
            <AlertTriangle size={12} /> {summary.mentioned_unclear} unclear
          </span>
        )}
        {summary.in_conflict > 0 && (
          <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-conflict-container text-conflict-on-container text-label-sm">
            {summary.in_conflict} conflicting
          </span>
        )}
        {summary.missing > 0 && (
          <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-missing-container text-missing-on-container text-label-sm">
            {summary.missing} missing
          </span>
        )}
        {summary.not_applicable > 0 && (
          <span className="px-2.5 py-1 rounded-full bg-surface-container text-on-surface-variant text-label-sm">
            {summary.not_applicable} N/A
          </span>
        )}
      </div>

      {/* Detail rows */}
      {expanded && (
        <div className="flex flex-col gap-2 mt-1">
          {results.map((r) => {
            const meta = getItemMeta(r.checklistItemKey);
            const statusColors: Record<string, string> = {
              satisfied: 'text-confirmed',
              mentioned_unclear: 'text-unclear',
              in_conflict: 'text-conflict',
              missing: 'text-missing',
              not_applicable: 'text-on-surface-variant',
            };
            const statusLabels: Record<string, string> = {
              satisfied: '✓ Addressed',
              mentioned_unclear: '~ Unclear',
              in_conflict: '⚡ Conflict',
              missing: '— Missing',
              not_applicable: 'N/A',
            };
            return (
              <div key={r._id} className="flex items-start justify-between gap-3 py-2 border-b border-outline-variant/50 last:border-0">
                <div className="flex flex-col gap-0.5">
                  <span className="text-body-sm text-on-surface">{meta?.area ?? r.checklistItemKey}</span>
                  <span className="text-body-sm text-on-surface-variant">{r.explanation}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={clsx('text-label-sm font-medium', statusColors[r.evaluationStatus])}>
                    {statusLabels[r.evaluationStatus]}
                  </span>
                  {r.evaluationStatus !== 'satisfied' && r.evaluationStatus !== 'not_applicable' && (
                    naKey === r.checklistItemKey ? (
                      <div className="flex flex-col gap-1">
                        <input
                          value={naReason}
                          onChange={(e) => setNaReason(e.target.value)}
                          placeholder="Reason (required)"
                          className="px-2 py-1 text-xs border border-outline-variant rounded bg-surface-container-lowest w-40"
                        />
                        <div className="flex gap-1">
                          <button
                            onClick={() => { onMarkNA(r.checklistItemKey, naReason); setNaKey(''); setNaReason(''); }}
                            disabled={!naReason.trim()}
                            className="px-2 py-0.5 text-xs bg-primary-container text-on-surface rounded disabled:opacity-50"
                          >
                            Confirm
                          </button>
                          <button onClick={() => setNaKey('')} className="px-2 py-0.5 text-xs border border-outline-variant rounded">
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        onClick={() => { setNaKey(r.checklistItemKey); setNaReason(''); }}
                        className="text-label-sm text-on-surface-variant border border-outline-variant px-2 py-0.5 rounded hover:bg-surface-container"
                      >
                        Mark N/A
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Record Response Modal ────────────────────────────────────────────────────

function RecordResponseModal({
  question,
  projectId,
  onClose,
  onSaved,
}: {
  question: ClarificationQuestion;
  projectId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [text, setText] = useState('');
  const [fidelity, setFidelity] = useState<'verbatim' | 'paraphrased'>('verbatim');
  const [sourceType, setSourceType] = useState<'client_message' | 'meeting' | 'call' | 'other'>('client_message');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const handleSave = async () => {
    if (!text.trim()) { setErr('Response text is required.'); return; }
    setSaving(true);
    try {
      await projectApi.addResponse(projectId, question._id, {
        responseText: text,
        responseFidelity: fidelity,
        sourceType,
      });
      onSaved();
    } catch {
      setErr('Failed to save response.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-surface-container-lowest rounded-lg border border-outline-variant p-6 max-w-lg w-full mx-4 flex flex-col gap-4">
        <h2 className="text-headline-sm text-on-surface">Record Client Response</h2>
        <p className="text-body-sm text-on-surface-variant border-l-2 border-primary pl-3">{question.questionText}</p>

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          placeholder="Paste client's exact words or paraphrase…"
          className="px-3 py-2 rounded border border-outline-variant bg-surface-container text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary resize-y"
        />

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-label-sm text-on-surface-variant">Fidelity</label>
            <select
              value={fidelity}
              onChange={(e) => setFidelity(e.target.value as 'verbatim' | 'paraphrased')}
              className="px-3 py-2 rounded border border-outline-variant bg-surface-container text-body-sm text-on-surface"
            >
              <option value="verbatim">Verbatim</option>
              <option value="paraphrased">Paraphrased</option>
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-label-sm text-on-surface-variant">Source</label>
            <select
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value as typeof sourceType)}
              className="px-3 py-2 rounded border border-outline-variant bg-surface-container text-body-sm text-on-surface"
            >
              <option value="client_message">Client Message</option>
              <option value="meeting">Meeting</option>
              <option value="call">Call</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>

        {err && <p className="text-body-sm text-conflict">{err}</p>}

        <div className="flex justify-end gap-3 pt-2 border-t border-outline-variant">
          <button onClick={onClose} className="px-4 py-2 border border-outline text-on-surface-variant text-label-md rounded hover:bg-surface-container">
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 px-4 py-2 bg-primary-container text-on-surface text-label-md rounded hover:opacity-90 disabled:opacity-50"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            Save Response
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function MissingDecisionsPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const queryClient = useQueryClient();
  const [recordingQuestion, setRecordingQuestion] = useState<ClarificationQuestion | null>(null);
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [copiedAll, setCopiedAll] = useState(false);

  // Data
  const { data: projectData } = useQuery({
    queryKey: ['project', projectId],
    queryFn: async () => {
      const r = await projectApi.get(projectId!);
      return r.data as { project: Project; role: string };
    },
    enabled: !!projectId,
  });

  const { data: questionsData, isLoading: loadingQuestions } = useQuery({
    queryKey: ['questions', projectId],
    queryFn: async () => {
      const r = await projectApi.getQuestions(projectId!);
      return r.data as { questions: ClarificationQuestion[] };
    },
    enabled: !!projectId,
  });

  const { data: completenessData, isLoading: loadingCompleteness } = useQuery({
    queryKey: ['completeness', projectId],
    queryFn: async () => {
      const r = await projectApi.getCompleteness(projectId!);
      return r.data as {
        results: CompletenessResult[];
        checklist: ChecklistItem[];
        summary: CompletenessSummary;
        category: string;
      };
    },
    enabled: !!projectId,
  });

  const evaluateMutation = useMutation({
    mutationFn: () => projectApi.evaluateCompleteness(projectId!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['completeness', projectId] });
      queryClient.invalidateQueries({ queryKey: ['questions', projectId] });
      setError('');
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setError(msg ?? 'Completeness evaluation failed');
    },
  });

  const naMutation = useMutation({
    mutationFn: ({ key, reason }: { key: string; reason: string }) =>
      projectApi.markNotApplicable(projectId!, key, reason),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['completeness', projectId] }),
  });

  const project = projectData?.project;
  const questions = questionsData?.questions ?? [];

  const openQuestions = questions.filter((q) => q.status === 'open');
  const blockers = openQuestions.filter((q) => q.priority === 'blocker');
  const important = openQuestions.filter((q) => q.priority === 'important');
  const optional = openQuestions.filter((q) => q.priority === 'optional');

  const handleCopyAll = () => {
    const text = openQuestions.map((q, i) => `Q${i + 1}. ${q.questionText}`).join('\n\n');
    navigator.clipboard.writeText(text);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 2000);
  };

  const handleResponseSaved = () => {
    setRecordingQuestion(null);
    setRecordingId(null);
    queryClient.invalidateQueries({ queryKey: ['questions', projectId] });
  };

  return (
    <div className="max-w-4xl mx-auto px-6 py-6">
      {/* Sub-navigation */}
      <nav className="flex flex-wrap items-center gap-1 mb-6 -mx-2 px-2 border-b border-outline-variant pb-3">
        <Link to={`/projects/${projectId}`} className="px-3 py-1 rounded text-on-surface-variant hover:text-on-surface text-label-md">
          Analysis Workspace
        </Link>
        <Link to={`/projects/${projectId}/suggestions`} className="px-3 py-1 rounded text-on-surface-variant hover:text-on-surface text-label-md">
          AI Review
        </Link>
        <Link to={`/projects/${projectId}/questions`} className="px-3 py-1 rounded bg-surface-container-high text-on-surface text-label-md">
          Client Questions {openQuestions.length > 0 && `(${openQuestions.length})`}
        </Link>
        <Link to={`/projects/${projectId}/brief`} className="px-3 py-1 rounded text-on-surface-variant hover:text-on-surface text-label-md">
          Project Brief
        </Link>
        <Link to={`/projects/${projectId}/history`} className="px-3 py-1 rounded text-on-surface-variant hover:text-on-surface text-label-md">
          History
        </Link>
      </nav>

      {/* Header */}
      <header className="flex flex-col gap-1 mb-6">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-headline-lg">Missing Decisions &amp; Client Questions</h1>
            <p className="text-body-md text-on-surface-variant mt-0.5">
              {project?.title ?? 'Loading…'} · Structured clarification centre grouped by delivery impact.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => evaluateMutation.mutate()}
              disabled={evaluateMutation.isPending}
              className="flex items-center gap-1.5 px-3 py-2 bg-surface-container-high border border-outline-variant text-on-surface text-label-md rounded hover:bg-surface-container disabled:opacity-50"
            >
              {evaluateMutation.isPending ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
              Run Completeness Check
            </button>
            {openQuestions.length > 0 && (
              <button
                onClick={handleCopyAll}
                className="flex items-center gap-1.5 px-3 py-2 bg-surface-container-high border border-outline-variant text-on-surface text-label-md rounded hover:bg-surface-container"
              >
                {copiedAll ? <Check size={13} className="text-confirmed" /> : <Copy size={13} />}
                {copiedAll ? 'Copied!' : 'Copy All Open Questions'}
              </button>
            )}
          </div>
        </div>
      </header>

      {error && (
        <div className="mb-4 flex items-start gap-2 p-3 rounded-lg bg-conflict-container text-conflict-on-container text-body-sm">
          <AlertCircle size={15} className="shrink-0 mt-0.5" />
          {error}
        </div>
      )}

      {/* Completeness panel */}
      {!loadingCompleteness && completenessData && (
        <div className="mb-6">
          <CompletenessSummaryPanel
            summary={completenessData.summary}
            results={completenessData.results}
            checklist={completenessData.checklist}
            projectId={projectId!}
            onMarkNA={(key, reason) => naMutation.mutate({ key, reason })}
          />
        </div>
      )}

      {/* Questions */}
      {loadingQuestions && (
        <div className="flex items-center gap-2 text-on-surface-variant p-8 justify-center">
          <Loader2 size={18} className="animate-spin" /> Loading questions…
        </div>
      )}

      {!loadingQuestions && questions.length === 0 && (
        <div className="p-8 rounded-lg bg-surface-container-low border border-outline-variant text-center">
          <p className="text-body-md text-on-surface-variant mb-3">
            No clarification questions yet. Run the completeness check to generate questions from the domain checklist.
          </p>
          <button
            onClick={() => evaluateMutation.mutate()}
            disabled={evaluateMutation.isPending}
            className="px-4 py-2 bg-primary-container text-on-surface text-label-md rounded hover:opacity-90 disabled:opacity-50 mx-auto"
          >
            {evaluateMutation.isPending ? 'Evaluating…' : 'Run Completeness Check'}
          </button>
        </div>
      )}

      {!loadingQuestions && questions.length > 0 && (
        <div className="flex flex-col gap-8">
          <PriorityGroup
            priority="blocker"
            questions={blockers}
            onRecordResponse={(q) => { setRecordingQuestion(q); setRecordingId(q._id); }}
            recordingId={recordingId}
          />
          <PriorityGroup
            priority="important"
            questions={important}
            onRecordResponse={(q) => { setRecordingQuestion(q); setRecordingId(q._id); }}
            recordingId={recordingId}
          />
          <PriorityGroup
            priority="optional"
            questions={optional}
            onRecordResponse={(q) => { setRecordingQuestion(q); setRecordingId(q._id); }}
            recordingId={recordingId}
          />

          {/* Answered questions summary */}
          {questions.filter((q) => q.status !== 'open').length > 0 && (
            <section className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-full bg-confirmed-container text-confirmed-on-container text-label-sm">
                  Answered ({questions.filter((q) => q.status !== 'open').length})
                </span>
              </div>
              {questions
                .filter((q) => q.status !== 'open')
                .map((q, i) => (
                  <QuestionCard
                    key={q._id}
                    question={q}
                    index={i}
                    priority={q.priority}
                    onRecordResponse={() => {}}
                    isRecording={false}
                  />
                ))}
            </section>
          )}
        </div>
      )}

      {/* Record response modal */}
      {recordingQuestion && (
        <RecordResponseModal
          question={recordingQuestion}
          projectId={projectId!}
          onClose={() => { setRecordingQuestion(null); setRecordingId(null); }}
          onSaved={handleResponseSaved}
        />
      )}
    </div>
  );
}
