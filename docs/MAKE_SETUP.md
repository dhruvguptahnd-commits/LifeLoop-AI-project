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
1. Deploy the protected Supabase Edge Functions:
   ```bash
   supabase secrets set MAKE_SHARED_SECRET="<your-secret>"
   supabase functions deploy due-reminders
   supabase functions deploy mark-reminder-sent
   ```
2. Import `docs/make/scheduled-due-reminders.json` into Make.com.
3. Replace `<YOUR_PROJECT_REF>` and `<MAKE_SHARED_SECRET>` in both HTTP modules.
4. Schedule the scenario to run every **5 minutes**.
5. `mark-reminder-sent` invokes `public.claim_reminder_sent(p_reminder_id)` (`UPDATE ... WHERE sent_at IS NULL RETURNING *`), guaranteeing zero duplicate emails even if two runs overlap, and automatically creates the next occurrence for `daily`, `weekly`, or `monthly` reminders.

### 4. Fallback Mode (No Make.com Account)
When `MAKE_WEBHOOK_URL` is not configured:
- Settings → Integrations honestly displays **Not configured**.
- Email attempts log `status = "not_configured"` in `notification_log`.
- The built-in in-app scheduler (`server/automation.ts` / `supabase/migrations/202611270002_reminder_fallback_scheduler.sql`) processes due reminders and displays live in-app toast alerts.
