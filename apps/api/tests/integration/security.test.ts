import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { Client, createAddress, createUser, prisma, resetDatabase, shutdown, startServer } from "./helpers";

let srv: Awaited<ReturnType<typeof startServer>>;

before(async () => {
  srv = await startServer();
});
after(async () => {
  await srv.close();
  await shutdown();
});
beforeEach(async () => {
  await resetDatabase();
  process.env.RATE_LIMIT_DISABLED = "true";
});

const ADMIN_ENDPOINTS: Array<[string, string]> = [
  ["GET", "/api/admin/users"],
  ["GET", "/api/admin/users/summary"],
  ["GET", "/api/admin/inventory"],
  ["GET", "/api/admin/inventory/summary"],
  ["PATCH", "/api/admin/inventory/adjust"],
  ["GET", "/api/admin/orders"],
  ["PATCH", "/api/admin/orders/x/status"],
  ["POST", "/api/admin/orders/x/refund"],
  ["PATCH", "/api/admin/orders/x/assign-delivery"],
  ["GET", "/api/admin/delivery-personnel"],
  ["POST", "/api/products"],
  ["DELETE", "/api/products/x"],
  ["POST", "/api/cat"],
  ["DELETE", "/api/cat/delete"],
];

describe("access control", () => {
  test("admin endpoints reject anonymous requests with 401", async () => {
    const anon = new Client(srv.base);
    for (const [method, url] of ADMIN_ENDPOINTS) {
      const res = await anon.request(method, url, method === "GET" ? undefined : {});
      assert.equal(res.status, 401, `${method} ${url} returned ${res.status}`);
    }
  });

  test("admin endpoints reject customers and delivery staff with 403", async () => {
    for (const role of ["USER", "DELIVERY"] as const) {
      const u = await createUser(role);
      const c = new Client(srv.base);
      await c.login(u.email);
      for (const [method, url] of ADMIN_ENDPOINTS) {
        const res = await c.request(method, url, method === "GET" ? undefined : {});
        assert.equal(res.status, 403, `${role} ${method} ${url} returned ${res.status}`);
      }
    }
  });

  test("delivery endpoints reject customers with 403", async () => {
    const u = await createUser("USER");
    const c = new Client(srv.base);
    await c.login(u.email);
    assert.equal((await c.get("/api/delivery/orders")).status, 403);
    assert.equal((await c.patch("/api/delivery/x/delivered")).status, 403);
  });

  test("admin can list users and no password hashes or tokens are exposed", async () => {
    const admin = await createUser("ADMIN");
    await createUser("USER");
    const c = new Client(srv.base);
    await c.login(admin.email);
    const res = await c.get("/api/admin/users");
    assert.equal(res.status, 200);
    const text = JSON.stringify(res.body);
    assert.ok(!/password|argon2|refreshTokenHash|passwordResetToken/i.test(text), "sensitive field leaked");
  });

  test("a role change in the database takes effect immediately (role is not trusted from the token)", async () => {
    const admin = await createUser("ADMIN");
    const c = new Client(srv.base);
    await c.login(admin.email);
    assert.equal((await c.get("/api/admin/users")).status, 200);
    await prisma.user.update({ where: { id: admin.id }, data: { role: "USER" } });
    assert.equal((await c.get("/api/admin/users")).status, 403);
  });

  test("a customer cannot delete another customer's address (IDOR)", async () => {
    const a = await createUser();
    const b = await createUser();
    const addrA = await createAddress(a.id);
    const cb = new Client(srv.base);
    await cb.login(b.email);
    const res = await cb.delete(`/api/account/address/${addrA.id}/d`);
    assert.notEqual(res.status, 200);
    const still = await prisma.address.findUnique({ where: { id: addrA.id } });
    assert.equal(still?.isDeleted, false);
  });
});

describe("authentication", () => {
  test("login does not reveal whether an email exists", async () => {
    const u = await createUser();
    const c = new Client(srv.base);
    const wrongPw = await c.post("/api/auth/login", { email: u.email, password: "nope-nope-nope" });
    const noUser = await c.post("/api/auth/login", { email: "ghost@example.test", password: "nope-nope-nope" });
    assert.equal(wrongPw.status, 401);
    assert.equal(noUser.status, 401);
    assert.equal(wrongPw.body.message, noUser.body.message);
    assert.equal(wrongPw.body.code, noUser.body.code);
  });

  test("auth cookies are httpOnly and the refresh cookie is scoped to /api/auth", async () => {
    const u = await createUser();
    const c = new Client(srv.base);
    const res = await c.login(u.email);
    const cookies = res.headers.getSetCookie();
    const access = cookies.find((x) => x.startsWith("accessToken="))!;
    const refresh = cookies.find((x) => x.startsWith("refreshToken="))!;
    assert.match(access, /HttpOnly/i);
    assert.match(refresh, /HttpOnly/i);
    assert.match(refresh, /Path=\/api\/auth/);
  });

  test("logout revokes the server-side session (stolen access token stops working)", async () => {
    const u = await createUser();
    const c = new Client(srv.base);
    await c.login(u.email);
    const stolen = new Map(c.cookies);
    assert.equal((await c.get("/api/auth/me")).status, 200);
    assert.equal((await c.post("/api/auth/logout")).status, 200);
    const attacker = new Client(srv.base);
    attacker.cookies = stolen;
    assert.equal((await attacker.get("/api/auth/me")).status, 401);
  });

  test("refresh token rotation detects reuse of an old refresh token and revokes the session", async () => {
    const u = await createUser();
    const c = new Client(srv.base);
    await c.login(u.email);
    const oldRefresh = c.cookies.get("refreshToken")!;

    const first = await c.post("/api/auth/rt-token");
    assert.equal(first.status, 200);
    assert.notEqual(c.cookies.get("refreshToken"), oldRefresh);

    const attacker = new Client(srv.base);
    attacker.cookies.set("refreshToken", oldRefresh);
    const replay = await attacker.post("/api/auth/rt-token");
    assert.equal(replay.status, 401);
    assert.equal(replay.body.code, "REFRESH_REUSED");

    // The legitimate user's session is revoked too (token family burned).
    assert.equal((await c.get("/api/auth/me")).status, 401);
  });

  test("refresh keeps the user's real role (admins are not downgraded)", async () => {
    const admin = await createUser("ADMIN");
    const c = new Client(srv.base);
    await c.login(admin.email);
    assert.equal((await c.post("/api/auth/rt-token")).status, 200);
    assert.equal((await c.get("/api/admin/users")).status, 200);
  });

  test("session endpoint: 200 for visitors, renews an expired access token from the refresh cookie", async () => {
    const anon = await new Client(srv.base).get("/api/auth/session");
    assert.equal(anon.status, 200);
    assert.equal(anon.body.user, null);

    const u = await createUser();
    const c = new Client(srv.base);
    await c.login(u.email);
    const live = await c.get("/api/auth/session");
    assert.equal(live.body.user.id, u.id);
    assert.ok(!JSON.stringify(live.body).includes("password"));

    // Simulate an expired access token: only the refresh cookie remains.
    c.cookies.set("accessToken", "expired.invalid.token");
    const oldRefresh = c.cookies.get("refreshToken");
    const renewed = await c.get("/api/auth/session");
    assert.equal(renewed.status, 200);
    assert.equal(renewed.body.user.id, u.id);
    assert.notEqual(c.cookies.get("refreshToken"), oldRefresh);
    assert.equal((await c.get("/api/auth/me")).status, 200);

    // Disabled accounts are not signed in.
    await prisma.user.update({ where: { id: u.id }, data: { isActive: false } });
    assert.equal((await c.get("/api/auth/session")).body.user, null);
  });

  test("email OTP is bound to the email and locks after 5 wrong attempts", async () => {
    const c = new Client(srv.base);
    const email = "newbie@example.test";
    const reg = await c.post("/api/auth/register", { name: "New Customer", email, password: "Sup3r-Secret!" });
    assert.equal(reg.status, 200);
    const row0 = await prisma.verificationToken.findFirst({ where: { userEmail: email } });
    assert.ok(row0);
    const row = { token: row0!.token.split(".")[0] };

    // Correct code but no email → rejected (cannot spray codes across all accounts).
    assert.equal((await c.post("/api/auth/verify-email", { token: row!.token })).status, 400);

    const wrong = row!.token === "000000" ? "111111" : "000000";
    for (let i = 0; i < 4; i++) {
      assert.equal((await c.post("/api/auth/verify-email", { email, token: wrong })).body.code, "OTP_INVALID");
    }
    assert.equal((await c.post("/api/auth/verify-email", { email, token: wrong })).body.code, "OTP_LOCKED");
    // Even the right code no longer works after lockout.
    assert.equal((await c.post("/api/auth/verify-email", { email, token: row!.token })).status, 400);
  });

  test("registration and forgot-password do not reveal existing accounts", async () => {
    const u = await createUser();
    const c = new Client(srv.base);
    const dupe = await c.post("/api/auth/register", { name: "Someone", email: u.email, password: "Another-Pass1" });
    const fresh = await c.post("/api/auth/register", { name: "Someone", email: "fresh@example.test", password: "Another-Pass1" });
    assert.equal(dupe.status, fresh.status);
    assert.equal(dupe.body.message, fresh.body.message);

    const known = await c.post("/api/auth/forgot-pass", { email: u.email });
    const unknown = await c.post("/api/auth/forgot-pass", { email: "nobody@example.test" });
    assert.equal(known.status, 200);
    assert.equal(unknown.status, 200);
    assert.equal(known.body.message, unknown.body.message);
  });

  test("changing password requires the current password", async () => {
    const u = await createUser();
    const c = new Client(srv.base);
    await c.login(u.email);
    const bad = await c.put("/api/auth/account/cred/update", { currentPassword: "wrong-one-123", password: "BrandNew-Pass1" });
    assert.equal(bad.status, 400);
    const ok = await c.put("/api/auth/account/cred/update", { currentPassword: u.plainPassword, password: "BrandNew-Pass1" });
    assert.equal(ok.status, 200);
  });
});

describe("CSRF, CORS, headers, rate limits", () => {
  test("cookie-authenticated state change from a foreign origin is rejected", async () => {
    const u = await createUser();
    const c = new Client(srv.base);
    await c.login(u.email);
    c.origin = "https://evil.example";
    const res = await c.post("/api/auth/logout-all");
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "CSRF_ORIGIN_REJECTED");
    c.origin = null; // no Origin and no Referer is rejected too
    assert.equal((await c.post("/api/auth/logout-all")).status, 403);
  });

  test("CORS does not allow arbitrary origins", async () => {
    const res = await fetch(`${srv.base}/api/products`, { headers: { origin: "https://evil.example" } });
    assert.equal(res.headers.get("access-control-allow-origin"), null);
    const ok = await fetch(`${srv.base}/api/products`, { headers: { origin: "http://localhost:3000" } });
    assert.equal(ok.headers.get("access-control-allow-origin"), "http://localhost:3000");
    assert.equal(ok.headers.get("access-control-allow-credentials"), "true");
  });

  test("security headers are present", async () => {
    const res = await fetch(`${srv.base}/api/health`);
    assert.match(res.headers.get("content-security-policy") ?? "", /default-src 'none'/);
    assert.match(res.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.ok(res.headers.get("referrer-policy"));
    assert.ok(res.headers.get("permissions-policy"));
    assert.ok(res.headers.get("x-request-id"));
    assert.equal(res.headers.get("x-powered-by"), null);
  });

  test("login is rate limited (shared Redis counter)", async () => {
    process.env.RATE_LIMIT_DISABLED = "false";
    const c = new Client(srv.base);
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      statuses.push((await c.post("/api/auth/login", { email: "victim@example.test", password: `guess-${i}` })).status);
    }
    assert.deepEqual(statuses.slice(0, 10), Array(10).fill(401));
    assert.equal(statuses[10], 429);
    assert.equal(statuses[11], 429);
  });

  test("oversized and malformed bodies are rejected cleanly without stack traces", async () => {
    const big = "x".repeat(200 * 1024);
    const r1 = await fetch(`${srv.base}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: big }),
    });
    assert.equal(r1.status, 413);
    const r2 = await fetch(`${srv.base}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: "{bad json" });
    assert.equal(r2.status, 400);
    assert.ok(!(await r2.text()).includes("at "), "stack trace leaked");
  });

  test("readiness reports database and redis health", async () => {
    const res = await fetch(`${srv.base}/health/ready`);
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.checks.database.status, "up");
    assert.equal(body.checks.redis.status, "up");
  });
});
