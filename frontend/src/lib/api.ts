import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true, // always send the httpOnly cookie
  headers: {
    'Content-Type': 'application/json',
  },
});

// Fallback: attach token from localStorage as Bearer only when present.
// In production the server no longer returns the token in the body, so this
// fallback only triggers for local development tools (e.g. Postman flows that
// manually set briefready_token).  The httpOnly cookie is the primary path.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('briefready_token');
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    // If the server includes a token in the body (dev-only), persist it so the
    // Bearer fallback above keeps working without a page reload.
    const data = response.data as { token?: string } | undefined;
    if (data?.token) {
      localStorage.setItem('briefready_token', data.token);
    }
    return response;
  },
  (error) => {
    // Only redirect to login on 401 for non-auth endpoints.
    // /auth/me is the session-restore check — 401 there just means no session.
    const url: string = error.config?.url ?? '';
    const isAuthCheck = url.includes('/auth/me');
    if (error.response?.status === 401 && !isAuthCheck) {
      localStorage.removeItem('briefready_token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default api;

// Typed API helpers
export const authApi = {
  register: (data: { email: string; displayName: string; password: string }) =>
    api.post('/auth/register', data),
  login: (data: { email: string; password: string }) =>
    api.post('/auth/login', data),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me'),
};

export const workspaceApi = {
  list: () => api.get('/workspaces'),
  create: (data: { name: string; type: 'personal' | 'team' }) =>
    api.post('/workspaces', data),
  get: (id: string) => api.get(`/workspaces/${id}`),
  updateConsent: (id: string, data: { enabled: boolean }) =>
    api.patch(`/workspaces/${id}/ai-consent`, data),
  getMembers: (id: string) => api.get(`/workspaces/${id}/members`),
  addMember: (id: string, data: { email: string; role: 'editor' | 'viewer' }) =>
    api.post(`/workspaces/${id}/members`, data),
  updateMemberRole: (id: string, userId: string, data: { role: 'editor' | 'viewer' }) =>
    api.patch(`/workspaces/${id}/members/${userId}`, data),
  removeMember: (id: string, userId: string) =>
    api.delete(`/workspaces/${id}/members/${userId}`),
};

export const projectApi = {
  create: (data: { workspaceId: string; title: string; originalRequest: string }) =>
    api.post('/projects', data),
  get: (id: string) => api.get(`/projects/${id}`),
  listForWorkspace: (workspaceId: string) => api.get(`/projects/workspace/${workspaceId}`),
  getEvidence: (id: string) => api.get(`/projects/${id}/evidence`),
  addEvidence: (id: string, data: object) => api.post(`/projects/${id}/evidence`, data),
  suggestCategory: (id: string) => api.post(`/projects/${id}/category-suggestion`),
  confirmCategory: (id: string, data: { confirmedCategory: string; status: string }) =>
    api.patch(`/projects/${id}/category-confirmation`, data),
  updateCategory: (id: string, data: { confirmedCategory: string; status: string }) =>
    api.patch(`/projects/${id}/category`, data),
  analyse: (id: string) => api.post(`/projects/${id}/analyse`, {}, { timeout: 120000 }),
  getAnalysis: (id: string) => api.get(`/projects/${id}/analysis`),
  getAnalysisVersion: (id: string, analysisId: string) => api.get(`/projects/${id}/analysis/${analysisId}`),
  getRequirements: (id: string, params?: { status?: string; lifecycle?: string }) =>
    api.get(`/projects/${id}/requirements`, { params }),
  getRequirement: (projectId: string, requirementId: string) =>
    api.get(`/projects/${projectId}/requirements/${requirementId}`),
  getQuestions: (id: string) => api.get(`/projects/${id}/clarification-questions`),
  addResponse: (projectId: string, questionId: string, data: object) =>
    api.post(`/projects/${projectId}/clarification-questions/${questionId}/responses`, data),
  getConflicts: (id: string) => api.get(`/projects/${id}/conflicts`),
  getAnalysisVersions: (id: string) => api.get(`/projects/${id}/analysis-versions`),
  createProposal: (projectId: string, requirementId: string, data: object) =>
    api.post(`/projects/${projectId}/requirements/${requirementId}/proposals`, data),
  getBrief: (id: string, view: 'internal' | 'client' = 'internal') =>
    api.get(`/projects/${id}/brief?view=${view}`),
  updateBrief: (id: string, data: object) => api.patch(`/projects/${id}/brief`, data),
  generateBrief: (id: string, view: 'internal' | 'client' = 'internal') =>
    api.post(`/projects/${id}/brief/generate?view=${view}`),
  getStakeholders: (id: string) => api.get(`/projects/${id}/stakeholders`),
  addStakeholder: (id: string, data: object) => api.post(`/projects/${id}/stakeholders`, data),
  getAudit: (id: string) => api.get(`/projects/${id}/audit`),

  // ── Phase 3 ──────────────────────────────────────────────────────────────
  // Completeness
  getCompleteness: (id: string) => api.get(`/projects/${id}/completeness`),
  evaluateCompleteness: (id: string) => api.post(`/projects/${id}/completeness/evaluate`, {}),
  markNotApplicable: (projectId: string, itemKey: string, reason: string) =>
    api.patch(`/projects/${projectId}/completeness/${itemKey}/not-applicable`, { reason }),

  // AI Suggestions
  getSuggestions: (id: string) => api.get(`/projects/${id}/suggestions`),
  generateSuggestions: (id: string) => api.post(`/projects/${id}/suggestions/generate`, {}, { timeout: 120000 }),
  reviewSuggestion: (projectId: string, suggestionId: string, data: { action: string; reviewNote?: string; proposedValue?: string }) =>
    api.post(`/projects/${projectId}/suggestions/${suggestionId}/review`, data),
  editSuggestion: (projectId: string, suggestionId: string, data: { suggestedInterpretation: string }) =>
    api.patch(`/projects/${projectId}/suggestions/${suggestionId}`, data),

  // Proposals
  getProposals: (id: string, status?: string) =>
    api.get(`/projects/${id}/proposals`, { params: status ? { status } : {} }),
  approveProposal: (projectId: string, proposalId: string) =>
    api.post(`/projects/${projectId}/proposals/${proposalId}/approve`, {}),
  rejectProposal: (projectId: string, proposalId: string, reason?: string) =>
    api.post(`/projects/${projectId}/proposals/${proposalId}/reject`, { reason }),

  // Conflict resolution
  resolveConflict: (projectId: string, conflictId: string, data: {
    resolution: string;
    selectedRequirementId?: string;
    customText?: string;
  }) => api.post(`/projects/${projectId}/conflicts/${conflictId}/resolve`, data),

  // Domain checklist
  getDomainChecklist: (id: string) => api.get(`/projects/${id}/domain-checklist`),
};
