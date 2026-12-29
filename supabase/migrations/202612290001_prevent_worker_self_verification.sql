-- Keep worker verification controlled by cooperative administrators.
-- Workers may edit their own profile fields, but cannot change verified.

create or replace function public.prevent_worker_self_verification()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.is_coop_admin()
     and new.verified is distinct from old.verified then
    raise exception 'Only cooperative administrators can change worker verification status.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists prevent_worker_self_verification on public.worker_profiles;

create trigger prevent_worker_self_verification
before update of verified on public.worker_profiles
for each row
execute function public.prevent_worker_self_verification();

revoke all on function public.prevent_worker_self_verification() from public;
