import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { Client, createAddress, createProduct, createUser, prisma, resetDatabase, shutdown, startServer } from "./helpers";

let srv: Awaited<ReturnType<typeof startServer>>;
before(async () => {
  srv = await startServer();
});
after(async () => {
  await srv.close();
  await shutdown();
});
beforeEach(resetDatabase);

async function setup() {
  const customer = await createUser();
  const address = await createAddress(customer.id);
  const p = await createProduct({ price: "300.00", stock: 5 });
  const cc = new Client(srv.base);
  await cc.login(customer.email);
  await cc.post("/api/cart/items", { variantId: p.variant.id, quantity: 2 });
  const order = (await cc.post("/api/orders", { addressId: address.id, paymentMethod: "COD" })).body.order;

  const admin = await createUser("ADMIN");
  const ac = new Client(srv.base);
  await ac.login(admin.email);

  const riderA = await createUser("DELIVERY", { phone: "8000000001" });
  const riderB = await createUser("DELIVERY", { phone: "8000000002" });
  const ra = new Client(srv.base);
  await ra.login(riderA.email);
  const rb = new Client(srv.base);
  await rb.login(riderB.email);
  return { customer, cc, order, admin, ac, riderA, riderB, ra, rb, ...p };
}

test("full COD order lifecycle: admin confirms, assigns; rider picks up, delivers; stock and payment settle", async () => {
  const s = await setup();

  // Cannot assign before confirmation.
  assert.equal((await s.ac.patch(`/api/admin/orders/${s.order.id}/assign-delivery`, { deliveryBoyId: s.riderA.id })).status, 409);
  assert.equal((await s.ac.patch(`/api/admin/orders/${s.order.id}/status`, { status: "CONFIRMED" })).status, 200);
  // Cannot assign to a non-delivery user.
  assert.equal((await s.ac.patch(`/api/admin/orders/${s.order.id}/assign-delivery`, { deliveryBoyId: s.customer.id })).status, 400);
  assert.equal((await s.ac.patch(`/api/admin/orders/${s.order.id}/assign-delivery`, { deliveryBoyId: s.riderA.id })).status, 200);
  assert.equal((await s.ac.patch(`/api/admin/orders/${s.order.id}/status`, { status: "PACKED" })).status, 200);
  // Pickup is only possible once the order is ready for dispatch.
  assert.equal((await s.ra.patch(`/api/delivery/${s.order.id}/pickup`)).status, 409);
  assert.equal((await s.ac.patch(`/api/admin/orders/${s.order.id}/status`, { status: "READY_FOR_DISPATCH" })).status, 200);
  // Already assigned manually, so auto-assignment keeps rider A.
  assert.equal((await prisma.deliveryAssignment.findUnique({ where: { orderId: s.order.id } }))!.deliveryBoyId, s.riderA.id);

  const list = await s.ra.get("/api/delivery/orders?scope=active");
  assert.equal(list.status, 200);
  assert.equal(list.body.deliveries.length, 1);
  const d = list.body.deliveries[0];
  assert.equal(d.order.Address.phone, "9999999999");
  assert.equal(d.order.collectAmount, "600");
  assert.ok(!JSON.stringify(d).includes("@"), "rider must not see customer email");

  // Out of order step is rejected.
  assert.equal((await s.ra.patch(`/api/delivery/${s.order.id}/delivered`)).status, 409);

  assert.equal((await s.ra.patch(`/api/delivery/${s.order.id}/accept`)).status, 200);
  assert.equal((await s.ra.patch(`/api/delivery/${s.order.id}/pickup`)).status, 200);
  let stock = await prisma.inventory.findUnique({ where: { variantId: s.variant.id } });
  assert.equal(stock!.stock, 3);
  assert.equal(stock!.reserved, 0); // committed when it left the warehouse

  // Customer can no longer cancel.
  assert.equal((await s.cc.post(`/api/orders/${s.order.id}/cancel`)).status, 409);

  assert.equal((await s.ra.patch(`/api/delivery/${s.order.id}/out-for-delivery`)).status, 200);
  // Failed attempt goes back to SHIPPED with a reason, then re-attempt.
  assert.equal((await s.ra.patch(`/api/delivery/${s.order.id}/failed`, { reason: "CUSTOMER_UNAVAILABLE" })).status, 200);
  assert.equal((await s.ra.patch(`/api/delivery/${s.order.id}/out-for-delivery`)).status, 200);
  assert.equal((await s.ra.patch(`/api/delivery/${s.order.id}/delivered`)).status, 200);

  const o = await prisma.order.findUnique({ where: { id: s.order.id }, include: { payment: true, delivery: true } });
  assert.equal(o!.status, "DELIVERED");
  assert.equal(o!.payment!.status, "SUCCESS"); // cash collected
  assert.ok(o!.delivery!.pickedAt && o!.delivery!.deliveredAt);

  // Customer sees the tracking history.
  const tracked = await s.cc.get(`/api/orders/${s.order.id}`);
  assert.equal(tracked.body.order.status, "DELIVERED");
  stock = await prisma.inventory.findUnique({ where: { variantId: s.variant.id } });
  assert.equal(stock!.stock, 3);

  // The customer was emailed at each step that matters to them (sent after commit, so wait briefly).
  const { email } = (await prisma.user.findUnique({ where: { id: (await prisma.order.findUnique({ where: { id: s.order.id } }))!.userId } }))!;
  const short = s.order.id.slice(-8).toUpperCase();
  let subjects: string[] = [];
  for (let i = 0; i < 20; i++) {
    subjects = (((globalThis as any).__emailOutbox ?? []) as Array<{ to: string[]; subject: string }>)
      .filter((m) => m.to.includes(email))
      .map((m) => m.subject);
    if (subjects.some((x) => x.includes("delivered"))) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  for (const want of ["confirmed", "is on its way", "is out for delivery", "has been delivered"]) {
    assert.ok(subjects.some((x) => x.includes(short) && x.includes(want)), `customer email "${want}" sent; got ${JSON.stringify(subjects)}`);
  }
  assert.equal(subjects.filter((x) => x.includes("confirmed")).length, 1, "order confirmation sent exactly once");
});

test("a rider cannot see or update another rider's delivery", async () => {
  const s = await setup();
  await s.ac.patch(`/api/admin/orders/${s.order.id}/status`, { status: "CONFIRMED" });
  await s.ac.patch(`/api/admin/orders/${s.order.id}/assign-delivery`, { deliveryBoyId: s.riderA.id });

  assert.equal((await s.rb.get("/api/delivery/orders")).body.deliveries.length, 0);
  assert.equal((await s.rb.get(`/api/delivery/orders/${s.order.id}`)).status, 404);
  for (const step of ["accept", "pickup", "out-for-delivery", "delivered"]) {
    assert.equal((await s.rb.patch(`/api/delivery/${s.order.id}/${step}`)).status, 404, step);
  }
  assert.equal((await prisma.order.findUnique({ where: { id: s.order.id } }))!.status, "CONFIRMED");
});

test("admin cancellation before dispatch returns stock; invalid transitions are refused", async () => {
  const s = await setup();
  assert.equal((await s.ac.patch(`/api/admin/orders/${s.order.id}/status`, { status: "DELIVERED" })).status, 409);
  assert.equal((await s.ac.patch(`/api/admin/orders/${s.order.id}/status`, { status: "CONFIRMED" })).status, 200);
  assert.equal((await s.ac.patch(`/api/admin/orders/${s.order.id}/status`, { status: "CANCELLED" })).status, 200);
  assert.equal((await s.ac.patch(`/api/admin/orders/${s.order.id}/status`, { status: "CONFIRMED" })).status, 409);
  const stock = await prisma.inventory.findUnique({ where: { variantId: s.variant.id } });
  assert.equal(stock!.stock, 5);
  assert.equal(stock!.reserved, 0);

  const list = await s.ac.get("/api/admin/orders?status=CANCELLED");
  assert.equal(list.body.total, 1);
  assert.ok(!JSON.stringify(list.body).includes("password"));
});
