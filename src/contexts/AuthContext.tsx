import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { Session } from '@supabase/supabase-js';

export type UserRole = 'worker' | 'admin';

export interface AppUser {
  /** id du compagnon (table workers) pour un worker, id auth pour un admin */
  id: string;
  name: string;
  role: UserRole;
}

interface AuthContextType {
  user: AppUser | null;
  loading: boolean;
  loginAsWorker: (workerId: string, password: string) => Promise<boolean>;
  loginAsAdmin: (email: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
}

/** E-mail technique dérivé de l'id du compagnon (jamais affiché). */
export const workerEmail = (workerId: string) => `w-${workerId}@presence-chantier.local`;

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  const resolveProfile = useCallback(async (session: Session | null) => {
    if (!session?.user) {
      setUser(null);
      return;
    }
    const authUserId = session.user.id;
    const { data: roleRow } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', authUserId)
      .maybeSingle();

    if (roleRow?.role === 'admin') {
      setUser({ id: authUserId, name: 'Associé', role: 'admin' });
      return;
    }
    if (roleRow?.role === 'worker') {
      const { data: worker } = await supabase
        .from('workers')
        .select('id, name, is_active')
        .eq('auth_user_id', authUserId)
        .maybeSingle();
      if (worker && worker.is_active) {
        setUser({ id: worker.id, name: worker.name, role: 'worker' });
        return;
      }
    }
    // Session sans profil valide (compte archivé, rôle manquant) : on déconnecte.
    await supabase.auth.signOut();
    setUser(null);
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      await resolveProfile(data.session);
      setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      // setTimeout : ne jamais await de requêtes Supabase directement dans le callback
      setTimeout(() => {
        if (mounted) resolveProfile(session);
      }, 0);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [resolveProfile]);

  const loginAsWorker = async (workerId: string, password: string): Promise<boolean> => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: workerEmail(workerId),
      password,
    });
    if (error || !data.session) return false;
    await resolveProfile(data.session);
    return true;
  };

  const loginAsAdmin = async (email: string, password: string): Promise<boolean> => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.session) return false;
    const { data: roleRow } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', data.session.user.id)
      .maybeSingle();
    if (roleRow?.role !== 'admin') {
      await supabase.auth.signOut();
      return false;
    }
    await resolveProfile(data.session);
    return true;
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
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
