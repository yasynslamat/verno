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

-- مجوزهای سطح جدول؛ دسترسی نهایی همچنان با RLS محدود می‌شود.
grant usage on schema public to anon, authenticated;
grant insert on table public.appointments to anon, authenticated;
grant select, update on table public.appointments to authenticated;

drop policy if exists "public can request appointment" on public.appointments;
create policy "public can request appointment"
on public.appointments for insert to anon, authenticated
with check (
  status = 'pending'
  and length(customer_name) between 2 and 100
  and length(phone) between 8 and 30
);

drop policy if exists "admins can read appointments" on public.appointments;
create policy "admins can read appointments"
on public.appointments for select to authenticated using (true);

drop policy if exists "admins can update appointments" on public.appointments;
create policy "admins can update appointments"
on public.appointments for update to authenticated using (true) with check (true);

-- فقط بازه‌های اشغال‌شده همان روز را برمی‌گرداند؛ اطلاعات مشتریان عمومی نمی‌شود.
create or replace function public.get_booked_slots(p_day date)
returns table (starts_at timestamptz, ends_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select a.starts_at, a.ends_at
  from public.appointments a
  where a.status in ('pending','confirmed')
    and a.starts_at < ((p_day + 1)::timestamp at time zone 'Asia/Tehran')
    and a.ends_at > (p_day::timestamp at time zone 'Asia/Tehran');
$$;

revoke all on function public.get_booked_slots(date) from public;
grant execute on function public.get_booked_slots(date) to anon, authenticated;


-- کد محرمانه و غیرقابل حدس برای پیگیری هر رزرو
alter table public.appointments
  add column if not exists tracking_code uuid not null default gen_random_uuid();

create unique index if not exists appointments_tracking_code_uidx
  on public.appointments (tracking_code);

-- خروجی عمومی فقط وضعیت، زمان و نام خدمت است؛ اطلاعات شخصی برگردانده نمی‌شود.
create or replace function public.lookup_appointment(p_code uuid)
returns table (status text, starts_at timestamptz, service_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.status, a.starts_at, a.service_name
  from public.appointments as a
  where a.tracking_code = p_code
  limit 1;
$$;

revoke all on function public.lookup_appointment(uuid) from public;
grant execute on function public.lookup_appointment(uuid) to anon, authenticated;
