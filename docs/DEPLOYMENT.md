# Deployment Guide (`docs/DEPLOYMENT.md`)

## 1. Supabase Cloud Setup
1. Create a Supabase project at https://supabase.com.
2. Run the SQL migrations in order inside the SQL Editor (or via `supabase db push`):
   - `supabase/migrations/202611270001_initial_schema.sql`
   - `supabase/migrations/202611270002_reminder_fallback_scheduler.sql`
3. Deploy Edge Functions and set secrets:
   ```bash
   supabase secrets set GEMINI_API_KEY="<key>" GEMINI_MODEL="gemini-2.5-flash" MAKE_SHARED_SECRET="<secret>" ALLOWED_ORIGIN="https://your-domain.vercel.app"
   supabase functions deploy ai-assistant
   supabase functions deploy due-reminders
   supabase functions deploy mark-reminder-sent
   ```

## 2. Frontend & API Hosting (Vercel)
`vercel.json` is preconfigured for Vite (`npm run build`, output `dist`), SPA routing (`/((?!api/).*) -> /index.html`), and serverless routes under `api/`:
- `GET /api/health`
- `POST /api/ai/chat` (authenticates the signed-in user's Supabase JWT and enforces RLS)
- `POST /api/automation/reminder-created`

### Required Vercel Environment Variables (Frontend — Browser-safe)
- `VITE_SUPABASE_URL` — e.g. `https://rrfmmiersluacafenpex.supabase.co`
- `VITE_SUPABASE_PUBLISHABLE_KEY` — your `sb_publishable_...` key (or `VITE_SUPABASE_ANON_KEY`)
- `VITE_APP_NAME=LifeLoop AI`

### Optional Vercel Environment Variables (Server-side API Routes)
- `GEMINI_API_KEY` — enables Vercel `/api/ai/chat` fallback when the Supabase `ai-assistant` Edge Function is unavailable
- `GEMINI_MODEL` — defaults to `gemini-3.5-flash`
- `MAKE_WEBHOOK_URL` — enables Make.com webhook delivery from `/api/automation/reminder-created`
- `MAKE_SHARED_SECRET` — signs webhook payloads with `X-LifeLoop-Signature`

> **Security Rule:** Never expose `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, or `MAKE_SHARED_SECRET` in frontend `VITE_*` variables.

### Supabase Auth Redirect URLs for Vercel
In Supabase Dashboard → **Authentication** → **URL Configuration**:
1. Set **Site URL** to your production Vercel domain (`https://your-app.vercel.app`).
2. Add **Redirect URLs**:
   - `https://your-app.vercel.app/**`
   - `https://*-your-scope.vercel.app/**` (optional, for Vercel preview deployments)
   - `http://localhost:5173/**`

### Deploy to Vercel
```bash
npm run build
vercel --prod
```

### Deploy to Netlify
`netlify.toml` is included with SPA fallback rewrites (`/* -> /index.html`).
```bash
npm run build
netlify deploy --prod --dir=dist
```
