# RoadBus
Responsive guest-first Sri Lankan bus booking portal. Existing logo and palette; English/Tamil/Sinhala homepage; seat picker with dynamic layouts, right-hand steering, demo mode, and staff-only /admin.

## Run and deploy
`npm run dev` for local development; `npm test` for unit tests. Vercel serves public/ and API functions. Configure the variables in .env.example as secrets (never commit actual values). The admin password is scrypt-hashed; sessions are signed HTTP-only cookies. See supabase/roadbus_schema.sql for the dedicated RoadBus project schema. Provision a random 32-byte hex gateway token and store only its SHA-256 hash in roadbus_private.gateway_secret. The gateway exposes a fixed action allowlist and requires the server-held token; tables and direct RPCs are not exposed to anon/authenticated roles.

## Demo and live services
Demo schedules are shown only until the first real service is published. Drafts do not disable demos. Once a service has ever been published, its was_published flag permanently disables demo search; cancelled services remain in the database. Demo bookings are entirely client-side and are labelled; no payment or personal details are transmitted. Live seat reservations are atomic and concurrency-checked, hold seats for 15 minutes and require admin confirmation. No payment provider is integrated. Customer contact details are restricted to authenticated admin endpoints. The administrator should verify payment/booking requirements before confirming. 

## Management portal (/admin)
The public booking gateway is unchanged. Extended operations use the private
`roadbus_private.management_gateway` through a dedicated server-side PostgreSQL
role. Apply `supabase/management_portal.sql` to a dedicated RoadBus database,
provision the least-privilege login credential separately, and store the private
pooler connection URL in `ROADBUS_MANAGEMENT_DATABASE_URL` on Vercel only.
The official Supabase Root 2021 CA is included to validate the pooler's TLS
certificate; replace it from the official project dashboard when it expires.
The server probes the connection before advertising management features; core
booking operations remain available if the extended connection fails.

Management includes trip scheduling, fleet, route definitions, operator and crew
records, seat blocks, counter reservations, boarding, manual payment/refund
ledger, settlements, support, promotions records, notification drafts,
manual trip tracking, staff roles and audit records. External online payment,
SMS/email delivery, live GPS and automatic promotional pricing are not enabled.
No public customer signup is required.
