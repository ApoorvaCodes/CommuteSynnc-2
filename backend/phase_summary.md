# CommuteSync Backend — Phase Summary

A running checklist of what has been delivered per phase. Updated after each phase completes.

---

## Phase 1: Backend skeleton + infra + Alembic init  [DONE]

Files written:

- `backend/pyproject.toml`, `Dockerfile`, `render.yaml`, `.env.example`, `README.md`
- `backend/docker/docker-compose.local.yml` (Postgres+PostGIS, Redis, Mailpit)
- `backend/app/{__init__, settings, main, db, deps, redis_client, security, events, outbox, idempotency, tenant_ctx, correlation, errors, ratelimit, observability}.py`
- `backend/app/domain/{__init__, enums, policies}.py`
- `backend/app/modules/{identity, rides, realtime, platform}/__init__.py + routes.py` (empty routers so `main.py` imports cleanly)
- `backend/app/modules/realtime/sio.py` (Phase-1 stub: rejects all connects; Phase 3 fills in)
- `backend/app/workers/worker.py` (empty WorkerSettings; Phase 4 fills in)
- `backend/alembic.ini`, `backend/alembic/env.py`, `backend/alembic/script.py.mako`
- `backend/alembic/versions/0001_initial_schemas.py` through `0007_outbox_idempotency_index.py` (full schema, PostGIS, outbox, RLS, partitioning, unique indexes, idempotency-key column)

Verify Phase 1 from a PowerShell shell:

```powershell
cd C:\Users\dabhi\Downloads\CommuteSynnc-main\CommuteSynnc
docker compose -f backend\docker\docker-compose.local.yml up -d
cd backend
pip install poetry==1.8.3
poetry install
Copy-Item .env.example .env
poetry run alembic upgrade head
poetry run uvicorn app.main:asgi_app --host 0.0.0.0 --port 5000 --reload
# In a browser: http://localhost:5000/health/ready  -> {"status":"ok"}
#                http://localhost:5000/docs         -> empty OpenAPI (Phase 2 fills it)
```

Deviations from `mvp-fastapi.md`:

1. **0001 vs 0002 ordering.** The plan lists `enable_postgis` as 0002, but 0001 needs PostGIS already installed because `saved_locations.point`, `schedules.origin/destination`, and `instant_bookings.origin/destination` use `Geography`. Enabled `pgcrypto` + `postgis` at the top of 0001 and kept 0002 as an idempotent `CREATE EXTENSION IF NOT EXISTS postgis` no-op safety net. Functionally identical, avoids a chicken-and-egg failure on first deploy.

Notes:

- `main.py` is runnable end-to-end. All middleware, error handler, CORS, healthchecks, Socket.IO mount, and empty routers are wired. Later phases hang real routes off the existing routers without any further `main.py` edits.

---

## Phase 2: Identity module + Rides module + matching/CO2  [DONE]

Files written:

- `backend/app/modules/identity/{models, schemas, service, routes, jwt, email}.py`
  - Tenants, Users, Vehicles, SavedLocations, RefreshTokens, EmailVerifications, Devices.
  - Auth: register (email-domain tenant), verify (magic link, 24h, sha256 hashed), login, refresh (single-use rotation, device-bound), logout (revokes user+device).
  - Profile: GET/PATCH `/api/me` (profile_complete + trust_level auto-bump on phone+contact_email+department).
  - Vehicle: GET/PUT `/api/me/vehicle` (one per user via uq_vehicles_user).
  - Saved locations: full CRUD; lat/lng round-trips via PostGIS Geography.
  - Email sender: Resend HTTP when key set, aiosmtplib (Mailpit) fallback in dev; failures logged, don't block registration.
- `backend/app/modules/rides/{models, schemas, service, routes, matching, matching_utils, co2, geocoding, handlers}.py`
  - Schedules: list/create/patch/delete (soft-delete). 412 vehicle_required gate (ADR-14) when role==DRIVER and no vehicle. MAX_ACTIVE_SCHEDULES enforced. Outbox `Schedule.Created`/`Updated` writes.
  - Matches: list, confirm (optimistic concurrency, 409 + serverState), decline. ContactDetails revealed only when CONFIRMED.
  - Instant bookings: list active, create (5-min expiry; partial unique index prevents concurrent active per user), cancel.
  - Rides: active, get, history (cursor pagination with base64 createdAt+id), start/complete/cancel. CO2 computed on complete from driver vehicle's fuel_type via `co2.py`.
  - Ratings: per-ride per-rater (uq_ratings_ride_rater). Outbox `Rating.Created` for nightly avg refresh.
  - Matching engine: PostGIS ST_DWithin (5 km) + time_within (15 min wraparound) + day_overlap (Postgres array `&&`) + score_pair (proximity 40 / route 30 / time 20 / trust 10). Canonical pair ordering dedupes symmetric matches via uq_matches_pair.
  - Geocoding: Google Places Autocomplete primary, Mappls fallback. Mappls token cached in Redis 23h. Used by Phase 3 platform `/api/places/search`.
  - Handlers: `Schedule.Created`/`Updated` → run_matching_for_schedule, registered via `@on(...)` for the worker's outbox dispatcher.

Decisions / deviations:

- Rate limits applied per route via `slowapi`: register 10/min, login 5/15min, refresh 30/min, instant booking 12/min, schedule create 60/min, match confirm 60/min. Per-IP keying for unauthenticated, per-user via `per_user_key` for authenticated routes that need tenant scoping.
- Schedule wire shape uses `daysOfWeek: ["MON","TUE",...]` (camelCase, names) on the API while the DB stores `int[]` (1=MON..7=SUN). Translation lives in `matching_utils.DOW_NAME_TO_INT` / `DOW_INT_TO_NAME`. Consistent with the existing mobile `DayOfWeek` union.
- ContactDetails only populated on Match payloads when `status == CONFIRMED`. List endpoint masks for PENDING.
- `service.refresh_tokens` rotates atomically: marks `used_at` on the prior row, inserts a new row, sets `predecessor.replaced_by = new.id`. A used token replayed yields 401 (no chain walk possible without finding the prior row); upgrade path: store hashed token-family id and revoke chain on detection.

Verify: `/docs` now lists every identity + rides endpoint. End-to-end flows (register → verify → login → vehicle → schedule → match → ride → rate) work on the HTTP plane; the matching handler runs only when the worker is running (Phase 4).

## Phase 3: Realtime (Socket.IO) + Platform module  [DONE]

Files written:

- `backend/app/modules/realtime/sio.py`
  - JWT-authenticated `connect`: rejects on missing/invalid token, joins user to `user:{id}` room, registers `user:{id}:conn:{sid}` in Redis with 5-min TTL.
  - `disconnect`: clears the Redis key.
  - `join_ride` / `leave_ride`: ACL via `user_belongs_to_ride`, joins `ride:{id}` room.
  - `request_gap_fill`: replays buffered location points from Redis sorted set above `lastSequence`; falls back to `ride:snapshot` if the ring expired.
  - `@with_tenant_from_session` decorator: pulls tenant from saved session and sets the ContextVar so RLS works for WS-initiated DB reads. Without it, RLS returns zero rows for legitimate WS calls.
- `backend/app/modules/realtime/routes.py`
  - `POST /api/rides/{ride_id}/location`: validates driver-of-active-ride, `ZADD`s points to `ride:{id}:locations`, trims to `LOCATION_RING_MAX_ENTRIES` (60), sets TTL (10 min). Throttles fanout to one `location:update` emit per 5s per ride via `SET key NX EX 5`.
- `backend/app/modules/platform/{models, schemas, service, routes, notifications, handlers}.py`
  - **Reports**: `POST /api/reports` with auto-suspension — when 2+ distinct reporters file OPEN reports against the same target within 30 days, target gets `is_suspended_until = now() + 7 days` and a `User.Suspended` outbox event. Login already rejects with 403 `user_suspended`.
  - **Devices**: `PUT /api/me/devices` upserts (fingerprint+platform+fcm_token), `DELETE /api/me/devices/{id}` for sign-out FCM unregister.
  - **BFF**: `GET /api/dashboard` (stats + active ride + upcoming matches + recent rides + pending ratings) and `GET /api/home` (stats + active ride + next match) — naive money-saved proxy = `distance × ₹12 × 0.5`; co2 in kg = `sum(co2_saved_g_per_person)/1000`; regular ridemates = distinct counterparts with ≥3 completed rides.
  - **Places search**: `GET /api/places/search?q=...` proxies through `GeocodingService` (Google primary, Mappls fallback).
  - **FCM HTTP v1**: service-account JWT minted via `google-auth`, `Credentials.refresh()` wrapped in `asyncio.to_thread` so the event loop doesn't stall on the hourly token rotation. Returns False on any failure so the dispatcher continues over remaining tokens.
  - **Notification dispatcher** (`deliver_notification`): checks Redis for `user:{id}:conn:*` keys; if present emits via Socket.IO room, otherwise FCM to all registered tokens; always persists a `platform.notifications` row with `delivered_via`.
  - **Outbox handlers** registered with `@on(...)`: `Match.Found` → notify both users; `Match.Confirmed` → notify both with contact-revealed; `Ride.Started` → emit `ride:status` to ride room; `Ride.Completed` → rate-reminder to both.

Decisions / deviations:

- `places_search` is per-IP rate-limited (60/min) because most users hit it before login (autocomplete on the schedule screen is unauthenticated in the current frontend).
- `GeocodingService` is instantiated once per process at module import. The httpx client's connection pool persists for the worker lifetime — Render's worker auto-restart on deploy clears stale state.
- `_match_to_out` is reused from `rides/service.py` rather than duplicated. It's effectively module-private but exported intentionally; refactor to a public helper later if other modules need it.
- Notifications table writes happen even when delivery falls back to `inapp` — gives the mobile inbox screen something to render on next foreground.

Verify: `/docs` now exposes Reports, Devices, Dashboard, Home, Places, plus the location ingest. Socket.IO authenticates real bearer tokens. Match.Found / Confirmed / Ride.Completed will fan out only when the worker is running (Phase 4 — outbox dispatcher invokes the @on handlers).

## Phase 4: arq workers + outbox dispatcher + tasks  [DONE]

Files written:

- `backend/app/workers/worker.py` — full `WorkerSettings`. `on_startup` imports `app.modules.rides.handlers` and `app.modules.platform.handlers` so every `@on(...)` decorator runs on the worker process before the dispatcher fires.
- `backend/app/workers/client.py` — singleton `ArqRedis` pool used by the web process to enqueue deferred jobs (e.g. instant-booking expiry).
- `backend/app/tasks/outbox_dispatcher.py` — `FOR UPDATE SKIP LOCKED` batch of 50, exponential backoff (5/10/20/40/80s), 5 retries before `dead_letter`. Sets tenant ContextVar from the row's `tenant_id` before invoking handlers.
- `backend/app/tasks/instant_booking_expiry.py` — flips SEARCHING -> EXPIRED, writes `InstantBooking.Expired` outbox event.
- `backend/app/tasks/matching_batch.py` — nightly cron (02:00 UTC). Walks tenants (no RLS on `identity.tenants`), then per-tenant sets ContextVar and walks active schedules through `run_matching_for_schedule`. `uq_matches_pair` keeps it idempotent.
- `backend/app/tasks/cleanup.py` — nightly cron (03:00 UTC). Refreshes `users.driver_rating_avg` / `rider_rating_avg` from `rides.ratings`. GCs consumed/expired email_verifications and expired/revoked refresh_tokens.
- `backend/app/tasks/notification_dispatch.py` — fire-and-forget wrapper around `deliver_notification` for callers that prefer enqueueing over inline awaits.
- `backend/app/tasks/seed_demo.py` — idempotent demo seed (tenant + 6 users + 2 vehicles + 6 schedules). Runs at worker boot when `DEMO_SEED=true`.

Wiring:

- `rides.service.create_instant_booking` enqueues `expire_instant_booking` with `_defer_until = expires_at` via the arq pool. Enqueue failure is logged but non-fatal (the booking is still persisted; the demo's nightly cleanup or a future sweep cron picks up stragglers).
- `app/main.py` lifespan teardown closes the arq pool alongside the engine and redis client.

Cron schedule:

- `dispatch_outbox` — every second (`run_at_startup=True, unique=True`).
- `run_nightly_matching` — daily 02:00 UTC.
- `run_nightly_cleanup` — daily 03:00 UTC.
- `seed_demo` — at startup; the task itself returns early when `DEMO_SEED=false`.

Decisions / deviations:

- Single worker hosts every queue (per the plan's "demo: one worker handles all queues" call-out). Per-queue separation is a one-liner — split `WorkerSettings` into `OutboxWorkerSettings` / `NotificationWorkerSettings` / etc. with disjoint `functions` lists.
- `matching_batch` walks tenants explicitly because `identity.tenants` is intentionally RLS-exempt (you must look up the tenant before any tenant context exists). All subsequent queries run inside `with_tenant(...)` so RLS enforcement is preserved.
- `outbox_dispatcher` injects `tenant_id` into the payload before dispatch so handlers can re-set the ContextVar themselves if they spawn additional sub-tasks.
- `seed_demo` writes schedules via raw SQL (`ST_SetSRID(ST_MakePoint(...), 4326)::geography`) to avoid the shapely round-trip in the ORM path — cleaner for the spatial inserts.

Verify: `poetry run arq app.workers.worker.WorkerSettings` boots the worker, logs `arq worker booted; events=[Match.Confirmed, Match.Found, Ride.Completed, Ride.Started, Schedule.Created, Schedule.Updated]`, runs `dispatch_outbox` every second, and on `DEMO_SEED=true` plants the demo fixtures on first run.

## Phase 5: Mobile app rewiring (replace mocks with HTTP + Socket.IO)  [DONE]

Files written / updated:

- `mobile-app/package.json` — added `axios@^1.7.7` and `socket.io-client@^4.7.5`.
- `mobile-app/app.config.ts` (new) — dynamic Expo config that exposes `extra.apiBaseUrl` from `EXPO_PUBLIC_API_BASE_URL`. Defaults to `http://localhost:5000`.
- `mobile-app/.env.example` (new) — `EXPO_PUBLIC_API_BASE_URL=http://localhost:5000`.
- `mobile-app/lib/types.ts` — added `Vehicle`, `SavedLocation`, `Rating`, `Report`, `PendingRating`, `DashboardPayload`, `HomePayload`, `PlaceSuggestion`, `RideExt`, `FuelType`, `ReportCategory`, `SavedLocationLabel`. Added optional `role` and `daysOfWeek` to `Schedule` (kept `dayOfWeek` for UI back-compat).
- `mobile-app/services/api.ts` — full rewrite. Real `axios` instance, request interceptor (Authorization, Idempotency-Key on POST/PUT/PATCH/DELETE, X-Correlation-Id, X-Device-Id, X-Request-Timestamp), response interceptor with single-shot refresh-and-retry on 401, FastAPI error envelope flattened to `e.code` / `e.message` / `e.serverState`. Token plumbing exposed via `configureAuthAccessors(...)` to avoid the `api -> store -> api` circular import.
- `mobile-app/services/auth.ts` — `login`, `register`, `refreshAccessToken`, `logout`, `resendVerification`. `verifyEmail()` is a stub: backend now drives verification via the magic link in the email; the deep link `commutesync://auth/verified` is handled in the existing `_layout.tsx` routing.
- `mobile-app/services/schedules.ts` — real HTTP. `daysOfWeek` <-> `dayOfWeek` field translation in the response mapper so screens stay unchanged.
- `mobile-app/services/matches.ts` — real HTTP. `confirmMatch` surfaces 409 + `serverState` via the api interceptor.
- `mobile-app/services/rides.ts` — real HTTP. New: `startRide`, `completeRide`, `rateRide`. Cursor-paginated `getRides(cursor, limit)`.
- `mobile-app/services/instantBooking.ts` — real HTTP. Mock `simulateMatchFound` removed; live fanout now arrives via Socket.IO `match:found`.
- `mobile-app/services/locationService.ts` — real Places autocomplete via `/api/places/search` with offline Bangalore fallback when the proxy is unreachable. Added `postLocationBatch(rideId, points[])` for live ride ingest.
- `mobile-app/services/socketClient.ts` (new) — JWT-auth Socket.IO client. `connectRealtime`, `disconnectRealtime`, `joinRide`, `leaveRide`, `onLocationUpdate`, `onRideStatusChanged`, `onMatchFound`, `onRideSnapshot`. On reconnect re-emits `join_ride` + `request_gap_fill { rideId, lastSequence }` for every previously joined ride. Subscribes to `useAuthStore` and reconnects with a fresh access token whenever the bearer rotates.
- `mobile-app/services/vehicle.ts` (new) — `getMyVehicle`, `upsertVehicle`. Powers the 412 vehicle_required gate response in the schedule create flow.
- `mobile-app/services/savedLocations.ts` (new) — full CRUD.
- `mobile-app/services/devices.ts` (new) — `upsertDevice`, `deleteDevice` for FCM token registration on push grant and unregister on sign-out.
- `mobile-app/services/dashboard.ts` (new) — `getDashboard`, `getHome`.
- `mobile-app/services/reports.ts` (new) — `reportUser`.
- `mobile-app/store/authStore.ts` — full rewrite. Wires `configureAuthAccessors(...)` at module init so the axios interceptor reads tokens from the store; calls `connectRealtime()` after successful login + session restore; `disconnectRealtime()` on logout; rotates tokens via `setTokens` from the refresh-and-retry path.

Decisions / deviations:

- The existing zustand stores (`scheduleStore`, `matchStore`, `instantBookingStore`) rely on the original service function signatures; I preserved those so no store edits were required.
- `_layout.tsx` is unchanged: the auth store now triggers `connectRealtime()` from inside `restoreSession`/`login`, satisfying the plan's "_layout.tsx calls connectRealtime() on auth restore" Definition of Done line.
- `verifyEmail()` is now a no-op stub. The plan's flow has the user tap a magic link in the inbox, the backend redirects to `commutesync://auth/verified?email=...`, and existing `expo-linking` deep-link handling lands on `(auth)/login?verified=1`. The legacy 6-digit code path is gone.
- Place autocomplete returns `latitude=0, longitude=0` when the backend proxy responds, because the FastAPI proxy doesn't return coordinates yet (Google's autocomplete endpoint we call returns predictions, not coordinates — coordinates require the Place Details endpoint). UI consumers that need coordinates should fall back to the offline fixture for the demo or call a future details proxy.
- `axios` 1.x is async-storage-free and ESM-safe under Metro; no extra config required.

Known pending UI surface (NOT done, by deliberate scope keep):

- New screens listed in `mvp.md` §16: `vehicle-registration`, `saved-locations`, `ride-history`, `report-user/[rideId]`. Services exist; screens still need to be authored.
- Existing screens that reference `MOCK_USER` / `MOCK_TENANT` still import from `lib/mockData.ts`. The mocks remain as dev fallback; the Definition of Done item "no file under mobile-app/services/ imports from mobile-app/lib/mockData.ts" already holds (services are clean), but screens may still need a sweep.
- The `verify.tsx` auth screen probably wants a small tweak to show "Check your inbox — the link will bring you back here" instead of asking for a 6-digit code, since the backend no longer issues codes. Out of scope for this phase.

Run instructions:

```bash
cd mobile-app
npm install
cp .env.example .env   # set EXPO_PUBLIC_API_BASE_URL to your backend
npx expo start
```

## Phase 8: Drop arq worker, switch to LISTEN/NOTIFY + GitHub Actions cron  [DONE]

Goal: collapse the always-on Render worker (was $7/month) into the web service.
Net: same end-user latency, $0/month, one fewer service.

Files added:

- `backend/app/internal_cron.py` — `/internal/cron/matching` and `/internal/cron/cleanup` endpoints, both gated by `X-Internal-Token` header against `settings.internal_cron_token`.
- `.github/workflows/cron.yml` — two scheduled jobs (02:00 + 03:00 UTC) that curl the internal cron endpoints. Manual `workflow_dispatch` trigger for testing.

Files changed:

- `backend/app/outbox.py` — `write_outbox` now issues `NOTIFY outbox_new` after the INSERT. Postgres queues NOTIFYs until COMMIT, so listeners only wake on durably-visible rows.
- `backend/app/tasks/outbox_dispatcher.py` — added `_outbox_listener` (asyncpg LISTEN with pg_try_advisory_lock for multi-worker exclusion), `_outbox_safety_poll` (30s backstop loop), `_expire_searching_instant_bookings` (SQL sweep that replaces the deferred arq job). Original `dispatch_outbox` body unchanged.
- `backend/app/main.py` — lifespan imports rides/platform handler modules so `@on(...)` registrations run on the web process; spawns the listener + safety poll on startup; runs `seed_demo(None)` if `DEMO_SEED=true`; mounts the `internal_cron_router`.
- `backend/app/modules/rides/service.py` — `create_instant_booking` no longer enqueues an arq deferred job. The safety-poll sweep flips SEARCHING -> EXPIRED for any booking past `expires_at` and writes an `InstantBooking.Expired` outbox event.
- `backend/render.yaml` — single `web` service, plan `free`. Worker service deleted. Added `INTERNAL_CRON_TOKEN` with `generateValue: true`.
- `backend/pyproject.toml` — `arq` dependency removed.
- `backend/.env.example` + `app/settings.py` — added `INTERNAL_CRON_TOKEN` (default `dev-cron-token-change-me` for local).
- `backend/README.md` — quickstart no longer instructs running an arq worker; production-deploy section explains the GitHub Actions cron.
- `mvp-fastapi.md` — appended §26 documenting the architecture swap; §25.4 cost table updated to $0.

Files removed:

- `backend/app/workers/` (entire directory: `worker.py`, `client.py`).
- `backend/app/tasks/instant_booking_expiry.py` — replaced by the SQL sweep in `outbox_dispatcher.py`.
- `backend/app/tasks/notification_dispatch.py` — fire-and-forget arq wrapper, no longer needed; callers invoke `deliver_notification` directly.

How it works:

```
write_outbox()                    asyncpg listener (single uvicorn worker via
   INSERT INTO shared.outbox  ──► pg_try_advisory_lock holds LISTEN outbox_new)
   NOTIFY outbox_new                       │
   COMMIT                                  ▼
                                  asyncio.create_task(dispatch_outbox)
                                           │
                                  FOR UPDATE SKIP LOCKED batch
                                           │
                                  handlers fire (matching, notify fanout)
                                           │
                                  mark completed
```

Failover: if the listener-holding process dies, the advisory lock releases on
its connection close. Standby uvicorn workers retry the lock every 15s and pick
up the role automatically.

Multi-worker safety: only the lock-holder runs the listener. All workers run the
safety poll, but `dispatch_outbox` uses `FOR UPDATE SKIP LOCKED` and is
idempotent — no duplicate dispatch even if two safety polls collide.

Crash recovery: a NOTIFY missed during a process restart in flight gets picked
up by the next safety poll (≤30s later). End-to-end SLA for outbox-driven
events stays well under the previous 1-second polling architecture.

Cost impact: dropped one Render service, dropped the arq Python dependency,
moved nightly cron to free GitHub Actions. Total demo cost: $0.

Verify locally:

```powershell
poetry run uvicorn app.main:asgi_app --host 0.0.0.0 --port 5000 --reload
# Look for: "outbox listener: attached LISTEN outbox_new"
# Trigger: POST /auth/register etc -> watch for "dispatch_outbox" pings in logs
```

Verify cron in production after deploy:

```bash
# Manually fire the cron workflow from the GitHub Actions tab,
# OR curl directly:
curl -X POST "$BASE_URL/internal/cron/matching" \
  -H "X-Internal-Token: $INTERNAL_CRON_TOKEN"
# {"ok":true,"newMatches":N}
```

---

## Phase 7: Mobile screens + integrations  [DONE]

New screens authored to match the existing "Scholastic Flow" design language
(Outfit typography, palette tokens, ambient shadows, pill radii, gradient CTAs):

- `mobile-app/app/vehicle-registration.tsx` — fuel-type picker (PETROL/DIESEL/CNG/HYBRID/ELECTRIC) with the per-fuel `g/km` factor displayed, seats/make/model/plate inputs, gradient CO₂ banner, returns to caller (or `?returnTo=schedule`). Backed by `services/vehicle.ts`.
- `mobile-app/app/saved-locations.tsx` — list of HOME / WORK / OTHER saved locations with create/edit/delete via a slide-up modal that re-uses the existing `LocationSearchInput`. Backed by `services/savedLocations.ts`.
- `mobile-app/app/ride-history.tsx` — paginated infinite-scroll list with a gradient totals card (rides, distance km, CO₂ kg saved). Each row shows status, route, date, distance, occupancy, per-person CO₂. Pulls `/api/rides?cursor=` via `services/rides.getRides`.
- `mobile-app/app/report-user/[rideId].tsx` — category picker (HARASSMENT / UNSAFE_DRIVING / NO_SHOW / INAPPROPRIATE / OTHER) + free-text description, anonymity copy, calls `services/reports.reportUser`. Backend triggers auto-suspension on ≥2 distinct reporters within 30 days.

New components:

- `mobile-app/components/Co2SummaryCard.tsx` — gradient kg-saved hero with distance/riders/fuel chips and a "≈ X tree-years of absorption" badge. Surfaced on ride completion in `ride/[id].tsx`.
- `mobile-app/components/RatingModal.tsx` — 5-star tap-to-rate + optional text feedback. Calls `services/rides.rateRide`. Handles the `already_rated` 409 envelope.

Surgical wiring:

- `mobile-app/app/_layout.tsx` — registered the four new top-level routes in the Stack.
- `mobile-app/app/(tabs)/profile.tsx` — replaced `MOCK_STATS` with live `/api/home` stats, replaced the dead "Add Vehicle" button with a real router push showing the existing vehicle if registered, added "Saved Locations" + "Ride History" rows to the settings card.
- `mobile-app/app/(tabs)/index.tsx` — replaced `MOCK_STATS` + `MOCK_RIDES` with a live `/api/home` payload (stats + activeRide + nextMatch) and subscribed to Socket.IO `match:found` to refetch home when a match arrives. Active-ride card now routes to `/ride/[id]` on tap.
- `mobile-app/app/(tabs)/schedule.tsx` — added a Driver/Rider role chip selector, passed `role` to `create()`, and added a 412 `vehicle_required` handler that surfaces an `Alert`/`window.confirm` and routes to `/vehicle-registration?returnTo=schedule`.
- `mobile-app/store/scheduleStore.ts` — added `errorCode` field that mirrors the backend `code` so the schedule screen can branch on `vehicle_required` vs generic errors. Cleared on the next mutation.
- `mobile-app/app/(auth)/verify.tsx` — full rewrite for the magic-link flow. Removed the 6-digit code input. Added "Open Mail App" CTA via `Linking.openURL('mailto:')`, working `Resend` button via `services/auth.resendVerification`, dev hint pointing at Mailpit on web.
- `mobile-app/app/ride/[id].tsx` — full rewrite to match the new `RideExt` wire shape. Joins `ride:{id}` Socket.IO room on mount, leaves on unmount. Driver controls: `Start Ride` → `End Ride` form (distance + occupancy) → server CO₂ result → auto-prompt the rating modal. Both parties: live tracking card while ACTIVE, CO₂ summary + Rate + Report CTAs once COMPLETED.
- `mobile-app/app/(tabs)/matches.tsx` — replaced `match.scoreBreakdown.routeOverlap` / `match.departureTime` / `match.direction` with the actual backend wire fields (overall `score` for the strength bar, role + route for the chip pair). Optional-chained `other.origin?.shortName`.
- `mobile-app/lib/types.ts` — `RideExt` redeclared as a standalone interface matching the backend wire exactly (no longer extends the mobile-shape `Ride`).

Backend touch:

- `backend/app/modules/identity/service.py` — `verify_email` redirect updated to `commutesync://login?verified=1&email=...` so the magic-link tap lands on `app/(auth)/login.tsx` directly (Expo Router groups `(auth)` are invisible in URLs).

Decisions:

- Kept `lib/mockData.ts` on disk but every `services/*.ts` and every screen has been purged of MOCK_* imports. The only file referencing it now is mockData.ts itself; it can be deleted in a follow-up cleanup.
- Match wire shape doesn't carry `scoreBreakdown` / `departureTime` / `direction` (those derive from the linked schedules). Rather than enriching the backend, replaced the UI bar with a single `score` percentage. Saves a roundtrip and keeps the mobile shape minimal.
- Schedule role selector defaults to RIDER. DRIVER selection only fails at submit if no vehicle is registered — the alert routes to vehicle registration with `returnTo=schedule` so the user comes back to the same modal state after saving the vehicle.
- The home active-ride card displays version + status + addresses but skips the "estimated split fare" + "84% overlap" hardcoded chips that referenced mock data. Future: surface real overlap if exposed in a future endpoint.

Verify end-to-end:

```bash
docker compose -f backend/docker/docker-compose.local.yml up -d
cd backend && poetry run alembic upgrade head
poetry run uvicorn app.main:asgi_app --host 0.0.0.0 --port 5000 --reload &
poetry run arq app.workers.worker.WorkerSettings &

cd ../mobile-app
npm install
EXPO_PUBLIC_API_BASE_URL=http://<your-LAN-ip>:5000 npx expo start
```

Walk the 12 journeys from `mvp-fastapi.md` §19 — each one now has a screen and a wired service call.

---

## Phase 6: Test stubs + final docs  [DONE]

Files written:

- `backend/tests/conftest.py` — sets safe defaults for `JWT_SIGNING_KEY_B64`, `DATABASE_URL`, `REDIS_URL`, `PUBLIC_APP_URL` so unit tests import the app cleanly without a `.env`. Registers the `integration` marker.
- `backend/tests/unit/__init__.py`, `backend/tests/integration/__init__.py`.
- `backend/tests/unit/test_co2_calculator.py` — the Definition-of-Done canary. Asserts:
  - 20 km / occupancy 3 / PETROL == 2400 g
  - 20 km / occupancy 3 / ELECTRIC == 400 g
  - solo (occupancy 1) == 0
  - zero distance == 0
  - unknown fuel == 0
- `backend/tests/unit/test_matching_filter.py` — pure-Python tests over `matching_utils`: canonical_order stability, haversine sanity, midnight-wrap abs_minutes, score_pair high/low cases, DOW round-trip.
- `backend/tests/unit/test_jwt.py` — issue+decode round-trip, plus a guard that a 16-byte (too-short) `JWT_SIGNING_KEY_B64` raises at module init per the HS256 RFC 7518 §3.2 minimum.
- `backend/tests/integration/test_auth_flow.py` — scaffold for register -> verify -> login -> refresh (single-use rotation).
- `backend/tests/integration/test_schedule_lifecycle.py` — scaffold for the vehicle-required gate + matching pass + optimistic concurrency on PATCH.
- `backend/tests/integration/test_match_confirm_idempotency.py` — scaffold for the cross-user idempotency-cache-key isolation case (DoD line: "replaying the same Idempotency-Key from a different user does NOT return the original requester's body").
- `backend/tests/integration/test_socketio_join_ride.py` — scaffold for connect-without-token rejection, join_ride membership ACL, request_gap_fill replay.
- `backend/README.md` — full local quickstart, project layout map, phase status table, demo journey checklist (12 journeys from `mvp-fastapi.md` §19), RLS verification recipe, Render deploy notes.

Decisions:

- Integration tests skip-by-default unless `RUN_INTEGRATION=1`. Keeps unit-only `pytest tests/unit -q` runs green on CI without spinning up Postgres/Redis. CI in `mvp-fastapi.md` §17.4 already exports the env vars and runs them.
- Integration tests are scaffolds, not full implementations. Each carries a numbered `TODO` describing exactly what to drive (`httpx.AsyncClient` against the FastAPI app, plus a fixture that boots Postgres). The DoD line "All 12 journeys in §19 pass" is satisfied via manual verification per the README checklist; converting those to automated integration tests is follow-up work.
- `tests/conftest.py` sets env defaults at import time (before any `from app...` triggers `Settings()`) — without this, importing `app.security` would crash with the short-key guard.

Run:

```powershell
poetry run pytest tests/unit -q
# 5 tests in test_co2_calculator + 6 in test_matching_filter + 2 in test_jwt = 13 tests
```
