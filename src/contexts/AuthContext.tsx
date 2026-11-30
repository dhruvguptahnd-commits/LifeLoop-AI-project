import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { User } from '@supabase/supabase-js';
import {
  isSupabaseConfigured,
  supabase,
  supabaseMissingConfigReason,
  supabasePublicKey,
  supabaseUrl,
} from '@/lib/supabase';
import type { AppMode } from '@/types';
import { getLocalTimezone } from '@/utils/dateUtils';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  avatarUrl?: string;
}

export interface SignUpResult {
  needsEmailConfirmation: boolean;
  alreadyRegistered?: boolean;
  message?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  mode: AppMode;
  missingConfigReason: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithMagicLink: (email: string) => Promise<void>;
  signUp: (displayName: string, email: string, password: string) => Promise<SignUpResult>;
  resendConfirmation: (email: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  enterDemoMode: () => Promise<void>;
  signOut: () => Promise<void>;
}

const DEMO_SESSION_KEY = 'lifeloop_demo_session_v1';

const AuthContext = createContext<AuthContextValue | null>(null);

function mapSupabaseUser(sUser: User | null | undefined): AuthUser | null {
  if (!sUser) return null;
  const meta = sUser.user_metadata as Record<string, unknown> | undefined;
  return {
    id: sUser.id,
    email: sUser.email ?? '',
    displayName:
      (meta?.display_name as string | undefined) ||
      (meta?.full_name as string | undefined) ||
      (meta?.name as string | undefined) ||
      sUser.email?.split('@')[0] ||
      'Member',
    avatarUrl: (meta?.avatar_url as string | undefined) || (meta?.picture as string | undefined),
  };
}

function formatAuthError(err: { message?: string; code?: string; status?: number }): string {
  const raw = (err.message || '').trim();
  const code = (err.code || '').toLowerCase();
  const lower = raw.toLowerCase();

  if (lower.includes('provider is not enabled') || lower.includes('unsupported provider')) {
    return 'Google / Gmail OAuth is not enabled yet in Supabase Dashboard (Authentication -> Providers -> Google). You can use Passwordless Gmail Magic Link or Email + Password right now, or enable Google OAuth in Supabase.';
  }

  if (code === 'over_email_send_rate_limit' || lower.includes('rate limit')) {
    return 'Email rate limit reached on Supabase built-in mail (approx. 2 emails/hour). Check your inbox/spam for the earlier confirmation link, wait a few minutes, or disable "Confirm email" in Supabase Dashboard -> Authentication -> Providers -> Email for local testing.';
  }
  if (code === 'email_not_confirmed' || lower.includes('email not confirmed')) {
    return 'Email not confirmed yet. Open the confirmation link in your email inbox (or resend it below) before signing in.';
  }
  if (code === 'invalid_credentials' || lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. If you just registered, confirm your email first or reset your password.';
  }
  return raw || 'Authentication failed. Please try again.';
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
          const { data, error } = await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });
          if (error) throw new Error(formatAuthError(error));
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
      async signInWithGoogle() {
        if (!isSupabaseConfigured || !supabase) {
          throw new Error('Google Sign-In requires Supabase Cloud Auth. Use Demo Mode below in offline mode.');
        }

        // Pre-check whether Google OAuth provider is enabled in Supabase so users never hit a raw HTTP 400 page
        if (supabaseUrl && supabasePublicKey) {
          try {
            const settingsRes = await fetch(`${supabaseUrl}/auth/v1/settings`, {
              headers: { apikey: supabasePublicKey },
            });
            if (settingsRes.ok) {
              const settings = (await settingsRes.json()) as { external?: { google?: boolean } };
              if (settings.external && settings.external.google === false) {
                throw new Error(
                  'Google OAuth is not enabled yet in Supabase Dashboard (Authentication -> Providers -> Google). Use "1-Click Gmail Magic Link" below (enter your Gmail first) or Email + Password.',
                );
              }
            }
          } catch (err) {
            if (err instanceof Error && err.message.includes('Google OAuth is not enabled')) {
              throw err;
            }
          }
        }

        const { data, error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: {
            skipBrowserRedirect: true,
            redirectTo: `${window.location.origin}/dashboard`,
            queryParams: {
              access_type: 'offline',
              prompt: 'select_account',
            },
          },
        });
        if (error) throw new Error(formatAuthError(error));
        if (data?.url) {
          window.location.assign(data.url);
          return;
        }
        throw new Error('Could not start Google sign-in flow.');
      },
      async signInWithMagicLink(email) {
        if (!isSupabaseConfigured || !supabase) {
          throw new Error('Magic link sign-in requires Supabase Cloud Auth.');
        }
        const cleanEmail = email.trim();
        const { error } = await supabase.auth.signInWithOtp({
          email: cleanEmail,
          options: {
            emailRedirectTo: `${window.location.origin}/dashboard`,
          },
        });
        if (error) throw new Error(formatAuthError(error));
      },
      async signUp(displayName, email, password) {
        if (isSupabaseConfigured && supabase) {
          const cleanEmail = email.trim();
          const { data, error } = await supabase.auth.signUp({
            email: cleanEmail,
            password,
            options: {
              emailRedirectTo: `${window.location.origin}/login`,
              data: {
                display_name: displayName.trim(),
                timezone: getLocalTimezone(),
                currency: 'USD',
              },
            },
          });
          if (error) throw new Error(formatAuthError(error));

          // Supabase returns an empty identities array when email already exists and confirmation is enabled.
          if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
            return {
              needsEmailConfirmation: true,
              alreadyRegistered: true,
              message:
                'An account with this email already exists. Try signing in, or check your inbox for the original confirmation link.',
            };
          }

          if (data.user && data.session) {
            setUser(mapSupabaseUser(data.user));
            return { needsEmailConfirmation: false };
          }
          return {
            needsEmailConfirmation: true,
            message: `Confirmation email sent to ${cleanEmail}. Open the link in your inbox (check Spam/Promotions too), then sign in.`,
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
      async resendConfirmation(email) {
        if (!isSupabaseConfigured || !supabase) return;
        const { error } = await supabase.auth.resend({
          type: 'signup',
          email: email.trim(),
          options: { emailRedirectTo: `${window.location.origin}/login` },
        });
        if (error) throw new Error(formatAuthError(error));
      },
      async sendPasswordReset(email) {
        if (!isSupabaseConfigured || !supabase) return;
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/login`,
        });
        if (error) throw new Error(formatAuthError(error));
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
