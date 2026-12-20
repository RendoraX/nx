# Security implementation

## Authentication
- Passwords: argon2id. Login responses and timing are identical for unknown emails and wrong passwords.
- Sessions: a `Session` row per login. Access token (default 1 h) and refresh token (default 30 d) are JWTs (HS256, issuer
  `shri_ayu`, unique `jti`) in **httpOnly** cookies. The refresh cookie is scoped to `/api/auth`.
- Every authenticated request re-checks the session row (revoked/expired/owner) and reads the user's **role from the
  database**, so logout, "log out everywhere", password changes and role changes take effect immediately.
- Refresh rotation: each refresh replaces the stored (argon2-hashed) refresh token. Presenting an old one revokes the
  session (token theft detection).
- Email verification OTP: bound to the email, 15-minute expiry, locked after 5 wrong attempts.
- Password reset: 256-bit random token, stored as SHA-256, 30-minute expiry, single use, all sessions revoked after reset.

## Authorisation
- `requireAdmin` (ADMIN, SUPER_ADMIN) on every `/api/admin/*` route, product writes and category writes.
- `requireDelivery` on `/api/delivery/*`; each action also verifies the assignment belongs to the caller (404 otherwise).
- Customers can only read/modify their own orders, payments, carts and addresses (ownership checked in queries).
- Online orders can only be confirmed by a verified payment, never manually.

## Payments
- Amount is always the order total from the database, sent to Razorpay in paise.
- Checkout callback verified with HMAC-SHA256(`order_id|payment_id`, key secret), constant-time compare.
- Webhook verified with HMAC-SHA256(raw body, webhook secret) before parsing; amount compared with the order; events
  de-duplicated by `x-razorpay-event-id`; confirmation is idempotent (compare-and-set).
- No card data is handled by our servers. Key secret and webhook secret live only in the API environment.

## Inventory and orders
- Stock reservation is a single conditional `UPDATE … WHERE stock >= qty` inside the order transaction; the user's cart row
  is locked so duplicate submissions cannot create two orders. All status changes go through
  `order-lifecycle.ts` (compare-and-set on status), so stock is released/committed exactly once.

## Web protections
- CORS: explicit origin allow-list (`CORS_ORIGINS`), credentials, restricted methods/headers.
- CSRF: every cookie-authenticated POST/PUT/PATCH/DELETE must carry an allowed `Origin`/`Referer`.
- Headers (API): CSP `default-src 'none'; frame-ancestors 'none'`, HSTS (production), `X-Content-Type-Options`,
  `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, COOP, CORP. Delivery app sets its own CSP.
- Body size limit 100 kB JSON (uploads 10 images via multer); malformed JSON → 400; no stack traces or ORM errors
  reach clients (global handler + response sanitizer).

## Rate limits (Redis, shared across instances; memory fallback if Redis is down)
| Category | Limit |
|---|---|
| All `/api` | 300 / min / IP |
| Login | 10 / 15 min per IP+email, 50 / 15 min per IP |
| Register | 10 / h / IP |
| Forgot / reset password | 5 / h per IP+email |
| OTP verify / resend | 10 / 15 min / IP |
| Token refresh | 30 / min / IP |
| Product search/listing | 120 / min / IP |
| Cart writes | 60 / min / user |
| Checkout | 10 / 10 min / user |
| Payments | 20 / 10 min / user |
| Admin | 240 / min / admin |
nginx adds a coarse 30 r/s per IP edge limit. `X-Forwarded-For` is overwritten by nginx and the API trusts exactly
`TRUST_PROXY_HOPS` hops, so clients cannot spoof their IP.

## Logging
Structured JSON logs with a request id (`X-Request-Id`). Paths are logged without query strings. Passwords, tokens,
OTPs and payment secrets are never logged. Security events are written to `AuditLog` (login success/failure, password
change/reset, refresh-token reuse, payment signature failures, payments captured for inactive orders, refunds,
admin status changes, delivery actions).

## Secrets
All secrets come from environment variables (`infra/.env.example`). `.env*` files are git-ignored. In production the
API refuses to start if required secrets are missing, shorter than 32 characters, or if both JWT secrets are equal.
