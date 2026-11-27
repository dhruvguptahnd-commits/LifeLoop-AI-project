-- Applied to rrfmmiersluacafenpex (version 20261127191742)
-- Non-destructive additive alignment preserving existing tables, rows, and policies.

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS timezone TEXT NOT NULL DEFAULT 'UTC',
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'USD',
  ADD COLUMN IF NOT EXISTS theme TEXT NOT NULL DEFAULT 'light',
  ADD COLUMN IF NOT EXISTS notification_prefs JSONB NOT NULL DEFAULT '{"inApp": true, "emailMake": true, "dailyDigest": false}'::jsonb;

ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'Personal',
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.shopping_items
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'Groceries',
  ADD COLUMN IF NOT EXISTS purchased_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.bills
  ADD COLUMN IF NOT EXISTS bill_date DATE NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_tasks_updated_at') THEN
    CREATE TRIGGER trg_tasks_updated_at BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_shopping_items_updated_at') THEN
    CREATE TRIGGER trg_shopping_items_updated_at BEFORE UPDATE ON public.shopping_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_bills_updated_at') THEN
    CREATE TRIGGER trg_bills_updated_at BEFORE UPDATE ON public.bills FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.reminders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 240),
  description TEXT,
  remind_at TIMESTAMPTZ NOT NULL,
  recurrence TEXT NOT NULL DEFAULT 'none' CHECK (recurrence IN ('none', 'daily', 'weekly', 'monthly')),
  related_task_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL,
  related_bill_id UUID REFERENCES public.bills(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'due', 'sent')),
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS reminders_user_id_idx ON public.reminders(user_id);
CREATE INDEX IF NOT EXISTS reminders_status_remind_at_idx ON public.reminders(status, remind_at) WHERE sent_at IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_reminders_updated_at') THEN
    CREATE TRIGGER trg_reminders_updated_at BEFORE UPDATE ON public.reminders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reminders TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'reminders' AND policyname = 'reminders_owner_access'
  ) THEN
    CREATE POLICY reminders_owner_access ON public.reminders
      FOR ALL TO authenticated
      USING ((SELECT auth.uid()) = user_id)
      WITH CHECK ((SELECT auth.uid()) = user_id);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.notification_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  reminder_id UUID REFERENCES public.reminders(id) ON DELETE SET NULL,
  channel TEXT NOT NULL CHECK (channel IN ('in_app', 'make_webhook', 'email')),
  status TEXT NOT NULL CHECK (status IN ('sent', 'failed', 'skipped', 'not_configured')),
  message TEXT NOT NULL,
  error TEXT,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notification_log_user_id_idx ON public.notification_log(user_id, sent_at DESC);

ALTER TABLE public.notification_log ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_log TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'notification_log' AND policyname = 'notification_log_owner_access'
  ) THEN
    CREATE POLICY notification_log_owner_access ON public.notification_log
      FOR ALL TO authenticated
      USING ((SELECT auth.uid()) = user_id)
      WITH CHECK ((SELECT auth.uid()) = user_id);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.process_due_reminders_in_app()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  rec RECORD;
  processed_count INTEGER := 0;
  next_remind TIMESTAMPTZ;
  caller_id UUID := auth.uid();
BEGIN
  IF caller_id IS NULL THEN
    RETURN 0;
  END IF;

  FOR rec IN
    UPDATE public.reminders
    SET status = 'due', updated_at = now()
    WHERE user_id = caller_id
      AND status = 'upcoming'
      AND sent_at IS NULL
      AND remind_at <= now()
    RETURNING *
  LOOP
    INSERT INTO public.notification_log (user_id, reminder_id, channel, status, message)
    VALUES (rec.user_id, rec.id, 'in_app', 'sent', 'Reminder due: ' || rec.title);

    UPDATE public.reminders
    SET status = 'sent', sent_at = now(), updated_at = now()
    WHERE id = rec.id AND user_id = caller_id AND sent_at IS NULL;

    IF rec.recurrence <> 'none' THEN
      next_remind := CASE rec.recurrence
        WHEN 'daily' THEN rec.remind_at + INTERVAL '1 day'
        WHEN 'weekly' THEN rec.remind_at + INTERVAL '7 days'
        WHEN 'monthly' THEN rec.remind_at + INTERVAL '1 month'
        ELSE NULL
      END;
      IF next_remind IS NOT NULL THEN
        INSERT INTO public.reminders (
          user_id, title, description, remind_at, recurrence, related_task_id, related_bill_id, status
        ) VALUES (
          rec.user_id, rec.title, rec.description, next_remind, rec.recurrence, rec.related_task_id, rec.related_bill_id, 'upcoming'
        );
      END IF;
    END IF;
    processed_count := processed_count + 1;
  END LOOP;

  RETURN processed_count;
END;
$$;
