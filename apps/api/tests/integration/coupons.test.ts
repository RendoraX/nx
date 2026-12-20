import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { Client, createAddress, createProduct, createUser, prisma, resetDatabase, shutdown, startServer } from "./helpers";

let srv: Awaited<ReturnType<typeof startServer>>;
let admin: Client;

before(async () => {
  srv = await startServer();
});
after(async () => {
  await srv.close();
  await shutdown();
});
beforeEach(async () => {
  await resetDatabase();
  const a = await createUser("ADMIN");
  admin = new Client(srv.base);
  await admin.login(a.email);
});

const day = 24 * 3600 * 1000;
function couponBody(over: Record<string, unknown> = {}) {
  return {
    code: "SAVE10",
    name: "Save 10%",
    description: "Ten percent off",
    discountType: "PERCENTAGE",
    value: 10,
    startsAt: new Date(Date.now() - day).toISOString(),
    expiresAt: new Date(Date.now() + 7 * day).toISOString(),
    scope: "ALL",
    ...over,
  };
}

async function shopper(price = "200.00", qty = 3, stock = 50) {
  const u = await createUser();
  const addr = await createAddress(u.id);
  const p = await createProduct({ price, stock });
  const c = new Client(srv.base);
  await c.login(u.email);
  assert.equal((await c.post("/api/cart/items", { variantId: p.variant.id, quantity: qty })).status, 200);
  return { u, addr, c, ...p };
}

describe("admin coupon management", () => {
  test("create, list with status, edit, deactivate and delete", async () => {
    const created = await admin.post("/api/admin/coupons", couponBody({ code: "save10" }));
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal(created.body.coupon.code, "SAVE10");
    assert.equal(created.body.coupon.status, "ACTIVE");

    await admin.post("/api/admin/coupons", couponBody({ code: "LATER", startsAt: new Date(Date.now() + day).toISOString() }));
    await admin.post("/api/admin/coupons", couponBody({ code: "OLD", startsAt: new Date(Date.now() - 9 * day).toISOString(), expiresAt: new Date(Date.now() - day).toISOString() }));
    const list = await admin.get("/api/admin/coupons");
    const status = Object.fromEntries(list.body.coupons.map((c: any) => [c.code, c.status]));
    assert.deepEqual(status, { SAVE10: "ACTIVE", LATER: "SCHEDULED", OLD: "EXPIRED" });
    assert.equal((await admin.get("/api/admin/coupons?status=SCHEDULED")).body.coupons.length, 1);

    const id = created.body.coupon.id;
    const edited = await admin.request("PUT", `/api/admin/coupons/${id}`, couponBody({ code: "SAVE15", value: 15, maxDiscountAmount: 50 }));
    assert.equal(edited.status, 200);
    assert.equal(edited.body.coupon.value, 15);
    assert.equal(edited.body.coupon.maxDiscountAmount, 50);

    const off = await admin.patch(`/api/admin/coupons/${id}/status`, { isActive: false });
    assert.equal(off.body.coupon.status, "DISABLED");
    assert.equal((await admin.delete(`/api/admin/coupons/${id}`)).status, 200);
    assert.equal(await prisma.coupon.count({ where: { id } }), 0);
  });

  test("invalid coupons are rejected by the server", async () => {
    const cases = [
      couponBody({ value: 150 }),
      couponBody({ code: "a" }),
      couponBody({ expiresAt: new Date(Date.now() - 2 * day).toISOString() }),
      couponBody({ scope: "PRODUCTS", productIds: [] }),
      couponBody({ scope: "CATEGORIES", categoryIds: ["does-not-exist"] }),
      couponBody({ discountType: "FIXED", value: -5 }),
    ];
    for (const body of cases) {
      const r = await admin.post("/api/admin/coupons", body);
      assert.equal(r.status, 400, JSON.stringify(body));
    }
    await admin.post("/api/admin/coupons", couponBody());
    assert.equal((await admin.post("/api/admin/coupons", couponBody())).status, 409);
  });

  test("customers cannot manage coupons", async () => {
    const u = await createUser();
    const c = new Client(srv.base);
    await c.login(u.email);
    assert.equal((await c.post("/api/admin/coupons", couponBody())).status, 403);
    assert.equal((await c.get("/api/admin/coupons")).status, 403);
  });
});

describe("coupons at checkout", () => {
  test("percentage coupon with cap is applied by the server and recorded on the order", async () => {
    await admin.post("/api/admin/coupons", couponBody({ value: 20, maxDiscountAmount: 100 }));
    const s = await shopper("200.00", 3); // 600 → 20% = 120, capped at 100

    const preview = await s.c.post("/api/coupons/validate", { code: "save10" });
    assert.equal(preview.status, 200);
    assert.equal(preview.body.coupon.discount, 100);

    const res = await s.c.post("/api/orders", { addressId: s.addr.id, paymentMethod: "COD", couponCode: "SAVE10", discount: 599, totalAmount: 1 });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const o = await prisma.order.findUnique({ where: { id: res.body.order.id }, include: { payment: true, couponRedemption: true } });
    assert.equal(o!.subtotal.toString(), "600");
    assert.equal(o!.discountAmount.toString(), "100");
    assert.equal(o!.shippingAmount.toString(), "0"); // 500 after discount → free shipping
    assert.equal(o!.totalAmount.toString(), "500");
    assert.equal(o!.payment!.amount.toString(), "500");
    assert.equal(o!.couponCode, "SAVE10");
    assert.ok(o!.couponRedemption);
    assert.equal((await prisma.coupon.findUnique({ where: { code: "SAVE10" } }))!.usedCount, 1);
  });

  test("fixed coupon, minimum order value and shipping after discount", async () => {
    await admin.post("/api/admin/coupons", couponBody({ code: "FLAT50", discountType: "FIXED", value: 50, minOrderAmount: 500 }));
    const small = await shopper("100.00", 2);
    const r1 = await small.c.post("/api/coupons/validate", { code: "FLAT50" });
    assert.equal(r1.status, 400);
    assert.equal(r1.body.code, "COUPON_MIN_ORDER");

    const big = await shopper("260.00", 2); // 520 - 50 = 470 → shipping 40
    const res = await big.c.post("/api/orders", { addressId: big.addr.id, paymentMethod: "COD", couponCode: "FLAT50" });
    assert.equal(res.status, 201);
    assert.equal(res.body.order.totalAmount, "510");
  });

  test("expired, scheduled, disabled and unknown coupons are refused at checkout", async () => {
    await admin.post("/api/admin/coupons", couponBody({ code: "OLD", startsAt: new Date(Date.now() - 9 * day).toISOString(), expiresAt: new Date(Date.now() - day).toISOString() }));
    await admin.post("/api/admin/coupons", couponBody({ code: "LATER", startsAt: new Date(Date.now() + day).toISOString() }));
    await admin.post("/api/admin/coupons", couponBody({ code: "OFF", isActive: false }));
    const s = await shopper();
    const codes: Record<string, string> = { OLD: "COUPON_EXPIRED", LATER: "COUPON_NOT_STARTED", OFF: "COUPON_INACTIVE", NOPE: "COUPON_NOT_FOUND" };
    for (const [code, reason] of Object.entries(codes)) {
      const r = await s.c.post("/api/orders", { addressId: s.addr.id, paymentMethod: "COD", couponCode: code });
      assert.equal(r.status, 400, code);
      assert.equal(r.body.code, reason, code);
    }
    // Nothing was created and the cart is intact.
    assert.equal(await prisma.order.count(), 0);
    assert.equal(await prisma.cartItem.count(), 1);
  });

  test("product-scoped coupon only discounts eligible items", async () => {
    const s = await shopper("300.00", 1);
    const other = await createProduct({ price: "100.00", stock: 10 });
    await s.c.post("/api/cart/items", { variantId: other.variant.id, quantity: 1 });
    await admin.post("/api/admin/coupons", couponBody({ code: "ONLYP", value: 50, scope: "PRODUCTS", productIds: [other.product.id] }));
    const r = await s.c.post("/api/coupons/validate", { code: "ONLYP" });
    assert.equal(r.body.coupon.discount, 50); // 50% of the 100 item only

    await admin.post("/api/admin/coupons", couponBody({ code: "WRONGCAT", value: 10, scope: "CATEGORIES", categoryIds: [(await createProduct()).product.categoryId] }));
    const r2 = await s.c.post("/api/coupons/validate", { code: "WRONGCAT" });
    assert.equal(r2.body.code, "COUPON_NOT_APPLICABLE");
  });

  test("usage limit holds under concurrent checkouts and per-customer limit is enforced", async () => {
    await admin.post("/api/admin/coupons", couponBody({ code: "FIRST3", usageLimit: 3, perCustomerLimit: 1 }));
    const shoppers = await Promise.all(Array.from({ length: 6 }, () => shopper("100.00", 1)));
    const results = await Promise.all(shoppers.map((s) => s.c.post("/api/orders", { addressId: s.addr.id, paymentMethod: "COD", couponCode: "FIRST3" })));
    assert.equal(results.filter((r) => r.status === 201).length, 3);
    assert.ok(results.filter((r) => r.status !== 201).every((r) => r.body.code === "COUPON_EXHAUSTED"));
    assert.equal((await prisma.coupon.findUnique({ where: { code: "FIRST3" } }))!.usedCount, 3);

    // Per-customer: a winner tries again.
    await admin.post("/api/admin/coupons", couponBody({ code: "ONCE", perCustomerLimit: 1 }));
    const s = shoppers[0];
    const p = await createProduct({ price: "100.00" });
    await s.c.post("/api/cart/items", { variantId: p.variant.id, quantity: 1 });
    assert.equal((await s.c.post("/api/orders", { addressId: s.addr.id, paymentMethod: "COD", couponCode: "ONCE" })).status, 201);
    await s.c.post("/api/cart/items", { variantId: p.variant.id, quantity: 1 });
    const again = await s.c.post("/api/orders", { addressId: s.addr.id, paymentMethod: "COD", couponCode: "ONCE" });
    assert.equal(again.body.code, "COUPON_CUSTOMER_LIMIT");
  });

  test("cancelling an order gives the coupon use back; used coupons cannot be deleted", async () => {
    await admin.post("/api/admin/coupons", couponBody({ code: "BACK", usageLimit: 1 }));
    const s = await shopper();
    const order = (await s.c.post("/api/orders", { addressId: s.addr.id, paymentMethod: "COD", couponCode: "BACK" })).body.order;
    const coupon = await prisma.coupon.findUnique({ where: { code: "BACK" } });
    assert.equal((await admin.delete(`/api/admin/coupons/${coupon!.id}`)).status, 409);

    assert.equal((await s.c.post(`/api/orders/${order.id}/cancel`)).status, 200);
    assert.equal((await prisma.coupon.findUnique({ where: { code: "BACK" } }))!.usedCount, 0);
    assert.equal(await prisma.couponRedemption.count(), 0);
    assert.equal((await prisma.order.findUnique({ where: { id: order.id } }))!.couponCode, "BACK"); // snapshot kept
  });
});
