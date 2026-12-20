# Audit findings, work done, and remaining checklist

_Last updated: 2026-12-20. Read this first: it tells you what is safe to deploy and what is not finished._

## 1. Verdict

The **API security and order/payment/inventory core is now production-grade and covered by automated
tests against real PostgreSQL + Redis.** The **delivery app is now functional.** Several product features
in the original brief are **not built yet** (see §5): coupons/discount engine at checkout, flash sales,
promotional notifications (in-app/web-push/email campaigns), the admin "Discounts & Promotions" section,
admin dashboard analytics wired to real data, address geolocation/serviceability, and a guest cart.
Do not advertise those features until they exist.

## 2. Critical findings in the original code (all fixed)

Each item was confirmed either by running the original code or by a failing test before the fix.

| # | Severity | Finding | Status |
|---|----------|---------|--------|
| 1 | Critical | `GET /api/admin/users` had **no authentication** and returned every user's **password hash, role and password-reset token** (confirmed by running the original server). | Fixed: admin-only + safe field selection. Test: `admin endpoints reject anonymous…`, `no password hashes…` |
| 2 | Critical | Admin inventory endpoints (`/api/admin/inventory*`, stock adjust/bulk adjust), `POST /api/products`, `DELETE /api/products/:id` had **no authentication**. | Fixed: `requireAdmin`. |
| 3 | Critical | Admin order endpoints (`/api/admin/orders*`, status change) and `assign-delivery` only required *any* login: **any customer could change any order's status or see all orders**. | Fixed: `requireAdmin`. |
| 4 | Critical | `POST /api/payments/webhook` had **no signature check**: anyone could POST `{orderId,status:"SUCCESS"}` and mark orders paid. | Fixed: HMAC-SHA256 over raw body with `RAZORPAY_WEBHOOK_SECRET`, real Razorpay event format, amount check, replay guard. |
| 5 | Critical | Payment amount came from the browser (`/payments/create-order` body `amount`): customers could **pay ₹1 for any order**. | Fixed: amount from DB order total, in paise. |
| 6 | Critical | Razorpay **test key secret hardcoded** in `apps/api/src/utils/payment/rzr.ts` and committed in `apps/web/lib/secure_payment/rzp-key.csv`. | Removed from code. **You must rotate the key** (it is in git history). |
| 7 | High | Payment IDOR: `GET /api/payments/:orderId` returned any order's payment. `create-order` did not check order ownership. | Fixed + tests. |
| 8 | High | Email OTP: 6-digit code looked up **by code alone**, no expiry, unlimited attempts → brute-forcing a code logs you into *some* unverified account. | Fixed: bound to email, 15-min expiry, lock after 5 wrong tries. |
| 9 | High | Refresh-token check was `if(!(verifyPassword(...)))` on an un-awaited Promise → **always passed**; rotation also reset every user's role to `USER`. Identical tokens were re-issued within the same second. | Fixed: awaited check, reuse detection revokes the session, `jti` on every token, role from DB. |
| 10 | High | Logout looked up the session by the raw refresh token (stored hashed) → **logout never revoked anything**. | Fixed: revoke by session id. |
| 11 | High | Overselling: stock was checked then decremented outside the order transaction; **paid orders reserved stock a second time**; webhook reserved stock on `"placeholder-product-id"`. | Fixed: conditional `UPDATE … WHERE stock >= q` inside the order transaction, cart row lock, single lifecycle module. Test: 10 concurrent buyers / 5 units → exactly 5 orders. |
| 12 | High | Failed/abandoned payments **deleted the order** (history lost). | Fixed: order is cancelled and kept. |
| 13 | High | Address delete IDOR: any customer could soft-delete any address. | Fixed + test. |
| 14 | High | No rate limiting anywhere; `trust proxy: true` allowed IP spoofing via `X-Forwarded-For`. | Fixed: Redis-backed limits per endpoint category; trust exactly N proxy hops. |
| 15 | High | Auth cookies `SameSite=None` with no CSRF defence. | Fixed: strict Origin/Referer allow-list check on every cookie-authenticated state change. |
| 16 | Medium | Login revealed "User not exits"; registration and forgot-password revealed existing emails; `console.log` of full user records (incl. hash). | Fixed: uniform responses, timing-equalised login, logs removed. |
| 17 | Medium | Password change did not require the current password. Reset tokens never expired; reset link hard-coded to `localhost`. | Fixed. |
| 18 | Medium | Internal errors (Prisma messages, connection paths) returned to clients by most controllers. | Fixed: global error handler + response sanitizer. |
| 19 | Medium | Health endpoints were hard-coded `"ok"`. | Fixed: real `/health/live` and `/health/ready` (DB + Redis). |
| 20 | Medium | Dependencies: Next.js 16.2.9 (critical RCE advisories), axios <1.20, express/body-parser/proxy-addr advisories. | Upgraded to Next 16.5.3, axios 1.22, express 5.3. Dev-only tools moved to devDependencies. |
| 21 | Low | Admin app refresh interceptor called a non-existent `/auth/refresh` endpoint. | Fixed → `/api/auth/rt-token`. |

## 3. What changed (by area)

**API (`apps/api`)**
- `src/app.ts` (new) builds the Express app; `server.ts` only boots it (graceful shutdown, readiness drain).
- `src/config/runtime.ts`: all security-relevant config from env; refuses to start in production with weak/missing secrets.
- Middleware: `auth.middleware.ts` (session + DB role on every request, `requireRole/requireAdmin/requireDelivery`),
  `rate-limit.middleware.ts`, `csrf.middleware.ts`, `error.middleware.ts`, `request-id.middleware.ts`.
- `modules/orders/order-lifecycle.ts`: the only place order status changes happen (compare-and-set + stock + payment side effects).
- `modules/pricing/pricing.ts` + `lib/money.ts`: integer-paise pricing engine; prices are GST-inclusive; shipping ₹40 below ₹500.
- Payments rewritten (`payments.service.ts`): server-side amount, idempotent confirmation shared by checkout + webhook, refunds.
- Delivery rewritten: ownership on every action, failed-attempt reasons, minimal customer data, admin rider list.
- `jobs/expire-reservations.ts` + `src/worker.ts`: releases stock of unpaid online orders after `RESERVATION_TTL_MINUTES`.
- `lib/idempotency.ts`: `Idempotency-Key` support for order and payment creation.

**Delivery app (`apps/delivery`)** — was an empty Next.js template. Now: login (delivery role only), active/history list,
order detail with call/navigate, pickup → out for delivery → delivered, failed-attempt reasons, COD cash amount, timeline.
Security headers via `proxy.ts`.

**Web (`apps/web`)**: no hard-coded Razorpay key; amount taken from the server; OTP verification sends the email; a failed
browser-side verification no longer cancels an order that may have been paid.

**Admin (`apps/admin`)**: refresh-token interceptor fixed. API responses for orders/users no longer contain password hashes.

**Infra**: multi-stage non-root Docker image, compose with 2 API replicas + worker + Postgres + Redis (no public DB/Redis ports),
nginx with TLS, HSTS, least-conn load balancing, re-resolution of scaled replicas, edge rate limit, upstream retry for
connection failures only. Complete `infra/.env.example`. CI runs typecheck, unit, integration tests against real Postgres/Redis.

## 4. Test results (actually executed)

Environment: PostgreSQL 16.15, Redis 7, Node 22, real Express app over HTTP.

| Suite | Result |
|-------|--------|
| API unit tests (`pnpm test` in apps/api) — pricing/money, lifecycle, error sanitizer, existing schema tests | **22 / 22 pass** |
| API integration + security tests (`pnpm test:integration`) | **40 / 40 pass** |
| API strict TypeScript check (`pnpm typecheck`) | **0 errors** |
| API production build (`tsup`) + boot of `dist/server.js` and `dist/worker.js` | OK |
| Delivery app `next build` (Next 16.5.3) | OK |
| Delivery app end-to-end in headless Chrome (login → list → pickup → out for delivery → failed attempt → re-attempt → delivered → history) | OK; DB shows `DELIVERED`, COD payment `SUCCESS` |
| Web `tsc --noEmit` | 0 errors |
| Admin `tsc --noEmit` | 1 pre-existing error (`hero.png` module declaration), unchanged |
| Failure drills (manual) | Redis down: API keeps serving, rate limits fall back to memory, reconnects automatically. DB down: readiness 503, liveness 200, clean 500s, recovers automatically. SIGTERM: readiness flips to 503, in-flight requests drain, clean exit. |

Integration tests cover: anonymous/customer/rider access to every admin route; role changes effective immediately;
no secrets in admin responses; address IDOR; login enumeration; httpOnly/scoped cookies; logout revocation;
refresh-token reuse detection; OTP lockout; CSRF origin rejection; CORS allow-list; security headers; Redis-backed login
rate limit (429 on the 11th attempt); 413/400 without stack traces; readiness; server-side totals ignoring client prices;
free-shipping boundary without float drift; foreign address rejected; inactive product rejected; **10 concurrent buyers for
5 units → exactly 5 orders, stock 0**; double-submitted checkout → 1 order; Idempotency-Key replay; cancel releases stock
exactly once; payment amount from DB; payment IDOR; forged checkout signature; concurrent verify is idempotent and does
not double-reserve; forged and legacy-format webhooks rejected; signed webhook with wrong amount refused; duplicate webhook
event ignored; abandoned payment keeps the order; admins cannot confirm unpaid online orders; reservation expiry releases
stock; late payment flagged and refunded; full COD delivery lifecycle; rider isolation; invalid admin transitions refused.

**Not executed here:** the nginx config and Docker images (no Docker daemon in my environment — validate with
`docker compose config` and a staging deploy); live Razorpay calls (a fake gateway is used; run one real test-mode payment
and webhook in staging); `next build` of web/admin (they fetch Google Fonts at build time, which my sandbox blocks).

## 5. Remaining work — prioritised checklist

**P0 — before taking real money**
- [ ] Rotate Razorpay keys; set `RAZORPAY_WEBHOOK_SECRET`; register the webhook URL and events (see `.env.example`).
- [ ] Rotate `JWT_SECRET` / `JWT_REFRESH_SECRET` after deploying (old sessions become invalid).
- [ ] Delete `apps/web/lib/secure_payment/rzp-key.csv` (done in this change set if delete permission was granted) and consider purging it from git history.
- [ ] Staging run: one real Razorpay test-mode payment, one failed payment, one refund, webhook delivery visible in the Razorpay dashboard.
- [ ] Set `CORS_ORIGINS`, `WEB_APP_URL`, `COOKIE_SAMESITE` for your real domains. Prefer one parent domain (`shop.example.com`, `api.example.com`) with `COOKIE_SAMESITE=lax`.

**P1 — core commerce gaps**
- [ ] Coupon/discount engine at checkout (current `coupons` module increments usage on *validation* and is not wired into orders; it is intentionally **not mounted**). Needs schema: per-customer usage table, min order, max discount, scope (product/category/cart), stacking priority.
- [ ] Flash sales / live deals (schema: campaign + campaign items with promo stock; price resolved by `pricing.ts`; promo stock reserved with the same conditional-update pattern).
- [ ] Admin: Discounts & Promotions section; dashboard overview from real aggregates; customer management detail; delivery-assignment UI using `GET /api/admin/delivery-personnel` and `PATCH /api/admin/orders/:id/assign-delivery`; refund button (`POST /api/admin/orders/:id/refund`).
- [ ] Inventory movement ledger table (today: audit log only). Admin stock adjustments should go through conditional updates too.
- [ ] Notifications: queue-based email for order/payment/delivery updates (BullMQ is already a dependency), in-app notifications, Web Push, marketing preferences + unsubscribe.
- [ ] Address: structured fields (city/state/landmark/type/lat-lng), PIN serviceability check (a `pincode.csv` exists), browser geolocation with manual fallback.
- [ ] Guest cart + merge on login; wishlist → cart; wishlist notifications.
- [ ] Custom-kit pricing uses floating point; move it to `pricing.ts`/paise.

**P2 — operations**
- [ ] Error monitoring (e.g. Sentry) and metrics/dashboards; alert on `payment_captured_for_inactive_order`, `refresh_token_reuse_detected`, `webhook_signature_invalid`, readiness failures.
- [ ] Automated Postgres backups (managed DB snapshots or `pg_dump` cron) and a tested restore.
- [ ] Least-privilege DB user for the app (no DDL); separate migration user.
- [ ] Remaining dependency advisories are in build/dev tooling (shadcn CLI, prisma CLI, nodemon) — keep `pnpm audit` in CI.
- [ ] Real-time updates (WebSocket/SSE via Redis pub/sub) — currently the delivery app polls every 30 s.
- [ ] Schema migration for `verificationToken.createdAt` and a webhook-events table (currently Redis is used for OTP expiry and webhook de-duplication; both degrade safely if Redis is down).

## 6. External accounts / credentials you must supply

PostgreSQL, Redis, Razorpay (key id, key secret, webhook secret), Brevo (API key + verified sender `EMAIL_FROM`),
Cloudinary (name, key, secret), TLS certificate for the API domain, and your production domains for
`CORS_ORIGINS` / `WEB_APP_URL`. Every variable is documented in `infra/.env.example`.

## 7. Round 2 (2026-12-20): integration, admin dashboard, coupons, delivery assignment

**Database migration `20261220120000_coupons_delivery_partners`** (additive only — no data is changed or removed):
`User.isActive`, `User.isAvailable`; `Order.discountAmount`, `Order.couponCode`; order status `READY_FOR_DISPATCH`;
`DeliveryAssignment.acceptedAt`, `autoAssigned`; coupon fields (name, description, min order, max discount,
per-customer limit, used count, active flag, scope) and tables `CouponProduct`, `CouponCategory`, `CouponRedemption`;
indexes on `Order(userId)`, `Order(status, createdAt)`, `DeliveryAssignment(deliveryBoyId)`, `User(role)`.
Apply with `pnpm --filter @repo/database exec prisma migrate deploy`, then `prisma generate`.

**CORS error fixed.** Cause: `axios-cache-interceptor` adds `Cache-Control`, `Pragma`, `Expires` request headers by default
(`cacheTakeover`). The web and admin clients now disable that and only the public catalogue is cached in the browser;
the API also allows those harmless headers. Font warning: `--font-sans` referenced itself in `globals.css`; Geist is now
exposed as `--font-geist-sans`.

**Order lifecycle:** Pending → Confirmed → Processing (`PACKED`) → Ready for dispatch → Picked up (`SHIPPED`) →
Out for delivery → Delivered. Cancel allowed until pickup. All transitions are validated in
`apps/api/src/modules/orders/order-lifecycle.ts`.

**Automatic assignment** (`apps/api/src/modules/delivery/assignment.ts`): when an order becomes ready for dispatch it goes to
the active, on-duty delivery partner with the fewest orders on the road (ties: longest since last assignment), capped at
`MAX_ACTIVE_DELIVERIES`. Serialized with a Postgres advisory lock; `DeliveryAssignment.orderId` is unique. If nobody is
available the order shows as **Awaiting partner** in the admin; it is assigned when a partner goes on duty, by the worker
every minute, or manually. Partners can accept or decline (declined orders go to the next partner). Deactivating a partner
signs them out and reassigns their unpicked orders. Admins can reassign until pickup. The delivery app polls every 20 s
(no websockets yet).

**Coupons:** percentage or fixed, min order value, max discount, start/expiry, total and per-customer limits, scope
(store / products / categories), statuses Active / Scheduled / Expired / Exhausted / Disabled. Validated and calculated only
by the API, re-checked inside the checkout transaction under a row lock (concurrency-tested). Cancelling an order returns
the coupon use. Coupons on existing orders can be deactivated but not deleted.

**Admin dashboard** — every tab works against real APIs: Overview, Analytics, Categories, Products (admin list incl. drafts,
edit, variants, images, archive-instead-of-delete when ordered), Inventory, Custom Kit, Orders (filters, awaiting-partner
queue, detail with status actions, cancel, refund, assign/reassign, timeline), Discounts & Coupons, Delivery Partners
(add from an existing account, activate/deactivate, workload, history), Customers (search, filters, profile, order history,
enable/disable), Settings (password, signed-in devices). Access is checked with `/api/auth/me` + `requireAdmin` on the API.

**Role-based login:** each app's login sends admins to the admin app, delivery partners to the delivery app and customers to
the shop (`NEXT_PUBLIC_WEB_URL` / `NEXT_PUBLIC_ADMIN_URL` / `NEXT_PUBLIC_DELIVERY_URL`). Disabled accounts cannot log in.
New `GET /api/auth/session` returns 200 with `user: null` for visitors and silently renews an expired access token from the
refresh cookie (returning customers stay signed in).

**Storefront fix:** the public product API used to return draft/inactive products too; it now returns published products only.

**Verified (2026-12-20):** API unit 20/20, integration 61/61 (coupons incl. concurrent usage limits, auto-assignment incl.
9 orders × 3 partners balanced 3/3/3, decline/deactivate reassignment, partner scopes, stats, customers, products, session).
Production builds of admin and delivery; strict `tsc` clean for API, web, admin, delivery. Browser end-to-end in headless
Chrome across all three apps (admin creates coupon and partner → customer checks out with coupon → admin processes →
nobody on duty → partner goes on duty and is auto-assigned → accepts, picks up, delivers → customer sees tracking → admin
revenue/partner history update → role redirects): passed with **no browser console errors, no failed or 5xx API calls**.
Not verifiable here: Google-hosted fonts (blocked in the sandbox) and Cloudinary image upload (no credentials).
