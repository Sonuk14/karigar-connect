import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('kc_token');
    if (!token) {
      setLoading(false);
      return undefined;
    }
    api('/api/auth/me')
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
    return undefined;
  }, []);

  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener('kc-unauthorized', onUnauthorized);
    return () => window.removeEventListener('kc-unauthorized', onUnauthorized);
  }, []);

  const value = useMemo(() => ({
    user,
    loading,
    async login(email, password) {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem('kc_token', data.token);
      setUser(data.user);
      return data.user;
    },
    async register(payload) {
      const data = await api('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      localStorage.setItem('kc_token', data.token);
      setUser(data.user);
      return data.user;
    },
    async refresh() {
      const me = await api('/api/auth/me');
      setUser(me);
      return me;
    },
    logout() {
      localStorage.removeItem('kc_token');
      setUser(null);
    },
  }), [user, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
