import { Link, useLocation } from 'react-router-dom';
import { FileText, Settings, LogOut, Users } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { ReactNode } from 'react';

export default function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const location = useLocation();

  const isActive = (path: string) => location.pathname.startsWith(path);

  return (
    <div className="flex h-screen overflow-hidden bg-surface">
      {/* Sidebar */}
      <aside className="w-60 flex flex-col border-r border-outline-variant bg-surface-container-low">
        <div className="px-6 py-5 border-b border-outline-variant">
          <h1 className="text-headline-md text-primary font-semibold">BriefReady</h1>
          <p className="text-body-sm text-on-surface-variant mt-0.5">Evidence-first scope</p>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          <Link
            to="/dashboard"
            className={`flex items-center gap-3 px-3 py-2 rounded transition-colors ${
              isActive('/dashboard')
                ? 'bg-primary-container text-on-surface font-medium'
                : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
            }`}
          >
            <FileText size={18} />
            <span className="text-label-lg">Projects</span>
          </Link>
          
          {location.pathname.includes('/workspace/') && (
            <Link
              to={`${location.pathname}/team`}
              className={`flex items-center gap-3 px-3 py-2 rounded transition-colors ${
                isActive('/team')
                  ? 'bg-primary-container text-on-surface font-medium'
                  : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
              }`}
            >
              <Users size={18} />
              <span className="text-label-lg">Team</span>
            </Link>
          )}

          <Link
            to="/settings"
            className={`flex items-center gap-3 px-3 py-2 rounded transition-colors ${
              isActive('/settings')
                ? 'bg-primary-container text-on-surface font-medium'
                : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
            }`}
          >
            <Settings size={18} />
            <span className="text-label-lg">Settings</span>
          </Link>
        </nav>

        <div className="px-3 py-4 border-t border-outline-variant">
          <div className="px-3 py-2 mb-2">
            <p className="text-label-md text-on-surface">{user?.displayName}</p>
            <p className="text-body-sm text-on-surface-variant">{user?.email}</p>
          </div>
          <button
            onClick={() => logout()}
            className="flex items-center gap-3 w-full px-3 py-2 rounded text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors"
          >
            <LogOut size={18} />
            <span className="text-label-lg">Log out</span>
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-auto">{children}</main>
    </div>
  );
}
