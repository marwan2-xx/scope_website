import { createContext, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from '../api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!getToken()); // only wait if a token exists

  // Restore the session on page refresh
  useEffect(() => {
    if (!getToken()) return;
    api.get('/auth/me')
      .then((d) => setUser(d.user))
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  const authenticate = async (path, body) => {
    const data = await api.post(path, body);
    setToken(data.token);
    setUser(data.user);
  };

  const login = (email, password) => authenticate('/auth/login', { email, password });
  const register = (username, email, password) => authenticate('/auth/register', { username, email, password });
  const updateProfile = async (fields) => {
    const { user: updated } = await api.patch('/auth/me', fields);
    setUser((current) => current?.id === updated.id ? { ...updated, avatarUrl: current.avatarUrl } : current);
  };
  const updateAvatar = async (file) => {
    const body = new FormData();
    body.append('avatar', file);
    const { user: updated } = await api.post('/auth/me/avatar', body);
    setUser((current) => current?.id === updated.id ? { ...current, avatarUrl: updated.avatarUrl } : current);
  };

  const logout = async () => {
    try { await api.post('/auth/logout'); } catch { /* token is dropped either way */ }
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateProfile, updateAvatar }}>
      {children}
    </AuthContext.Provider>
  );
}
