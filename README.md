# Shri Vishwanath Ayurved — e-commerce platform

Monorepo (pnpm workspaces):

| Path | What it is |
|------|------------|
| `apps/api` | Express 5 + Prisma API: auth, catalogue, cart, orders, payments (Razorpay), delivery, admin |
| `apps/web` | Customer website (Next.js) |
| `apps/admin` | Admin dashboard (Next.js) — admins only |
| `apps/delivery` | Delivery partner app (Next.js) — delivery role only |
| `packages/*` | Shared code: database (Prisma schema/migrations), auth, email, logger, validators… |
| `infra/` | Docker image, docker-compose (nginx + API replicas + worker + Postgres + Redis), env template |
| `docs/` | Documentation |

## Read in this order
1. **`docs/AUDIT_AND_STATUS.md`** — what was wrong, what was fixed, test results, and the remaining checklist. Start here.
2. `docs/DEPLOYMENT.md` — local setup, tests, production deployment, rollback, backups, deployment checklist.
3. `docs/SECURITY.md` — how authentication, authorisation, payments, CSRF/CORS, rate limiting and logging work.
4. `infra/.env.example` — every environment variable, with notes.
5. `docs/api/*.md` — endpoint notes per module.

## Quick start
```bash
pnpm install
cp infra/.env.example .env.local   # then edit (see docs/DEPLOYMENT.md)
pnpm --filter @repo/api dev
```
