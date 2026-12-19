import { useCallback, useEffect, useState } from 'react';
import api, {
  getActiveWorkspaceId,
  getStoredToken,
  setActiveWorkspaceId,
  setStoredToken,
} from '../lib/api';
import { AuthContext } from './contexts';

export function AuthProvider({ children }) {
  const [authUser, setAuthUser] = useState(null);
  const [workspaceUser, setWorkspaceUser] = useState(null);
  const [workspaceRole, setWorkspaceRole] = useState('owner');
  const [canEditWorkspace, setCanEditWorkspace] = useState(true);
  const [sharedWorkspaces, setSharedWorkspaces] = useState([]);
  const [activeWorkspaceId, setActiveWorkspaceState] = useState(() => getActiveWorkspaceId());
  const [loading, setLoading] = useState(true);

  const applyMePayload = useCallback((data) => {
    const me = data?.user || null;
    const wsUser = data?.workspaceUser || me;
    const role = data?.workspaceRole || 'owner';
    const canEdit = data?.canEditWorkspace !== undefined ? Boolean(data.canEditWorkspace) : role !== 'partner-read';
    setAuthUser(me);
    setWorkspaceUser(wsUser);
    setWorkspaceRole(role);
    setCanEditWorkspace(canEdit);
    setSharedWorkspaces(Array.isArray(data?.sharedWorkspaces) ? data.sharedWorkspaces : []);
    if (role === 'owner') {
      setActiveWorkspaceId('');
      setActiveWorkspaceState('');
    }
  }, []);

  const loadCurrentUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setAuthUser(null);
      setWorkspaceUser(null);
      setWorkspaceRole('owner');
      setCanEditWorkspace(true);
      setSharedWorkspaces([]);
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get('/api/auth/me');
      applyMePayload(data);
    } catch (err) {
      const code = err?.response?.data?.code;
      if (code === 'WORKSPACE_ACCESS_REVOKED') {
        setActiveWorkspaceId('');
        setActiveWorkspaceState('');
        try {
          const { data } = await api.get('/api/auth/me');
          applyMePayload(data);
          return;
        } catch {
        }
      }
      setStoredToken('');
      setActiveWorkspaceId('');
      setActiveWorkspaceState('');
      setAuthUser(null);
      setWorkspaceUser(null);
      setWorkspaceRole('owner');
      setCanEditWorkspace(true);
      setSharedWorkspaces([]);
    } finally {
      setLoading(false);
    }
  }, [applyMePayload]);

  useEffect(() => {
    loadCurrentUser();
  }, [loadCurrentUser]);

  useEffect(() => {
    const handleRevoked = () => {
      setActiveWorkspaceId('');
      setActiveWorkspaceState('');
      loadCurrentUser();
    };
    window.addEventListener('sellerdesk:workspace-revoked', handleRevoked);
    return () => window.removeEventListener('sellerdesk:workspace-revoked', handleRevoked);
  }, [loadCurrentUser]);

  const login = async (credentials) => {
    setActiveWorkspaceId('');
    setActiveWorkspaceState('');
    const { data } = await api.post('/api/auth/login', credentials);
    setStoredToken(data.token);
    applyMePayload(data);
    return data.user;
  };

  const loginDemo = async () => {
    setActiveWorkspaceId('');
    setActiveWorkspaceState('');
    const { data } = await api.post('/api/auth/demo');
    setStoredToken(data.token);
    applyMePayload(data);
    return data.user;
  };

  const register = async (payload) => {
    setActiveWorkspaceId('');
    setActiveWorkspaceState('');
    const { data } = await api.post('/api/auth/register', payload);
    setStoredToken(data.token);
    applyMePayload(data);
    return data.user;
  };

  const updateProfile = async (payload) => {
    const { data } = await api.put('/api/auth/profile', payload);
    setAuthUser(data.user);
    if (workspaceRole === 'owner') {
      setWorkspaceUser(data.user);
    }
    return data.user;
  };

  const switchWorkspace = async (ownerId = '') => {
    const nextId = ownerId && String(ownerId) !== String(authUser?.id || '') ? String(ownerId) : '';
    setActiveWorkspaceId(nextId);
    setActiveWorkspaceState(nextId);
    const { data } = await api.get('/api/auth/me');
    applyMePayload(data);
    return data;
  };

  const logout = () => {
    setStoredToken('');
    setActiveWorkspaceId('');
    setActiveWorkspaceState('');
    setAuthUser(null);
    setWorkspaceUser(null);
    setWorkspaceRole('owner');
    setCanEditWorkspace(true);
    setSharedWorkspaces([]);
  };

  const activeUser = workspaceUser || authUser;

  return (
    <AuthContext.Provider
      value={{
        user: activeUser,
        authUser,
        workspaceUser: activeUser,
        workspaceRole,
        canEditWorkspace,
        isReadOnly: workspaceRole === 'partner-read',
        isPartnerWorkspace: workspaceRole !== 'owner',
        activeWorkspaceId,
        sharedWorkspaces,
        loading,
        isAuthenticated: Boolean(authUser),
        login,
        loginDemo,
        register,
        updateProfile,
        switchWorkspace,
        refreshAuth: loadCurrentUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
