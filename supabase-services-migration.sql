-- Verno: editable service catalog
-- Run this migration once in the Supabase SQL Editor.
create table if not exists public.services (
  id text primary key,
  name text not null check (length(trim(name)) between 2 and 90),
  description text not null default '',
  price integer not null check (price >= 0),
  duration_minutes integer not null default 40 check (duration_minutes between 10 and 240),
  active boolean not null default true,
  sort_order integer not null default 0
);

alter table public.services enable row level security;
grant select on public.services to anon, authenticated;
grant insert, update on public.services to authenticated;

drop policy if exists "public can read active services" on public.services;
drop policy if exists "admin manages services" on public.services;
drop policy if exists "admin inserts services" on public.services;
drop policy if exists "admin updates services" on public.services;

create policy "public can read active services" on public.services
for select to anon, authenticated
using (active = true or lower(coalesce(auth.jwt()->>'email','')) = 'matisahray@gmail.com');

create policy "admin inserts services" on public.services
for insert to authenticated
with check (lower(coalesce(auth.jwt()->>'email','')) = 'matisahray@gmail.com');

create policy "admin updates services" on public.services
for update to authenticated
using (lower(coalesce(auth.jwt()->>'email','')) = 'matisahray@gmail.com')
with check (lower(coalesce(auth.jwt()->>'email','')) = 'matisahray@gmail.com');

insert into public.services (id,name,description,price,duration_minutes,active,sort_order)
values
  ('fade','کوتاهی و فید','کوتاهی مدرن و سایه‌زنی دقیق',250000,40,true,1),
  ('classic','کوتاهی کلاسیک','مدل مرتب و کلاسیک متناسب با چهره',200000,40,true,2),
  ('beard','اصلاح و فرم‌دهی ریش','مرتب‌سازی و فرم‌دهی ریش',150000,40,true,3),
  ('combo','مو + ریش','پکیج پیشنهادی کوتاهی مو و اصلاح ریش',350000,40,true,4),
  ('style','استایل و حالت‌دهی مو','حالت‌دهی و فینیش نهایی',100000,40,true,5)
on conflict (id) do nothing;
