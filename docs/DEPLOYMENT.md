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

## 2. Frontend Hosting (Vercel or Netlify)
Both `vercel.json` and `netlify.toml` are included with SPA fallback rewrites (`/* -> /index.html`).

### Required Frontend Environment Variables
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_APP_NAME=LifeLoop AI`

> **Security Rule:** Never expose `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, or `MAKE_SHARED_SECRET` in frontend `VITE_*` variables.

### Deploy to Vercel
```bash
npm run build
vercel --prod
```

### Deploy to Netlify
```bash
npm run build
netlify deploy --prod --dir=dist
```
