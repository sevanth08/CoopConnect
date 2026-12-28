-- Store an approximate worker service location for customer distance estimates.
-- Coordinates are rounded to three decimal places by the app before saving.
alter table public.worker_profiles
  add column if not exists service_latitude double precision,
  add column if not exists service_longitude double precision;

alter table public.worker_profiles
  drop constraint if exists worker_profiles_service_latitude_range,
  drop constraint if exists worker_profiles_service_longitude_range;

alter table public.worker_profiles
  add constraint worker_profiles_service_latitude_range
    check (service_latitude is null or service_latitude between -90 and 90),
  add constraint worker_profiles_service_longitude_range
    check (service_longitude is null or service_longitude between -180 and 180);
