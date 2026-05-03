import { useCallback, useEffect, useState } from 'react';
import { supabase, getSessionId } from './supabase';

export type ThemeMode = 'light' | 'dark';

const STORAGE_KEY = 'tuftify_theme';

function readInitial(): ThemeMode {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

function apply(mode: ThemeMode) {
  const root = document.documentElement;
  if (mode === 'dark') root.classList.add('dark');
  else root.classList.remove('dark');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', mode === 'dark' ? '#0a0a0a' : '#ffffff');
}

export function useTheme() {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const initial = readInitial();
    apply(initial);
    return initial;
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const sid = getSessionId();
        const { data } = await supabase
          .from('ui_preferences')
          .select('theme')
          .eq('anon_session_id', sid)
          .maybeSingle();
        if (cancelled) return;
        const remote = data?.theme as ThemeMode | 'system' | undefined;
        if (remote === 'light' || remote === 'dark') {
          setThemeState(remote);
          apply(remote);
          localStorage.setItem(STORAGE_KEY, remote);
        }
      } catch {
        // ignore
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
    apply(mode);
    localStorage.setItem(STORAGE_KEY, mode);
    const sid = getSessionId();
    const payload = { anon_session_id: sid, theme: mode, updated_at: new Date().toISOString() };
    supabase.from('ui_preferences').upsert(payload, { onConflict: 'anon_session_id' }).then(
      () => undefined,
      () => undefined,
    );
  }, []);

  const toggle = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);

  return { theme, setTheme, toggle };
}
