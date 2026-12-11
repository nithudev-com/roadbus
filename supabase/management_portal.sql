-- Private server-side management access only. No anonymous/authenticated RPC.
begin;
do $$ begin
 if not exists(select 1 from pg_roles where rolname='roadbus_management_app') then
  create role roadbus_management_app nologin nosuperuser nocreatedb nocreaterole noinherit noreplication nobypassrls;
 end if;
end $$;
create table if not exists roadbus_private.management_records(
 id uuid primary key default gen_random_uuid(),kind text not null check(kind in ('operators','fleet','routes','stops','crew','maintenance','promotions','support','notifications','tracking','settings','settlements')),
 name text not null check(length(name) between 1 and 160),operator_id uuid references roadbus_private.management_records(id),data jsonb not null default '{}'::jsonb,active boolean not null default true,created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create index if not exists roadbus_mgmt_kind on roadbus_private.management_records(kind,operator_id,active);
create table if not exists roadbus_private.staff_accounts(
 id uuid primary key default gen_random_uuid(),username text unique not null check(length(username) between 3 and 60),display_name text not null,password_hash text not null,role text not null check(role in ('operations','operator','booking','finance','fleet','crew','support')),operator_id uuid references roadbus_private.management_records(id),crew_id uuid references roadbus_private.management_records(id),active boolean not null default true,version integer not null default 1,created_at timestamptz not null default now()
);
create table if not exists roadbus_private.service_links(
 service_id uuid primary key references public.roadbus_services(id),operator_id uuid references roadbus_private.management_records(id),fleet_id uuid references roadbus_private.management_records(id),route_id uuid references roadbus_private.management_records(id),driver_id uuid references roadbus_private.management_records(id),conductor_id uuid references roadbus_private.management_records(id),trip_state text not null default 'scheduled' check(trip_state in ('scheduled','boarding','departed','delayed','completed','cancelled')),delay_minutes integer not null default 0 check(delay_minutes between 0 and 1440)
);
create table if not exists roadbus_private.seat_blocks(service_id uuid not null references public.roadbus_services(id),seat_id text not null,reason text not null default '',created_at timestamptz not null default now(),primary key(service_id,seat_id));
create table if not exists roadbus_private.payment_ledger(id uuid primary key default gen_random_uuid(),booking_id uuid not null references public.roadbus_reservations(id),kind text not null check(kind in ('payment','refund')),amount numeric(12,2) not null check(amount>0),method text not null check(method in ('cash','bank_transfer','external_card','other')),reference text not null,notes text not null default '',actor text not null,created_at timestamptz not null default now());
create index if not exists roadbus_payment_booking on roadbus_private.payment_ledger(booking_id);
create table if not exists roadbus_private.boarding_log(booking_id uuid primary key references public.roadbus_reservations(id),status text not null check(status in ('checked_in','no_show')),actor text not null,updated_at timestamptz not null default now());
create table if not exists roadbus_private.audit_log(id bigint generated always as identity primary key,actor text not null,action text not null,entity text not null,created_at timestamptz not null default now());
revoke all on all tables in schema roadbus_private from public,anon,authenticated;
alter table roadbus_private.management_records enable row level security;
alter table roadbus_private.staff_accounts enable row level security;
alter table roadbus_private.service_links enable row level security;
alter table roadbus_private.seat_blocks enable row level security;
alter table roadbus_private.payment_ledger enable row level security;
alter table roadbus_private.boarding_log enable row level security;
alter table roadbus_private.audit_log enable row level security;

create or replace function public.roadbus_occupied(p_service_id uuid) returns text[] language sql stable security invoker set search_path='' as $$
 select coalesce(array_agg(distinct seat),'{}'::text[]) from (
 select unnest(r.seat_ids) as seat from public.roadbus_reservations r where r.service_id=p_service_id and (r.status='confirmed' or (r.status='pending' and r.expires_at>now()))
 union all select b.seat_id from roadbus_private.seat_blocks b where b.service_id=p_service_id
 ) q
$$;

create or replace function roadbus_private.management_gateway(p_action text,p_params jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare secret text; result jsonb; rid uuid; sid uuid; op uuid; actor text; k text; d jsonb; s public.roadbus_services%rowtype; r public.roadbus_reservations%rowtype; rec roadbus_private.management_records%rowtype; staff roadbus_private.staff_accounts%rowtype; link roadbus_private.service_links%rowtype; scope_role text; crew uuid; amount numeric; balance numeric; allowed text[]; seats text[]; entry jsonb; refid uuid; md text; tr text; total numeric; captured numeric; refunded numeric;
begin
 actor:=coalesce(p_params->>'actor','system');scope_role:=coalesce(p_params->>'role','superadmin');op:=(p_params->>'scope_operator')::uuid;crew:=(p_params->>'scope_crew')::uuid;
 if scope_role='operator' and op is null then raise insufficient_privilege;end if;
 if scope_role='crew' and crew is null then raise insufficient_privilege;end if;
 case p_action
 when 'staff_login' then
  select to_jsonb(x) into result from (select id,username,display_name,role,operator_id,crew_id,version from roadbus_private.staff_accounts where username=lower(p_params->>'username') and active and octet_length(p_params->>'password') between 1 and 72 and password_hash=extensions.crypt(p_params->>'password',password_hash) limit 1) x; return result;
 when 'staff_self' then
  select to_jsonb(x) into result from (select id,username,display_name,role,operator_id,crew_id,version from roadbus_private.staff_accounts where id=(p_params->>'id')::uuid and active) x;return result;
 when 'staff_list' then
  select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from (select id,username,display_name,role,operator_id,crew_id,active,created_at from roadbus_private.staff_accounts order by created_at desc limit 500) x;return result;
 when 'staff_save' then
  d:=p_params->'data';rid:=(p_params->>'id')::uuid;
  if (rid is null or d ? 'password') and (coalesce(length(d->>'password'),0)<12 or octet_length(d->>'password')>72) then raise exception 'Invalid password';end if;
  if d->>'role'='operator' and not exists(select 1 from roadbus_private.management_records where id=(d->>'operator_id')::uuid and kind='operators' and active) then raise exception 'Invalid operator';end if;
  if d->>'role'='crew' and not exists(select 1 from roadbus_private.management_records where id=(d->>'crew_id')::uuid and kind='crew' and active) then raise exception 'Invalid crew';end if;
  if rid is null then insert into roadbus_private.staff_accounts(username,display_name,password_hash,role,operator_id,crew_id,active) values(d->>'username',d->>'display_name',extensions.crypt(d->>'password',extensions.gen_salt('bf',12)),d->>'role',(d->>'operator_id')::uuid,(d->>'crew_id')::uuid,coalesce((d->>'active')::boolean,true)) returning id into rid;
  else update roadbus_private.staff_accounts set username=d->>'username',display_name=d->>'display_name',password_hash=case when d ? 'password' then extensions.crypt(d->>'password',extensions.gen_salt('bf',12)) else password_hash end,role=d->>'role',operator_id=(d->>'operator_id')::uuid,crew_id=(d->>'crew_id')::uuid,active=coalesce((d->>'active')::boolean,true),version=version+1 where id=rid;if not found then raise exception 'Staff not found';end if;end if;
  insert into roadbus_private.audit_log(actor,action,entity) values(actor,'staff_saved',rid::text);return jsonb_build_object('id',rid);
 when 'records' then
  k:=p_params->>'kind';
  select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from (select * from roadbus_private.management_records where kind=k and (op is null or operator_id=op or (kind='operators' and id=op)) order by updated_at desc limit 500) x;return result;
 when 'record_save' then
  k:=p_params->>'kind';d:=p_params->'data';rid:=(p_params->>'id')::uuid;refid:=(p_params->>'operator_id')::uuid;
  if op is not null and refid is distinct from op then raise insufficient_privilege;end if;
  if refid is not null and not exists(select 1 from roadbus_private.management_records where id=refid and kind='operators' and active) then raise exception 'Invalid operator';end if;
  if rid is null then insert into roadbus_private.management_records(kind,name,operator_id,data,active) values(k,p_params->>'name',refid,d,coalesce((p_params->>'active')::boolean,true)) returning id into rid;
  else update roadbus_private.management_records set name=p_params->>'name',operator_id=refid,data=d,active=coalesce((p_params->>'active')::boolean,true),updated_at=now() where id=rid and kind=k and (op is null or operator_id=op);if not found then raise exception 'Record not found';end if;end if;
  insert into roadbus_private.audit_log(actor,action,entity) values(actor,'record_saved:'||k,rid::text);return jsonb_build_object('id',rid);
 when 'services' then
  select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from (select s.*,l.operator_id,l.fleet_id,l.route_id,l.driver_id,l.conductor_id,coalesce(l.trip_state,'scheduled') trip_state,coalesce(l.delay_minutes,0) delay_minutes,greatest(0,s.seat_count-cardinality(public.roadbus_occupied(s.id))) available_seats from public.roadbus_services s left join roadbus_private.service_links l on l.service_id=s.id where (op is null or l.operator_id=op) and (crew is null or l.driver_id=crew or l.conductor_id=crew) order by s.journey_date desc,s.departure_time limit 500) x;return result;
 when 'bookings' then
  select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from (select r.id,r.reference,r.service_id,r.seat_ids,r.customer_name,case when crew is null then r.customer_phone else null end customer_phone,r.total_lkr,r.status,r.created_at,r.expires_at,b.status boarding_status from public.roadbus_reservations r left join roadbus_private.service_links l on r.service_id=l.service_id left join roadbus_private.boarding_log b on b.booking_id=r.id where (op is null or l.operator_id=op) and (crew is null or l.driver_id=crew or l.conductor_id=crew) order by r.created_at desc limit 500) x;return result;
 when 'save_service' then
  d:=p_params->'service';sid:=(p_params->>'id')::uuid;entry:=coalesce(p_params->'links','{}');
  if op is not null and (entry->>'operator_id')::uuid is distinct from op then raise insufficient_privilege;end if;
  if sid is not null and op is not null and not exists(select 1 from roadbus_private.service_links where service_id=sid and operator_id=op) then raise insufficient_privilege;end if;
  foreach k in array array['operator_id','fleet_id','route_id','driver_id','conductor_id'] loop
   refid:=(entry->>k)::uuid;
   if refid is not null and not exists(select 1 from roadbus_private.management_records m where m.id=refid and m.active and m.kind=case k when 'operator_id' then 'operators' when 'fleet_id' then 'fleet' when 'route_id' then 'routes' else 'crew' end and (k='operator_id' or m.operator_id is null or m.operator_id=(entry->>'operator_id')::uuid)) then raise exception 'Invalid assignment';end if;
  end loop;
  result:=public.roadbus_save_service(sid,d);sid:=(result->>'id')::uuid;
  insert into roadbus_private.service_links(service_id,operator_id,fleet_id,route_id,driver_id,conductor_id) values(sid,(entry->>'operator_id')::uuid,(entry->>'fleet_id')::uuid,(entry->>'route_id')::uuid,(entry->>'driver_id')::uuid,(entry->>'conductor_id')::uuid) on conflict(service_id) do update set operator_id=excluded.operator_id,fleet_id=excluded.fleet_id,route_id=excluded.route_id,driver_id=excluded.driver_id,conductor_id=excluded.conductor_id;
  insert into roadbus_private.audit_log(actor,action,entity) values(actor,'service_saved',sid::text);return result;
 when 'booking_status' then
  rid:=(p_params->>'id')::uuid;
  if op is not null and not exists(select 1 from public.roadbus_reservations r join roadbus_private.service_links l on r.service_id=l.service_id where r.id=rid and l.operator_id=op) then raise insufficient_privilege;end if;
  perform public.roadbus_update_reservation(rid,p_params->>'status');insert into roadbus_private.audit_log(actor,action,entity) values(actor,'booking_'||(p_params->>'status'),rid::text);return '{"ok":true}';
 when 'seat_map' then
  sid:=(p_params->>'id')::uuid;
  if op is not null and not exists(select 1 from roadbus_private.service_links where service_id=sid and operator_id=op) then raise insufficient_privilege;end if;
  select jsonb_build_object('service',to_jsonb(s),'occupied',public.roadbus_occupied(s.id),'blocked',coalesce((select jsonb_agg(b.seat_id) from roadbus_private.seat_blocks b where b.service_id=s.id),'[]')) into result from public.roadbus_services s where s.id=sid;return result;
 when 'seat_block' then
  sid:=(p_params->>'id')::uuid;md:=p_params->>'seat';
  if op is not null and not exists(select 1 from roadbus_private.service_links where service_id=sid and operator_id=op) then raise insufficient_privilege;end if;
  select * into s from public.roadbus_services where id=sid for update;if not found then raise exception 'Trip not found';end if;
  select array_agg(chr(65+(i%(s.left_seats+s.right_seats)))||((i/(s.left_seats+s.right_seats))+1)::text) into allowed from generate_series(0,s.seat_count-1) i;
  if not(md=any(allowed)) then raise exception 'Invalid seat';end if;
  if (p_params->>'block')::boolean then
   if md=any(public.roadbus_occupied(sid)) then raise exception 'Seat unavailable';end if;
   insert into roadbus_private.seat_blocks values(sid,md,coalesce(p_params->>'reason',''),now());
  else delete from roadbus_private.seat_blocks where service_id=sid and seat_id=md;end if;
  insert into roadbus_private.audit_log(actor,action,entity) values(actor,'seat_block_changed',sid::text||':'||md);return '{"ok":true}';
 when 'counter_booking' then
  sid:=(p_params->>'id')::uuid;
  if op is not null and not exists(select 1 from roadbus_private.service_links where service_id=sid and operator_id=op) then raise insufficient_privilege;end if;
  result:=public.roadbus_reserve(sid,array(select jsonb_array_elements_text(p_params->'seats')),p_params->>'name',p_params->>'phone',(p_params->>'request_id')::uuid);
  insert into roadbus_private.audit_log(actor,action,entity) values(actor,'counter_reservation',result->>'reference');return result;
 when 'boarding' then
  rid:=(p_params->>'id')::uuid;
  select bkg.* into r from public.roadbus_reservations bkg left join roadbus_private.service_links l on bkg.service_id=l.service_id where bkg.id=rid and bkg.status='confirmed' and (op is null or l.operator_id=op) and (crew is null or l.driver_id=crew or l.conductor_id=crew);if not found then raise exception 'Confirmed reservation required';end if;
  insert into roadbus_private.boarding_log values(rid,p_params->>'status',actor,now()) on conflict(booking_id) do update set status=excluded.status,actor=excluded.actor,updated_at=now();insert into roadbus_private.audit_log(actor,action,entity) values(actor,'boarding_'||(p_params->>'status'),rid::text);return '{"ok":true}';
 when 'trip_status' then
  sid:=(p_params->>'id')::uuid;tr:=p_params->>'status';
  if not exists(select 1 from roadbus_private.service_links l where l.service_id=sid and (op is null or l.operator_id=op) and (crew is null or l.driver_id=crew or l.conductor_id=crew)) then raise exception 'Assigned service required';end if;
  update roadbus_private.service_links set trip_state=tr,delay_minutes=coalesce((p_params->>'delay_minutes')::integer,0) where service_id=sid;insert into roadbus_private.audit_log(actor,action,entity) values(actor,'trip_status:'||tr,sid::text);return '{"ok":true}';
 when 'ledger' then
  select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from(select p.*,r.reference booking_reference from roadbus_private.payment_ledger p join public.roadbus_reservations r on r.id=p.booking_id left join roadbus_private.service_links l on l.service_id=r.service_id where op is null or l.operator_id=op order by p.created_at desc limit 500)x;return result;
 when 'ledger_post' then
  rid:=(p_params->>'booking_id')::uuid;amount:=(p_params->>'amount')::numeric;md:=p_params->>'kind';
  select * into r from public.roadbus_reservations where id=rid for update;if not found then raise exception 'Reservation not found';end if;
  if op is not null and not exists(select 1 from roadbus_private.service_links where service_id=r.service_id and operator_id=op) then raise insufficient_privilege;end if;
  select coalesce(sum(case when kind='payment' then amount else -amount end),0) into balance from roadbus_private.payment_ledger where booking_id=rid;
  if amount<=0 or (md='refund' and amount>balance) or (md='payment' and (r.status='cancelled' or balance+amount>r.total_lkr)) then raise exception 'Amount exceeds booking balance';end if;
  insert into roadbus_private.payment_ledger(booking_id,kind,amount,method,reference,notes,actor) values(rid,md,amount,p_params->>'method',p_params->>'reference',coalesce(p_params->>'notes',''),actor) returning id into refid;
  insert into roadbus_private.audit_log(actor,action,entity) values(actor,'ledger_'||md,refid::text);return jsonb_build_object('id',refid);
 when 'audit' then
  select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from(select * from roadbus_private.audit_log order by id desc limit 500)x;return result;
 when 'overview' then
  select jsonb_build_object('services',count(*),'published',count(*) filter(where s.status='published'),'today',count(*) filter(where s.journey_date=(now() at time zone 'Asia/Colombo')::date),'total_seats',coalesce(sum(s.seat_count) filter(where s.status='published' and s.journey_date=(now() at time zone 'Asia/Colombo')::date),0),'available',coalesce(sum(greatest(0,s.seat_count-cardinality(public.roadbus_occupied(s.id)))) filter(where s.status='published' and s.journey_date=(now() at time zone 'Asia/Colombo')::date),0)) into result from public.roadbus_services s left join roadbus_private.service_links l on l.service_id=s.id where (op is null or l.operator_id=op) and (crew is null or l.driver_id=crew or l.conductor_id=crew);
  select result||jsonb_build_object('bookings',count(*),'pending',count(*) filter(where r.status='pending' and r.expires_at>now()),'confirmed',count(*) filter(where r.status='confirmed'),'cancelled',count(*) filter(where r.status='cancelled')) into result from public.roadbus_reservations r left join roadbus_private.service_links l on l.service_id=r.service_id where (op is null or l.operator_id=op) and (crew is null or l.driver_id=crew or l.conductor_id=crew);
  if scope_role in ('superadmin','finance','operator') then
   select result||jsonb_build_object('revenue',coalesce(sum(case when p.kind='payment' then p.amount else -p.amount end),0),'today_revenue',coalesce(sum(case when p.kind='payment' then p.amount else -p.amount end) filter(where (p.created_at at time zone 'Asia/Colombo')::date=(now() at time zone 'Asia/Colombo')::date),0)) into result from roadbus_private.payment_ledger p join public.roadbus_reservations r on r.id=p.booking_id left join roadbus_private.service_links l on l.service_id=r.service_id where op is null or l.operator_id=op;
  end if;return result;
 else raise insufficient_privilege;
 end case;
end $$;

revoke all on function roadbus_private.management_gateway(text,jsonb) from public,anon,authenticated,service_role;
grant usage on schema roadbus_private to roadbus_management_app;
grant execute on function roadbus_private.management_gateway(text,jsonb) to roadbus_management_app;
revoke all on all tables in schema roadbus_private from roadbus_management_app;
commit;
