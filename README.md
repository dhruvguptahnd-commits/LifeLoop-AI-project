# LifeLoop AI — Your Everyday Life, Organized in One Place

**LifeLoop AI** is a futuristic, Electric Sky SaaS personal productivity platform uniting **Tasks & Reminders**, **Shopping Lists**, **Bills & Expenses**, **Automated Workflows**, and a **Server-Side Gemini AI Assistant** in one responsive workspace.

## Modes of Operation
LifeLoop AI automatically detects configured credentials at startup:
1. **Full Mode:** `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` + `GEMINI_API_KEY` + `MAKE_WEBHOOK_URL` configured → live Supabase Auth, PostgreSQL with Row-Level Security, Deno Edge Functions, and Make.com email webhooks.
2. **Demo Mode (Active when Supabase Cloud credentials are omitted):** Persists workspace data in a local server-side JSON store (`server/data/demo-store.json`) with browser fallback, displays an honest **"Demo Mode"** badge, and routes AI requests through the local Node/Express server-side Gemini proxy (`http://localhost:8787`) so Gemini API keys never touch the browser.

## Quick Start (One Command)
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and set at least `GEMINI_API_KEY`:
   ```bash
   cp .env.example .env.local
   ```
3. Run both the API proxy server and Vite frontend in one command:
   ```bash
   npm run dev
   ```
4. Open `http://localhost:5173`.

## Available Scripts
- `npm run dev` — Starts Express server (`:8787`) + Vite dev server (`:5173`) concurrently.
- `npm run build` — Runs `tsc --noEmit` and `vite build` for production.
- `npm run test` — Runs Vitest unit tests (`src/utils/*.test.ts`).
- `npm run lint` — Runs ESLint across all TypeScript/React files.

## Architecture & Security
- **Database (`supabase/migrations/`):** PostgreSQL schema with `timestamptz`, foreign keys to `auth.users(id) ON DELETE CASCADE`, `updated_at` triggers, auto-profile signup trigger, and strict RLS policies (`auth.uid() = user_id`).
- **Gemini AI (`supabase/functions/ai-assistant` & `server/gemini.ts`):** Uses `gemini-2.5-flash` via the official REST API with function declarations, Zod argument validation, timezone-aware date resolution, and one-click Undo cards.
- **Automation (`docs/MAKE_SETUP.md`):** HMAC-SHA256 signed webhooks on reminder creation, protected polling endpoints (`due-reminders`, `mark-reminder-sent`) with atomic duplicate-send protection (`sent_at IS NULL`), and an in-app fallback scheduler when Make.com is not configured.

## Weekly Project Report Automation (`docs/WEEKLY_REPORT_AUTOMATION.md`)
LifeLoop AI includes an append-only `public.project_updates` development log and two Edge Functions for automated Monday morning (`09:00 Asia/Kolkata`) Google Docs reporting in Make.com (**My Team**):
- `supabase/functions/record-project-update` (`POST`, requires `PROJECT_UPDATE_INGEST_SECRET` via `x-ingest-secret` or `Bearer` token)
- `supabase/functions/weekly-project-report` (`GET`, requires distinct `REPORT_AUTOMATION_SECRET` via `x-report-secret`)

Deploy and configure secrets with:
```bash
supabase secrets set \
  PROJECT_UPDATE_INGEST_SECRET="<random-ingest-secret>" \
  REPORT_AUTOMATION_SECRET="<different-random-report-secret>"
supabase functions deploy record-project-update --no-verify-jwt
supabase functions deploy weekly-project-report --no-verify-jwt
```
