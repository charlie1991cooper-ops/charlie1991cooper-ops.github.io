/*
  # Palette Presets Table

  1. New Tables
    - `palette_presets`
      - `id` (uuid, primary key)
      - `anon_session_id` (text) - client session id
      - `name` (text) - preset name
      - `colors` (jsonb) - array of hex strings
      - `created_at` (timestamptz)

  2. Security
    - Enable RLS
    - Allow anonymous read/write; app filters by session id client-side
*/

CREATE TABLE IF NOT EXISTS palette_presets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  anon_session_id text NOT NULL DEFAULT '',
  name text NOT NULL DEFAULT 'Untitled palette',
  colors jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS palette_presets_session_idx ON palette_presets(anon_session_id);

ALTER TABLE palette_presets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can insert palette_presets"
  ON palette_presets FOR INSERT TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "Anyone can select palette_presets"
  ON palette_presets FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "Anyone can update palette_presets"
  ON palette_presets FOR UPDATE TO anon, authenticated
  USING (true) WITH CHECK (true);

CREATE POLICY "Anyone can delete palette_presets"
  ON palette_presets FOR DELETE TO anon, authenticated
  USING (true);
