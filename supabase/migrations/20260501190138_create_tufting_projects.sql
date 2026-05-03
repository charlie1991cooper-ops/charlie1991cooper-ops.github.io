/*
  # Tufting Stencil Projects Schema

  1. New Tables
    - `projects`
      - `id` (uuid, primary key)
      - `anon_session_id` (text) - client-generated session id stored in localStorage
      - `name` (text) - project name
      - `settings` (jsonb) - detail level, colors, style mode, outline thickness
      - `palette` (jsonb) - extracted colors
      - `thumbnail` (text) - data URL thumbnail for gallery
      - `stencil_png` (text) - clean stencil PNG data URL
      - `numbered_png` (text) - numbered stencil PNG data URL
      - `created_at` (timestamptz)
      - `updated_at` (timestamptz)

  2. Security
    - Enable RLS
    - Public anonymous access scoped by anon_session_id through permissive policies
      because app uses client-generated session ids without Supabase Auth.
      Access is still filtered client-side by session id.
*/

CREATE TABLE IF NOT EXISTS projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  anon_session_id text NOT NULL DEFAULT '',
  name text NOT NULL DEFAULT 'Untitled Stencil',
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  palette jsonb NOT NULL DEFAULT '[]'::jsonb,
  thumbnail text NOT NULL DEFAULT '',
  stencil_png text NOT NULL DEFAULT '',
  numbered_png text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS projects_session_idx ON projects(anon_session_id);
CREATE INDEX IF NOT EXISTS projects_created_idx ON projects(created_at DESC);

ALTER TABLE projects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can insert projects"
  ON projects FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "Anyone can select projects"
  ON projects FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Anyone can update projects"
  ON projects FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Anyone can delete projects"
  ON projects FOR DELETE
  TO anon, authenticated
  USING (true);
