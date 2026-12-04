import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach token from localStorage as Bearer if cookie is not set
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('briefready_token');
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Only redirect to login if we get a 401 on a non-auth endpoint.
    // Never redirect on /auth/me — that is the initial session check and a 401
    // there just means the user is not logged in yet, which is normal.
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
  approveProposal: (projectId: string, proposalId: string) =>
    api.post(`/projects/${projectId}/proposals/${proposalId}/approve`),
  rejectProposal: (projectId: string, proposalId: string) =>
    api.post(`/projects/${projectId}/proposals/${proposalId}/reject`),
  getBrief: (id: string, view: 'internal' | 'client' = 'internal') =>
    api.get(`/projects/${id}/brief?view=${view}`),
  updateBrief: (id: string, data: object) => api.patch(`/projects/${id}/brief`, data),
  generateBrief: (id: string, view: 'internal' | 'client' = 'internal') =>
    api.post(`/projects/${id}/brief/generate?view=${view}`),
  getStakeholders: (id: string) => api.get(`/projects/${id}/stakeholders`),
  addStakeholder: (id: string, data: object) => api.post(`/projects/${id}/stakeholders`, data),
  getAudit: (id: string) => api.get(`/projects/${id}/audit`),
};
