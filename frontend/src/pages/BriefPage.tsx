import { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Eye, EyeOff, FileText, Sparkles, Copy, Save, AlertTriangle, RefreshCw } from 'lucide-react';
import { projectApi } from '@/lib/api';
import { Project, BriefDraft, BriefSection } from '@/types';

function SectionEditor({
  section,
  onChange,
  readOnly,
}: {
  section: BriefSection;
  onChange: (content: string) => void;
  readOnly: boolean;
}) {
  return (
    <div className="mb-6">
      <h3 className="text-headline-sm mb-2 text-on-surface-variant">{section.title}</h3>
      {readOnly ? (
        <div className="whitespace-pre-wrap text-body-md text-on-surface">{section.content || 'To be confirmed'}</div>
      ) : (
        <textarea
          value={section.content}
          onChange={(e) => onChange(e.target.value)}
          rows={4}
          className="w-full px-4 py-3 rounded bg-surface-container border border-outline text-on-surface focus:outline-none focus:ring-2 focus:ring-primary resize-y text-body-md"
        />
      )}
    </div>
  );
}

// ─── Conflict recovery panel ──────────────────────────────────────────────────

interface ConflictState {
  serverSections: BriefSection[];
  serverRevision: number;
  localSections: BriefSection[];
}

function BriefConflictPanel({
  conflict,
  onKeepMine,
  onUseServer,
  onDismiss,
}: {
  conflict: ConflictState;
  onKeepMine: () => void;
  onUseServer: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="mb-5 p-4 rounded-lg bg-conflict-container border border-conflict/40">
      <div className="flex items-start gap-3">
        <AlertTriangle size={18} className="shrink-0 mt-0.5 text-conflict" />
        <div className="flex-1">
          <p className="text-body-md font-medium text-conflict-on-container">
            Concurrent edit conflict — the brief was saved by another editor while you were editing.
          </p>
          <p className="text-body-sm text-conflict-on-container opacity-80 mt-1">
            Server is at revision {conflict.serverRevision}. Choose which version to keep:
          </p>
          <div className="flex flex-wrap gap-2 mt-3">
            <button
              onClick={onKeepMine}
              className="px-3 py-1.5 bg-confirmed-container text-confirmed-on-container text-label-md rounded hover:opacity-90"
            >
              Keep my edits (overwrite server)
            </button>
            <button
              onClick={onUseServer}
              className="px-3 py-1.5 border border-outline text-on-surface-variant text-label-md rounded hover:bg-surface-container"
            >
              Use server version (discard my edits)
            </button>
            <button
              onClick={onDismiss}
              className="px-3 py-1.5 border border-outline text-on-surface-variant text-label-md rounded hover:bg-surface-container"
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function BriefPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const queryClient = useQueryClient();
  const [viewType, setViewType] = useState<'internal' | 'client'>('internal');
  const [sections, setSections] = useState<BriefSection[]>([]);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved' | 'error'>('saved');
  const [currentRevision, setCurrentRevision] = useState(1);
  const [conflict, setConflict] = useState<ConflictState | null>(null);
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Keep a ref to the latest sections for the autosave closure
  const sectionsRef = useRef(sections);
  useEffect(() => { sectionsRef.current = sections; }, [sections]);

  const { data: projectData } = useQuery({
    queryKey: ['project', projectId],
    queryFn: async () => {
      const res = await projectApi.get(projectId!);
      return res.data as { project: Project; role: string };
    },
    enabled: !!projectId,
  });

  const { data: briefData, isLoading } = useQuery({
    queryKey: ['brief', projectId, viewType],
    queryFn: async () => {
      const res = await projectApi.getBrief(projectId!, viewType);
      return res.data as { brief: BriefDraft | null };
    },
    enabled: !!projectId,
  });

  useEffect(() => {
    if (briefData?.brief) {
      setSections(briefData.brief.sections);
      setCurrentRevision(briefData.brief.revision);
      setConflict(null);
    }
  }, [briefData]);

  const saveMutation = useMutation({
    mutationFn: async (data: { sections: BriefSection[]; viewType: 'internal' | 'client'; revision: number }) => {
      const res = await projectApi.updateBrief(projectId!, data);
      return res.data as { brief: BriefDraft };
    },
    onSuccess: (data) => {
      setSaveStatus('saved');
      setCurrentRevision(data.brief.revision);
      setConflict(null);
      queryClient.invalidateQueries({ queryKey: ['brief', projectId, viewType] });
    },
    onError: (err: unknown) => {
      const response = (err as { response?: { status?: number; data?: { currentRevision?: number } } }).response;
      if (response?.status === 409 && response.data?.currentRevision != null) {
        // 409 conflict — fetch the server version and present recovery UI
        projectApi.getBrief(projectId!, viewType).then((r) => {
          const serverBrief = (r.data as { brief: BriefDraft | null }).brief;
          if (serverBrief) {
            setConflict({
              serverSections: serverBrief.sections,
              serverRevision: serverBrief.revision,
              localSections: sectionsRef.current,
            });
          }
        }).catch(() => {/* non-fatal */});
      }
      setSaveStatus('error');
    },
  });

  const generateMutation = useMutation({
    mutationFn: async () => {
      const res = await projectApi.generateBrief(projectId!, viewType);
      return res.data as { brief: BriefDraft };
    },
    onSuccess: (data) => {
      setSections(data.brief.sections);
      setCurrentRevision(data.brief.revision);
      setSaveStatus('saved');
      setConflict(null);
    },
  });

  const handleSectionChange = (key: string, content: string) => {
    setSections((prev) => prev.map((s) => s.key === key ? { ...s, content } : s));
    setSaveStatus('unsaved');

    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = setTimeout(() => {
      setSaveStatus('saving');
      saveMutation.mutate({ sections: sectionsRef.current, viewType, revision: currentRevision });
    }, 2000);
  };

  // Conflict resolution handlers
  const handleKeepMine = () => {
    if (!conflict) return;
    // Force-save with the server's revision to win the conflict
    saveMutation.mutate({ sections: conflict.localSections, viewType, revision: conflict.serverRevision });
  };

  const handleUseServer = () => {
    if (!conflict) return;
    setSections(conflict.serverSections);
    setCurrentRevision(conflict.serverRevision);
    setSaveStatus('saved');
    setConflict(null);
  };

  const copyBrief = () => {
    const text = sections.map((s) => `# ${s.title}\n\n${s.content}`).join('\n\n---\n\n');
    navigator.clipboard.writeText(text);
  };

  const project = projectData?.project;
  const role = projectData?.role;
  const canEdit = role === 'owner' || role === 'editor';

  const saveStatusLabels = {
    saved: 'Saved',
    saving: 'Saving…',
    unsaved: 'Unsaved changes',
    error: conflict ? 'Conflict — resolve below' : 'Save failed',
  };

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-on-surface-variant">Loading brief…</div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-6 py-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <Link
            to={`/projects/${projectId}`}
            className="p-2 rounded hover:bg-surface-container text-on-surface-variant"
          >
            <ArrowLeft size={18} />
          </Link>
          <div>
            <h1 className="text-headline-md">{project?.title}</h1>
            <p className="text-body-sm text-on-surface-variant">Project brief</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className={`text-body-sm ${saveStatus === 'error' ? 'text-conflict' : 'text-on-surface-variant'}`}>
            {saveStatusLabels[saveStatus]}
          </span>

          <div className="flex items-center gap-1 p-1 bg-surface-container rounded">
            <button
              onClick={() => setViewType('internal')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-label-md transition-colors ${
                viewType === 'internal' ? 'bg-surface-container-high text-on-surface' : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <EyeOff size={14} />
              Internal
            </button>
            <button
              onClick={() => setViewType('client')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-label-md transition-colors ${
                viewType === 'client' ? 'bg-surface-container-high text-on-surface' : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Eye size={14} />
              Client view
            </button>
          </div>

          {canEdit && (
            <button
              onClick={() => generateMutation.mutate()}
              disabled={generateMutation.isPending || !project?.currentAnalysisVersionId}
              className="flex items-center gap-2 px-3 py-2 bg-ai-suggestion-container text-ai-suggestion-on-container text-label-lg rounded hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              <Sparkles size={14} />
              {generateMutation.isPending ? 'Generating…' : 'Generate from analysis'}
            </button>
          )}

          <button
            onClick={copyBrief}
            disabled={sections.length === 0}
            className="flex items-center gap-2 px-3 py-2 border border-outline text-on-surface-variant text-label-lg rounded hover:bg-surface-container"
          >
            <Copy size={14} />
            Copy
          </button>

          {canEdit && saveStatus === 'unsaved' && (
            <button
              onClick={() => saveMutation.mutate({ sections, viewType, revision: currentRevision })}
              className="flex items-center gap-2 px-3 py-2 bg-primary-container text-on-surface text-label-lg rounded hover:bg-primary/80"
            >
              <Save size={14} />
              Save
            </button>
          )}
        </div>
      </div>

      {/* Conflict recovery panel */}
      {conflict && (
        <BriefConflictPanel
          conflict={conflict}
          onKeepMine={handleKeepMine}
          onUseServer={handleUseServer}
          onDismiss={() => setConflict(null)}
        />
      )}

      {/* Warning for client view */}
      {viewType === 'client' && (
        <div className="mb-5 p-3 rounded bg-ai-suggestion-container text-ai-suggestion-on-container text-body-sm">
          Client view: internal analysis notes and AI confidence scores are excluded from this view.
        </div>
      )}

      {/* Brief content */}
      {sections.length === 0 ? (
        <div className="text-center py-16">
          <FileText size={48} className="mx-auto mb-4 text-on-surface-variant opacity-50" />
          <p className="text-body-lg text-on-surface-variant mb-4">No brief yet</p>
          {canEdit && project?.currentAnalysisVersionId && (
            <button
              onClick={() => generateMutation.mutate()}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-container text-on-surface font-medium rounded"
            >
              <Sparkles size={16} />
              Generate brief from analysis
            </button>
          )}
          {!project?.currentAnalysisVersionId && (
            <p className="text-body-sm text-on-surface-variant">
              Run analysis first, then generate a brief.
            </p>
          )}
        </div>
      ) : (
        <div className="bg-surface-container-low border border-outline-variant rounded-lg p-8">
          <div className="mb-8">
            <h2 className="text-headline-lg mb-1">{project?.title}</h2>
            <p className="text-body-sm text-on-surface-variant">
              {viewType === 'client' ? 'Client-facing brief' : 'Internal brief'} •
              Revision {currentRevision}
            </p>
          </div>
          <div>
            {sections
              .sort((a, b) => a.order - b.order)
              .map((section) => (
                <SectionEditor
                  key={section.key}
                  section={section}
                  onChange={(content) => handleSectionChange(section.key, content)}
                  readOnly={!canEdit}
                />
              ))}
          </div>
          {project?.analysisStale && (
            <div className="mt-6 p-3 rounded bg-unclear-container text-unclear-on-container text-body-sm flex items-center gap-2">
              <RefreshCw size={14} className="shrink-0" />
              New evidence has been added since the last analysis. Consider re-running analysis to update this brief.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
