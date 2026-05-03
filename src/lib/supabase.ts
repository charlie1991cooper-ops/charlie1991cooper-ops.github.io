import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

const SESSION_KEY = 'tufting_anon_session_id';

function readOrCreateSessionId(): string {
  let id = localStorage.getItem(SESSION_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(SESSION_KEY, id);
  }
  return id;
}

const sessionId = readOrCreateSessionId();

export const supabase = createClient(url, key, {
  global: {
    headers: {
      'x-session-id': sessionId,
    },
  },
});

export function getSessionId(): string {
  return sessionId;
}

export type ProjectSettings = {
  detail: 'low' | 'medium' | 'high';
  colors: number;
  mode: 'cartoon' | 'realistic';
  outline: number;
  faithfulness: number;
  paletteOverrides: Record<number, string>;
  lockedColors: number[];
  customPalette: string[] | null;
};

export const DEFAULT_SETTINGS: ProjectSettings = {
  detail: 'high',
  colors: 8,
  mode: 'realistic',
  outline: 1,
  faithfulness: 1,
  paletteOverrides: {},
  lockedColors: [],
  customPalette: null,
};

export type ProjectRow = {
  id: string;
  anon_session_id: string;
  name: string;
  settings: ProjectSettings;
  palette: string[];
  thumbnail: string;
  stencil_png: string;
  numbered_png: string;
  colored_png: string;
  created_at: string;
  updated_at: string;
};

export type PalettePresetRow = {
  id: string;
  anon_session_id: string;
  name: string;
  colors: string[];
  created_at: string;
};
