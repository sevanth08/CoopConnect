-- CoopConnect P73 secure schema. Run once in Supabase Dashboard -> SQL Editor.
-- This migration is idempotent. It creates profiles, worker profiles, bookings and accounting records.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  role text not null default 'customer' check (role in ('customer','worker','admin')),
  phone text,
  address text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.is_coop_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'); $$;
create or replace function public.is_coop_worker()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'worker'); $$;

create or replace function public.handle_new_coop_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles(id,email,full_name,avatar_url,role)
  values(new.id,coalesce(new.email,''),coalesce(new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name'),
    coalesce(new.raw_user_meta_data->>'avatar_url',new.raw_user_meta_data->>'picture'),'customer')
  on conflict(id) do update set email=excluded.email,
    full_name=coalesce(public.profiles.full_name,excluded.full_name),
    avatar_url=coalesce(public.profiles.avatar_url,excluded.avatar_url);
  return new;
end;
$$;
drop trigger if exists on_auth_user_created_coop_profile on auth.users;
create trigger on_auth_user_created_coop_profile after insert on auth.users for each row execute procedure public.handle_new_coop_user();

-- Backfill accounts that signed in before this migration was installed.
insert into public.profiles(id,email,full_name,avatar_url,role)
select id,coalesce(email,''),coalesce(raw_user_meta_data->>'full_name',raw_user_meta_data->>'name'),
  coalesce(raw_user_meta_data->>'avatar_url',raw_user_meta_data->>'picture'),'customer'
from auth.users on conflict(id) do nothing;

create or replace function public.guard_profile_role_change()
returns trigger language plpgsql set search_path = public
as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null and not public.is_coop_admin() then
    raise exception 'Only a cooperative administrator can change member roles.';
  end if;
  new.updated_at=now();
  return new;
end;
$$;
drop trigger if exists guard_coop_profile_role on public.profiles;
create trigger guard_coop_profile_role before update on public.profiles for each row execute procedure public.guard_profile_role_change();

create table if not exists public.worker_profiles (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  display_name text not null,
  service_categories text[] not null default '{}',
  skills text[] not null default '{}',
  experience_years integer not null default 0 check (experience_years>=0),
  hourly_rate numeric(10,2) not null default 0 check (hourly_rate>=0),
  availability text not null default 'Available',
  service_area text not null default 'Indiranagar, Bengaluru',
  bio text not null default '',
  verified boolean not null default false,
  rating numeric(2,1) not null default 0,
  jobs_completed integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create or replace function public.guard_worker_verification_change()
returns trigger language plpgsql set search_path = public
as $$
begin
  if new.verified is distinct from old.verified and auth.uid() is not null and not public.is_coop_admin() then
    raise exception 'Only a cooperative administrator can change worker verification.';
  end if;
  new.updated_at=now();
  return new;
end;
$$;
drop trigger if exists guard_worker_verification on public.worker_profiles;
create trigger guard_worker_verification before update on public.worker_profiles for each row execute procedure public.guard_worker_verification_change();

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete restrict,
  worker_id uuid references public.profiles(id) on delete set null,
  preferred_worker_id uuid references public.profiles(id) on delete set null,
  service_category text not null,
  service_title text not null,
  description text not null default '',
  scheduled_date date not null,
  scheduled_time text not null,
  address text not null,
  amount numeric(10,2) not null default 0 check (amount>=0),
  status text not null default 'requested' check(status in ('requested','emergency','assigned','accepted','in_progress','completed','cancelled')),
  priority boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bookings_customer_created_idx on public.bookings(customer_id,created_at desc);
create index if not exists bookings_worker_status_idx on public.bookings(worker_id,status);
create index if not exists bookings_status_created_idx on public.bookings(status,created_at desc);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete restrict,
  customer_id uuid not null references public.profiles(id) on delete restrict,
  worker_id uuid not null references public.profiles(id) on delete restrict,
  gross_amount numeric(10,2) not null,
  worker_share numeric(10,2) not null,
  welfare_share numeric(10,2) not null,
  operations_share numeric(10,2) not null,
  payment_status text not null default 'calculated' check(payment_status in ('calculated','paid','refunded')),
  created_at timestamptz not null default now()
);
create table if not exists public.welfare_records (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.profiles(id) on delete restrict,
  booking_id uuid not null references public.bookings(id) on delete restrict,
  contribution_amount numeric(10,2) not null,
  contribution_type text not null default 'cooperative_welfare',
  note text not null default '10% cooperative welfare allocation calculated on job completion',
  created_at timestamptz not null default now(),
  unique(booking_id,contribution_type)
);

create or replace function public.admin_assign_booking(p_booking_id uuid,p_worker_id uuid)
returns uuid language plpgsql security definer set search_path=public
as $$
begin
  if not public.is_coop_admin() then raise exception 'Administrator access is required.'; end if;
  if not exists (
    select 1 from public.worker_profiles w join public.profiles p on p.id=w.profile_id
    where w.profile_id=p_worker_id and w.verified=true and p.role='worker'
  ) then raise exception 'Choose a verified worker account before assigning this request.'; end if;
  update public.bookings set worker_id=p_worker_id,status='assigned',updated_at=now()
  where id=p_booking_id and status in ('requested','emergency','assigned');
  if not found then raise exception 'This booking is no longer waiting for assignment.'; end if;
  return p_booking_id;
end;
$$;

create or replace function public.worker_update_booking_status(p_booking_id uuid,p_status text)
returns uuid language plpgsql security definer set search_path=public
as $$
declare current_status text;
begin
  if not public.is_coop_worker() then raise exception 'Worker access is required.'; end if;
  select status into current_status from public.bookings where id=p_booking_id and worker_id=auth.uid() for update;
  if current_status is null then raise exception 'This job is not assigned to your account.'; end if;
  if not ((current_status='assigned' and p_status='accepted') or
          (current_status='accepted' and p_status='in_progress') or
          (current_status='in_progress' and p_status='completed')) then
    raise exception 'That job status transition is not allowed.';
  end if;
  update public.bookings set status=p_status,updated_at=now() where id=p_booking_id and worker_id=auth.uid();
  return p_booking_id;
end;
$$;

create or replace function public.customer_cancel_booking(p_booking_id uuid)
returns uuid language plpgsql security definer set search_path=public
as $$
begin
  update public.bookings set status='cancelled',updated_at=now()
  where id=p_booking_id and customer_id=auth.uid() and status in ('requested','emergency','assigned');
  if not found then raise exception 'This request can no longer be cancelled from your account.'; end if;
  return p_booking_id;
end;
$$;

create or replace function public.record_completed_job_shares()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
  if new.status='completed' and old.status is distinct from new.status and new.worker_id is not null then
    insert into public.payments(booking_id,customer_id,worker_id,gross_amount,worker_share,welfare_share,operations_share,payment_status)
    values(new.id,new.customer_id,new.worker_id,new.amount,round(new.amount*0.75,2),round(new.amount*0.10,2),round(new.amount*0.15,2),'calculated')
    on conflict(booking_id) do nothing;
    insert into public.welfare_records(worker_id,booking_id,contribution_amount)
    values(new.worker_id,new.id,round(new.amount*0.10,2)) on conflict(booking_id,contribution_type) do nothing;
    update public.worker_profiles set jobs_completed=jobs_completed+1,updated_at=now() where profile_id=new.worker_id;
  end if;
  return new;
end;
$$;
drop trigger if exists record_coop_completed_job_shares on public.bookings;
create trigger record_coop_completed_job_shares after update of status on public.bookings for each row execute procedure public.record_completed_job_shares();

alter table public.profiles enable row level security;
alter table public.worker_profiles enable row level security;
alter table public.bookings enable row level security;
alter table public.payments enable row level security;
alter table public.welfare_records enable row level security;

drop policy if exists profiles_read_self_or_admin on public.profiles;
create policy profiles_read_self_or_admin on public.profiles for select to authenticated using(id=auth.uid() or public.is_coop_admin());
drop policy if exists profiles_update_self_or_admin on public.profiles;
create policy profiles_update_self_or_admin on public.profiles for update to authenticated using(id=auth.uid() or public.is_coop_admin()) with check(id=auth.uid() or public.is_coop_admin());

drop policy if exists worker_profiles_read_directory on public.worker_profiles;
create policy worker_profiles_read_directory on public.worker_profiles for select to authenticated using(auth.uid() is not null);
drop policy if exists worker_profiles_insert_self_or_admin on public.worker_profiles;
create policy worker_profiles_insert_self_or_admin on public.worker_profiles for insert to authenticated
with check(public.is_coop_admin() or (profile_id=auth.uid() and public.is_coop_worker()));
drop policy if exists worker_profiles_update_self_or_admin on public.worker_profiles;
create policy worker_profiles_update_self_or_admin on public.worker_profiles for update to authenticated
using(public.is_coop_admin() or (profile_id=auth.uid() and public.is_coop_worker()))
with check(public.is_coop_admin() or (profile_id=auth.uid() and public.is_coop_worker()));

drop policy if exists bookings_read_participants_or_admin on public.bookings;
create policy bookings_read_participants_or_admin on public.bookings for select to authenticated
using(customer_id=auth.uid() or worker_id=auth.uid() or public.is_coop_admin());
drop policy if exists bookings_create_customer on public.bookings;
create policy bookings_create_customer on public.bookings for insert to authenticated
with check(customer_id=auth.uid() and worker_id is null
  and exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='customer')
  and status in ('requested','emergency'));
drop policy if exists bookings_update_admin on public.bookings;
create policy bookings_update_admin on public.bookings for update to authenticated using(public.is_coop_admin()) with check(public.is_coop_admin());

drop policy if exists payments_read_participants_or_admin on public.payments;
create policy payments_read_participants_or_admin on public.payments for select to authenticated
using(customer_id=auth.uid() or worker_id=auth.uid() or public.is_coop_admin());
drop policy if exists welfare_read_worker_or_admin on public.welfare_records;
create policy welfare_read_worker_or_admin on public.welfare_records for select to authenticated
using(worker_id=auth.uid() or public.is_coop_admin());

grant select,update on public.profiles to authenticated;
grant select,insert,update on public.worker_profiles to authenticated;
grant select,insert,update on public.bookings to authenticated;
grant select on public.payments,public.welfare_records to authenticated;
revoke all on function public.admin_assign_booking(uuid,uuid) from public;
revoke all on function public.worker_update_booking_status(uuid,text) from public;
revoke all on function public.customer_cancel_booking(uuid) from public;
grant execute on function public.admin_assign_booking(uuid,uuid) to authenticated;
grant execute on function public.worker_update_booking_status(uuid,text) to authenticated;
grant execute on function public.customer_cancel_booking(uuid) to authenticated;

-- FIRST ADMIN: after the intended Google account has signed in once, run with that exact email.
-- update public.profiles set role='admin' where lower(email)=lower('YOUR_ADMIN_GOOGLE_EMAIL');

-- WORKER ONBOARDING: after a worker account has signed in once, an admin runs these statements.
-- update public.profiles set role='worker' where lower(email)=lower('worker@example.com');
-- insert into public.worker_profiles(profile_id,display_name,service_categories,skills,experience_years,hourly_rate,availability,service_area,bio,verified)
-- select id,coalesce(full_name,'Cooperative worker'),array['Plumbing'],array['Leak repair','Pipe fitting'],4,650,'Available today','Indiranagar, Bengaluru','Cooperative member profile',true
-- from public.profiles where lower(email)=lower('worker@example.com')
-- on conflict(profile_id) do update set display_name=excluded.display_name,service_categories=excluded.service_categories,skills=excluded.skills,
-- experience_years=excluded.experience_years,hourly_rate=excluded.hourly_rate,availability=excluded.availability,service_area=excluded.service_area,
-- bio=excluded.bio,verified=excluded.verified,updated_at=now();
