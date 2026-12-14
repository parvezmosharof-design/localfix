'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { translate, type Lang, type Theme } from '@/lib/i18n';

interface AppContextValue {
  lang: Lang;
  setLang: (next: Lang) => void;
  toggleLang: () => void;
  t: (key: string) => string;
  theme: Theme;
  setTheme: (next: Theme) => void;
  toggleTheme: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function writeCookie(name: string, value: string): void {
  document.cookie = `${name}=${value};path=/;max-age=31536000;SameSite=Lax`;
}

export function AppProviders({
  initialLang,
  initialTheme,
  children,
}: {
  initialLang: Lang;
  initialTheme: Theme;
  children: React.ReactNode;
}) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const [theme, setThemeState] = useState<Theme>(initialTheme);

  const applyThemeDom = useCallback((next: Theme) => {
    const root = document.documentElement;
    root.classList.toggle('dark', next === 'dark');
    root.setAttribute('data-theme', next);
    try {
      localStorage.setItem('lf_theme', next);
      writeCookie('lf_theme', next);
    } catch {
      // Ignore storage errors in private browsing.
    }
  }, []);

  const applyLangDom = useCallback((next: Lang) => {
    document.documentElement.lang = next;
    try {
      localStorage.setItem('lf_lang', next);
      writeCookie('lf_lang', next);
    } catch {
      // Ignore storage errors in private browsing.
    }
  }, []);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('lf_theme');
      if (savedTheme === 'dark' || savedTheme === 'light') {
        setThemeState(savedTheme);
        applyThemeDom(savedTheme);
      } else {
        applyThemeDom(initialTheme);
      }

      const savedLang = localStorage.getItem('lf_lang');
      if (savedLang === 'bn' || savedLang === 'en') {
        setLangState(savedLang);
        applyLangDom(savedLang);
      } else {
        applyLangDom(initialLang);
      }
    } catch {
      applyThemeDom(initialTheme);
      applyLangDom(initialLang);
    }
  }, [applyLangDom, applyThemeDom, initialLang, initialTheme]);

  const setLang = useCallback(
    (next: Lang) => {
      setLangState(next);
      applyLangDom(next);
    },
    [applyLangDom]
  );

  const toggleLang = useCallback(() => {
    setLang(lang === 'bn' ? 'en' : 'bn');
  }, [lang, setLang]);

  const setTheme = useCallback(
    (next: Theme) => {
      setThemeState(next);
      applyThemeDom(next);
    },
    [applyThemeDom]
  );

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);

  const t = useCallback((key: string) => translate(key, lang), [lang]);

  const value = useMemo(
    () => ({ lang, setLang, toggleLang, t, theme, setTheme, toggleTheme }),
    [lang, setLang, toggleLang, t, theme, setTheme, toggleTheme]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppPreferences(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppPreferences must be used within AppProviders.');
  }
  return ctx;
}
