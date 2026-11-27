# Gemini AI Integration Guide (`docs/GEMINI_SETUP.md`)

LifeLoop AI integrates Google Gemini via server-side REST calls (`x-goog-api-key` header) so the API key is **never** bundled into frontend JavaScript or exposed in network requests from the browser.

## 1. Environment Variables (Server-Side Only)
Set these in `.env.local` (for local Express proxy) and in Supabase Edge Function Secrets (for production):
- `GEMINI_API_KEY` — Your Google AI Studio / Gemini API key.
- `GEMINI_MODEL` — Defaults to `gemini-3.5-flash` (with automatic fallback to `gemini-3.1-flash-lite` / `gemini-flash-lite-latest`).

## 2. Setting Supabase Secrets (Production)
```bash
supabase secrets set GEMINI_API_KEY="<your-key>" GEMINI_MODEL="gemini-3.5-flash"
supabase functions deploy ai-assistant
```

## 3. Supported Function-Calling Tools
1. `create_task` — Creates a task with `title`, `description`, `priority`, `category`, and optional future `due_at`.
2. `create_reminder` — Schedules a reminder strictly in the future in the user's timezone (`remind_at`, `recurrence`). If date/time is ambiguous, Gemini asks a clarifying question instead of guessing.
3. `add_shopping_items` — Adds one or more items with quantities and categories to `shopping_items`.
4. `list_pending_tasks` — Queries incomplete tasks for the authenticated user.
5. `summarize_upcoming_activities` — Reads real tasks, reminders, shopping items, and unpaid bills to plan the user's day.

## 4. Security Safeguards
- User identity (`user_id`) is derived strictly from the validated Supabase JWT (or server-side demo profile), never from model arguments.
- All tool payloads are validated with **Zod** before touching the database.
- Per-user rate limiting and 1,000-character prompt caps prevent abuse.
