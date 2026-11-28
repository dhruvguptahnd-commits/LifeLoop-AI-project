import React, { createContext, useContext, useEffect, useState } from 'react';

type Theme = 'light' | 'dark';
export type BackdropTheme = 'aurora' | 'cosmos' | 'cyber' | 'horizon' | 'minimal';

interface ThemeContextValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  backdropTheme: BackdropTheme;
  setBackdropTheme: (backdrop: BackdropTheme) => void;
}

const THEME_STORAGE_KEY = 'lifeloop_theme_v1';
const BACKDROP_STORAGE_KEY = 'lifeloop_backdrop_v1';
const ThemeContext = createContext<ThemeContextValue | null>(null);

export const BACKDROP_THEMES: Array<{
  id: BackdropTheme;
  label: string;
  image?: string;
  previewClass: string;
}> = [
  {
    id: 'aurora',
    label: 'Electric Aurora',
    image: '/themes/electric-aurora.jpg',
    previewClass: 'from-sky-300 via-cyan-200 to-blue-400',
  },
  {
    id: 'cosmos',
    label: 'Midnight Cosmos',
    image: '/themes/midnight-cosmos.jpg',
    previewClass: 'from-slate-900 via-blue-900 to-cyan-500',
  },
  {
    id: 'cyber',
    label: 'Cyber Prism',
    image: '/themes/cyber-prism.jpg',
    previewClass: 'from-indigo-950 via-violet-800 to-cyan-400',
  },
  {
    id: 'horizon',
    label: 'Solar Horizon',
    image: '/themes/solar-horizon.jpg',
    previewClass: 'from-amber-100 via-sky-100 to-indigo-200',
  },
  {
    id: 'minimal',
    label: 'Clean Studio',
    previewClass: 'from-slate-100 via-white to-sky-100',
  },
];

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore
    }
    return 'light';
  });

  const [backdropTheme, setBackdropThemeState] = useState<BackdropTheme>(() => {
    try {
      const saved = localStorage.getItem(BACKDROP_STORAGE_KEY);
      if (
        saved === 'aurora' ||
        saved === 'cosmos' ||
        saved === 'cyber' ||
        saved === 'horizon' ||
        saved === 'minimal'
      ) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'aurora';
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(BACKDROP_STORAGE_KEY, backdropTheme);
    } catch {
      // ignore
    }
  }, [backdropTheme]);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme: setThemeState,
        toggleTheme: () => setThemeState((prev) => (prev === 'light' ? 'dark' : 'light')),
        backdropTheme,
        setBackdropTheme: setBackdropThemeState,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
