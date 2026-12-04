import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Play, FileText, AlertTriangle, CheckCircle, HelpCircle, ChevronDown, ChevronUp, Copy } from 'lucide-react';
import { projectApi } from '@/lib/api';
import { Project, Requirement, ClarificationQuestion, ConflictGroup } from '@/types';
import { StatusBadge, PriorityBadge } from '@/components/ui/StatusBadge';
import clsx from 'clsx';

function RequirementCard({ req }: { req: Requirement }) {
  const [showTrace, setShowTrace] = useState(false);
  return (
    <div className={clsx(
      'p-4 rounded-lg border',
      req.status === 'confirmed' && 'border-confirmed/30 bg-confirmed-container/20',
      req.status === 'unclear' && 'border-unclear/30 bg-unclear-container/20',
      req.status === 'conflict' && 'border-conflict/30 bg-conflict-container/20',
      req.status === 'missing' && 'border-missing/30 bg-missing-container/20',
    )}>
      <div className="flex items-start justify-between gap-3 mb-2">
        <StatusBadge status={req.status} size="sm" />
        {req.requirementType && (
          <span className="text-label-sm text-on-surface-variant border border-outline-variant rounded px-2 py-0.5">
            {req.requirementType}
          </span>
        )}
      </div>
      <p className="text-body-md mt-2">{req.text}</p>
      
      {req.classificationReason && (
        <p className="text-body-sm text-on-surface-variant mt-2 italic">{req.classificationReason}</p>
      )}

      {(req.status === 'confirmed' || req.status === 'unclear') && req.evidenceTraces.length > 0 && (
        <div className="mt-3">
          <button
            onClick={() => setShowTrace(!showTrace)}
            className="flex items-center gap-1 text-body-sm text-primary hover:underline"
          >
            {showTrace ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            {showTrace ? 'Hide' : 'Show'} source evidence
          </button>
          {showTrace && (
            <div className="mt-2 space-y-2">
              {req.evidenceTraces.map((trace, i) => (
                <div key={i} className="evidence-quote">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-xs text-on-surface-variant opacity-60">
                      chars [{trace.startOffset}–{trace.endOffset}]
                    </span>
                  </div>
                  <blockquote className="font-mono text-xs text-on-surface-variant leading-relaxed border-l-2 border-primary pl-2">
                    "{trace.evidenceQuote}"
                  </blockquote>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      
      {req.status === 'missing' && (
        <p className="text-body-sm text-missing mt-2">
          Not stated in the original request — no source evidence exists.
        </p>
      )}
    </div>
  );
}

export default function AnalysisWorkspacePage() {
  const { projectId } = useParams<{ projectId: string }>();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'requirements' | 'questions' | 'conflicts'>('requirements');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [analysisError, setAnalysisError] = useState('');

  const { data: projectData } = useQuery({
    queryKey: ['project', projectId],
    queryFn: async () => {
      const res = await projectApi.get(projectId!);
      return res.data as { project: Project; role: string };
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
      return res.data as { conflicts: ConflictGroup[] };
    },
    enabled: !!projectId,
  });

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
    mutationFn: async (category: string) => {
      const res = await projectApi.confirmCategory(projectId!, {
        confirmedCategory: category,
        status: 'confirmed',
      });
      return res.data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['project', projectId] }),
  });

  const project = projectData?.project;
  const role = projectData?.role;
  const requirements = requirementsData?.requirements || [];
  const questions = questionsData?.questions || [];
  const conflicts = conflictsData?.conflicts || [];

  const statuses = ['confirmed', 'unclear', 'conflict', 'missing'] as const;
  const counts = {
    confirmed: requirements.filter((r) => r.status === 'confirmed').length,
    unclear: requirements.filter((r) => r.status === 'unclear').length,
    conflict: requirements.filter((r) => r.status === 'conflict').length,
    missing: requirements.filter((r) => r.status === 'missing').length,
  };

  const filteredRequirements = filterStatus === 'all'
    ? requirements
    : requirements.filter((r) => r.status === filterStatus);

  const copyQuestions = () => {
    const text = questions.map((q) => `[${q.priority.toUpperCase()}] ${q.questionText}`).join('\n');
    navigator.clipboard.writeText(text);
  };

  if (!project) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-on-surface-variant">Loading project…</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Top bar */}
      <header className="px-6 py-4 border-b border-outline-variant bg-surface-container-low">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-headline-md">{project.title}</h1>
            <div className="flex items-center gap-3 mt-1 text-body-sm text-on-surface-variant">
              {project.confirmedCategory && <span>{project.confirmedCategory}</span>}
              {project.categorySuggestion && !project.confirmedCategory && (
                <span>Suggested: {project.categorySuggestion}</span>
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
                className="flex items-center gap-2 px-4 py-2 bg-primary-container text-on-surface font-medium rounded hover:bg-primary/80 transition-colors disabled:opacity-50"
              >
                <Play size={16} />
                {analyseMutation.isPending ? 'Analysing…' : 'Analyse request'}
              </button>
            )}
            <Link
              to={`/projects/${projectId}/brief`}
              className="flex items-center gap-2 px-4 py-2 border border-outline text-on-surface-variant rounded hover:bg-surface-container transition-colors"
            >
              <FileText size={16} />
              View brief
            </Link>
          </div>
        </div>
      </header>

      {/* Category confirmation banner */}
      {project.categorySuggestion && project.categoryStatus === 'pending' && (
        <div className="mx-6 mt-4 p-4 bg-ai-suggestion-container rounded-lg border border-ai-suggestion/30">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-body-md text-ai-suggestion-on-container font-medium">
                AI suggests: <strong>{project.categorySuggestion}</strong>
                <span className="ml-2 text-body-sm font-normal opacity-80">
                  ({Math.round((project.categoryConfidence || 0) * 100)}% confidence)
                </span>
              </p>
              {project.categoryRationale && (
                <p className="text-body-sm text-ai-suggestion-on-container opacity-80 mt-1">
                  {project.categoryRationale}
                </p>
              )}
            </div>
            {role !== 'viewer' && (
              <button
                onClick={() => confirmCategoryMutation.mutate(project.categorySuggestion!)}
                className="shrink-0 px-4 py-2 bg-confirmed-container text-confirmed-on-container text-label-lg rounded hover:opacity-90"
              >
                Confirm category
              </button>
            )}
          </div>
        </div>
      )}

      {analysisError && (
        <div className="mx-6 mt-4 p-4 bg-conflict-container text-conflict-on-container rounded-lg text-body-sm">
          {analysisError}
        </div>
      )}

      {/* Summary stats */}
      {requirements.length > 0 && (
        <div className="px-6 pt-5">
          <div className="grid grid-cols-4 gap-3">
            {statuses.map((s) => (
              <button
                key={s}
                onClick={() => setFilterStatus(filterStatus === s ? 'all' : s)}
                className={clsx(
                  'p-3 rounded-lg border text-left transition-all',
                  filterStatus === s
                    ? 'ring-2 ring-primary'
                    : 'hover:border-outline',
                  s === 'confirmed' && 'border-confirmed/30 bg-confirmed-container/20',
                  s === 'unclear' && 'border-unclear/30 bg-unclear-container/20',
                  s === 'conflict' && 'border-conflict/30 bg-conflict-container/20',
                  s === 'missing' && 'border-missing/30 bg-missing-container/20',
                )}
              >
                <div className="text-2xl font-bold tabular-nums">{counts[s]}</div>
                <div className="text-label-md capitalize mt-0.5">{s}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="px-6 pt-5 border-b border-outline-variant">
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
                <span className="ml-2 text-body-sm bg-surface-container rounded-full px-1.5">{requirements.length}</span>
              )}
              {tab === 'questions' && questions.length > 0 && (
                <span className="ml-2 text-body-sm bg-surface-container rounded-full px-1.5">{questions.length}</span>
              )}
              {tab === 'conflicts' && conflicts.length > 0 && (
                <span className="ml-2 text-body-sm bg-conflict-container text-conflict-on-container rounded-full px-1.5">{conflicts.length}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto px-6 py-5">
        {activeTab === 'requirements' && (
          <div>
            {requirements.length === 0 ? (
              <div className="text-center py-16">
                <Play size={48} className="mx-auto mb-4 text-on-surface-variant opacity-50" />
                <p className="text-body-lg text-on-surface-variant mb-2">No analysis yet</p>
                <p className="text-body-md text-on-surface-variant opacity-70">
                  {role !== 'viewer' ? 'Click "Analyse request" to extract requirements' : 'The owner must run analysis first'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredRequirements.map((req) => (
                  <RequirementCard key={req._id} req={req} />
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'questions' && (
          <div>
            {questions.length === 0 ? (
              <div className="text-center py-16">
                <HelpCircle size={48} className="mx-auto mb-4 text-on-surface-variant opacity-50" />
                <p className="text-body-lg text-on-surface-variant">No clarification questions yet</p>
              </div>
            ) : (
              <div>
                <div className="flex justify-between items-center mb-4">
                  <p className="text-body-md text-on-surface-variant">{questions.length} questions</p>
                  <button
                    onClick={copyQuestions}
                    className="flex items-center gap-2 px-3 py-1.5 text-label-lg border border-outline rounded hover:bg-surface-container"
                  >
                    <Copy size={14} />
                    Copy all questions
                  </button>
                </div>
                <div className="space-y-3">
                  {questions.map((q) => (
                    <div key={q._id} className={clsx(
                      'p-4 rounded-lg border',
                      q.priority === 'blocker' && 'border-conflict/30 bg-conflict-container/10',
                      q.priority === 'important' && 'border-unclear/30 bg-unclear-container/10',
                      q.priority === 'optional' && 'border-outline-variant',
                    )}>
                      <div className="flex items-start gap-3">
                        <PriorityBadge priority={q.priority} size="sm" />
                        <div className="flex-1">
                          <p className="text-body-md">{q.questionText}</p>
                          <p className="text-body-sm text-on-surface-variant mt-1">{q.priorityReason}</p>
                        </div>
                        <button
                          onClick={() => navigator.clipboard.writeText(q.questionText)}
                          className="shrink-0 p-1.5 text-on-surface-variant hover:text-on-surface rounded"
                        >
                          <Copy size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'conflicts' && (
          <div>
            {conflicts.length === 0 ? (
              <div className="text-center py-16">
                <CheckCircle size={48} className="mx-auto mb-4 text-confirmed opacity-50" />
                <p className="text-body-lg text-on-surface-variant">No conflicts detected</p>
              </div>
            ) : (
              <div className="space-y-4">
                {conflicts.map((conflict) => (
                  <div key={conflict._id} className="p-4 rounded-lg border border-conflict/30 bg-conflict-container/10">
                    <div className="flex items-center gap-2 mb-3">
                      <AlertTriangle size={16} className="text-conflict" />
                      <span className="text-label-lg text-conflict-on-container">Conflict</span>
                    </div>
                    <p className="text-body-md">{conflict.explanation}</p>
                    <div className="mt-2 text-body-sm text-on-surface-variant">
                      {conflict.resolutionStatus === 'unresolved' ? 'Requires manual resolution' : 'Resolved'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
