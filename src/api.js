const AUTH_TOKEN_KEY = 'leadgen_auth_token';
let unauthorizedHandler = null;

export function getAuthToken() {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // ignore storage error
  }
}

export function onUnauthorized(handler) {
  unauthorizedHandler = handler;
}

async function request(path, options = {}) {
  const token = getAuthToken();
  const res = await fetch(path, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.startsWith('/api/auth/login') && !path.startsWith('/api/auth/register')) {
    setAuthToken('');
    if (unauthorizedHandler) unauthorizedHandler();
  }
  if (!res.ok) {
    if (res.status === 404 && !data.error) {
      throw new Error(
        'API endpoint not found (404). Make sure the backend server is running (npm run dev).'
      );
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  me: () => request('/api/auth/me'),
  login: async (payload) => {
    const data = await request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(data.token);
    return data;
  },
  register: async (payload) => {
    const data = await request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(data.token);
    return data;
  },
  logout: async () => {
    try {
      await request('/api/auth/logout', { method: 'POST' });
    } finally {
      setAuthToken('');
    }
  },
  getMeta: () => request('/api/meta'),
  getSettings: () => request('/api/settings'),
  updateSettings: (payload) =>
    request('/api/settings', { method: 'PUT', body: JSON.stringify(payload) }),
  testGmailSmtp: (payload) =>
    request('/api/settings/test-gmail', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),
  getLeads: (filters = {}) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) {
      if (v && v !== 'all') params.set(k, v);
    }
    const qs = params.toString();
    return request(`/api/leads${qs ? `?${qs}` : ''}`);
  },
  addLead: (payload) =>
    request('/api/leads', { method: 'POST', body: JSON.stringify(payload) }),
  scrape: (payload) =>
    request('/api/scrape', { method: 'POST', body: JSON.stringify(payload) }),
  auditLead: (id) => request(`/api/leads/${id}/audit`, { method: 'POST' }),
  generatePitch: (id, provider) =>
    request(`/api/leads/${id}/generate-pitch`, {
      method: 'POST',
      body: JSON.stringify({ provider }),
    }),
  batchPitch: (ids, provider) =>
    request('/api/leads/batch-pitch', {
      method: 'POST',
      body: JSON.stringify({ ids, provider }),
    }),
  sendViaGmail: (id, payload) =>
    request(`/api/leads/${id}/send-gmail`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),
  toggleSent: (id) => request(`/api/leads/${id}/toggle-sent`, { method: 'POST' }),
  updateLead: (id, payload) =>
    request(`/api/leads/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  batchDelete: (ids) =>
    request('/api/leads/batch-delete', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    }),
  purgeNoEmail: () => request('/api/leads/purge-no-email', { method: 'DELETE' }),
  clearAll: () => request('/api/leads/clear-all', { method: 'DELETE' }),
};
