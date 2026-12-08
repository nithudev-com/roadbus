# RoadBus

Responsive Sri Lankan bus-search homepage. Approved desktop and mobile designs, English/Tamil/Sinhala, optimized local WebP art, guest-first navigation, no account registration.

## Run locally
`npm run dev` then open http://localhost:3000. `npm test` runs schedule endpoint tests.

## Hosting and Supabase
Vercel serves `public/` and the read-only `api/search.js` function. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (or legacy anon key) in Vercel environment variables for the **RoadBus** project only. Never use a service-role or secret key.

The supplied search adapter expects the read-only Data API relation `public.roadbus_public_trips` with:
- origin, destination (English city name), journey_date (date)
- id, operator_name, bus_type, departure_time, arrival_time, available_seats, fare_lkr

Map the existing RoadBus schedule schema to this public-safe relation, granting SELECT only for published schedule data, using row-level security and minimum privileges as appropriate. Do not expose passenger, payment or private operator data. The relation and real schedule records are not provisioned by this repository.

Until the correct RoadBus database is connected, searches display an explicit unavailable message rather than fabricated trips. The homepage is functional; seat reservations, payment and ticket retrieval require separate backend implementation and are not enabled. Destination images are illustrative generated visuals.
