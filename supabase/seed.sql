-- ==============================================================================
-- LifeLoop AI — Sample Demo Seed Script (Strictly Sample Data Only)
-- Replace :TARGET_USER_ID with a real test user UUID in Supabase SQL Editor.
-- Never run blindly against production user accounts.
-- ==============================================================================

DO $$
DECLARE
  sample_user_id UUID := '00000000-0000-0000-0000-000000000001';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = sample_user_id) THEN
    RAISE NOTICE '[SAMPLE SEED] No auth.users row for %. Skipping SQL seed (demo data is loaded only in Demo Mode).', sample_user_id;
    RETURN;
  END IF;

  INSERT INTO public.tasks (user_id, title, description, priority, category, due_at, completed)
  VALUES
    (sample_user_id, '[SAMPLE] Finalize LifeLoop AI exhibition slides', 'Verify architecture diagram and live browser demo checklist.', 'high', 'Exhibition', now() + INTERVAL '3 hours', false),
    (sample_user_id, '[SAMPLE] Submit cloud infrastructure lab report', 'Upload PDF benchmark measurements before evening deadline.', 'medium', 'Academics', now() + INTERVAL '6 hours', false),
    (sample_user_id, '[SAMPLE] Sync team sprint checklist', 'Confirmed responsive layout and reduced-motion polish.', 'low', 'Product', now() - INTERVAL '2 hours', true);

  INSERT INTO public.shopping_items (user_id, name, quantity, category, purchased)
  VALUES
    (sample_user_id, 'Oat Milk Barista', 2, 'Groceries', false),
    (sample_user_id, 'USB-C Display Adapter', 1, 'Tech & Lab', false),
    (sample_user_id, 'A4 Presentation Cards', 3, 'Exhibition', false),
    (sample_user_id, 'Cold Brew Concentrate', 1, 'Groceries', true);

  INSERT INTO public.bills (user_id, title, category, amount, bill_date, due_date, paid, paid_at)
  VALUES
    (sample_user_id, 'Cloud Hosting', 'Cloud & Subscriptions', 28.00, now() - INTERVAL '5 days', now() + INTERVAL '3 days', false, NULL),
    (sample_user_id, 'Studio Utilities', 'Utilities', 134.40, now() - INTERVAL '3 days', now() + INTERVAL '5 days', false, NULL),
    (sample_user_id, 'Fiber Internet', 'Internet & Phone', 60.00, now() - INTERVAL '14 days', now() - INTERVAL '4 days', true, now() - INTERVAL '4 days');
END $$;
