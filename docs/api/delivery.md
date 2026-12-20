# Delivery API

All `/api/delivery/*` routes require a logged-in user with role `DELIVERY`. `:id` is the **order id**.
Every action checks that the order is assigned to the caller; otherwise it answers 404.

| Method | Path | Body | Effect |
|---|---|---|---|
| GET | `/api/delivery/orders?scope=active\|history` | – | Assigned deliveries (customer name, phone, address, items, `collectAmount` for unpaid COD) |
| GET | `/api/delivery/orders/:id` | – | One delivery incl. status timeline |
| PATCH | `/api/delivery/:id/accept` | – | Acknowledge (order must be CONFIRMED or PACKED; no status change) |
| PATCH | `/api/delivery/:id/pickup` | – | CONFIRMED/PACKED → SHIPPED; reserved stock is committed |
| PATCH | `/api/delivery/:id/out-for-delivery` | – | SHIPPED → OUT_FOR_DELIVERY |
| PATCH | `/api/delivery/:id/delivered` | `{ note? }` | OUT_FOR_DELIVERY → DELIVERED; COD payment marked SUCCESS |
| PATCH | `/api/delivery/:id/failed` | `{ reason, note? }` | OUT_FOR_DELIVERY → SHIPPED (re-attempt). `reason`: CUSTOMER_UNAVAILABLE, WRONG_ADDRESS, CUSTOMER_REFUSED, PAYMENT_NOT_READY, OTHER |

Admin (role ADMIN/SUPER_ADMIN):

| Method | Path | Body |
|---|---|---|
| GET | `/api/admin/delivery-personnel` | – |
| PATCH | `/api/admin/orders/:id/assign-delivery` | `{ deliveryBoyId }` (user must have role DELIVERY; order CONFIRMED/PACKED/SHIPPED) |

Delivery accounts: create a normal account, then set `role = 'DELIVERY'` in the `User` table (an admin UI for this is on the checklist).
