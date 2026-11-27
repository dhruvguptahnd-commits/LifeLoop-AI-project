-- ==============================================================================
-- LifeLoop AI — Fallback In-App Due Reminder Processor (No Make.com Required)
-- Marks due reminders and inserts an in_app notification_log row atomically.
-- Can be scheduled via pg_cron in Supabase Cloud or invoked manually.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.process_due_reminders_in_app()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec RECORD;
  processed_count INTEGER := 0;
  next_remind TIMESTAMPTZ;
BEGIN
  FOR rec IN
    UPDATE public.reminders
    SET status = 'due', updated_at = now()
    WHERE status = 'upcoming'
      AND sent_at IS NULL
      AND remind_at <= now()
    RETURNING *
  LOOP
    INSERT INTO public.notification_log (user_id, reminder_id, channel, status, message)
    VALUES (
      rec.user_id,
      rec.id,
      'in_app',
      'sent',
      'Reminder due: ' || rec.title
    );

    UPDATE public.reminders
    SET status = 'sent', sent_at = now(), updated_at = now()
    WHERE id = rec.id AND sent_at IS NULL;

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
