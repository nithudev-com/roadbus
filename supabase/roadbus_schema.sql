-- Run on a dedicated RoadBus Supabase project. No demo rows are inserted.
begin;
create table if not exists public.roadbus_services (
 id uuid primary key default gen_random_uuid(),
 bus_name text not null check(length(bus_name) between 1 and 100),
 operator_name text not null check(length(operator_name) between 1 and 100),
 bus_type text not null check(length(bus_type) between 1 and 100),
 origin text not null, destination text not null check(origin<>destination),
 journey_date date not null, departure_time time not null, arrival_time time not null,
 seat_count integer not null check(seat_count between 1 and 80),
 left_seats integer not null check(left_seats between 1 and 3),
 right_seats integer not null check(right_seats between 1 and 3),
 fare_lkr numeric(10,2) not null check(fare_lkr between 0 and 100000),
 status text not null default 'draft' check(status in ('draft','published','cancelled')),
 was_published boolean not null default false,
 created_at timestamptz not null default now(),
 check(left_seats+right_seats<=5)
);
create index if not exists roadbus_services_search on public.roadbus_services(origin,destination,journey_date,status);
create table if not exists public.roadbus_reservations(
 id uuid primary key default gen_random_uuid(), reference text unique not null default ('RB-'||upper(replace(gen_random_uuid()::text,'-',''))),
 service_id uuid not null references public.roadbus_services(id),
 request_id uuid unique not null, seat_ids text[] not null check(cardinality(seat_ids) between 1 and 8),
 customer_name text not null, customer_phone text not null,
 total_lkr numeric(12,2) not null check(total_lkr>=0),
 status text not null default 'pending' check(status in ('pending','confirmed','cancelled')),
 created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '15 minutes'
);
create index if not exists roadbus_reservations_service on public.roadbus_reservations(service_id,status,expires_at);
alter table public.roadbus_services enable row level security;
alter table public.roadbus_reservations enable row level security;
revoke all on public.roadbus_services,public.roadbus_reservations from anon,authenticated;
grant select,insert,update on public.roadbus_services,public.roadbus_reservations to service_role;
create or replace function public.roadbus_occupied(p_service_id uuid) returns text[] language sql stable security invoker set search_path='' as $$
 select coalesce(array_agg(distinct seat),'{}'::text[]) from public.roadbus_reservations r cross join lateral unnest(r.seat_ids) seat where r.service_id=p_service_id and (r.status='confirmed' or (r.status='pending' and r.expires_at>now()))
$$;
create or replace view public.roadbus_trip_catalog with (security_invoker=true) as
 select id,bus_name,operator_name,bus_type,origin,destination,journey_date,departure_time,arrival_time,seat_count,left_seats,right_seats,fare_lkr,
 greatest(0,seat_count-cardinality(public.roadbus_occupied(id))) as available_seats,false as demo
 from public.roadbus_services where status='published' and journey_date>=(now() at time zone 'Asia/Colombo')::date;
revoke all on public.roadbus_trip_catalog from anon,authenticated;
grant select on public.roadbus_trip_catalog to service_role;
create or replace function public.roadbus_reserve(p_service_id uuid,p_seats text[],p_name text,p_phone text,p_request_id uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare s public.roadbus_services%rowtype; r public.roadbus_reservations%rowtype; allowed text[];
begin
 select * into s from public.roadbus_services where id=p_service_id for update;
 if not found or s.status<>'published' or s.journey_date<(now() at time zone 'Asia/Colombo')::date then raise exception 'Unavailable';end if;
 select * into r from public.roadbus_reservations where request_id=p_request_id;
 if found then
  if r.service_id<>p_service_id or r.seat_ids<>p_seats or r.customer_phone<>p_phone or r.customer_name<>p_name then raise exception 'Conflict';end if;
  return jsonb_build_object('reference',r.reference,'seats',r.seat_ids,'total_lkr',r.total_lkr,'status',r.status,'expires_at',r.expires_at);
 end if;
 select array_agg(chr(65+(i%(s.left_seats+s.right_seats)))||((i/(s.left_seats+s.right_seats))+1)::text) into allowed from generate_series(0,s.seat_count-1) i;
 if cardinality(p_seats) not between 1 and 8 or cardinality(p_seats)<>(select count(distinct x) from unnest(p_seats) x) or not (p_seats<@allowed) or (p_seats&&public.roadbus_occupied(s.id)) then raise exception 'Seat unavailable';end if;
 insert into public.roadbus_reservations(service_id,request_id,seat_ids,customer_name,customer_phone,total_lkr) values(s.id,p_request_id,p_seats,p_name,p_phone,s.fare_lkr*cardinality(p_seats)) returning * into r;
 return jsonb_build_object('reference',r.reference,'seats',r.seat_ids,'total_lkr',r.total_lkr,'status',r.status,'expires_at',r.expires_at);
end $$;
create or replace function public.roadbus_save_service(p_id uuid,p_service jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare s public.roadbus_services%rowtype; n public.roadbus_services%rowtype;
begin
 n:=jsonb_populate_record(null::public.roadbus_services,p_service);
 if p_id is not null then
  select * into s from public.roadbus_services where id=p_id for update;
  if not found then raise exception 'Not found';end if;
  if cardinality(public.roadbus_occupied(p_id))>0 and (n.seat_count<>s.seat_count or n.left_seats<>s.left_seats or n.right_seats<>s.right_seats or n.origin<>s.origin or n.destination<>s.destination or n.journey_date<>s.journey_date or n.departure_time<>s.departure_time or n.arrival_time<>s.arrival_time or n.status<>'published') then raise exception 'Existing reservations';end if;
  update public.roadbus_services set bus_name=n.bus_name,operator_name=n.operator_name,bus_type=n.bus_type,origin=n.origin,destination=n.destination,journey_date=n.journey_date,departure_time=n.departure_time,arrival_time=n.arrival_time,seat_count=n.seat_count,left_seats=n.left_seats,right_seats=n.right_seats,fare_lkr=n.fare_lkr,status=n.status,was_published=s.was_published or n.status='published' where id=p_id returning * into s;
 else
  insert into public.roadbus_services(bus_name,operator_name,bus_type,origin,destination,journey_date,departure_time,arrival_time,seat_count,left_seats,right_seats,fare_lkr,status,was_published) values(n.bus_name,n.operator_name,n.bus_type,n.origin,n.destination,n.journey_date,n.departure_time,n.arrival_time,n.seat_count,n.left_seats,n.right_seats,n.fare_lkr,n.status,n.status='published') returning * into s;
 end if;
 return to_jsonb(s);
end $$;
create or replace function public.roadbus_update_reservation(p_id uuid,p_status text) returns void language plpgsql security invoker set search_path='' as $$
declare r public.roadbus_reservations%rowtype;
begin
 select * into r from public.roadbus_reservations where id=p_id;
 if not found then raise exception 'Not found';end if;
 perform 1 from public.roadbus_services where id=r.service_id for update;
 select * into r from public.roadbus_reservations where id=p_id for update;
 if p_status='confirmed' and (r.status<>'pending' or r.expires_at<=now()) then raise exception 'Hold expired';end if;
 if p_status not in ('confirmed','cancelled') then raise exception 'Invalid status';end if;
 update public.roadbus_reservations set status=p_status where id=p_id;
end $$;
revoke execute on function public.roadbus_occupied(uuid),public.roadbus_reserve(uuid,text[],text,text,uuid),public.roadbus_save_service(uuid,jsonb),public.roadbus_update_reservation(uuid,text) from public,anon,authenticated;
grant execute on function public.roadbus_occupied(uuid),public.roadbus_reserve(uuid,text[],text,text,uuid),public.roadbus_save_service(uuid,jsonb),public.roadbus_update_reservation(uuid,text) to service_role;
commit;
-- A narrow server-to-database gateway avoids issuing a project-wide service role key.
begin;
create schema if not exists roadbus_private;
revoke all on schema roadbus_private from public,anon,authenticated;
create table if not exists roadbus_private.gateway_secret(id boolean primary key default true check(id), token_hash text not null);
revoke all on roadbus_private.gateway_secret from public,anon,authenticated;
create or replace function public.roadbus_gateway(p_token text,p_action text,p_params jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare secret text; result jsonb; service_id uuid;
begin
 select token_hash into secret from roadbus_private.gateway_secret where id=true;
 if secret is null or p_token is null or length(p_token)<>64 or encode(sha256(convert_to(p_token,'UTF8')),'hex')<>secret then raise insufficient_privilege using message='Unauthorized gateway';end if;
 case p_action
 when 'has_live' then return to_jsonb(exists(select 1 from public.roadbus_services where was_published));
 when 'search' then
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into result from (select * from public.roadbus_trip_catalog where origin=p_params->>'origin' and destination=p_params->>'destination' and journey_date=(p_params->>'date')::date order by departure_time limit 100) x;return result;
 when 'trip' then
  service_id:=(p_params->>'id')::uuid;
  select jsonb_build_object('trip',to_jsonb(t),'occupied',public.roadbus_occupied(t.id)) into result from public.roadbus_trip_catalog t where id=service_id;return result;
 when 'services' then
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into result from (select * from public.roadbus_services order by journey_date desc,departure_time limit 250) x;return result;
 when 'bookings' then
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into result from (select id,reference,service_id,seat_ids,customer_name,customer_phone,total_lkr,status,created_at,expires_at from public.roadbus_reservations order by created_at desc limit 250) x;return result;
 when 'save_service' then return public.roadbus_save_service((p_params->>'id')::uuid,p_params->'service');
 when 'reserve' then return public.roadbus_reserve((p_params->>'service_id')::uuid,array(select jsonb_array_elements_text(p_params->'seats')),p_params->>'name',p_params->>'phone',(p_params->>'request_id')::uuid);
 when 'booking_status' then perform public.roadbus_update_reservation((p_params->>'id')::uuid,p_params->>'status');return '{"ok":true}'::jsonb;
 else raise insufficient_privilege using message='Unknown action';
 end case;
end $$;
revoke execute on function public.roadbus_gateway(text,text,jsonb) from public,authenticated;
grant execute on function public.roadbus_gateway(text,text,jsonb) to anon;
commit;
begin;
alter function public.roadbus_gateway(text,text,jsonb) set schema roadbus_private;
grant usage on schema roadbus_private to anon;
revoke all on roadbus_private.gateway_secret from public,anon,authenticated;
revoke execute on function roadbus_private.roadbus_gateway(text,text,jsonb) from public,authenticated;
grant execute on function roadbus_private.roadbus_gateway(text,text,jsonb) to anon;
create function public.roadbus_gateway(p_token text,p_action text,p_params jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$
select roadbus_private.roadbus_gateway(p_token,p_action,p_params)
$$;
revoke execute on function public.roadbus_gateway(text,text,jsonb) from public,authenticated;
grant execute on function public.roadbus_gateway(text,text,jsonb) to anon;
create policy roadbus_no_client_access on public.roadbus_services for all to anon,authenticated using(false) with check(false);
create policy roadbus_no_client_access on public.roadbus_reservations for all to anon,authenticated using(false) with check(false);
commit;
