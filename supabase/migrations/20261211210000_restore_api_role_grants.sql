-- Newer Supabase projects no longer grant table privileges to the API roles
-- automatically, so tables created by earlier migrations were unreachable
-- ("permission denied for table ..."). Restore the grants the app expects.
-- Row level security still decides which rows each user can see or change.

DO $$ BEGIN
  IF to_regclass('public.stage_plots') IS NULL THEN
    RAISE EXCEPTION 'Not the SoundDocs database. Nothing was changed.';
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Tables protected by RLS: signed-in users read/write (RLS limits rows),
-- anonymous visitors can read only what RLS policies allow (shared links).
DO $$
DECLARE t record;
BEGIN
  FOR t IN
    SELECT c.relname
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND c.relrowsecurity
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t.relname);
    EXECUTE format('GRANT SELECT ON public.%I TO anon', t.relname);
  END LOOP;
END $$;

-- Shared reference catalogs without RLS: read-only for everyone.
GRANT SELECT ON public.lens_database, public.projector_database, public.projector_lens_compatibility
  TO anon, authenticated;

-- Future tables created by the migration role get the same API grants.
-- Every new table must still enable RLS.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT ON TABLES TO anon;
