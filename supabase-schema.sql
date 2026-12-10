-- در Supabase SQL Editor اجرا شود.
create extension if not exists btree_gist;
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  phone text not null,
  service_name text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  note text,
  status text not null default 'pending' check (status in ('pending','confirmed','cancelled')),
  created_at timestamptz not null default now(),
  constraint valid_appointment_time check (ends_at > starts_at),
  constraint no_overlapping_active_appointments exclude using gist (
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status in ('pending','confirmed'))
);
alter table public.appointments enable row level security;
drop policy if exists "public can request appointment" on public.appointments;
create policy "public can request appointment" on public.appointments for insert to anon, authenticated with check (
  status = 'pending' and length(customer_name) between 2 and 100 and length(phone) between 8 and 30
);
drop policy if exists "admins can read appointments" on public.appointments;
create policy "admins can read appointments" on public.appointments for select to authenticated using (true);
drop policy if exists "admins can update appointments" on public.appointments;
create policy "admins can update appointments" on public.appointments for update to authenticated using (true) with check (true);