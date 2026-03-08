import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

export type UserRole = 'worker' | 'admin';

export interface AppUser {
  id: string;
  name: string;
  role: UserRole;
}

interface AuthContextType {
  user: AppUser | null;
  loading: boolean;
  loginAsWorker: (workerId: string, name: string) => void;
  loginAsAdmin: (name: string, password: string) => Promise<boolean>;
  logout: () => void;
}

const ADMIN_ACCOUNTS = [
  { name: 'Admin 1', password: 'chantier2024!' },
  { name: 'Admin 2', password: 'chantier2024!' },
  { name: 'Admin 3', password: 'chantier2024!' },
];

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const saved = localStorage.getItem('app_user');
    if (saved) {
      setUser(JSON.parse(saved));
    }
    setLoading(false);
  }, []);

  const loginAsWorker = (workerId: string, name: string) => {
    const u: AppUser = { id: workerId, name, role: 'worker' };
    setUser(u);
    localStorage.setItem('app_user', JSON.stringify(u));
  };

  const loginAsAdmin = async (name: string, password: string): Promise<boolean> => {
    const admin = ADMIN_ACCOUNTS.find(
      (a) => a.name === name && a.password === password
    );
    if (admin) {
      const u: AppUser = { id: `admin-${name}`, name: admin.name, role: 'admin' };
      setUser(u);
      localStorage.setItem('app_user', JSON.stringify(u));
      return true;
    }
    return false;
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('app_user');
  };

  return (
    <AuthContext.Provider value={{ user, loading, loginAsWorker, loginAsAdmin, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
