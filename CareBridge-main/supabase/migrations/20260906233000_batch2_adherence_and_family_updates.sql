-- ==============================================================================
-- BATCH 2 MIGRATION: MEDICATION ADHERENCE, BOOKING LIFECYCLE & FAMILY UPDATES
-- ==============================================================================

-- 1. EXTEND MEDICATIONS SCHEMA WITH ADHERENCE FIELDS
alter table public.medications add column if not exists last_taken_date text;
alter table public.medications add column if not exists frequency text default 'daily';
alter table public.medications add column if not exists adherence_rate numeric default 100;

-- 2. MEDICATION LOGS TABLE (Persistent Adherence History and Streak Auditing)
create table if not exists public.medication_logs (
  id uuid primary key default gen_random_uuid(),
  medication_id uuid not null references public.medications(id) on delete cascade,
  senior_id uuid not null references public.seniors(id) on delete cascade,
  logged_by uuid references auth.users(id) on delete set null,
  status text not null default 'taken', -- 'taken', 'skipped', 'missed'
  taken_at timestamptz not null default now(),
  scheduled_time text,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_medication_logs_senior on public.medication_logs(senior_id);
create index if not exists idx_medication_logs_med on public.medication_logs(medication_id);

alter table public.medication_logs enable row level security;

drop policy if exists "Medication logs viewable by authorized senior or caregiver" on public.medication_logs;
create policy "Medication logs viewable by authorized senior or caregiver"
  on public.medication_logs for select
  using (public.is_authorized_for_senior(senior_id));

drop policy if exists "Medication logs insertable by authorized senior or caregiver" on public.medication_logs;
create policy "Medication logs insertable by authorized senior or caregiver"
  on public.medication_logs for insert
  with check (public.is_authorized_for_senior(senior_id));

drop policy if exists "Medication logs deletable by authorized senior or caregiver" on public.medication_logs;
create policy "Medication logs deletable by authorized senior or caregiver"
  on public.medication_logs for delete
  using (public.is_authorized_for_senior(senior_id));

-- 3. EXTEND FAMILY UPDATES SCHEMA
alter table public.family_updates add column if not exists author_id uuid references auth.users(id) on delete set null;
alter table public.family_updates add column if not exists author_name text;
alter table public.family_updates add column if not exists update_type text default 'note';
alter table public.family_updates add column if not exists title text;
alter table public.family_updates add column if not exists notes text;
alter table public.family_updates add column if not exists updated_at timestamptz default now();

-- Ensure proper RLS on family_updates
drop policy if exists "Family updates insertable by authorized senior or family" on public.family_updates;
create policy "Family updates insertable by authorized senior or family"
  on public.family_updates for insert
  with check (
    (senior_id is not null and public.is_authorized_for_senior(senior_id))
    or exists (
      select 1 from public.family_links fl
      where fl.family_code = public.family_updates.family_code
        and fl.family_user_id = auth.uid()
    )
    or exists (
      select 1 from public.seniors s
      where s.family_code = public.family_updates.family_code
        and s.owner_id = auth.uid()
    )
  );

drop policy if exists "Family updates updatable by authorized senior or family" on public.family_updates;
create policy "Family updates updatable by authorized senior or family"
  on public.family_updates for update
  using (
    (senior_id is not null and public.is_authorized_for_senior(senior_id))
    or author_id = auth.uid()
  );

-- 4. EXTEND BOOKINGS SCHEMA & AUDIT POLICIES
alter table public.bookings add column if not exists caregiver_id uuid references auth.users(id) on delete set null;
alter table public.bookings add column if not exists completion_notes text;
alter table public.bookings add column if not exists updated_at timestamptz default now();

drop policy if exists "Bookings updatable by booker or senior" on public.bookings;
drop policy if exists "Bookings updatable by booker or senior or caregiver" on public.bookings;
create policy "Bookings updatable by booker or senior or caregiver"
  on public.bookings for update
  using (
    user_id = auth.uid()
    or (senior_id is not null and public.is_authorized_for_senior(senior_id))
    or caregiver_id = auth.uid()
  );

drop policy if exists "Bookings deletable by booker or senior" on public.bookings;
create policy "Bookings deletable by booker or senior"
  on public.bookings for delete
  using (
    user_id = auth.uid()
    or (senior_id is not null and public.is_authorized_for_senior(senior_id))
  );

-- 5. EXTEND CAREGIVER ASSIGNMENTS DELETE POLICY
drop policy if exists "Caregiver assignments deletable by senior or caregiver" on public.caregiver_assignments;
create policy "Caregiver assignments deletable by senior or caregiver"
  on public.caregiver_assignments for delete
  using (
    public.is_authorized_for_senior(senior_id)
    or caregiver_id = auth.uid()
  );
