import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authAPI } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('sb_token'));
  const [loading, setLoading] = useState(true);

  // Restore session on mount
  useEffect(() => {
    const init = async () => {
      if (!token) { setLoading(false); return; }
      try {
        const { data } = await authAPI.getMe();
        setUser(data.data.user);
      } catch {
        localStorage.removeItem('sb_token');
        localStorage.removeItem('sb_user');
        setToken(null);
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [token]);

  const saveAuth = useCallback((userData, authToken) => {
    localStorage.setItem('sb_token', authToken);
    localStorage.setItem('sb_user', JSON.stringify(userData));
    setToken(authToken);
    setUser(userData);
  }, []);

  const login = useCallback(async (email, password) => {
    const { data } = await authAPI.login({ email, password });
    saveAuth(data.data.user, data.data.token);
    return data;
  }, [saveAuth]);

  const register = useCallback(async (name, email, password) => {
    const { data } = await authAPI.register({ name, email, password });
    saveAuth(data.data.user, data.data.token);
    return data;
  }, [saveAuth]);

  const googleLogin = useCallback(async (googleData) => {
    const { data } = await authAPI.googleLogin(googleData);
    saveAuth(data.data.user, data.data.token);
    return data;
  }, [saveAuth]);

  const logout = useCallback(() => {
    localStorage.removeItem('sb_token');
    localStorage.removeItem('sb_user');
    setToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, googleLogin, logout, isAuthenticated: !!user }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
