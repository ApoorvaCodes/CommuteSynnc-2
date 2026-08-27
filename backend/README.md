# CommuteSync Backend (FastAPI)

Implements `../mvp-fastapi.md`. See that document for the surgical plan and the
end-to-end demo journeys this service has to satisfy.

## Local dev quickstart

```powershell
# 1. Bring up Postgres (with PostGIS), Redis, and Mailpit
cd C:\Users\dabhi\Downloads\CommuteSynnc-main\CommuteSynnc
docker compose -f backend\docker\docker-compose.local.yml up -d

# 2. Backend deps
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install poetry==1.8.3
poetry install

# 3. Env
Copy-Item .env.example .env
# (.env defaults work against the docker-compose stack out of the box)

# 4. Migrate
poetry run alembic upgrade head

# 5. Run the API. Outbox dispatch runs in-process via Postgres LISTEN/NOTIFY —
#    no separate worker. Nightly cron is driven by GitHub Actions hitting
#    /internal/cron/* (see .github/workflows/cron.yml).
poetry run uvicorn app.main:asgi_app --host 0.0.0.0 --port 5000 --reload
```

Open:
- `http://localhost:5000/health/ready` -> `{"status":"ok"}`
- `http://localhost:5000/docs` -> OpenAPI for every endpoint
- `http://localhost:8025` -> Mailpit web UI (verification emails land here)

## Tests

```powershell
# Unit tests (pure-Python, no DB required)
poetry run pytest tests/unit -q

# Integration tests (require Postgres + Redis running)
$env:RUN_INTEGRATION = "1"
poetry run pytest tests/integration -q
```

`tests/unit/test_co2_calculator.py` is the Definition-of-Done canary —
20 km / occupancy 3 / petrol must return 2400.

## Project layout

```
backend/
  pyproject.toml
  Dockerfile, render.yaml
  alembic.ini
  alembic/
    env.py
    versions/
      0001_initial_schemas.py        # extensions + schemas + tables + indexes
      0002_enable_postgis.py         # idempotent safety net
      0003_outbox.py                 # shared.outbox + partial indexes
      0004_row_level_security.py     # RLS on every tenant-scoped table
      0005_partition_analytics.py    # range-partition platform.analytics_events
      0006_unique_indexes.py         # uq_matches_pair, uq_ratings_ride_rater, uq_vehicles_user
      0007_outbox_idempotency_index.py
  app/
    main.py                          FastAPI + Socket.IO ASGI graph
    settings.py                      pydantic-settings
    db.py                            async engine + RLS begin-listener
    deps.py                          DbDep, ClaimsDep
    redis_client.py
    security.py                      JWT + bcrypt
    events.py                        in-process @on(...) registry
    outbox.py                        transactional outbox writer
    idempotency.py                   Idempotency-Key middleware
    tenant_ctx.py                    ContextVar + middleware + with_tenant()
    correlation.py
    errors.py                        flat {code,message,serverState?} envelope
    ratelimit.py
    observability.py                 structlog JSON
    domain/{enums,policies}.py
    modules/
      identity/{models,schemas,service,routes,jwt,email}.py
      rides/{models,schemas,service,routes,matching,matching_utils,co2,geocoding,handlers}.py
      realtime/{sio,routes}.py
      platform/{models,schemas,service,routes,notifications,handlers}.py
    internal_cron.py                 /internal/cron/* endpoints (GH Actions hits these)
    tasks/
      outbox_dispatcher.py           LISTEN/NOTIFY consumer + safety poll + IB sweep
      matching_batch.py              called by /internal/cron/matching
      cleanup.py                     called by /internal/cron/cleanup
      seed_demo.py                   idempotent demo data — runs at lifespan startup
  tests/
    conftest.py
    unit/{test_co2_calculator,test_matching_filter,test_jwt}.py
    integration/{test_auth_flow,test_schedule_lifecycle,test_match_confirm_idempotency,test_socketio_join_ride}.py
```

## Phase status

| Phase | Scope | Status |
| ----- | ----- | ------ |
| 1 | Skeleton + infra + Alembic init (0001-0007) | DONE |
| 2 | Identity + Rides + matching + CO2 | DONE |
| 3 | Realtime (Socket.IO) + Platform | DONE |
| 4 | arq workers + outbox dispatcher | DONE |
| 5 | Mobile app rewiring | DONE |
| 6 | Tests + final docs | DONE |

See `phase_summary.md` for the per-phase delivery log including deviations.

## Demo journeys

The end-to-end demo journeys from `mvp-fastapi.md` §19 — what each one exercises
and how to verify it manually:

1. **Register & verify** — `POST /auth/register`. Verification email lands in Mailpit (8025). Tap the link -> redirected to `commutesync://auth/verified?email=...`.
2. **Complete profile** — `PATCH /api/me`. `trustLevel` bumps to 2 once phone+contact_email+department are set.
3. **Add saved locations** — `POST /api/me/saved-locations` x2.
4. **Create Rider schedule** — `POST /api/schedules`. Outbox writes `Schedule.Created`; the worker's outbox dispatcher invokes the rides handler -> `run_matching_for_schedule`.
5. **Create Driver schedule (2nd account)** — `POST /api/schedules` returns 412 `vehicle_required` -> `PUT /api/me/vehicle` -> retry succeeds. Reciprocal match appears on both sides.
6. **Confirm match** — `POST /api/matches/{id}/confirm` with `{version}`. State PENDING -> CONFIRMED on both sides. Replaying with the same `Idempotency-Key` returns the same body byte-for-byte.
7. **Instant booking** — `POST /api/instant-bookings`. The in-process safety poll sweeps SEARCHING bookings past `expires_at` every 30 seconds and flips them to EXPIRED.
8. **Live ride tracking** — `POST /api/rides/{id}/location` (batched), Socket.IO `location:update`. Rider sees marker move; backgrounded app receives FCM.
9. **Complete ride + rate** — `POST /api/rides/{id}/complete {distanceKm, occupancy}` -> response includes `co2SavedGPerPerson` (2400 for 20 km / occupancy 3 / petrol). `POST /api/rides/{id}/ratings`.
10. **Ride history** — `GET /api/rides?cursor=&limit=20`.
11. **Report a user** — `POST /api/reports`. Second distinct reporter against the same target within 30d auto-suspends them for 7 days.
12. **Sign out** — `POST /auth/logout`, `DELETE /api/me/devices/{id}`. Refresh token revoked, FCM unregistered, Socket.IO disconnected.

## Verifying RLS

To confirm cross-tenant isolation:

```sql
-- as a regular session, NO app.tenant_id set:
SELECT count(*) FROM rides.schedules;   -- expect 0 rows even with data present
-- now scope to a tenant:
SELECT set_config('app.tenant_id', '<tenant-uuid>', false);
SELECT count(*) FROM rides.schedules;   -- expect that tenant's rows
```

The application-level filter never runs the cross-tenant query — RLS does, by
returning zero rows. This is the defense-in-depth model from ADR-1.

## Production deploy

`render.yaml` provisions **one** web service (FastAPI + Socket.IO + in-process
outbox dispatcher). Free tier is enough — pair with UptimeRobot pinging
`/health/live` every 5 minutes to prevent dyno sleep.

Nightly matching + cleanup are driven by GitHub Actions cron hitting
`/internal/cron/matching` and `/internal/cron/cleanup` — see
`.github/workflows/cron.yml`. Set the `COMMUTESYNC_BASE_URL` and
`INTERNAL_CRON_TOKEN` GitHub secrets to wire it up.

`alembic upgrade head` runs on every web boot — idempotent.

Render env vars (paste from your provider dashboards):

- `DATABASE_URL` — Neon Postgres connection string with `?sslmode=require`
- `REDIS_URL` — Upstash `rediss://...`
- `JWT_SIGNING_KEY_B64` — auto-generated by Render (`generateValue: true`)
- `GOOGLE_MAPS_SERVER_KEY`, `MAPPLS_CLIENT_ID`, `MAPPLS_CLIENT_SECRET`
- `FCM_SERVICE_ACCOUNT_JSON_B64` — `base64 -w0 firebase-adminsdk.json`
- `RESEND_API_KEY`, `SENTRY_DSN`
- `PUBLIC_APP_URL=https://commutesync-backend.onrender.com`
- `DEMO_SEED=true` (flip off after the demo)
