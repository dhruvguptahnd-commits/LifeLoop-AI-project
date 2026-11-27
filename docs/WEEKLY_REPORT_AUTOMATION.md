# LifeLoop AI — Weekly Project Report Automation

This automation compiles **development/project progress only** from `public.project_updates` (never end-user personal records) and generates a dated Google Docs report every **Monday at 9:00 AM (`Asia/Kolkata`)** via Make.com.

## 1. Architecture & Privacy Boundary
- **Database Table:** `public.project_updates` (append-only development updates, RLS enabled, `anon` revoked, `authenticated` restricted to `app_metadata.role = 'maintainer'`).
- **Ingestion Endpoint:** `POST https://rrfmmiersluacafenpex.supabase.co/functions/v1/record-project-update`
  - Protected by `PROJECT_UPDATE_INGEST_SECRET` (`x-ingest-secret` or `Authorization: Bearer ...`, constant-time check).
  - Rejects end-user PII fields (`email`, `password`, `tasks`, `shopping_items`, `bills`, `reminders`, tokens) and validates field lengths.
- **Weekly Report Endpoint:** `GET https://rrfmmiersluacafenpex.supabase.co/functions/v1/weekly-project-report`
  - Protected by a **separate** `REPORT_AUTOMATION_SECRET` (`x-report-secret` header).
  - Queries only the trailing 7-day UTC window for `project_key = 'lifeloop-ai'` and returns JSON with `Cache-Control: no-store`.

## 2. Deploy Edge Functions & Set Secrets
```bash
# Set two distinct, random 32+ byte server-side secrets (never put in VITE_ or Git)
supabase secrets set \
  PROJECT_UPDATE_INGEST_SECRET="<random-ingest-secret>" \
  REPORT_AUTOMATION_SECRET="<different-random-report-secret>"

# Deploy both functions
supabase functions deploy record-project-update --no-verify-jwt
supabase functions deploy weekly-project-report --no-verify-jwt
```

## 3. Make.com Scenario Setup (**My Team**)
1. Switch to your **My Team** workspace in Make.com.
2. Import [docs/make/weekly-project-report.json](file:///c:/Users/dhruv/Downloads/project1/docs/make/weekly-project-report.json) (or build manually):
   - **Trigger / Schedule:** Every Monday at `09:00` (`Asia/Kolkata`).
   - **Module 1 (HTTP → Make a request):**
     - URL: `https://rrfmmiersluacafenpex.supabase.co/functions/v1/weekly-project-report`
     - Method: `GET`
     - Header: `x-report-secret` = encrypted Make credential matching `REPORT_AUTOMATION_SECRET`.
     - Parse response: `Yes`.
   - **Filter before Google Docs:** Require `statusCode = 200` AND `data.report_markdown` exists AND `data.file_name` exists (prevents creating blank/partial docs on API error).
   - **Module 2 (Google Docs → Create a Document):**
     - Document Name: `{{1.data.file_name}}`
     - Content: `{{1.data.report_markdown}}`
     - Destination: Your **Google Shared Drive** target folder.

## 4. JSON Response Contract
```json
{
  "project_key": "lifeloop-ai",
  "project_name": "LifeLoop AI",
  "week_start": "YYYY-MM-DD",
  "week_end": "YYYY-MM-DD",
  "generated_at": "ISO-8601 timestamp",
  "file_name": "LifeLoop AI Weekly Project Report YYYY-MM-DD to YYYY-MM-DD",
  "report_markdown": "# LifeLoop AI — Weekly Project Report\n...",
  "update_count": 0
}
```
