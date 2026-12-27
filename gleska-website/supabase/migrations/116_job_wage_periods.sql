-- 116_job_wage_periods.sql
-- Purpose: let employers state wages per day / week / month / year / custom number of days.
--   jobs.wage_amount       the amount the employer entered (e.g. 25000)
--   jobs.wage_period       DAY | WEEK | MONTH | YEAR | CUSTOM
--   jobs.wage_period_days  number of days the amount covers (CUSTOM only)
-- jobs.max_daily_salary is unchanged and keeps holding the per-day equivalent, so worker matching
-- (which compares it with worker.expected_daily_wage) needs no change. The backend computes it
-- (WEEK / 6, MONTH / 26, YEAR / 312 working days, CUSTOM / wage_period_days).
--
-- RLS impact: none. No policies, grants or functions change; the new columns are covered by the
--   existing row-level policies on public.jobs.
-- Data impact: none. Additive nullable columns; existing rows keep NULL, meaning "per day"
--   (max_daily_salary as before). No rows are updated or deleted.
-- Rollback: ALTER TABLE public.jobs DROP CONSTRAINT IF EXISTS jobs_wage_period_check,
--   DROP CONSTRAINT IF EXISTS jobs_wage_period_days_check, DROP CONSTRAINT IF EXISTS
--   jobs_wage_amount_check, DROP COLUMN IF EXISTS wage_period_days, DROP COLUMN IF EXISTS
--   wage_period, DROP COLUMN IF EXISTS wage_amount;  (only after reverting the backend code)

BEGIN;

ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS wage_amount NUMERIC,
  ADD COLUMN IF NOT EXISTS wage_period TEXT,
  ADD COLUMN IF NOT EXISTS wage_period_days INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'jobs_wage_amount_check' AND conrelid = 'public.jobs'::regclass) THEN
    ALTER TABLE public.jobs
      ADD CONSTRAINT jobs_wage_amount_check CHECK (wage_amount IS NULL OR wage_amount > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'jobs_wage_period_check' AND conrelid = 'public.jobs'::regclass) THEN
    ALTER TABLE public.jobs
      ADD CONSTRAINT jobs_wage_period_check
      CHECK (wage_period IS NULL OR wage_period IN ('DAY', 'WEEK', 'MONTH', 'YEAR', 'CUSTOM'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'jobs_wage_period_days_check' AND conrelid = 'public.jobs'::regclass) THEN
    ALTER TABLE public.jobs
      ADD CONSTRAINT jobs_wage_period_days_check
      CHECK (
        (wage_period = 'CUSTOM' AND wage_period_days IS NOT NULL AND wage_period_days BETWEEN 1 AND 366)
        OR (wage_period IS DISTINCT FROM 'CUSTOM' AND wage_period_days IS NULL)
      );
  END IF;
END
$$;

COMMENT ON COLUMN public.jobs.wage_amount IS 'Wage as entered by the employer, for wage_period. max_daily_salary holds the per-day equivalent used for matching.';
COMMENT ON COLUMN public.jobs.wage_period IS 'DAY | WEEK | MONTH | YEAR | CUSTOM. NULL on older rows means per day.';
COMMENT ON COLUMN public.jobs.wage_period_days IS 'Days covered by wage_amount when wage_period = CUSTOM.';

COMMIT;
