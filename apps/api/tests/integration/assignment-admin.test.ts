import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { Client, createAddress, createProduct, createUser, prisma, resetDatabase, shutdown, startServer } from "./helpers";
import { assignWaitingOrders } from "../../src/modules/delivery/assignment";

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

async function confirmedOrder(price = "300.00") {
  const u = await createUser();
  const addr = await createAddress(u.id);
  const p = await createProduct({ price, stock: 20 });
  const c = new Client(srv.base);
  await c.login(u.email);
  await c.post("/api/cart/items", { variantId: p.variant.id, quantity: 1 });
  const order = (await c.post("/api/orders", { addressId: addr.id, paymentMethod: "COD" })).body.order;
  assert.equal((await admin.patch(`/api/admin/orders/${order.id}/status`, { status: "CONFIRMED" })).status, 200);
  return { order, customer: c, user: u };
}

async function partner(available = true, active = true) {
  const u = await createUser("DELIVERY", { isAvailable: available, isActive: active });
  const c = new Client(srv.base);
  if (active) await c.login(u.email);
  return { u, c };
}

const assigneeOf = async (orderId: string) => (await prisma.deliveryAssignment.findUnique({ where: { orderId } }))?.deliveryBoyId ?? null;
const ready = (orderId: string) => admin.patch(`/api/admin/orders/${orderId}/status`, { status: "READY_FOR_DISPATCH" });

describe("automatic delivery assignment", () => {
  test("ready-for-dispatch orders go to the least-busy available, active partner only", async () => {
    const busy = await partner(true);
    const idle = await partner(true);
    await partner(false); // off duty
    await partner(true, false); // deactivated
    await createUser("ADMIN");

    // Give "busy" two orders already on the road.
    for (let i = 0; i < 2; i++) {
      const { order } = await confirmedOrder();
      await admin.patch(`/api/admin/orders/${order.id}/assign-delivery`, { deliveryBoyId: busy.u.id });
      await ready(order.id);
    }
    const { order } = await confirmedOrder();
    const res = await ready(order.id);
    assert.equal(res.status, 200);
    assert.equal(await assigneeOf(order.id), idle.u.id);
    const a = await prisma.deliveryAssignment.findUnique({ where: { orderId: order.id } });
    assert.equal(a!.autoAssigned, true);
    assert.equal(await prisma.notification.count({ where: { userId: idle.u.id } }), 1);
  });

  test("workload stays balanced when many orders become ready at the same time", async () => {
    const riders = await Promise.all([partner(), partner(), partner()]);
    const orders = await Promise.all(Array.from({ length: 9 }, () => confirmedOrder()));
    const results = await Promise.all(orders.map(({ order }) => ready(order.id)));
    assert.ok(results.every((r) => r.status === 200));
    const counts = await Promise.all(riders.map((r) => prisma.deliveryAssignment.count({ where: { deliveryBoyId: r.u.id } })));
    assert.deepEqual(counts.sort(), [3, 3, 3]);
    assert.equal(await prisma.deliveryAssignment.count(), 9); // no duplicates
  });

  test("with nobody available the order waits; it is assigned when a partner comes on duty", async () => {
    const off = await partner(false);
    const { order } = await confirmedOrder();
    await ready(order.id);
    assert.equal(await assigneeOf(order.id), null);

    const summary = await admin.get("/api/admin/orders/summary");
    assert.equal(summary.body.awaitingAssignment, 1);
    const awaiting = await admin.get("/api/admin/orders?assignment=awaiting");
    assert.equal(awaiting.body.orders.length, 1);

    const on = await off.c.patch("/api/delivery/me/availability", { isAvailable: true });
    assert.equal(on.status, 200);
    assert.equal(on.body.newlyAssigned, 1);
    assert.equal(await assigneeOf(order.id), off.u.id);
  });

  test("worker safety net assigns waiting orders", async () => {
    const { order } = await confirmedOrder();
    await ready(order.id);
    await createUser("DELIVERY", { isAvailable: true });
    const r = await assignWaitingOrders();
    assert.equal(r.assigned, 1);
    assert.ok(await assigneeOf(order.id));
  });

  test("declining passes the order to another partner; deactivating a partner reassigns their unpicked orders", async () => {
    const a = await partner();
    const { order } = await confirmedOrder();
    await ready(order.id);
    assert.equal(await assigneeOf(order.id), a.u.id);

    const b = await partner();
    const declined = await a.c.patch(`/api/delivery/${order.id}/decline`, { reason: "vehicle issue" });
    assert.equal(declined.status, 200);
    assert.equal(declined.body.reassigned, true);
    assert.equal(await assigneeOf(order.id), b.u.id);

    const c = await partner();
    const off = await admin.patch(`/api/admin/delivery-partners/${b.u.id}/status`, { isActive: false });
    assert.equal(off.status, 200);
    assert.equal(off.body.partner.releasedOrders, 1);
    const now = await assigneeOf(order.id);
    assert.ok(now && now !== b.u.id && [a.u.id, c.u.id].includes(now), "reassigned to another active partner");
    // The deactivated partner is signed out and cannot log in.
    assert.equal((await b.c.get("/api/delivery/orders")).status, 401);
    assert.equal((await new Client(srv.base).post("/api/auth/login", { email: b.u.email, password: b.u.plainPassword })).status, 403);
  });

  test("manual reassignment before pickup only, to active partners only", async () => {
    const a = await partner();
    const b = await partner(false);
    const inactive = await partner(true, false);
    const { order } = await confirmedOrder();
    await ready(order.id);
    assert.equal(await assigneeOf(order.id), a.u.id);

    assert.equal((await admin.patch(`/api/admin/orders/${order.id}/assign-delivery`, { deliveryBoyId: inactive.u.id })).status, 400);
    assert.equal((await admin.patch(`/api/admin/orders/${order.id}/assign-delivery`, { deliveryBoyId: b.u.id })).status, 200);
    assert.equal(await assigneeOf(order.id), b.u.id);
    // A sees nothing now; B can pick up.
    assert.equal((await a.c.get("/api/delivery/orders")).body.deliveries.length, 0);
    assert.equal((await b.c.patch(`/api/delivery/${order.id}/pickup`)).status, 200);
    // After pickup it cannot be moved.
    assert.equal((await admin.patch(`/api/admin/orders/${order.id}/assign-delivery`, { deliveryBoyId: a.u.id })).status, 409);
  });

  test("partner dashboard scopes and profile", async () => {
    const a = await partner();
    const o1 = (await confirmedOrder()).order;
    const o2 = (await confirmedOrder()).order;
    await ready(o1.id);
    await ready(o2.id);
    assert.equal((await a.c.get("/api/delivery/orders?scope=requests")).body.deliveries.length, 2);
    await a.c.patch(`/api/delivery/${o1.id}/accept`);
    assert.equal((await a.c.get("/api/delivery/orders?scope=requests")).body.deliveries.length, 1);
    await a.c.patch(`/api/delivery/${o1.id}/pickup`);
    await a.c.patch(`/api/delivery/${o1.id}/out-for-delivery`);
    await a.c.patch(`/api/delivery/${o1.id}/delivered`);
    await admin.patch(`/api/admin/orders/${o2.id}/status`, { status: "CANCELLED" });

    assert.equal((await a.c.get("/api/delivery/orders?scope=completed")).body.deliveries.length, 1);
    assert.equal((await a.c.get("/api/delivery/orders?scope=cancelled")).body.deliveries.length, 1);
    const me = await a.c.get("/api/delivery/me");
    assert.equal(me.status, 200);
    assert.equal(me.body.profile.counts.completed, 1);
    assert.equal(me.body.profile.counts.cancelled, 1);
    assert.equal(me.body.profile.counts.deliveredToday, 1);
    assert.equal(me.body.profile.isAvailable, true);
  });
});

describe("admin management APIs", () => {
  test("overview statistics come from the database", async () => {
    await partner();
    const { order } = await confirmedOrder("300.00");
    const second = (await confirmedOrder("200.00")).order;
    await admin.patch(`/api/admin/orders/${second.id}/status`, { status: "CANCELLED" });

    const r = await admin.get("/api/admin/stats/overview?days=7");
    assert.equal(r.status, 200);
    const s = r.body;
    assert.equal(s.totals.orders, 2);
    assert.equal(s.totals.customers, 2);
    assert.equal(s.totals.deliveryPartners, 1);
    assert.equal(s.totals.products, 2);
    assert.equal(s.statusCounts.CONFIRMED, 1);
    assert.equal(s.statusCounts.CANCELLED, 1);
    assert.equal(s.totals.revenue, 0); // COD not yet collected
    assert.equal(s.range.bookedValue, 340); // 300 + 40 shipping; cancelled excluded
    assert.equal(s.series.length, 7);
    assert.equal(s.series[6].orders, 2);
    assert.equal(s.bestSellers.length, 1);
    assert.equal(s.recentOrders.length, 2);
    assert.ok(!JSON.stringify(s).includes("password"));

    // Deliver the first order: COD collected → revenue.
    const rider = await partner();
    await admin.patch(`/api/admin/orders/${order.id}/assign-delivery`, { deliveryBoyId: rider.u.id });
    await ready(order.id);
    await rider.c.patch(`/api/delivery/${order.id}/pickup`);
    await rider.c.patch(`/api/delivery/${order.id}/out-for-delivery`);
    await rider.c.patch(`/api/delivery/${order.id}/delivered`);
    const after = await admin.get("/api/admin/stats/overview?days=7");
    assert.equal(after.body.totals.revenue, 340);
    assert.equal(after.body.statusCounts.DELIVERED, 1);
  });

  test("customers: list, search, profile with orders, disable/enable", async () => {
    const { user } = await confirmedOrder();
    await createUser("USER", { name: "Zed Unique" });
    const list = await admin.get("/api/admin/customers");
    assert.equal(list.body.total, 2);
    assert.equal((await admin.get("/api/admin/customers?q=zed")).body.customers.length, 1);
    const profile = await admin.get(`/api/admin/customers/${user.id}`);
    assert.equal(profile.body.customer.orders.length, 1);
    assert.equal(profile.body.customer.stats.totalSpent, 340);
    assert.ok(!JSON.stringify(profile.body).includes("password"));

    const userClient = new Client(srv.base);
    await userClient.login(user.email);
    assert.equal((await admin.patch(`/api/admin/customers/${user.id}/status`, { isActive: false })).status, 200);
    assert.equal((await userClient.get("/api/auth/me")).status, 401);
    assert.equal((await admin.get("/api/admin/customers?status=disabled")).body.customers.length, 1);
    await admin.patch(`/api/admin/customers/${user.id}/status`, { isActive: true });
    await userClient.login(user.email);
  });

  test("partners: add from existing account (no duplicates), list and detail", async () => {
    const u = await createUser("USER");
    const added = await admin.post("/api/admin/delivery-partners", { email: u.email });
    assert.equal(added.status, 201);
    assert.equal((await prisma.user.findUnique({ where: { id: u.id } }))!.role, "DELIVERY");
    assert.equal((await admin.post("/api/admin/delivery-partners", { email: u.email })).status, 409);
    const a = await createUser("ADMIN");
    assert.equal((await admin.post("/api/admin/delivery-partners", { email: a.email })).status, 400);
    const list = await admin.get("/api/admin/delivery-partners");
    assert.equal(list.body.partners.length, 1);
    assert.equal(list.body.partners[0].counts.active, 0);
    assert.equal((await admin.get(`/api/admin/delivery-partners/${u.id}`)).status, 200);
  });

  test("products: drafts hidden from the store, admin list/update, archive when ordered", async () => {
    const draft = await createProduct({ isActive: false });
    const live = await createProduct();
    const pub = await fetch(`${srv.base}/api/products`).then((r) => r.json());
    assert.deepEqual(pub.products.map((p: any) => p.id), [live.product.id]);
    assert.equal((await fetch(`${srv.base}/api/products/${draft.product.slug}`)).status, 404);

    const adminList = await admin.get("/api/admin/products");
    assert.equal(adminList.body.products.length, 2);

    const upd = await admin.request("PUT", `/api/admin/products/${draft.product.id}`, {
      name: "Renamed",
      description: "New description",
      price: 120.5,
      sku: draft.product.sku,
      categoryId: draft.product.categoryId,
      isActive: true,
      variants: [{ id: draft.variant.id, sku: draft.variant.sku, size: "250 g", price: 120.5, stock: 33 }, { sku: `NEW-${Date.now()}`, size: "500 g", price: 220, stock: 5 }],
    });
    assert.equal(upd.status, 200, JSON.stringify(upd.body));
    assert.equal(upd.body.product.name, "Renamed");
    assert.equal(upd.body.product.variants.length, 2);
    assert.equal(upd.body.product.totalStock, 38);

    // Product with an order is archived, not deleted.
    const { order } = await confirmedOrder();
    const ordered = await prisma.orderItem.findFirst({ where: { orderId: order.id } });
    const del = await admin.delete(`/api/admin/products/${ordered!.productId}`);
    assert.equal(del.body.archived, true);
    assert.equal((await prisma.product.findUnique({ where: { id: ordered!.productId } }))!.isActive, false);
    // Never-ordered product is deleted.
    const del2 = await admin.delete(`/api/admin/products/${live.product.id}`);
    assert.equal(del2.body.archived, false);
    assert.equal(await prisma.product.count({ where: { id: live.product.id } }), 0);
  });
});
