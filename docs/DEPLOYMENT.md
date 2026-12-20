# Running and deploying

## Local development

Requirements: Node 22, pnpm 10, PostgreSQL 16, Redis 7.

```bash
pnpm install
cp infra/.env.example .env.local          # repo root; set DATABASE_URL, REDIS_URL, secrets
# For local dev also set:  NODE_ENV=development  EMAIL_TRANSPORT=log  COOKIE_SAMESITE=lax
#                          CORS_ORIGINS=http://localhost:3000,http://localhost:3001,http://localhost:3002
cd packages/database && pnpm exec prisma migrate deploy && pnpm exec prisma generate && cd ../..

pnpm --filter @repo/api dev                       # API      http://localhost:4000
pnpm --filter @repo/api worker                    # background jobs (reservation expiry)
pnpm --filter web dev                             # customer site  :3000  (NEXT_PUBLIC_BACKEND_URL=http://localhost:4000)
pnpm --filter admin dev -- -p 3001                # admin          :3001
pnpm --filter delivery dev -- -p 3002             # delivery app   :3002
```
(Use the `name` field of each app's `package.json` if your filter names differ.)

**If the API answers 503 `SERVICE_UNAVAILABLE`**, its log says why:
- `db_schema_outdated` — new migrations are not applied: `cd packages/database && pnpm exec prisma migrate deploy`. The API also prints `database_migrations_pending` at startup and `/health/ready` returns 503 until this is done.
- `db_unreachable` — the database cannot be reached (wrong `DATABASE_URL`, VPN/firewall, or a suspended serverless DB still waking up).

**Email** is sent with Nodemailer over SMTP (Gmail by default): set `NODEMAILER_USER` (the sending address) and `NODEMAILER_PASS` (for Gmail a 16-character App Password, created under Google Account > Security > 2-Step Verification > App passwords). Other providers: also set `SMTP_HOST` / `SMTP_PORT`. At startup the API logs `email_ready`, or `email_not_ready` with the reason. Emails sent: verification code, password reset link, password changed, order confirmed, picked up, out for delivery, delivered, cancelled. Templates live in `packages/email/src/templates`.

Online payments need `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` (and `RAZORPAY_WEBHOOK_SECRET` for webhooks). Without them checkout still works with Cash on delivery and online payment answers a clear 503 `PAYMENTS_NOT_CONFIGURED`.

## Tests

```bash
cd apps/api
pnpm typecheck
pnpm test                 # unit
pnpm test:integration     # needs a THROWAWAY database whose URL contains "test" + Redis; it truncates tables
```

## Production (Docker, single host)

```bash
cp infra/.env.example infra/.env        # fill in every value
mkdir -p infra/docker/certs             # fullchain.pem + privkey.pem for the API domain
docker compose -f infra/docker/docker-compose.yml --env-file infra/.env build
docker compose -f infra/docker/docker-compose.yml --env-file infra/.env up -d db redis
docker compose -f infra/docker/docker-compose.yml --env-file infra/.env --profile tools run --rm migrate
docker compose -f infra/docker/docker-compose.yml --env-file infra/.env up -d
curl -k https://<api-host>/health/live
```
Scale: `... up -d --scale api=4` (keep `api replicas × DATABASE_POOL_MAX` below Postgres `max_connections`).

Frontends (web, admin, delivery) deploy to Vercel (or any Next.js host) with `NEXT_PUBLIC_BACKEND_URL=https://<api-host>`.
Add each frontend origin to `CORS_ORIGINS`.

## Production (Render / managed platform)

- Web service: build `pnpm install --frozen-lockfile && pnpm --filter @repo/api exec tsup`, start
  `node dist/server.js` from `apps/api`, health check path `/health/ready`.
- Background worker: same build, start `node dist/worker.js`.
- Managed PostgreSQL + Redis; set every variable from `infra/.env.example`; `TRUST_PROXY_HOPS=1`.
- Run `prisma migrate deploy` as a pre-deploy command.

## Release procedure
1. CI green (typecheck, unit, integration).
2. Take a database backup/snapshot.
3. `prisma migrate deploy` (migrations must be backward compatible with the running version).
4. Roll API instances one at a time (readiness drains each instance before it stops; `stop_grace_period` 40 s).
5. Smoke test: `/health/ready`, login, add to cart, COD order, Razorpay test payment (staging).

## Rollback
- Application: redeploy the previous image/commit. Because migrations are additive, the previous version keeps working.
- Database: only if a migration was destructive — restore the pre-release snapshot (data written since is lost; prefer a
  forward fix).

## Backups
- Managed Postgres: enable daily snapshots + point-in-time recovery (7–30 days).
- Self-hosted: `docker compose exec db pg_dump -U $POSTGRES_USER -Fc $POSTGRES_DB > backup-$(date +%F).dump` daily via cron,
  copied off-host. Restore drill: `pg_restore -d <empty db> backup.dump` monthly.
- Redis holds only rate-limit counters, idempotency keys and OTP timers — no backup needed.

## Production deployment checklist
- [ ] All `infra/.env.example` variables set; secrets ≥ 32 chars; JWT secrets differ.
- [ ] Razorpay live keys rotated; webhook URL + secret configured; events: payment.captured, order.paid, payment.failed, refund.processed.
- [ ] `CORS_ORIGINS` lists exactly the production frontends; `WEB_APP_URL` correct; cookies tested in the browser.
- [ ] TLS certificate installed; HTTP redirects to HTTPS; HSTS present.
- [ ] Postgres and Redis not reachable from the internet; app DB user has no superuser rights.
- [ ] Migrations applied; worker running (check `job_completed` logs).
- [ ] Backups enabled and one restore tested.
- [ ] Admin and delivery accounts created with strong passwords (role set in DB: `ADMIN`/`DELIVERY`).
- [ ] Monitoring/alerts on readiness and the audit events listed in `docs/SECURITY.md`.

## Incident quick reference
- **Suspected account/token theft:** `UPDATE "Session" SET revoked = true WHERE "userId" = '<id>';` (or rotate JWT secrets to log everyone out).
- **Payment captured but order cancelled:** search `AuditLog` for `payment_captured_for_inactive_order`; refund from admin (`POST /api/admin/orders/:id/refund`).
- **Redis down:** API keeps serving; rate limits become per-instance; restore Redis.
- **DB down:** readiness fails and the load balancer stops routing; restore DB; instances recover automatically.
