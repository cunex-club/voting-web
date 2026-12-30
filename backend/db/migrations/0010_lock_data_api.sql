-- Supabase exposes the public schema over its own REST API to the `anon` and
-- `authenticated` roles. This app never uses that API: every read and write
-- goes through the backend, which connects as the owner of these tables.
--
-- Two locks, either one is enough:
--   1. RLS on with no policy: other roles see and change no rows. The owner is
--      not subject to it (no FORCE), so the backend is unaffected.
--   2. The API roles lose their privileges, on new tables too.
-- Plain Postgres (local, tests, other hosts) has no such roles: only 1 applies.
DO $$
DECLARE
  t regclass;
  r name;
BEGIN
  FOR t IN
    SELECT c.oid::regclass
    FROM pg_class c
    WHERE c.relnamespace = 'public'::regnamespace
      AND c.relkind IN ('r', 'p')
      AND NOT c.relrowsecurity
  LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', t);
  END LOOP;

  FOR r IN
    SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated')
  LOOP
    EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', r);
    EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', r);
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', r);
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', r);
  END LOOP;
END $$;
