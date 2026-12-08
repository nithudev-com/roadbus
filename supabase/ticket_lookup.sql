create or replace function roadbus_private.roadbus_gateway(p_token text,p_action text,p_params jsonb default '{}'::jsonb)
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
 when 'ticket' then
  select jsonb_build_object('reference',r.reference,'origin',s.origin,'destination',s.destination,'journey_date',s.journey_date,'departure_time',s.departure_time,'seats',r.seat_ids,'total_lkr',r.total_lkr,'status',case when r.status='pending' and r.expires_at<=now() then 'expired' else r.status end) into result from public.roadbus_reservations r join public.roadbus_services s on s.id=r.service_id where r.reference=p_params->>'reference' and regexp_replace(r.customer_phone,'[^0-9]','','g')=regexp_replace(p_params->>'phone','[^0-9]','','g');return result;
 when 'booking_status' then perform public.roadbus_update_reservation((p_params->>'id')::uuid,p_params->>'status');return '{"ok":true}'::jsonb;
 else raise insufficient_privilege using message='Unknown action';
 end case;
end $$;
