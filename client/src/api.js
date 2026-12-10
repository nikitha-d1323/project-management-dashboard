const BASE = import.meta.env.VITE_API_URL || '/api';
const TOKEN_KEY = 'pm_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) =>
  token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY);

// Called when the server says our token is no longer valid
let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

async function request(path, options = {}) {
  const token = getToken();
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  if (res.status === 204) return null;

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized();
    throw new Error(data.errors?.join(', ') || data.error || 'Request failed');
  }
  return data;
}

const send = (method, body) => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

export const api = {
  // auth
  login: (body) => request('/auth/login', send('POST', body)),
  register: (body) => request('/auth/register', send('POST', body)),
  me: () => request('/auth/me'),

  // users
  getUsers: () => request('/users'),
  setUserRole: (id, role) => request(`/users/${id}/role`, send('PUT', { role })),

  // projects
  getProjects: () => request('/projects'),
  getProject: (id) => request(`/projects/${id}`),
  createProject: (body) => request('/projects', send('POST', body)),
  updateProject: (id, body) => request(`/projects/${id}`, send('PUT', body)),
  deleteProject: (id) => request(`/projects/${id}`, send('DELETE')),
  addMember: (id, userId) => request(`/projects/${id}/members`, send('POST', { user_id: userId })),
  removeMember: (id, userId) => request(`/projects/${id}/members/${userId}`, send('DELETE')),

  // tasks
  getTasks: (projectId) => request(`/projects/${projectId}/tasks`),
  createTask: (projectId, body) => request(`/projects/${projectId}/tasks`, send('POST', body)),
  updateTask: (id, body) => request(`/tasks/${id}`, send('PUT', body)),
  moveTask: (id, status, index) => request(`/tasks/${id}/move`, send('PATCH', { status, index })),
  deleteTask: (id) => request(`/tasks/${id}`, send('DELETE')),

  // dashboard
  getStats: (projectId) => request(`/stats${projectId ? `?project=${projectId}` : ''}`),
};
