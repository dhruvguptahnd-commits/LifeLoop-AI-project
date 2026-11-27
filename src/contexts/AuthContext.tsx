import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase, supabaseMissingConfigReason } from '@/lib/supabase';
import type { AppMode } from '@/types';
import { getLocalTimezone } from '@/utils/dateUtils';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
}

export interface SignUpResult {
  needsEmailConfirmation: boolean;
  message?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  mode: AppMode;
  missingConfigReason: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (displayName: string, email: string, password: string) => Promise<SignUpResult>;
  enterDemoMode: () => Promise<void>;
  signOut: () => Promise<void>;
}

const DEMO_SESSION_KEY = 'lifeloop_demo_session_v1';

const AuthContext = createContext<AuthContextValue | null>(null);

function mapSupabaseUser(sUser: User | null | undefined): AuthUser | null {
  if (!sUser) return null;
  return {
    id: sUser.id,
    email: sUser.email ?? '',
    displayName:
      (sUser.user_metadata?.display_name as string | undefined) || sUser.email?.split('@')[0] || 'Member',
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const authEventVersionRef = useRef(0);
  const queryClient = useQueryClient();
  const mode: AppMode = isSupabaseConfigured ? 'full' : 'demo';

  useEffect(() => {
    let active = true;

    if (isSupabaseConfigured && supabase) {
      const initialVersion = authEventVersionRef.current;

      const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
        if (!active) return;
        authEventVersionRef.current += 1;
        setUser(mapSupabaseUser(session?.user));
        setLoading(false);
        if (event === 'SIGNED_OUT') {
          queryClient.clear();
        }
      });

      supabase.auth
        .getSession()
        .then(({ data }) => {
          if (!active) return;
          // Guard against a slower getSession() overwriting a newer onAuthStateChange event.
          if (authEventVersionRef.current !== initialVersion) {
            setLoading(false);
            return;
          }
          setUser(mapSupabaseUser(data.session?.user));
          setLoading(false);
        })
        .catch(() => {
          if (!active) return;
          setLoading(false);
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
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      mode,
      missingConfigReason: supabaseMissingConfigReason,
      async signIn(email, password) {
        if (isSupabaseConfigured && supabase) {
          const { data, error } = await supabase.auth.signInWithPassword({ email, password });
          if (error) throw new Error(error.message);
          setUser(mapSupabaseUser(data.user));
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
              emailRedirectTo: `${window.location.origin}/login`,
              data: {
                display_name: displayName,
                timezone: getLocalTimezone(),
                currency: 'USD',
              },
            },
          });
          if (error) throw new Error(error.message);
          if (data.user && data.session) {
            setUser(mapSupabaseUser(data.user));
            return { needsEmailConfirmation: false };
          }
          return {
            needsEmailConfirmation: true,
            message:
              'Account created! Please check your email inbox and click the confirmation link before signing in.',
          };
        }
        const demoUser: AuthUser = {
          id: 'demo-user-alex-chen',
          email: email.trim(),
          displayName: displayName.trim(),
        };
        localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(demoUser));
        setUser(demoUser);
        return { needsEmailConfirmation: false };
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
        queryClient.clear();
        setUser(null);
      },
    }),
    [user, loading, mode, queryClient],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
