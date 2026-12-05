import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { projectApi } from '@/lib/api';
import { AnalysisVersion } from '@/types';

interface AuditEventEnriched {
  _id: string;
  eventType: string;
  actorUserId: string;
  actorDisplayName?: string;
  createdAt: string;
  changeMetadata?: Record<string, unknown>;
}

export default function RequirementHistoryPage() {
  const { projectId } = useParams<{ projectId: string }>();

  const { data: versionsData } = useQuery({
    queryKey: ['analysis-versions', projectId],
    queryFn: async () => {
      const res = await projectApi.getAnalysisVersions(projectId!);
      return res.data as { versions: AnalysisVersion[] };
    },
    enabled: !!projectId,
  });

  const { data: auditData } = useQuery({
    queryKey: ['audit', projectId],
    queryFn: async () => {
      const res = await projectApi.getAudit(projectId!);
      return res.data as { events: AuditEventEnriched[] };
    },
    enabled: !!projectId,
  });

  const versions = versionsData?.versions || [];
  const events = auditData?.events || [];

  return (
    <div className="max-w-4xl mx-auto px-6 py-6">
      <div className="flex items-center gap-4 mb-8">
        <Link to={`/projects/${projectId}`} className="p-2 rounded hover:bg-surface-container text-on-surface-variant">
          <ArrowLeft size={18} />
        </Link>
        <div>
          <h1 className="text-headline-lg">Requirement history</h1>
          <p className="text-body-sm text-on-surface-variant">Analysis versions and audit events</p>
        </div>
      </div>

      <div className="grid gap-6">
        {/* Analysis versions */}
        <section>
          <h2 className="text-headline-sm mb-4">Analysis versions</h2>
          {versions.length === 0 ? (
            <p className="text-body-md text-on-surface-variant">No analysis versions yet.</p>
          ) : (
            <div className="space-y-3">
              {versions.map((version) => (
                <div key={version._id} className="p-4 bg-surface-container border border-outline-variant rounded-lg">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-headline-sm">Version {version.versionNumber}</span>
                      <p className="text-body-sm text-on-surface-variant mt-1">
                        Category: {version.categoryUsed} · Model: {version.modelId}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className={`text-label-md px-2.5 py-1 rounded-full ${
                        version.validationStatus === 'valid'
                          ? 'bg-confirmed-container text-confirmed-on-container'
                          : 'bg-conflict-container text-conflict-on-container'
                      }`}>
                        {version.validationStatus}
                      </span>
                      <p className="text-body-sm text-on-surface-variant mt-2">
                        {new Date(version.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-4 mt-2 text-body-sm text-on-surface-variant">
                    <span>{version.requirementIds.length} requirements</span>
                    <span>{version.conflictGroupIds.length} conflicts</span>
                    <span>{version.clarificationQuestionIds.length} questions</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Audit log */}
        <section>
          <h2 className="text-headline-sm mb-4">Audit log</h2>
          {events.length === 0 ? (
            <p className="text-body-md text-on-surface-variant">No audit events recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {events.map((event) => (
                <div key={event._id} className="flex items-start gap-4 py-3 border-b border-outline-variant">
                  <div className="text-body-sm text-on-surface-variant tabular-nums w-40 shrink-0">
                    {new Date(event.createdAt).toLocaleString()}
                  </div>
                  <div className="flex-1">
                    <span className="font-mono text-xs bg-surface-container px-2 py-0.5 rounded text-on-surface-variant">
                      {event.eventType}
                    </span>
                    {event.actorDisplayName && (
                      <span className="ml-2 text-body-sm text-on-surface-variant">
                        by {event.actorDisplayName}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
