/*
  # UI Preferences Table

  1. New Tables
    - `ui_preferences`
      - `anon_session_id` (text, primary key) - client session id
      - `theme` (text) - one of 'light', 'dark', 'system'
      - `updated_at` (timestamptz)

  2. Purpose
    - Persists per-session UI preferences (currently just theme)
      so they follow the user across reloads/devices via the
      existing anonymous session id.

  3. Security
    - RLS enabled.
    - Session-scoped policies (matching existing pattern in this project):
      every CRUD operation requires the request's x-session-id header to
      equal the row's anon_session_id, and the session id must be non-empty.
*/

CREATE TABLE IF NOT EXISTS ui_preferences (
  anon_session_id text PRIMARY KEY,
  theme text NOT NULL DEFAULT 'system',
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE ui_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Session can select own ui_preferences"
  ON ui_preferences FOR SELECT
  TO anon, authenticated
  USING (
    anon_session_id <> ''
    AND anon_session_id = coalesce(
      nullif(current_setting('request.headers', true)::json->>'x-session-id', ''),
      ''
    )
  );

CREATE POLICY "Session can insert own ui_preferences"
  ON ui_preferences FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    anon_session_id <> ''
    AND anon_session_id = coalesce(
      nullif(current_setting('request.headers', true)::json->>'x-session-id', ''),
      ''
    )
  );

CREATE POLICY "Session can update own ui_preferences"
  ON ui_preferences FOR UPDATE
  TO anon, authenticated
  USING (
    anon_session_id <> ''
    AND anon_session_id = coalesce(
      nullif(current_setting('request.headers', true)::json->>'x-session-id', ''),
      ''
    )
  )
  WITH CHECK (
    anon_session_id <> ''
    AND anon_session_id = coalesce(
      nullif(current_setting('request.headers', true)::json->>'x-session-id', ''),
      ''
    )
  );

CREATE POLICY "Session can delete own ui_preferences"
  ON ui_preferences FOR DELETE
  TO anon, authenticated
  USING (
    anon_session_id <> ''
    AND anon_session_id = coalesce(
      nullif(current_setting('request.headers', true)::json->>'x-session-id', ''),
      ''
    )
  );
