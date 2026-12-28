-- Dual-role customer + worker accounts and admin directory access.
-- A worker profile is the worker membership; profiles.role remains customer/admin
-- for the primary account identity. Verification is still admin-controlled.

create or replace function public.is_coop_worker()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.worker_profiles w
    where w.profile_id = (select auth.uid()) and w.verified = true
  );
$$;

drop policy if exists worker_profiles_insert_self_or_admin on public.worker_profiles;
create policy worker_profiles_insert_self_or_admin
on public.worker_profiles for insert to authenticated
with check (
  public.is_coop_admin()
  or (profile_id = (select auth.uid()) and verified = false)
);

drop policy if exists worker_profiles_update_self_or_admin on public.worker_profiles;
create policy worker_profiles_update_self_or_admin
on public.worker_profiles for update to authenticated
using (public.is_coop_admin() or profile_id = (select auth.uid()))
with check (public.is_coop_admin() or profile_id = (select auth.uid()));

create or replace function public.admin_assign_booking(p_booking_id uuid,p_worker_id uuid)
returns uuid language plpgsql security definer set search_path=public
as $$
begin
  if not public.is_coop_admin() then raise exception 'Administrator access is required.'; end if;
  if not exists (
    select 1 from public.worker_profiles w
    where w.profile_id=p_worker_id and w.verified=true
  ) then raise exception 'Choose a verified worker account before assigning this request.'; end if;
  update public.bookings set worker_id=p_worker_id,status='assigned',updated_at=now()
  where id=p_booking_id and status in ('requested','emergency','assigned');
  if not found then raise exception 'This booking is no longer waiting for assignment.'; end if;
  return p_booking_id;
end;
$$;

-- Admins can already read every profile through profiles_read_self_or_admin.
-- Worker profiles are readable to authenticated members for the public directory;
-- only admins can see all personal profile rows and manage verification.
