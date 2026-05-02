import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

// Attach token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('sb_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Handle 401s globally
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('sb_token');
      localStorage.removeItem('sb_user');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

/* ── Auth ── */
export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  googleLogin: (data) => api.post('/auth/google/token', data),
  getMe: () => api.get('/auth/me'),
};

/* ── Documents ── */
export const documentsAPI = {
  upload: (files, onProgress) => {
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    return api.post('/documents/upload', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
      onUploadProgress: onProgress,
    });
  },
  list: () => api.get('/documents'),
  get: (id) => api.get(`/documents/${id}`),
  delete: (id) => api.delete(`/documents/${id}`),
};

/* ── Query (RAG) ── */
export const queryAPI = {
  /** Non-streaming query */
  ask: (data) => api.post('/query', { ...data, stream: false }),

  /** Streaming query via SSE fetch */
  askStream: async (data, onChunk, onSources, onDone, onError) => {
    const token = localStorage.getItem('sb_token');
    try {
      const res = await fetch(`${API_BASE}/query`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ...data, stream: true }),
      });

      if (!res.ok) {
        const err = await res.json();
        onError?.(err.message || 'Request failed');
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const payload = JSON.parse(line.slice(6));
            switch (payload.type) {
              case 'sources':
                onSources?.(payload.sources, payload.conversationId);
                break;
              case 'chunk':
                onChunk?.(payload.content);
                break;
              case 'done':
                onDone?.(payload.conversationId, payload.conversationTitle);
                break;
              case 'error':
                onError?.(payload.message);
                break;
            }
          } catch { /* skip malformed lines */ }
        }
      }
    } catch (err) {
      onError?.(err.message || 'Network error');
    }
  },

  listConversations: () => api.get('/query/conversations'),
  getConversation: (id) => api.get(`/query/conversations/${id}`),
  deleteConversation: (id) => api.delete(`/query/conversations/${id}`),
};

export default api;
