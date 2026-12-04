# Ruta PH

Ruta PH is a React/Vite client and an Express API backed by Supabase. The client
uses Supabase Auth; all application data is accessed through the server.

## Prerequisites

- Node.js 20 or newer and npm
- A Supabase project with the Ruta PH database schema
- OpenStreetMap tiles, Nominatim geocoding, OSRM road paths, and Gemini credentials

The repository does not currently include the original table-creation schema.
For a new Supabase project, provision the schema used by this application before
running the server. The required tables are `profiles`, `transport_types`, `routes`,
`route_steps`, `route_photos`, `ratings`, `comments`, `verifications`,
`saved_routes`, `follows`, `reports`, `ai_request_logs`, and `ai_cache`.

## Supabase setup

Run this in the Supabase SQL Editor after the application tables exist. The
server uses the service-role key, while the browser must not query these tables
directly.

```sql
DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'profiles', 'transport_types', 'routes', 'route_steps', 'route_photos',
    'ratings', 'comments', 'verifications', 'saved_routes', 'follows',
    'reports', 'ai_request_logs', 'ai_cache'
  ]
  LOOP
    IF to_regclass(format('public.%I', table_name)) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    END IF;
  END LOOP;
END;
$$;

INSERT INTO storage.buckets (id, name, public)
VALUES ('route-photos', 'route-photos', true)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;
```

Confirm RLS is enabled for every application table:

```sql
WITH required_tables(tablename) AS (
  VALUES
    ('profiles'), ('transport_types'), ('routes'), ('route_steps'),
    ('route_photos'), ('ratings'), ('comments'), ('verifications'),
    ('saved_routes'), ('follows'), ('reports'), ('ai_request_logs'),
    ('ai_cache')
)
SELECT required_tables.tablename, COALESCE(t.rowsecurity, false) AS rowsecurity
FROM required_tables
LEFT JOIN pg_tables AS t
  ON t.schemaname = 'public' AND t.tablename = required_tables.tablename
ORDER BY required_tables.tablename;
```

All listed tables should report `rowsecurity = true`. Keep table access in the
Express API; do not add browser-facing table policies unless the data-access
design is intentionally changed.

The current setup expects no policies on these application tables. Check with:

```sql
SELECT tablename, policyname
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
    'profiles', 'transport_types', 'routes', 'route_steps', 'route_photos',
    'ratings', 'comments', 'verifications', 'saved_routes', 'follows',
    'reports', 'ai_request_logs', 'ai_cache'
  );
```

This query should return no rows for the current service-role-only data access.

### Account, notification, and feedback additions

After the existing application tables are present, run
`server/migrations/001_account_notifications_and_feedback.sql` in the Supabase
SQL Editor. It creates the RLS-protected notifications and account feedback
tables, plus idempotent database triggers for new comments and new ratings.
Rating edits do not produce new notifications; a user's first rating of a
route produces at most one notification, and comments are deduplicated by
comment ID.

Run `server/migrations/002_profile_avatars_bucket.sql` in the Supabase SQL
Editor. It creates or configures a public-read `profile-avatars` bucket with a
5 MB limit and JPG, PNG, and WEBP type restrictions.
Keep uploads and deletes on the Express server; the client never receives the
service-role key. Existing route photos continue using the separate
`route-photos` bucket.

In Supabase Auth, enable email confirmation and configure the project's Site URL
and Redirect URLs for the client origins you use (including local development
when needed). The login page can request a signup confirmation resend, and the
server independently blocks unconfirmed sessions from protected API routes.
Email changes remain pending until Supabase's confirmation flow completes.

Account deletion is intentionally not implemented. The repository does not
contain the core schema or enough foreign-key/retention policy information to
choose safely how authored routes, feedback, reports, follows, notifications,
and stored images should be handled.

## Environment variables

The `.env.example` files contain names only. Copy them to `.env` and fill in the
values locally. Do not commit `.env` files or expose server credentials in the
client.

### Client (`client/.env`)

| Variable | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key used for Auth |
| `VITE_API_URL` | API origin, e.g. `http://localhost:5000` (no `/api` suffix) |

### Server (`server/.env`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `SUPABASE_URL` | Yes | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Server-only Supabase service-role key |
| `CLIENT_URL` | Yes | Allowed client origin(s), comma-separated |
| `NOMINATIM_CONTACT` | No | Contact email or URL included in the RutaPH Nominatim User-Agent |
| `OSRM_URL` | No | OSRM service base URL; defaults to `https://router.project-osrm.org` |
| `GEMINI_API_KEY` | Yes | Server Gemini key |
| `PORT` | No | Server port; Render supplies this in deployment |
| `AI_DAILY_LIMIT` | No | Default AI request limit (defaults to 10) |
| `GEMINI_MODEL` | No | Gemini model (defaults to `gemini-3.5-flash`) |
| `GEMINI_FALLBACK_MODELS` | No | Optional comma-separated fallback model names |

For local development set `CLIENT_URL` to `http://localhost:5173`. Origins can be
comma-separated when needed, for example to allow both local development and a
deployed client. Use the exact deployed Vercel origin in Render's `CLIENT_URL`
setting, then redeploy the server. Keep the service-role and Gemini keys only in
the server environment.

Apply `server/migrations/003_openstreetmap.sql` in the Supabase SQL editor before
starting the OSM build. It creates the server-only geocode cache, adds route
coordinates, clears cached AI results and stored route paths, and converts legacy
path modes. Nominatim lookups happen only after a route-path request, are cached,
and are throttled to at least 1.1 seconds between uncached requests per server
process. The public OSRM demo provides driving paths only; every displayed line
is approximate and is never a transit alignment.

## Run locally

In one PowerShell terminal:

```powershell
Set-Location server
npm install
npm run dev
```

In a second terminal:

```powershell
Set-Location client
npm install
npm run dev
```

Open the Vite URL printed in the client terminal (normally
`http://localhost:5173`). The server listens on port 5000 by default.

## Deployment preparation

### Vercel (client)

- Set the Vercel project root directory to `client`.
- Build command: `npm run build`; output directory: `dist`.
- Add the three client environment variables listed above. Set `VITE_API_URL`
  to the Render API origin, without `/api`.
- `client/vercel.json` rewrites client-side routes to `index.html`.

### Render (server)

- Set the Render project root directory to `server`.
- Use Node.js 20 or newer and the start command `npm start`.
- Add the required server environment variables above. Set `CLIENT_URL` to the
  deployed Vercel origin (not a path); only add localhost as another
  comma-separated origin if it is intentionally needed.
- `PORT` is provided by Render.
- Rate-limit counters use the process-local memory store. Use a shared store if
  the API is later scaled to multiple instances.

Before relying on a host's free tier, check its current limits and policies:
[Vercel pricing](https://vercel.com/pricing) and
[Render pricing](https://render.com/pricing). Free-tier terms can change.

## Deployment checklist

- [ ] Turn on email confirmation in Supabase Auth and configure a custom SMTP provider.
- [ ] Set the deployed client URL as the Supabase Site URL and add it to Redirect URLs.
- [ ] Keep OpenStreetMap attribution visible and allow a normal Referer header.
- [ ] Use an identifying Nominatim User-Agent and switch providers if public-service limits are unsuitable.
- [ ] Confirm RLS is enabled on every application table using the SQL query above.
- [ ] Check the current Vercel and Render free-tier limits before depending on them.
