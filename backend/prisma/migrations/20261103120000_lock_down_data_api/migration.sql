-- The backend connects to Postgres directly (Prisma / pg) and never uses the Supabase Data API,
-- so the API roles get no access to the public schema.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;

-- Row level security on, with no policies: even a role that reached the tables would see no rows.
-- The backend's own connection is the table owner, so it is not affected.
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "session" ENABLE ROW LEVEL SECURITY;
