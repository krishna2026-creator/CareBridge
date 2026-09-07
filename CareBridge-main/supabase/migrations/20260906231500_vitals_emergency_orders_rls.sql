-- ==============================================================================
-- CareBridge: Batch 1 Database Upgrade
-- Tables: vitals, emergency_incidents, care_orders, caregiver_assignments
-- Indexes, triggers, and Row Level Security (RLS) policies
-- ==============================================================================

-- 1. VITALS TABLE
-- Records vital measurements for a senior citizen
create table if not exists public.vitals (
  id uuid primary key default gen_random_uuid(),
  senior_id uuid not null references public.seniors(id) on delete cascade,
  recorded_by uuid references auth.users(id) on delete set null,
  blood_pressure text,
  heart_rate numeric,
  temperature numeric,
  oxygen_saturation numeric,
  weight numeric,
  notes text,
  recorded_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- Ensure columns exist if table was already partially present
alter table public.vitals add column if not exists senior_id uuid references public.seniors(id) on delete cascade;
alter table public.vitals add column if not exists recorded_by uuid references auth.users(id) on delete set null;
alter table public.vitals add column if not exists blood_pressure text;
alter table public.vitals add column if not exists heart_rate numeric;
alter table public.vitals add column if not exists temperature numeric;
alter table public.vitals add column if not exists oxygen_saturation numeric;
alter table public.vitals add column if not exists weight numeric;
alter table public.vitals add column if not exists notes text;
alter table public.vitals add column if not exists recorded_at timestamptz default now();
alter table public.vitals add column if not exists created_at timestamptz default now();

-- 2. EMERGENCY INCIDENTS TABLE
-- Tracks SOS alerts, medical emergencies, and dispatch responses
create table if not exists public.emergency_incidents (
  id uuid primary key default gen_random_uuid(),
  senior_id uuid not null references public.seniors(id) on delete cascade,
  initiated_by uuid references auth.users(id) on delete set null,
  incident_type text not null check (incident_type in ('sos', 'medical', 'medical_emergency', 'fall', 'cardiac', 'ambulance', 'ambulance_dispatch', 'panic', 'critical_vitals', 'general', 'other')),
  status text not null default 'active' check (status in ('active', 'acknowledged', 'dispatched', 'en_route', 'on_scene', 'resolved', 'cancelled')),
  location text,
  notes text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

alter table public.emergency_incidents add column if not exists senior_id uuid references public.seniors(id) on delete cascade;
alter table public.emergency_incidents add column if not exists initiated_by uuid references auth.users(id) on delete set null;
alter table public.emergency_incidents add column if not exists incident_type text default 'sos';
alter table public.emergency_incidents add column if not exists status text default 'active';
alter table public.emergency_incidents add column if not exists location text;
alter table public.emergency_incidents add column if not exists notes text;
alter table public.emergency_incidents add column if not exists created_at timestamptz default now();
alter table public.emergency_incidents add column if not exists resolved_at timestamptz;

-- 3. CARE ORDERS TABLE
-- Tracks medicine orders, medical supplies, grocery deliveries, and care packages
create table if not exists public.care_orders (
  id uuid primary key default gen_random_uuid(),
  senior_id uuid not null references public.seniors(id) on delete cascade,
  ordered_by uuid references auth.users(id) on delete set null,
  order_type text not null check (order_type in ('delivery', 'medicine', 'pharmacy', 'grocery', 'supplements', 'fruits_veggies', 'care_service', 'diagnostic', 'general')),
  items jsonb not null default '[]'::jsonb,
  total_amount numeric(12,2),
  status text not null default 'pending' check (status in ('pending', 'ordered', 'assigned', 'in_transit', 'en_route', 'active', 'delivered', 'completed', 'cancelled')),
  delivery_address text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.care_orders add column if not exists senior_id uuid references public.seniors(id) on delete cascade;
alter table public.care_orders add column if not exists ordered_by uuid references auth.users(id) on delete set null;
alter table public.care_orders add column if not exists order_type text default 'delivery';
alter table public.care_orders add column if not exists items jsonb default '[]'::jsonb;
alter table public.care_orders add column if not exists total_amount numeric(12,2);
alter table public.care_orders add column if not exists status text default 'pending';
alter table public.care_orders add column if not exists delivery_address text;
alter table public.care_orders add column if not exists notes text;
alter table public.care_orders add column if not exists created_at timestamptz default now();
alter table public.care_orders add column if not exists updated_at timestamptz default now();

-- Trigger for care_orders automatically updating updated_at timestamp
create or replace function public.handle_care_orders_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_care_orders_updated_at on public.care_orders;
create trigger set_care_orders_updated_at
  before update on public.care_orders
  for each row
  execute function public.handle_care_orders_updated_at();

-- 4. CAREGIVER ASSIGNMENTS & RELATIONSHIPS
-- Represents persistent caregiver/helper assignment to a senior citizen
create table if not exists public.caregiver_assignments (
  id uuid primary key default gen_random_uuid(),
  caregiver_id uuid not null references auth.users(id) on delete cascade,
  senior_id uuid not null references public.seniors(id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'completed', 'cancelled')),
  assigned_at timestamptz not null default now(),
  ended_at timestamptz,
  notes text,
  unique(caregiver_id, senior_id)
);

-- Ensure caregiver foreign key column in bookings table as well
alter table public.bookings add column if not exists caregiver_id uuid references auth.users(id) on delete set null;

-- 5. INDEXES FOR FREQUENT QUERIES & FOREIGN KEYS
create index if not exists idx_vitals_senior_recorded_at on public.vitals(senior_id, recorded_at desc);
create index if not exists idx_vitals_recorded_by on public.vitals(recorded_by);

create index if not exists idx_emergency_incidents_senior_created_at on public.emergency_incidents(senior_id, created_at desc);
create index if not exists idx_emergency_incidents_initiated_by on public.emergency_incidents(initiated_by);
create index if not exists idx_emergency_incidents_status on public.emergency_incidents(status);

create index if not exists idx_care_orders_senior_created_at on public.care_orders(senior_id, created_at desc);
create index if not exists idx_care_orders_status on public.care_orders(status);
create index if not exists idx_care_orders_ordered_by on public.care_orders(ordered_by);

create index if not exists idx_caregiver_assignments_caregiver on public.caregiver_assignments(caregiver_id);
create index if not exists idx_caregiver_assignments_senior on public.caregiver_assignments(senior_id);
create index if not exists idx_caregiver_assignments_status on public.caregiver_assignments(status);
create index if not exists idx_bookings_caregiver_id on public.bookings(caregiver_id);

-- 6. AUTHORIZATION FUNCTION UPGRADE
-- Upgrades is_authorized_for_senior to include assigned caregivers & helpers
create or replace function public.is_authorized_for_senior(target_senior_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.seniors s
    where s.id = target_senior_id
      and (
        -- Senior owner
        s.owner_id = auth.uid()
        -- Explicitly linked family member
        or exists (
          select 1 from public.family_links fl
          where fl.senior_id = s.id
            and fl.family_user_id = auth.uid()
        )
        -- Authorized / assigned caregiver
        or exists (
          select 1 from public.caregiver_assignments ca
          where ca.senior_id = s.id
            and ca.caregiver_id = auth.uid()
            and ca.status = 'active'
        )
        -- Assigned caregiver through active booking
        or exists (
          select 1 from public.bookings b
          where b.senior_id = s.id
            and b.caregiver_id = auth.uid()
            and b.status in ('assigned', 'en-route', 'in-progress', 'active')
        )
      )
  );
$$;

-- 7. ROW LEVEL SECURITY (RLS)

alter table public.vitals enable row level security;
alter table public.emergency_incidents enable row level security;
alter table public.care_orders enable row level security;
alter table public.caregiver_assignments enable row level security;

-- 7.1 VITALS POLICIES
drop policy if exists "Vitals visible to authorized senior, family, or caregiver" on public.vitals;
create policy "Vitals visible to authorized senior, family, or caregiver"
  on public.vitals for select
  using (public.is_authorized_for_senior(senior_id));

drop policy if exists "Vitals insertable by authorized senior, family, or caregiver" on public.vitals;
create policy "Vitals insertable by authorized senior, family, or caregiver"
  on public.vitals for insert
  with check (
    public.is_authorized_for_senior(senior_id)
    and (recorded_by is null or recorded_by = auth.uid())
  );

drop policy if exists "Vitals updatable by recorder or senior owner" on public.vitals;
create policy "Vitals updatable by recorder or senior owner"
  on public.vitals for update
  using (
    public.is_authorized_for_senior(senior_id)
    and (recorded_by = auth.uid() or exists (select 1 from public.seniors s where s.id = senior_id and s.owner_id = auth.uid()))
  )
  with check (
    public.is_authorized_for_senior(senior_id)
  );

drop policy if exists "Vitals deletable by recorder or senior owner" on public.vitals;
create policy "Vitals deletable by recorder or senior owner"
  on public.vitals for delete
  using (
    recorded_by = auth.uid()
    or exists (select 1 from public.seniors s where s.id = senior_id and s.owner_id = auth.uid())
  );

-- 7.2 EMERGENCY INCIDENTS POLICIES
drop policy if exists "Emergency incidents visible to authorized senior, family, or caregiver" on public.emergency_incidents;
create policy "Emergency incidents visible to authorized senior, family, or caregiver"
  on public.emergency_incidents for select
  using (public.is_authorized_for_senior(senior_id));

drop policy if exists "Emergency incidents insertable by authorized senior, family, or caregiver" on public.emergency_incidents;
create policy "Emergency incidents insertable by authorized senior, family, or caregiver"
  on public.emergency_incidents for insert
  with check (
    public.is_authorized_for_senior(senior_id)
    and (initiated_by is null or initiated_by = auth.uid())
  );

drop policy if exists "Emergency incidents updatable by authorized senior, family, or caregiver" on public.emergency_incidents;
create policy "Emergency incidents updatable by authorized senior, family, or caregiver"
  on public.emergency_incidents for update
  using (public.is_authorized_for_senior(senior_id))
  with check (public.is_authorized_for_senior(senior_id));

drop policy if exists "Emergency incidents deletable by initiator or senior owner" on public.emergency_incidents;
create policy "Emergency incidents deletable by initiator or senior owner"
  on public.emergency_incidents for delete
  using (
    initiated_by = auth.uid()
    or exists (select 1 from public.seniors s where s.id = senior_id and s.owner_id = auth.uid())
  );

-- 7.3 CARE ORDERS POLICIES
drop policy if exists "Care orders visible to authorized senior, family, caregiver, or orderer" on public.care_orders;
create policy "Care orders visible to authorized senior, family, caregiver, or orderer"
  on public.care_orders for select
  using (
    ordered_by = auth.uid()
    or public.is_authorized_for_senior(senior_id)
  );

drop policy if exists "Care orders insertable by authorized senior, family, or orderer" on public.care_orders;
create policy "Care orders insertable by authorized senior, family, or orderer"
  on public.care_orders for insert
  with check (
    (ordered_by is null or ordered_by = auth.uid())
    and public.is_authorized_for_senior(senior_id)
  );

drop policy if exists "Care orders updatable by authorized senior, family, caregiver, or orderer" on public.care_orders;
create policy "Care orders updatable by authorized senior, family, caregiver, or orderer"
  on public.care_orders for update
  using (
    ordered_by = auth.uid()
    or public.is_authorized_for_senior(senior_id)
  );

drop policy if exists "Care orders deletable by orderer or senior owner" on public.care_orders;
create policy "Care orders deletable by orderer or senior owner"
  on public.care_orders for delete
  using (
    ordered_by = auth.uid()
    or exists (select 1 from public.seniors s where s.id = senior_id and s.owner_id = auth.uid())
  );

-- 7.4 CAREGIVER ASSIGNMENTS POLICIES
drop policy if exists "Caregiver assignments visible to participant or authorized senior contacts" on public.caregiver_assignments;
create policy "Caregiver assignments visible to participant or authorized senior contacts"
  on public.caregiver_assignments for select
  using (
    caregiver_id = auth.uid()
    or public.is_authorized_for_senior(senior_id)
  );

drop policy if exists "Caregiver assignments insertable by authorized contacts or caregiver" on public.caregiver_assignments;
create policy "Caregiver assignments insertable by authorized contacts or caregiver"
  on public.caregiver_assignments for insert
  with check (
    public.is_authorized_for_senior(senior_id)
    or caregiver_id = auth.uid()
  );

drop policy if exists "Caregiver assignments updatable by authorized contacts or caregiver" on public.caregiver_assignments;
create policy "Caregiver assignments updatable by authorized contacts or caregiver"
  on public.caregiver_assignments for update
  using (
    caregiver_id = auth.uid()
    or public.is_authorized_for_senior(senior_id)
  );

drop policy if exists "Caregiver assignments deletable by senior owner" on public.caregiver_assignments;
create policy "Caregiver assignments deletable by senior owner"
  on public.caregiver_assignments for delete
  using (
    exists (select 1 from public.seniors s where s.id = senior_id and s.owner_id = auth.uid())
  );
