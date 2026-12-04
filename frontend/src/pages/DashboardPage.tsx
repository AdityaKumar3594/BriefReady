import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus, Folder } from 'lucide-react';
import { workspaceApi, projectApi } from '@/lib/api';
import { Workspace, Project } from '@/types';

export default function DashboardPage() {
  const { data: workspacesData } = useQuery({
    queryKey: ['workspaces'],
    queryFn: async () => {
      const res = await workspaceApi.list();
      return res.data as { workspaces: Workspace[] };
    },
  });

  const workspaces = workspacesData?.workspaces || [];
  const primaryWorkspace = workspaces[0];

  const { data: projectsData } = useQuery({
    queryKey: ['projects', primaryWorkspace?._id],
    queryFn: async () => {
      if (!primaryWorkspace) return null;
      const res = await projectApi.listForWorkspace(primaryWorkspace._id);
      return res.data as { projects: Project[] };
    },
    enabled: !!primaryWorkspace,
  });

  const projects = projectsData?.projects || [];

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-headline-lg mb-1">Projects</h1>
          <p className="text-body-md text-on-surface-variant">
            {primaryWorkspace?.name || 'Loading workspace…'}
          </p>
        </div>
        <Link
          to="/new-analysis"
          className="flex items-center gap-2 px-4 py-2.5 bg-primary-container text-on-surface font-medium rounded hover:bg-primary/80 transition-colors"
        >
          <Plus size={18} />
          New analysis
        </Link>
      </div>

      {projects.length === 0 ? (
        <div className="text-center py-16">
          <Folder size={48} className="mx-auto mb-4 text-on-surface-variant opacity-50" />
          <p className="text-body-lg text-on-surface-variant mb-6">No projects yet</p>
          <Link
            to="/new-analysis"
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary-container text-on-surface font-medium rounded hover:bg-primary/80 transition-colors"
          >
            <Plus size={18} />
            Create your first analysis
          </Link>
        </div>
      ) : (
        <div className="grid gap-4">
          {projects.map((project) => (
            <Link
              key={project._id}
              to={`/projects/${project._id}`}
              className="block p-5 bg-surface-container border border-outline-variant rounded-lg hover:border-primary transition-colors"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <h3 className="text-headline-sm mb-2">{project.title}</h3>
                  <div className="flex items-center gap-4 text-body-sm text-on-surface-variant">
                    <span>Category: {project.confirmedCategory || 'Pending'}</span>
                    <span>•</span>
                    <span>Created {new Date(project.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
