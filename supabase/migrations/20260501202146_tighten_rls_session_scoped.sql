/*
  # Tighten RLS: scope anon access by x-session-id header

  1. Problem
    - Existing policies on `projects` and `palette_presets` used `USING (true)` and
      `WITH CHECK (true)`, effectively disabling row-level security for anon and
      authenticated roles.

  2. Fix
    - Replace permissive policies with session-scoped policies that compare the
      row's `anon_session_id` against a custom HTTP header `x-session-id` that the
      client attaches to every request. Rows without a non-empty session id are
      not accessible.
    - Policies apply to both `projects` and `palette_presets` for SELECT, INSERT,
      UPDATE, DELETE.

  3. Notes
    - The client library must send the `x-session-id` header on every request.
    - Empty session ids are explicitly rejected to prevent matching default ''
      values.
    - No data is dropped; only policies are replaced.
*/

DROP POLICY IF EXISTS "Anyone can select projects" ON projects;
DROP POLICY IF EXISTS "Anyone can insert projects" ON projects;
DROP POLICY IF EXISTS "Anyone can update projects" ON projects;
DROP POLICY IF EXISTS "Anyone can delete projects" ON projects;

DROP POLICY IF EXISTS "Anyone can select palette_presets" ON palette_presets;
DROP POLICY IF EXISTS "Anyone can insert palette_presets" ON palette_presets;
DROP POLICY IF EXISTS "Anyone can update palette_presets" ON palette_presets;
DROP POLICY IF EXISTS "Anyone can delete palette_presets" ON palette_presets;

CREATE POLICY "Session can select own projects"
  ON projects FOR SELECT
  TO anon, authenticated
  USING (
    anon_session_id <> ''
    AND anon_session_id = coalesce(
      nullif(current_setting('request.headers', true)::json->>'x-session-id', ''),
      ''
    )
  );

CREATE POLICY "Session can insert own projects"
  ON projects FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    anon_session_id <> ''
    AND anon_session_id = coalesce(
      nullif(current_setting('request.headers', true)::json->>'x-session-id', ''),
      ''
    )
  );

CREATE POLICY "Session can update own projects"
  ON projects FOR UPDATE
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

CREATE POLICY "Session can delete own projects"
  ON projects FOR DELETE
  TO anon, authenticated
  USING (
    anon_session_id <> ''
    AND anon_session_id = coalesce(
      nullif(current_setting('request.headers', true)::json->>'x-session-id', ''),
      ''
    )
  );

CREATE POLICY "Session can select own palette_presets"
  ON palette_presets FOR SELECT
  TO anon, authenticated
  USING (
    anon_session_id <> ''
    AND anon_session_id = coalesce(
      nullif(current_setting('request.headers', true)::json->>'x-session-id', ''),
      ''
    )
  );

CREATE POLICY "Session can insert own palette_presets"
  ON palette_presets FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    anon_session_id <> ''
    AND anon_session_id = coalesce(
      nullif(current_setting('request.headers', true)::json->>'x-session-id', ''),
      ''
    )
  );

CREATE POLICY "Session can update own palette_presets"
  ON palette_presets FOR UPDATE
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

CREATE POLICY "Session can delete own palette_presets"
  ON palette_presets FOR DELETE
  TO anon, authenticated
  USING (
    anon_session_id <> ''
    AND anon_session_id = coalesce(
      nullif(current_setting('request.headers', true)::json->>'x-session-id', ''),
      ''
    )
  );
