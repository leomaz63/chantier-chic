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
  loginAsWorker: (workerId: string, name: string, password: string) => Promise<boolean>;
  loginAsAdmin: (password: string) => Promise<boolean>;
  logout: () => void;
}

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

  const loginAsWorker = async (workerId: string, name: string, password: string): Promise<boolean> => {
    const { data, error } = await supabase.rpc('verify_worker_password', {
      p_worker_id: workerId,
      p_password: password,
    });
    if (error || !data) return false;
    const u: AppUser = { id: workerId, name, role: 'worker' };
    setUser(u);
    localStorage.setItem('app_user', JSON.stringify(u));
    return true;
  };

  const loginAsAdmin = async (password: string): Promise<boolean> => {
    const { data, error } = await supabase.rpc('verify_admin_password', {
      p_password: password,
    });
    if (error || !data) return false;
    const u: AppUser = { id: 'admin', name: 'Associé', role: 'admin' };
    setUser(u);
    localStorage.setItem('app_user', JSON.stringify(u));
    return true;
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
