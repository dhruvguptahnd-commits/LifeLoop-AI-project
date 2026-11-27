import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { AppMode } from '@/types';
import { getLocalTimezone } from '@/utils/dateUtils';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  mode: AppMode;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (displayName: string, email: string, password: string) => Promise<void>;
  enterDemoMode: () => Promise<void>;
  signOut: () => Promise<void>;
}

const DEMO_SESSION_KEY = 'lifeloop_demo_session_v1';

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const mode: AppMode = isSupabaseConfigured ? 'full' : 'demo';

  useEffect(() => {
    let active = true;

    if (isSupabaseConfigured && supabase) {
      supabase.auth.getSession().then(({ data }) => {
        if (!active) return;
        const sUser = data.session?.user;
        setUser(
          sUser
            ? {
                id: sUser.id,
                email: sUser.email ?? '',
                displayName: (sUser.user_metadata?.display_name as string) || sUser.email?.split('@')[0] || 'Member',
              }
            : null,
        );
        setLoading(false);
      });

      const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
        if (!active) return;
        const sUser = session?.user;
        setUser(
          sUser
            ? {
                id: sUser.id,
                email: sUser.email ?? '',
                displayName: (sUser.user_metadata?.display_name as string) || sUser.email?.split('@')[0] || 'Member',
              }
            : null,
        );
      });

      return () => {
        active = false;
        listener.subscription.unsubscribe();
      };
    }

    try {
      const saved = localStorage.getItem(DEMO_SESSION_KEY);
      if (saved) {
        setUser(JSON.parse(saved) as AuthUser);
      }
    } catch {
      // ignore
    }
    setLoading(false);
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      mode,
      async signIn(email, password) {
        if (isSupabaseConfigured && supabase) {
          const { data, error } = await supabase.auth.signInWithPassword({ email, password });
          if (error) throw new Error(error.message);
          if (data.user) {
            setUser({
              id: data.user.id,
              email: data.user.email ?? email,
              displayName: (data.user.user_metadata?.display_name as string) || email.split('@')[0],
            });
          }
          return;
        }
        const demoUser: AuthUser = {
          id: 'demo-user-alex-chen',
          email: email.trim(),
          displayName: email.split('@')[0] === 'alex.chen' ? 'Alex Chen' : email.split('@')[0],
        };
        localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(demoUser));
        setUser(demoUser);
      },
      async signUp(displayName, email, password) {
        if (isSupabaseConfigured && supabase) {
          const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
              data: {
                display_name: displayName,
                timezone: getLocalTimezone(),
                currency: 'USD',
              },
            },
          });
          if (error) throw new Error(error.message);
          if (data.user && data.session) {
            setUser({
              id: data.user.id,
              email: data.user.email ?? email,
              displayName,
            });
          } else {
            throw new Error('Account created! Please check your email inbox to confirm your address before signing in.');
          }
          return;
        }
        const demoUser: AuthUser = {
          id: 'demo-user-alex-chen',
          email: email.trim(),
          displayName: displayName.trim(),
        };
        localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(demoUser));
        setUser(demoUser);
      },
      async enterDemoMode() {
        if (isSupabaseConfigured) {
          throw new Error('Demo Mode is disabled when Supabase Auth is active. Please sign in.');
        }
        const demoUser: AuthUser = {
          id: 'demo-user-alex-chen',
          email: 'alex.chen@lifeloop.demo',
          displayName: 'Alex Chen',
        };
        localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(demoUser));
        setUser(demoUser);
      },
      async signOut() {
        if (isSupabaseConfigured && supabase) {
          await supabase.auth.signOut();
        }
        localStorage.removeItem(DEMO_SESSION_KEY);
        setUser(null);
      },
    }),
    [user, loading, mode],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
