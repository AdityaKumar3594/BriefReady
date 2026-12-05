import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import LoginPage from '@/pages/LoginPage';
import RegisterPage from '@/pages/RegisterPage';
import DashboardPage from '@/pages/DashboardPage';
import NewAnalysisPage from '@/pages/NewAnalysisPage';
import AnalysisWorkspacePage from '@/pages/AnalysisWorkspacePage';
import AISuggestionsPage from '@/pages/AISuggestionsPage';
import MissingDecisionsPage from '@/pages/MissingDecisionsPage';
import BriefPage from '@/pages/BriefPage';
import RequirementHistoryPage from '@/pages/RequirementHistoryPage';
import TeamWorkspacePage from '@/pages/TeamWorkspacePage';
import SettingsPage from '@/pages/SettingsPage';
import AppShell from '@/components/layout/AppShell';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-surface">
        <div className="text-on-surface-variant text-label-lg">Loading…</div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route
        path="/*"
        element={
          <RequireAuth>
            <AppShell>
              <Routes>
                <Route index element={<Navigate to="/dashboard" replace />} />
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="new-analysis" element={<NewAnalysisPage />} />
                <Route path="projects/:projectId" element={<AnalysisWorkspacePage />} />
                <Route path="projects/:projectId/suggestions" element={<AISuggestionsPage />} />
                <Route path="projects/:projectId/questions" element={<MissingDecisionsPage />} />
                <Route path="projects/:projectId/brief" element={<BriefPage />} />
                <Route path="projects/:projectId/history" element={<RequirementHistoryPage />} />
                <Route path="workspace/:workspaceId/team" element={<TeamWorkspacePage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Routes>
            </AppShell>
          </RequireAuth>
        }
      />
    </Routes>
  );
}
