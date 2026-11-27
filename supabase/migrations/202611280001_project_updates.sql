-- Migration: create_project_updates_table (applied to rrfmmiersluacafenpex)
-- Append-only development progress log for weekly reporting.
-- End-user personal data must never be stored in this table.

CREATE TABLE IF NOT EXISTS public.project_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_key TEXT NOT NULL DEFAULT 'lifeloop-ai' CHECK (char_length(project_key) BETWEEN 1 AND 64),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  summary TEXT NOT NULL CHECK (char_length(summary) BETWEEN 1 AND 4000),
  completed_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  changed_files JSONB NOT NULL DEFAULT '[]'::jsonb,
  commit_refs JSONB NOT NULL DEFAULT '[]'::jsonb,
  build_status TEXT NOT NULL DEFAULT 'not_run' CHECK (build_status IN ('passed', 'failed', 'not_run')),
  test_status TEXT NOT NULL DEFAULT 'not_run' CHECK (test_status IN ('passed', 'failed', 'partial', 'not_run')),
  blockers JSONB NOT NULL DEFAULT '[]'::jsonb,
  next_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  environment TEXT NOT NULL DEFAULT 'development' CHECK (environment IN ('development', 'staging', 'production')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS project_updates_key_created_idx
  ON public.project_updates (project_key, created_at DESC);

ALTER TABLE public.project_updates ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.project_updates FROM anon;
REVOKE ALL ON public.project_updates FROM authenticated;
GRANT SELECT, INSERT ON public.project_updates TO authenticated;
GRANT SELECT, INSERT ON public.project_updates TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'project_updates' AND policyname = 'project_updates_maintainer_select'
  ) THEN
    CREATE POLICY project_updates_maintainer_select ON public.project_updates
      FOR SELECT TO authenticated
      USING (((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'maintainer');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'project_updates' AND policyname = 'project_updates_maintainer_insert'
  ) THEN
    CREATE POLICY project_updates_maintainer_insert ON public.project_updates
      FOR INSERT TO authenticated
      WITH CHECK (((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'maintainer');
  END IF;
END $$;
