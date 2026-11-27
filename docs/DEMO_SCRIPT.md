# LifeLoop AI — 5-Minute Exhibition Demo Script (`docs/DEMO_SCRIPT.md`)

## Stage Preparation (30 seconds before demo)
1. Start the app with `npm run dev` and open `http://localhost:5173`.
2. Verify in **Settings → Integrations** that **Gemini AI** shows **Connected (`gemini-2.5-flash`)**.
3. Keep the browser zoomed at 100% on a clean window.

---

## Minute 0:00 – 1:00 | Landing Page & Electric Sky Identity
- **Show `/`:** Point out the *Electric Sky* glassmorphic visual language, animated aurora backdrop, lightning-in-loop emblem, and live AI loop demo.
- **Click "Get Started" or "Sign In" → Enter Workspace:** Show the split-screen Auth flow and honest Demo Mode badge (or live Supabase session if connected).

## Minute 1:00 – 2:00 | Real-Time Dashboard & Quick Actions
- **Show `/dashboard`:** Highlight the **Daily Loop** progress ring and all 4 live metrics computed from actual database rows.
- **Interactive Moment:** Check off one pending task right on the Dashboard and watch the **Daily Loop** completion percentage and count update immediately.
- **Keyboard Shortcut:** Press `Ctrl+K` (or `Cmd+K`) to show the Command Palette searching tasks, bills, and routes instantaneously.

## Minute 2:00 – 3:15 | Tasks, Shopping & Bills Analytics
- **Navigate to `/tasks`:** Toggle between Card and Compact views, click a date on the monthly calendar to inspect reminders, and show Priority badges (color + icon + label).
- **Navigate to `/shopping`:** Add `"Sparkling Water"` (`Qty: 2`), increment quantity with `+`, and check off an item to move it to **Purchased**.
- **Navigate to `/bills`:** Show the blue-gradient **Recharts** Monthly Overview bar chart and Category Split donut chart. Click **Pay** on an unpaid bill and watch the remaining unpaid total drop in real time.

## Minute 3:15 – 4:30 | Live Gemini AI Function Calling (Showstopper!)
- **Navigate to `/assistant`:** Click the suggested prompt `"Remind me to pay electricity tomorrow at 9 AM."` or type `"Add avocados and espresso beans to my shopping list."`
- **Point out:**
  - Request goes through the secure server-side proxy (`GEMINI_API_KEY` never leaves the server).
  - Gemini invokes real function tools validated with Zod.
  - Confirmation card appears with an **Undo** button — navigate back to `/tasks` or `/shopping` to prove the real database record was created!

## Minute 4:30 – 5:00 | Settings, Dark Mode & Wrap-Up
- **Navigate to `/settings`:** Toggle **Deep Navy Dark Mode**, inspect **Integrations** live health checks (`Connected` / `Not configured` honesty), and mention **Export Data as JSON** + **Row-Level Security** in PostgreSQL migrations.
- **Closing line:** *"LifeLoop AI unifies your daily tasks, reminders, groceries, and bills through one calm, secure, Gemini-powered interface."*
