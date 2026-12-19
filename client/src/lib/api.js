import axios from 'axios';
import brand from '../config/brand';

const TOKEN_STORAGE_KEY = brand.tokenStorageKey;
const WORKSPACE_STORAGE_KEY = `${brand.storagePrefix}_active_workspace`;

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY) || '';
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function getActiveWorkspaceId() {
  try {
    return localStorage.getItem(WORKSPACE_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setActiveWorkspaceId(workspaceId) {
  try {
    if (workspaceId) {
      localStorage.setItem(WORKSPACE_STORAGE_KEY, String(workspaceId));
    } else {
      localStorage.removeItem(WORKSPACE_STORAGE_KEY);
    }
  } catch {
  }
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '',
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const activeWorkspaceId = getActiveWorkspaceId();
  if (activeWorkspaceId) {
    config.headers['X-Workspace-Id'] = activeWorkspaceId;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const code = error?.response?.data?.code;
    if (error?.response?.status === 403 && code === 'WORKSPACE_ACCESS_REVOKED') {
      setActiveWorkspaceId('');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sellerdesk:workspace-revoked'));
      }
    }
    return Promise.reject(error);
  }
);

export function extractApiError(err, fallback = 'Something went wrong. Please try again.') {
  return err?.response?.data?.error || err?.message || fallback;
}

export default api;
