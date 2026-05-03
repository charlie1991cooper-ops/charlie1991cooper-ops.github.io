/*
  # Add colored_png column to projects

  1. Modified Tables
    - `projects` - adds `colored_png` (text) to store the full-color stencil render

  2. Notes
    - Additive, nullable column; no data loss
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'projects' AND column_name = 'colored_png'
  ) THEN
    ALTER TABLE projects ADD COLUMN colored_png text DEFAULT '';
  END IF;
END $$;
