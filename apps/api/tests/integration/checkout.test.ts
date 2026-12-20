import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  Client,
  createAddress,
  createProduct,
  createUser,
  installFakeGateway,
  prisma,
  razorpaySignature,
  resetDatabase,
  shutdown,
  startServer,
  webhookSignature,
} from "./helpers";
import { expireUnpaidReservations } from "../../src/jobs/expire-reservations";

let srv: Awaited<ReturnType<typeof startServer>>;
let gateway: ReturnType<typeof installFakeGateway>;

before(async () => {
  srv = await startServer();
});
after(async () => {
  await srv.close();
  await shutdown();
});
beforeEach(async () => {
  await resetDatabase();
  gateway = installFakeGateway();
});

async function customerWithCart(opts: { price?: string; stock?: number; qty?: number } = {}) {
  const user = await createUser();
  const address = await createAddress(user.id);
  const p = await createProduct({ price: opts.price, stock: opts.stock });
  const c = new Client(srv.base);
  await c.login(user.email);
  const add = await c.post("/api/cart/items", { variantId: p.variant.id, quantity: opts.qty ?? 2 });
  assert.equal(add.status, 200, JSON.stringify(add.body));
  return { user, address, c, ...p };
}

const inv = (variantId: string) => prisma.inventory.findUnique({ where: { variantId } });

describe("checkout and pricing", () => {
  test("order totals are computed by the server; client-sent prices and totals are ignored", async () => {
    const { c, address, variant } = await customerWithCart({ price: "199.99", qty: 2 });
    const res = await c.post("/api/orders", {
      addressId: address.id,
      paymentMethod: "RAZORPAY",
      totalAmount: 1,
      subtotal: 1,
      items: [{ variantId: variant.id, price: 0.01, quantity: 2 }],
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const order = await prisma.order.findUnique({ where: { id: res.body.order.id }, include: { items: true, payment: true } });
    assert.equal(order!.subtotal.toString(), "399.98");
    assert.equal(order!.shippingAmount.toString(), "40"); // below free-shipping threshold
    assert.equal(order!.totalAmount.toString(), "439.98");
    assert.equal(order!.items[0].price.toString(), "199.99"); // price preserved on the line
    assert.equal(order!.payment!.amount.toString(), "439.98");

    const stock = await inv(variant.id);
    assert.equal(stock!.stock, 8);
    assert.equal(stock!.reserved, 2);
    // Cart was emptied.
    assert.equal(await prisma.cartItem.count(), 0);
  });

  test("free shipping applies at the threshold without floating point drift", async () => {
    const { c, address } = await customerWithCart({ price: "166.67", qty: 3 }); // 500.01
    const res = await c.post("/api/orders", { addressId: address.id, paymentMethod: "COD" });
    assert.equal(res.status, 201);
    assert.equal(res.body.order.totalAmount, "500.01");
  });

  test("cannot order with another customer's address", async () => {
    const { c } = await customerWithCart();
    const stranger = await createUser();
    const strangersAddress = await createAddress(stranger.id);
    const res = await c.post("/api/orders", { addressId: strangersAddress.id });
    assert.equal(res.status, 400);
  });

  test("inactive products cannot be checked out", async () => {
    const { c, address, product } = await customerWithCart();
    await prisma.product.update({ where: { id: product.id }, data: { isActive: false } });
    const res = await c.post("/api/orders", { addressId: address.id });
    assert.equal(res.status, 409);
    assert.equal(res.body.code, "PRODUCT_UNAVAILABLE");
  });

  test("concurrent checkouts never oversell (10 buyers, 5 units)", async () => {
    const p = await createProduct({ stock: 5, price: "100.00" });
    const buyers = await Promise.all(
      Array.from({ length: 10 }, async () => {
        const u = await createUser();
        const a = await createAddress(u.id);
        const c = new Client(srv.base);
        await c.login(u.email);
        assert.equal((await c.post("/api/cart/items", { variantId: p.variant.id, quantity: 1 })).status, 200);
        return { c, a };
      }),
    );
    const results = await Promise.all(buyers.map(({ c, a }) => c.post("/api/orders", { addressId: a.id, paymentMethod: "COD" })));
    const ok = results.filter((r) => r.status === 201).length;
    const soldOut = results.filter((r) => r.status === 409).length;
    assert.equal(ok, 5);
    assert.equal(soldOut, 5);
    const stock = await inv(p.variant.id);
    assert.equal(stock!.stock, 0);
    assert.equal(stock!.reserved, 5);
  });

  test("a double-submitted checkout creates exactly one order", async () => {
    const { c, address, variant } = await customerWithCart({ qty: 1 });
    const results = await Promise.all([1, 2, 3].map(() => c.post("/api/orders", { addressId: address.id, paymentMethod: "COD" })));
    assert.equal(results.filter((r) => r.status === 201).length, 1);
    assert.equal(await prisma.order.count(), 1);
    assert.equal((await inv(variant.id))!.reserved, 1);
  });

  test("Idempotency-Key replays the original response", async () => {
    const { c, address } = await customerWithCart({ qty: 1 });
    const key = "checkout-key-12345";
    const first = await c.post("/api/orders", { addressId: address.id, paymentMethod: "COD" }, { "idempotency-key": key });
    const second = await c.post("/api/orders", { addressId: address.id, paymentMethod: "COD" }, { "idempotency-key": key });
    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    assert.equal(first.body.order.id, second.body.order.id);
    assert.equal(await prisma.order.count(), 1);
  });

  test("customer cancel releases stock exactly once", async () => {
    const { c, address, variant } = await customerWithCart({ qty: 2 });
    const order = (await c.post("/api/orders", { addressId: address.id, paymentMethod: "COD" })).body.order;
    const results = await Promise.all([1, 2].map(() => c.post(`/api/orders/${order.id}/cancel`)));
    assert.equal(results.filter((r) => r.status === 200).length, 1);
    const stock = await inv(variant.id);
    assert.equal(stock!.stock, 10);
    assert.equal(stock!.reserved, 0);
  });
});

describe("payments", () => {
  async function pendingOnlineOrder() {
    const ctx = await customerWithCart({ price: "250.00", qty: 2 }); // 500.00, free shipping
    const order = (await ctx.c.post("/api/orders", { addressId: ctx.address.id, paymentMethod: "RAZORPAY" })).body.order;
    return { ...ctx, order };
  }

  test("payment amount comes from the database, not the client", async () => {
    const { c, order } = await pendingOnlineOrder();
    const res = await c.post("/api/payments/create-order", { orderId: order.id, amount: 1 });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.payment.amount, 50000);
    const rzp = gateway.orders.get(res.body.payment.razorpayOrderId)!;
    assert.equal(rzp.amount, 50000);
    // Calling again returns the same gateway order (no duplicates).
    const again = await c.post("/api/payments/create-order", { orderId: order.id });
    assert.equal(again.body.payment.razorpayOrderId, res.body.payment.razorpayOrderId);
    assert.equal(gateway.orders.size, 1);
  });

  test("another customer cannot create, view or fail my payment (IDOR)", async () => {
    const { order } = await pendingOnlineOrder();
    const other = await createUser();
    const oc = new Client(srv.base);
    await oc.login(other.email);
    assert.equal((await oc.post("/api/payments/create-order", { orderId: order.id })).status, 404);
    assert.equal((await oc.get(`/api/payments/${order.id}`)).status, 404);
    assert.equal((await oc.post(`/api/payments/${order.id}/fail`)).status, 404);
  });

  test("a forged checkout signature does not mark the order paid", async () => {
    const { c, order } = await pendingOnlineOrder();
    const rzpId = (await c.post("/api/payments/create-order", { orderId: order.id })).body.payment.razorpayOrderId;
    const res = await c.post("/api/payments/verify", { razorpay_order_id: rzpId, razorpay_payment_id: "pay_x", razorpay_signature: "deadbeef" });
    assert.equal(res.status, 400);
    const o = await prisma.order.findUnique({ where: { id: order.id }, include: { payment: true } });
    assert.equal(o!.status, "PENDING");
    assert.equal(o!.payment!.status, "PENDING");
  });

  test("a valid signature confirms the order once (idempotent) and keeps stock reserved", async () => {
    const { c, order, variant } = await pendingOnlineOrder();
    const rzpId = (await c.post("/api/payments/create-order", { orderId: order.id })).body.payment.razorpayOrderId;
    const body = { razorpay_order_id: rzpId, razorpay_payment_id: "pay_123", razorpay_signature: razorpaySignature(rzpId, "pay_123") };
    const [a, b] = await Promise.all([c.post("/api/payments/verify", body), c.post("/api/payments/verify", body)]);
    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    const o = await prisma.order.findUnique({ where: { id: order.id }, include: { payment: true, statusHistory: true } });
    assert.equal(o!.status, "CONFIRMED");
    assert.equal(o!.payment!.status, "SUCCESS");
    assert.equal(o!.statusHistory.filter((h) => h.status === "CONFIRMED").length, 1);
    const stock = await inv(variant.id);
    assert.equal(stock!.stock, 8); // reserved once, not twice
    assert.equal(stock!.reserved, 2);
  });

  test("unsigned or forged webhooks are rejected", async () => {
    const { c, order } = await pendingOnlineOrder();
    const rzpId = (await c.post("/api/payments/create-order", { orderId: order.id })).body.payment.razorpayOrderId;
    const event = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_f", order_id: rzpId, amount: 50000 } } } });
    const forged = await fetch(`${srv.base}/api/payments/webhook`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-razorpay-signature": "0".repeat(64) },
      body: event,
    });
    assert.equal(forged.status, 400);
    const legacy = await fetch(`${srv.base}/api/payments/webhook`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ orderId: order.id, paymentId: "p", status: "SUCCESS" }),
    });
    assert.equal(legacy.status, 400);
    assert.equal((await prisma.order.findUnique({ where: { id: order.id } }))!.status, "PENDING");
  });

  test("a correctly signed webhook confirms the order; wrong amounts are refused", async () => {
    const { c, order } = await pendingOnlineOrder();
    const rzpId = (await c.post("/api/payments/create-order", { orderId: order.id })).body.payment.razorpayOrderId;

    const send = (amount: number, eventId: string) => {
      const raw = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_w", order_id: rzpId, amount } } } });
      return fetch(`${srv.base}/api/payments/webhook`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-razorpay-signature": webhookSignature(raw), "x-razorpay-event-id": eventId },
        body: raw,
      });
    };

    assert.equal((await send(100, "evt_1")).status, 200); // acknowledged but not applied
    assert.equal((await prisma.order.findUnique({ where: { id: order.id } }))!.status, "PENDING");

    assert.equal((await send(50000, "evt_2")).status, 200);
    const o = await prisma.order.findUnique({ where: { id: order.id }, include: { payment: true } });
    assert.equal(o!.status, "CONFIRMED");
    assert.equal(o!.payment!.status, "SUCCESS");

    // Duplicate delivery of the same event is a no-op.
    assert.equal((await send(50000, "evt_2")).status, 200);
  });

  test("closing the payment window cancels the unpaid order but keeps its record", async () => {
    const { c, order, variant } = await pendingOnlineOrder();
    const res = await c.post(`/api/payments/${order.id}/fail`, { reason: "user_cancelled" });
    assert.equal(res.status, 200);
    const o = await prisma.order.findUnique({ where: { id: order.id }, include: { payment: true } });
    assert.ok(o, "order must not be deleted");
    assert.equal(o!.status, "CANCELLED");
    assert.equal(o!.payment!.status, "FAILED");
    assert.equal((await inv(variant.id))!.stock, 10);
  });

  test("admins cannot manually confirm an unpaid online order", async () => {
    const { order } = await pendingOnlineOrder();
    const admin = await createUser("ADMIN");
    const ac = new Client(srv.base);
    await ac.login(admin.email);
    const res = await ac.patch(`/api/admin/orders/${order.id}/status`, { status: "CONFIRMED" });
    assert.equal(res.status, 409);
    assert.equal(res.body.code, "PAYMENT_NOT_CAPTURED");
  });

  test("unpaid reservations expire and release stock; a late payment is flagged, not lost", async () => {
    const { c, order, variant } = await pendingOnlineOrder();
    const rzpId = (await c.post("/api/payments/create-order", { orderId: order.id })).body.payment.razorpayOrderId;
    await prisma.order.update({ where: { id: order.id }, data: { createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000) } });

    const result = await expireUnpaidReservations();
    assert.equal(result.expired, 1);
    assert.equal((await prisma.order.findUnique({ where: { id: order.id } }))!.status, "CANCELLED");
    assert.equal((await inv(variant.id))!.stock, 10);

    // Payment arrives after expiry → captured and flagged for refund, order stays cancelled.
    const res = await c.post("/api/payments/verify", { razorpay_order_id: rzpId, razorpay_payment_id: "pay_late", razorpay_signature: razorpaySignature(rzpId, "pay_late") });
    assert.equal(res.status, 200);
    const flagged = await prisma.auditLog.count({ where: { action: "payment_captured_for_inactive_order" } });
    assert.equal(flagged, 1);

    // Admin refunds it.
    const admin = await createUser("ADMIN");
    const ac = new Client(srv.base);
    await ac.login(admin.email);
    const refund = await ac.post(`/api/admin/orders/${order.id}/refund`);
    assert.equal(refund.status, 200, JSON.stringify(refund.body));
    assert.equal(gateway.refunds.length, 1);
    assert.equal(gateway.refunds[0].amount, 50000);
    assert.equal((await prisma.payment.findUnique({ where: { orderId: order.id } }))!.status, "REFUNDED");
  });
});
