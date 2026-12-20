import React, { createContext, useContext, useEffect, useState } from 'react';
import { authApi } from '../services/api';
import type { User } from '../types/api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const saved = localStorage.getItem('aml_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      localStorage.removeItem('aml_user');
      return null;
    }
  });
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('aml_token'));
  const [loading, setLoading] = useState<boolean>(!!localStorage.getItem('aml_token'));

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    authApi
      .me()
      .then((u) => {
        setUser(u);
        localStorage.setItem('aml_user', JSON.stringify(u));
      })
      .catch(() => {
        localStorage.removeItem('aml_token');
        localStorage.removeItem('aml_user');
        setToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, [token]);

  const login = async (username: string, password: string) => {
    const res = await authApi.login(username, password);
    localStorage.setItem('aml_token', res.access_token);
    setToken(res.access_token);
    const me = res.user ?? (await authApi.me());
    setUser(me);
    localStorage.setItem('aml_user', JSON.stringify(me));
  };

  const logout = () => {
    localStorage.removeItem('aml_token');
    localStorage.removeItem('aml_user');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        login,
        logout,
        isAuthenticated: !!token,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
