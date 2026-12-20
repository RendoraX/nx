# Payment API (Razorpay)

| Method | Path | Auth | Body | Notes |
|---|---|---|---|---|
| POST | `/api/payments/create-order` | customer | `{ orderId }` | Amount is taken from the order in the DB (paise). Returns `razorpayOrderId`, `amount`, `currency`, `keyId`. Idempotent; supports `Idempotency-Key`. |
| POST | `/api/payments/verify` | customer | `{ razorpay_order_id, razorpay_payment_id, razorpay_signature }` | HMAC-verified; confirms the order. Idempotent. |
| POST | `/api/payments/:orderId/fail` | customer | `{ reason? }` | Customer closed/failed checkout: unpaid order is cancelled (kept), stock released. |
| GET | `/api/payments/:orderId` | customer (owner) | – | |
| POST | `/api/payments/webhook` | Razorpay signature | raw Razorpay event | Header `X-Razorpay-Signature` required. Handles `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`. |
| POST | `/api/admin/orders/:id/refund` | admin | – | Refunds the captured payment of a CANCELLED order. |

Unpaid online orders release their stock after `RESERVATION_TTL_MINUTES` (worker). A payment that arrives after that is
recorded and flagged (`AuditLog.action = payment_captured_for_inactive_order`) for refund.
