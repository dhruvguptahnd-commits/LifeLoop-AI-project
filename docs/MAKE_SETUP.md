# Make.com Automation Setup Guide (`docs/MAKE_SETUP.md`)

LifeLoop AI includes two Make.com scenarios (exported as ready-to-import blueprints in `docs/make/`) plus an automatic in-app fallback scheduler when Make.com credentials are absent.

## Blueprint Files
- `docs/make/instant-reminder-webhook.json` — Workflow 1 (instant confirmation email on reminder creation).
- `docs/make/scheduled-due-reminders.json` — Workflow 2 (scheduled polling for due reminders + duplicate-safe completion).

## Step-by-Step Setup

### 1. Generate a Shared Secret
Generate a 32+ character random string for `MAKE_SHARED_SECRET`:
```bash
openssl rand -hex 32
```

### 2. Import Workflow 1 (Instant Reminder Webhook)
1. Open Make.com → **Scenarios** → **Create a new scenario**.
2. Click `...` → **Import Blueprint** and upload `docs/make/instant-reminder-webhook.json`.
3. Copy the generated Custom Webhook URL and set it as `MAKE_WEBHOOK_URL` in `.env.local` and Supabase secrets.
4. Connect your Gmail / SMTP / SendGrid module in Step 3.
5. Every payload sent by LifeLoop includes an `X-LifeLoop-Signature` HMAC-SHA256 hex digest signed with `MAKE_SHARED_SECRET`.

### 3. Import Workflow 2 (Scheduled Due Reminders)
1. The Supabase Edge Functions `due-reminders` and `mark-reminder-sent` are deployed on project `rrfmmiersluacafenpex`:
   - `GET https://rrfmmiersluacafenpex.supabase.co/functions/v1/due-reminders`
   - `POST https://rrfmmiersluacafenpex.supabase.co/functions/v1/mark-reminder-sent`
2. Set `MAKE_SHARED_SECRET` (and optionally `MAKE_WEBHOOK_URL`) in Supabase secrets (`supabase secrets set MAKE_SHARED_SECRET="<your-secret>"`) and in Vercel Project Settings → Environment Variables.
3. Import `docs/make/scheduled-due-reminders.json` into Make.com.
4. Replace `<YOUR_PROJECT_REF>` with `rrfmmiersluacafenpex` and `<MAKE_SHARED_SECRET>` with your secret in both HTTP modules.
5. Schedule the scenario to run every **5 minutes**.
6. `mark-reminder-sent` invokes `public.claim_reminder_sent(p_reminder_id)` (`UPDATE ... WHERE sent_at IS NULL RETURNING *`), guaranteeing zero duplicate emails even if two runs overlap, and automatically creates the next occurrence for `daily`, `weekly`, or `monthly` reminders.

### 4. Fallback Mode (No Make.com Account)
When `MAKE_WEBHOOK_URL` is not configured:
- Settings → Integrations honestly displays **Not configured**.
- Email attempts log `status = "not_configured"` in `notification_log`.
- The built-in in-app scheduler (`server/automation.ts` / `supabase/migrations/202611270002_reminder_fallback_scheduler.sql`) processes due reminders and displays live in-app toast alerts.
