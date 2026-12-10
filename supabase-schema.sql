-- طرح دیتابیس رزرو آنلاین متین صحرایی
create extension if not exists btree_gist;

create table if not exists public.appointments (
 id uuid primary key default gen_random_uuid(),
 customer_name text not null,
 phone text not null,
 service_name text not null,
 starts_at timestamptz not null,
 ends_at timestamptz not null,
 note text,
 status text not null default 'pending' check(status in ('pending','confirmed','cancelled')),
 created_at timestamptz not null default now(),
 constraint valid_appointment_time check(ends_at>starts_at),
 constraint no_overlapping_active_appointments exclude using gist(tstzrange(starts_at,ends_at,'[)') with &&) where(status in ('pending','confirmed'))
);

-- مهاجرت امن از نسخه قبلی: نوبت‌های قبلی حفظ می‌شوند و فقط به حسابی که ثبت‌کننده‌اش مشخص نیست متصل نمی‌شوند.
alter table public.appointments add column if not exists user_id uuid references auth.users(id) on delete set null;
alter table public.appointments drop column if exists tracking_code;
drop function if exists public.lookup_appointment(uuid);

alter table public.appointments enable row level security;
grant usage on schema public to anon, authenticated;
grant select,insert,update on public.appointments to authenticated;
revoke all on public.appointments from anon;

drop policy if exists "public can request appointment" on public.appointments;
drop policy if exists "admins can read appointments" on public.appointments;
drop policy if exists "admins can update appointments" on public.appointments;
drop policy if exists "customers read own appointments" on public.appointments;
drop policy if exists "customers create own appointments" on public.appointments;
drop policy if exists "admin reads all appointments" on public.appointments;
drop policy if exists "admin updates appointments" on public.appointments;

create policy "customers read own appointments" on public.appointments
for select to authenticated
using(user_id=auth.uid() or lower(coalesce(auth.jwt()->>'email',''))='matinsahray@gmail.com');

create policy "customers create own appointments" on public.appointments
for insert to authenticated
with check(user_id=auth.uid() and status='pending' and length(customer_name) between 2 and 100 and length(phone) between 8 and 30);

create policy "admin updates appointments" on public.appointments
for update to authenticated
using(lower(coalesce(auth.jwt()->>'email',''))='matinsahray@gmail.com')
with check(lower(coalesce(auth.jwt()->>'email',''))='matinsahray@gmail.com');

-- تابع عمومی فقط بازه‌های اشغال‌شده را نشان می‌دهد و اطلاعات مشتریان را افشا نمی‌کند.
create or replace function public.get_booked_slots(p_day date)
returns table(starts_at timestamptz,ends_at timestamptz)
language sql stable security definer set search_path=public
as $$
 select a.starts_at,a.ends_at from public.appointments a
 where a.status in ('pending','confirmed')
 and a.starts_at < ((p_day+1)::timestamp at time zone 'Asia/Tehran')
 and a.ends_at > (p_day::timestamp at time zone 'Asia/Tehran');
$$;
revoke all on function public.get_booked_slots(date) from public;
grant execute on function public.get_booked_slots(date) to anon,authenticated;
