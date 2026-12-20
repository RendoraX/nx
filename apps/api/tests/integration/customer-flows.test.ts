import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { Client, createAddress, createProduct, createUser, prisma, resetDatabase, shutdown, startServer } from "./helpers";

/**
 * Every API the customer website calls, exercised with the same paths and payloads the
 * screens send (apps/web/services/*). If a page in the shop breaks because of the API, one of
 * these fails.
 */

let srv: Awaited<ReturnType<typeof startServer>>;
const outbox = () => ((globalThis as any).__emailOutbox ??= []) as Array<{ to: string[]; subject: string; html: string }>;
const lastEmailTo = (email: string) => [...outbox()].reverse().find((m) => m.to.includes(email));

before(async () => {
  srv = await startServer();
});
after(async () => {
  await srv.close();
  await shutdown();
});
beforeEach(async () => {
  await resetDatabase();
  outbox().length = 0;
});

describe("account lifecycle (register → verify → login → forgot → reset)", () => {
  test("register, receive OTP by email, verify, and get signed in", async () => {
    const c = new Client(srv.base);
    const email = "new.customer@example.test";
    const reg = await c.post("/api/auth/register", { name: "New Customer", email, password: "First-Pass-123", phone: "9876543210" });
    assert.equal(reg.status, 200, JSON.stringify(reg.body));

    const mail = lastEmailTo(email);
    assert.ok(mail, "verification email sent");
    const otp = (await prisma.verificationToken.findFirst({ where: { userEmail: email } }))!.token.split(".")[0];
    assert.ok(mail!.html.includes(otp), "email contains the OTP");

    // Login before verification is refused with a clear reason.
    const early = await c.post("/api/auth/login", { email, password: "First-Pass-123" });
    assert.equal(early.status, 403);
    assert.equal(early.body.code, "EMAIL_NOT_VERIFIED");

    const resend = await c.post("/api/auth/resend-verification", { email });
    assert.equal(resend.status, 200);
    const otp2 = (await prisma.verificationToken.findFirst({ where: { userEmail: email } }))!.token.split(".")[0];

    const verified = await c.post("/api/auth/verify-email", { token: otp2, email });
    assert.equal(verified.status, 200, JSON.stringify(verified.body));
    const session = await c.get("/api/auth/session");
    assert.equal(session.body.user.email, email);
  });

  test("forgot password emails a working link; reset changes the password once", async () => {
    const u = await createUser();
    const c = new Client(srv.base);

    const forgot = await c.post("/api/auth/forgot-pass", { email: u.email });
    assert.equal(forgot.status, 200, JSON.stringify(forgot.body));
    const mail = lastEmailTo(u.email);
    assert.ok(mail, "reset email sent");
    const link = /https?:\/\/[^"'\s<>]+\/reset-password\?token=([a-f0-9]{64}\.\d{13})/.exec(mail!.html);
    assert.ok(link, "email contains a reset link to the website");
    const token = link![1];

    // Exactly what apps/web reset-password-form sends.
    const reset = await c.post("/api/auth/reset-pass", { token, password: "Brand-New-Pass-1" });
    assert.equal(reset.status, 200, JSON.stringify(reset.body));
    assert.equal(reset.body.success, true);

    assert.equal((await c.post("/api/auth/login", { email: u.email, password: u.plainPassword })).status, 401);
    assert.equal((await c.post("/api/auth/login", { email: u.email, password: "Brand-New-Pass-1" })).status, 200);

    // The link cannot be used twice.
    const again = await new Client(srv.base).post("/api/auth/reset-pass", { token, password: "Another-Pass-22" });
    assert.equal(again.status, 400);
    assert.equal(again.body.code, "RESET_INVALID");
  });

  test("reset signs out every device; bad tokens and short passwords are rejected", async () => {
    const u = await createUser();
    const device = new Client(srv.base);
    await device.login(u.email);
    await new Client(srv.base).post("/api/auth/forgot-pass", { email: u.email });
    const token = /token=([a-f0-9]{64}\.\d{13})/.exec(lastEmailTo(u.email)!.html)![1];

    const c = new Client(srv.base);
    assert.equal((await c.post("/api/auth/reset-pass", { token, password: "short" })).status, 400);
    assert.equal((await c.post("/api/auth/reset-pass", { token: "abc", password: "Long-Enough-1" })).status, 400);
    assert.equal((await c.post("/api/auth/reset-pass", { token, password: "Long-Enough-1" })).status, 200);
    assert.equal((await device.get("/api/auth/me")).status, 401);
  });

  test("expired or edited reset links are refused", async () => {
    const u = await createUser();
    await new Client(srv.base).post("/api/auth/forgot-pass", { email: u.email });
    const token = /token=([a-f0-9]{64}\.\d{13})/.exec(lastEmailTo(u.email)!.html)![1];
    const [hex] = token.split(".");
    // Extending the expiry changes the token, so it no longer matches the stored hash.
    const tampered = `${hex}.${Date.now() + 10 * 86400000}`;
    assert.equal((await new Client(srv.base).post("/api/auth/reset-pass", { token: tampered, password: "Long-Enough-1" })).body.code, "RESET_INVALID");
    const expired = `${hex}.${Date.now() - 1000}`;
    assert.equal((await new Client(srv.base).post("/api/auth/reset-pass", { token: expired, password: "Long-Enough-1" })).body.code, "RESET_EXPIRED");
  });

  test("after too many wrong codes, a resent code works", async () => {
    const c = new Client(srv.base);
    const email = "locked.out@example.test";
    await c.post("/api/auth/register", { name: "Locked Out", email, password: "First-Pass-123" });
    for (let i = 0; i < 5; i++) await c.post("/api/auth/verify-email", { email, token: "000001" });
    assert.equal(await prisma.verificationToken.count({ where: { userEmail: email } }), 0);
    assert.equal((await c.post("/api/auth/resend-verification", { email })).status, 200);
    const code = (await prisma.verificationToken.findFirst({ where: { userEmail: email } }))!.token.split(".")[0];
    assert.equal((await c.post("/api/auth/verify-email", { email, token: code })).status, 200);
  });

  test("expired email code is refused with a clear message", async () => {
    const c = new Client(srv.base);
    const email = "slow@example.test";
    await c.post("/api/auth/register", { name: "Slow Verifier", email, password: "First-Pass-123" });
    const row = (await prisma.verificationToken.findFirst({ where: { userEmail: email } }))!;
    const code = row.token.split(".")[0];
    await prisma.verificationToken.update({ where: { id: row.id }, data: { token: `${code}.${Date.now() - 1000}` } });
    const r = await c.post("/api/auth/verify-email", { email, token: code });
    assert.equal(r.status, 400);
    assert.equal(r.body.code, "OTP_EXPIRED");
  });

  test("forgot password for an unknown email looks identical and sends nothing", async () => {
    const r = await new Client(srv.base).post("/api/auth/forgot-pass", { email: "nobody@example.test" });
    assert.equal(r.status, 200);
    assert.equal(outbox().length, 0);
  });

  test("password change, sessions list, revoke one, revoke others, logout, logout everywhere", async () => {
    const u = await createUser();
    const a = new Client(srv.base);
    const b = new Client(srv.base);
    const d = new Client(srv.base);
    await a.login(u.email);
    await b.login(u.email);
    await d.login(u.email);

    const list = await a.get("/api/auth/account/sessions");
    assert.equal(list.status, 200);
    assert.equal(list.body.sessions.length, 3);
    assert.ok(!JSON.stringify(list.body).includes("refreshTokenHash"));

    const bSid = (await b.get("/api/auth/me")).body.user.currentSessionId;
    assert.equal((await a.post(`/api/auth/account/sessions/${bSid}/revoke`)).status, 200);
    assert.equal((await b.get("/api/auth/me")).status, 401);

    const others = await a.post("/api/auth/account/sessions/revoke-others");
    assert.equal(others.status, 200, JSON.stringify(others.body));
    assert.equal((await d.get("/api/auth/me")).status, 401);
    assert.equal((await a.get("/api/auth/me")).status, 200);

    const changed = await a.put("/api/auth/account/cred/update", { currentPassword: u.plainPassword, password: "Changed-Pass-77" });
    assert.equal(changed.status, 200);

    assert.equal((await a.post("/api/auth/logout")).status, 200);
    assert.equal((await a.get("/api/auth/me")).status, 401);

    const e = new Client(srv.base);
    await e.login(u.email, "Changed-Pass-77");
    assert.equal((await e.post("/api/auth/logout-all")).status, 200);
    assert.equal((await e.get("/api/auth/me")).status, 401);
  });
});

describe("shopping APIs used by the website", () => {
  test("catalogue: product list with search/filter, product by slug, related products, categories", async () => {
    const p = await createProduct({ price: "120.00" });
    await createProduct();
    const anon = new Client(srv.base);
    const list = await anon.get("/api/products?page=1&limit=12");
    assert.equal(list.status, 200);
    assert.equal(list.body.products.length, 2);
    const search = await anon.get(`/api/products?search=${encodeURIComponent(p.product.name)}`);
    assert.equal(search.body.products.length, 1);
    const byCat = await anon.get(`/api/products?categoryId=${p.product.categoryId}`);
    assert.equal(byCat.body.products.length, 1);
    const one = await anon.get(`/api/products/${p.product.slug}`);
    assert.equal(one.status, 200);
    assert.equal(one.body.product.id, p.product.id);
    assert.equal((await anon.get(`/api/products/related/${p.product.categoryId}`)).status, 200);
    const cats = await anon.get("/api/cat");
    assert.equal(cats.status, 200);
    assert.ok(cats.body.categories.length >= 2);
  });

  test("addresses: add, list, delete", async () => {
    const u = await createUser();
    const c = new Client(srv.base);
    await c.login(u.email);
    const add = await c.post("/api/account/address", { fullName: "Home", phone: "9000000000", line1: "1 Street", line2: "Area", postalCode: "411001", isDefault: true });
    assert.equal(add.status, 200, JSON.stringify(add.body));
    const list = await c.get("/api/account/addresses");
    assert.equal(list.status, 200);
    const items = list.body.addresses ?? list.body.address ?? list.body.data;
    assert.equal(items.length, 1);
    assert.equal((await c.delete(`/api/account/address/${items[0].id}/d`)).status, 200);
    const after = await c.get("/api/account/addresses");
    assert.equal((after.body.addresses ?? after.body.address ?? after.body.data).length, 0);
  });

  test("cart: add, change quantity, remove, clear", async () => {
    const u = await createUser();
    const p1 = await createProduct({ stock: 5 });
    const p2 = await createProduct({ stock: 5 });
    const c = new Client(srv.base);
    await c.login(u.email);
    assert.equal((await c.post("/api/cart/items", { variantId: p1.variant.id, quantity: 1 })).status, 200);
    const cart = await c.post("/api/cart/items", { variantId: p2.variant.id, quantity: 2 });
    assert.equal(cart.body.cart.items.length, 2);
    const item = cart.body.cart.items.find((i: any) => i.variant.id === p1.variant.id);
    assert.equal((await c.patch(`/api/cart/items/${item.id}`, { quantity: 3 })).status, 200);
    assert.equal((await c.patch(`/api/cart/items/${item.id}`, { quantity: 99 })).status, 400); // more than stock
    assert.equal((await c.delete(`/api/cart/items/${item.id}`)).status, 200);
    const now = await c.get("/api/cart");
    assert.equal(now.body.cart.items.length, 1);
    assert.equal((await c.delete("/api/cart")).status, 200);
    assert.equal((await c.get("/api/cart")).body.cart.items.length, 0);
  });

  test("wishlist: add, read, remove by id and without id", async () => {
    const u = await createUser();
    const p = await createProduct();
    const p2 = await createProduct();
    const c = new Client(srv.base);
    await c.login(u.email);
    assert.equal((await c.post("/api/wishlist/ad", { productId: p.product.id, variantId: p.variant.id })).status, 200);
    assert.equal((await c.post("/api/wishlist/ad", { productId: p2.product.id, variantId: p2.variant.id })).status, 200);
    const w = await c.get("/api/wishlist");
    assert.equal(w.status, 200);
    assert.equal(w.body.items.items.length, 2);
    const del = await c.request("DELETE", `/api/wishlist/${w.body.items.id}`, { productId: p.product.id, variantId: p.variant.id });
    assert.equal(del.status, 200, JSON.stringify(del.body));
    const del2 = await c.request("DELETE", "/api/wishlist", { productId: p2.product.id, variantId: p2.variant.id });
    assert.equal(del2.status, 200, JSON.stringify(del2.body));
    assert.equal((await c.get("/api/wishlist")).body.items.items.length, 0);
  });

  test("orders: place, list, view, cancel", async () => {
    const u = await createUser();
    const addr = await createAddress(u.id);
    const p = await createProduct({ stock: 5 });
    const c = new Client(srv.base);
    await c.login(u.email);
    await c.post("/api/cart/items", { variantId: p.variant.id, quantity: 1 });
    const placed = await c.post("/api/orders", { addressId: addr.id, paymentMethod: "COD" });
    assert.equal(placed.status, 201);
    const list = await c.get("/api/orders");
    assert.equal(list.body.orders.length, 1);
    const one = await c.get(`/api/orders/${placed.body.order.id}`);
    assert.equal(one.body.order.statusHistory.length, 1);
    assert.equal((await c.post(`/api/orders/${placed.body.order.id}/cancel`)).status, 200);
  });

  test("online checkout without Razorpay keys fails clearly before reserving stock; COD still works", async () => {
    const keep = { id: process.env.RAZORPAY_KEY_ID, secret: process.env.RAZORPAY_KEY_SECRET };
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    try {
      const u = await createUser();
      const addr = await createAddress(u.id);
      const p = await createProduct({ stock: 5 });
      const c = new Client(srv.base);
      await c.login(u.email);
      await c.post("/api/cart/items", { variantId: p.variant.id, quantity: 1 });
      const online = await c.post("/api/orders", { addressId: addr.id, paymentMethod: "ONLINE" });
      assert.equal(online.status, 503);
      assert.equal(online.body.code, "PAYMENTS_NOT_CONFIGURED");
      assert.equal((await prisma.inventory.findUnique({ where: { variantId: p.variant.id } }))!.stock, 5);
      assert.equal((await c.post("/api/orders", { addressId: addr.id, paymentMethod: "COD" })).status, 201);
    } finally {
      process.env.RAZORPAY_KEY_ID = keep.id;
      process.env.RAZORPAY_KEY_SECRET = keep.secret;
    }
  });

  test("custom kits: list, view by slug (active only), order", async () => {
    const u = await createUser();
    const addr = await createAddress(u.id);
    const p = await createProduct({ price: "50.00", stock: 10 });
    const kit = await prisma.ritualTemplate.create({
      data: {
        name: "Daily Puja Kit", slug: "daily-puja-kit", description: "Essentials", curatedBy: "Store", baseBoxPrice: "99.00",
        defaultItems: { create: [{ productId: p.product.id, variantId: p.variant.id, quantity: 1 }] },
      },
    });
    await prisma.ritualTemplate.create({ data: { name: "Hidden", slug: "hidden-kit", description: "x", curatedBy: "Store", baseBoxPrice: "10.00", isActive: false } });
    const c = new Client(srv.base);
    await c.login(u.email);
    assert.equal((await c.get("/api/custkits")).status, 200);
    const bySlug = await new Client(srv.base).get("/api/custkits/slug/daily-puja-kit");
    assert.equal(bySlug.status, 200);
    assert.equal(bySlug.body.kit.id, kit.id);
    assert.equal((await new Client(srv.base).get("/api/custkits/slug/hidden-kit")).status, 404);
    const order = await c.post("/api/custkits/order", {
      kitId: kit.id, addressId: addr.id, paymentMethod: "COD", items: [{ productId: p.product.id, variantId: p.variant.id, quantity: 2 }],
    });
    assert.equal(order.status, 201, JSON.stringify(order.body));
  });
});
