-- ==============================================================================
-- DATABASE CONSISTENCY & COMPATIBILITY MIGRATION
-- Resolves naming inconsistencies between:
--   - medications <-> medicines
--   - medication_logs <-> medication_adherence_logs
-- Provides fully updatable PostgreSQL views and permission grants
-- ==============================================================================

-- 1. Updatable view for medicines pointing to public.medications
create or replace view public.medicines as
select
  id,
  senior_id,
  name,
  dosage,
  timing,
  instructions,
  taken_today,
  taken_at,
  streak_days,
  last_taken_date,
  frequency,
  adherence_rate,
  created_at,
  updated_at
from public.medications;

-- 2. Updatable view for medication_adherence_logs pointing to public.medication_logs
create or replace view public.medication_adherence_logs as
select
  id,
  medication_id,
  senior_id,
  logged_by,
  status,
  taken_at,
  scheduled_time,
  notes,
  created_at
from public.medication_logs;

-- 3. Grant permissions on compatibility views
grant select, insert, update, delete on public.medicines to authenticated;
grant select, insert, update, delete on public.medicines to anon;
grant select, insert, update, delete on public.medication_adherence_logs to authenticated;
grant select, insert, update, delete on public.medication_adherence_logs to anon;

-- 4. Verify and ensure foreign keys and indexes
create index if not exists idx_medications_timing on public.medications(timing);
create index if not exists idx_medication_logs_taken_at on public.medication_logs(taken_at desc);
create index if not exists idx_care_orders_order_type on public.care_orders(order_type);
create index if not exists idx_vitals_recorded_at on public.vitals(recorded_at desc);
