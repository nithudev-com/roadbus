# RoadBus
Responsive guest-first Sri Lankan bus booking portal. Existing logo and palette; English/Tamil/Sinhala homepage; seat picker with dynamic layouts, right-hand steering, demo mode, and staff-only /admin.

## Run and deploy
`npm run dev` for local development; `npm test` for unit tests. Vercel serves public/ and API functions. Configure the variables in .env.example as secrets (never commit actual values). The admin password is scrypt-hashed; sessions are signed HTTP-only cookies. See supabase/roadbus_schema.sql for the dedicated RoadBus project schema. Provision a random 32-byte hex gateway token and store only its SHA-256 hash in roadbus_private.gateway_secret. The gateway exposes a fixed action allowlist and requires the server-held token; tables and direct RPCs are not exposed to anon/authenticated roles.

## Demo and live services
Demo schedules are shown only until the first real service is published. Drafts do not disable demos. Once a service has ever been published, its was_published flag permanently disables demo search; cancelled services remain in the database. Demo bookings are entirely client-side and are labelled; no payment or personal details are transmitted. Live seat reservations are atomic and concurrency-checked, hold seats for 15 minutes and require admin confirmation. No payment provider is integrated. Customer contact details are restricted to authenticated admin endpoints. The administrator should verify payment/booking requirements before confirming. 
