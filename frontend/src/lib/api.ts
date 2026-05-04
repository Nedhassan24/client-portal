const API_BASE = '/api';

export const api = {
  async getHealth() {
    try {
      const res = await fetch('/api/health');
      if (!res.ok) return null;
      return res.json();
    } catch {
      return null;
    }
  },

  getHeaders: () => {
    const token = localStorage.getItem('token');
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  },

  async login(email: string, password: string) {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const error = await res.json();
      throw new Error(error.detail || error.error || 'Login failed');
    }
    return res.json();
  },

  async register(email: string, password: string, name: string) {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name }),
    });
    if (!res.ok) {
      const error = await res.json();
      // Handle Pydantic validation errors (password strength, email format)
      if (error.detail && Array.isArray(error.detail)) {
        const messages = error.detail.map((d: any) => d.msg || d.message || JSON.stringify(d));
        throw new Error(messages.join('. '));
      }
      throw new Error(error.detail || error.error || 'Registration failed');
    }
    return res.json();
  },

  async getDocuments() {
    try {
      const res = await fetch(`${API_BASE}/documents`, {
        headers: this.getHeaders(),
      });
      if (!res.ok) {
        if (res.status === 401) {
          localStorage.removeItem('token');
          localStorage.removeItem('user');
          window.location.reload();
        }
        const error = await res.json().catch(() => ({}));
        throw new Error(error.detail || error.error || 'Failed to fetch documents');
      }
      return res.json();
    } catch (err: any) {
      if (err.message === 'Failed to fetch') {
        throw new Error('Cannot connect to backend. Is the Python server running on port 8000?');
      }
      throw err;
    }
  },

  async uploadDocument(
    file: File,
    metadata?: { tax_year?: string; category?: string; notes?: string }
  ) {
    const formData = new FormData();
    formData.append('file', file);
    if (metadata?.tax_year) formData.append('tax_year', metadata.tax_year);
    if (metadata?.category) formData.append('category', metadata.category);
    if (metadata?.notes) formData.append('notes', metadata.notes);

    const token = localStorage.getItem('token');
    const res = await fetch(`${API_BASE}/documents/upload`, {
      method: 'POST',
      headers: {
        'Authorization': token ? `Bearer ${token}` : '',
      },
      body: formData,
    });
    if (!res.ok) {
      const error = await res.json();
      throw new Error(error.detail || error.error || 'Upload failed');
    }
    return res.json();
  },

  async downloadDocument(filename: string, originalName: string) {
    const token = localStorage.getItem('token');
    const res = await fetch(`${API_BASE}/documents/download/${filename}`, {
      headers: {
        'Authorization': token ? `Bearer ${token}` : '',
      },
    });
    if (!res.ok) throw new Error('Download failed');
    
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = originalName;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    a.remove();
  },

  async summarizeDocument(documentId: number) {
    const res = await fetch(`${API_BASE}/documents/${documentId}/summarize`, {
      method: 'POST',
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw new Error(error.detail || error.error || 'Summarization failed');
    }
    return res.json();
  },

  async chat(message: string, documentId?: number) {
    const body: any = { message };
    if (documentId !== undefined) {
      body.document_id = documentId;
    }

    const res = await fetch(`${API_BASE}/chat`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw new Error(error.detail || error.error || 'Chat failed');
    }
    return res.json();
  },

  async getAuditLog(page: number = 1, perPage: number = 50, actionFilter?: string) {
    const params = new URLSearchParams({
      page: String(page),
      per_page: String(perPage),
    });
    if (actionFilter) params.append('action_filter', actionFilter);

    const res = await fetch(`${API_BASE}/audit-log?${params}`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw new Error(error.detail || error.error || 'Failed to fetch audit log');
    }
    return res.json();
  },

  // --- Admin endpoints ---

  async getUsers() {
    const res = await fetch(`${API_BASE}/admin/users`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw new Error(error.detail || error.error || 'Failed to fetch users');
    }
    return res.json();
  },

  async changeUserRole(userId: number, role: string) {
    const res = await fetch(`${API_BASE}/admin/users/${userId}/role`, {
      method: 'PATCH',
      headers: this.getHeaders(),
      body: JSON.stringify({ role }),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw new Error(error.detail || error.error || 'Failed to change role');
    }
    return res.json();
  },

  async changeUserStatus(userId: number, isActive: boolean) {
    const res = await fetch(`${API_BASE}/admin/users/${userId}/status`, {
      method: 'PATCH',
      headers: this.getHeaders(),
      body: JSON.stringify({ is_active: isActive }),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw new Error(error.detail || error.error || 'Failed to change status');
    }
    return res.json();
  },

  // --- AI Settings endpoints ---

  async getAISettings() {
    const res = await fetch(`${API_BASE}/admin/settings/ai`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw new Error(error.detail || error.error || 'Failed to fetch AI settings');
    }
    return res.json();
  },

  async updateAISettings(settings: {
    ai_provider?: string;
    openai_api_key?: string;
    openai_model?: string;
    anthropic_api_key?: string;
    anthropic_model?: string;
  }) {
    const res = await fetch(`${API_BASE}/admin/settings/ai`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(settings),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw new Error(error.detail || error.error || 'Failed to update AI settings');
    }
    return res.json();
  },
};
