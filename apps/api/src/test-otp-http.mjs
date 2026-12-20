/**
 * OTP + Delivery Flow Test — HTTP version (no tsx/prisma needed)
 * 
 * This script tests the OTP system end-to-end by calling the live API.
 * 
 * Prerequisites:
 *   1. API server must be running: cd apps/api && npm run dev
 *   2. A delivery partner account must exist
 *   3. User with phone 9373111257 must have an order in OUT_FOR_DELIVERY status
 *
 * Usage:
 *   node src/test-otp-http.mjs [API_URL]
 *   node src/test-otp-http.mjs http://localhost:4000
 */

const BASE = process.argv[2] ?? "http://localhost:4000";
const TEST_PHONE = "9373111257";

const PARTNER_EMAIL = process.env.TEST_PARTNER_EMAIL ?? "delivery@test.com";
const PARTNER_PASS  = process.env.TEST_PARTNER_PASS  ?? "password123";
const CUSTOMER_EMAIL = process.env.TEST_CUSTOMER_EMAIL ?? "";
const CUSTOMER_PASS  = process.env.TEST_CUSTOMER_PASS  ?? "";

function sep() { console.log("─".repeat(55)); }
function ok(m)   { console.log(`  ✅ ${m}`); }
function fail(m) { console.log(`  ❌ FAIL: ${m}`); process.exit(1); }
function info(m) { console.log(`  ℹ️  ${m}`); }

// Cookie jar per session
function cookieJar() {
  let jar = "";
  return {
    async fetch(url, opts = {}) {
      const res = await fetch(url, { ...opts, credentials: "include",
        headers: { "Content-Type": "application/json", Cookie: jar, ...(opts.headers ?? {}) },
      });
      const setCookie = res.headers.getSetCookie?.() ?? [];
      setCookie.forEach(c => { const [kv] = c.split(";"); jar += (jar ? "; " : "") + kv; });
      return res;
    }
  };
}

async function json(res) {
  const t = await res.text();
  try { return JSON.parse(t); } catch { return { raw: t }; }
}

async function run() {
  console.log(`\n${"═".repeat(55)}`);
  console.log("  OTP DELIVERY FLOW — HTTP TEST");
  console.log(`  API: ${BASE}  |  Phone: ${TEST_PHONE}`);
  console.log(`${"═".repeat(55)}\n`);

  // ── 1. Health check ───────────────────────────────────────
  sep();
  info("Step 1: API health check");
  const health = await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(5000) }).catch(() => null);
  if (!health?.ok) fail(`API not reachable at ${BASE}. Start it with: cd apps/api && npm run dev`);
  ok("API is up");

  // ── 2. Partner login ──────────────────────────────────────
  sep();
  info("Step 2: Delivery partner login");
  if (!PARTNER_EMAIL || !PARTNER_PASS) {
    fail("Set TEST_PARTNER_EMAIL and TEST_PARTNER_PASS env vars, e.g.:\n  TEST_PARTNER_EMAIL=x@x.com TEST_PARTNER_PASS=pass node src/test-otp-http.mjs");
  }

  const partnerSession = cookieJar();
  const loginRes = await partnerSession.fetch(`${BASE}/api/auth/login`, {
    method: "POST", body: JSON.stringify({ email: PARTNER_EMAIL, password: PARTNER_PASS }),
  });
  const loginData = await json(loginRes);
  if (!loginRes.ok) fail(`Partner login failed: ${loginData.message ?? JSON.stringify(loginData)}`);
  ok(`Partner logged in`);

  // Verify role
  const meRes = await partnerSession.fetch(`${BASE}/api/auth/me`);
  const meData = await json(meRes);
  if (meData.user?.role !== "DELIVERY") fail(`User role is ${meData.user?.role}, not DELIVERY`);
  ok(`Role: DELIVERY ✓`);

  // ── 3. Get assigned deliveries ────────────────────────────
  sep();
  info("Step 3: Get active deliveries assigned to partner");
  const delivRes = await partnerSession.fetch(`${BASE}/api/delivery/orders?scope=active`);
  const delivData = await json(delivRes);
  const deliveries = delivData.deliveries ?? [];
  info(`Active deliveries: ${deliveries.length}`);

  if (!deliveries.length) {
    fail("No active deliveries assigned to this partner.\nPlease:\n  1. Place an order as a customer\n  2. Confirm it in admin panel\n  3. Move it to OUT_FOR_DELIVERY\n  Then re-run this test.");
  }

  // Find an order in OUT_FOR_DELIVERY or ARRIVED
  const delivery = deliveries.find(d => ["OUT_FOR_DELIVERY", "ARRIVED"].includes(d.order.status))
                ?? deliveries[0];
  const orderId = delivery.orderId;
  ok(`Test order: #${orderId.slice(-8).toUpperCase()} | status: ${delivery.order.status}`);

  // ── 4. Mark arrived (if not already) ─────────────────────
  sep();
  info("Step 4: Mark 'I've Reached the Location'");

  if (delivery.order.status === "OUT_FOR_DELIVERY") {
    const arrRes = await partnerSession.fetch(`${BASE}/api/delivery/${orderId}/arrived`, { method: "PATCH", body: "{}" });
    const arrData = await json(arrRes);
    if (!arrRes.ok) fail(`markArrived failed: ${arrData.message}`);
    ok("Marked as ARRIVED ✓");
  } else {
    ok("Already ARRIVED — skipping");
  }

  // ── 5. Customer gets OTP ──────────────────────────────────
  sep();
  info("Step 5: Customer requests delivery OTP");

  if (!CUSTOMER_EMAIL) {
    info("No TEST_CUSTOMER_EMAIL set. Skipping customer OTP fetch.");
    info("Set TEST_CUSTOMER_EMAIL and TEST_CUSTOMER_PASS to test OTP generation.");
    console.log("\n⚠️  Partial test complete. Set customer credentials for full test.\n");
    process.exit(0);
  }

  const customerSession = cookieJar();
  const custLogin = await customerSession.fetch(`${BASE}/api/auth/login`, {
    method: "POST", body: JSON.stringify({ email: CUSTOMER_EMAIL, password: CUSTOMER_PASS }),
  });
  const custData = await json(custLogin);
  if (!custLogin.ok) fail(`Customer login failed: ${custData.message}`);
  ok(`Customer logged in`);

  const otpRes = await customerSession.fetch(`${BASE}/api/orders/${orderId}/delivery-otp`);
  const otpData = await json(otpRes);
  if (!otpRes.ok) fail(`OTP fetch failed: ${otpData.message}`);
  const plainOtp = otpData.otp;
  ok(`OTP received: ${plainOtp} (expires in ${otpData.expiresInMinutes} min) ✓`);

  // ── 6. Wrong OTP test ─────────────────────────────────────
  sep();
  info("Step 6: Delivery partner submits WRONG OTP");

  const wrongOtp = plainOtp === "123456" ? "654321" : "123456";
  const wrongRes = await partnerSession.fetch(`${BASE}/api/delivery/${orderId}/verify-otp`, {
    method: "PATCH", body: JSON.stringify({ otp: wrongOtp }),
  });
  const wrongData = await json(wrongRes);
  if (wrongRes.status === 400 && wrongData.code === "OTP_WRONG") {
    ok(`Wrong OTP '${wrongOtp}' correctly rejected (HTTP 400, OTP_WRONG) ✓`);
  } else {
    fail(`Expected 400 OTP_WRONG, got ${wrongRes.status}: ${JSON.stringify(wrongData)}`);
  }

  // ── 7. Correct OTP → DELIVERED ────────────────────────────
  sep();
  info("Step 7: Delivery partner submits CORRECT OTP");

  const verifyRes = await partnerSession.fetch(`${BASE}/api/delivery/${orderId}/verify-otp`, {
    method: "PATCH", body: JSON.stringify({ otp: plainOtp }),
  });
  const verifyData = await json(verifyRes);
  if (!verifyRes.ok) fail(`OTP verification failed: ${verifyData.message}`);
  ok(`OTP '${plainOtp}' verified ✓`);
  ok(`Order marked as DELIVERED ✓`);

  // ── 8. Confirm order status ───────────────────────────────
  sep();
  info("Step 8: Confirm order status via customer API");

  const orderRes = await customerSession.fetch(`${BASE}/api/orders/${orderId}`);
  const orderData = await json(orderRes);
  const finalStatus = orderData.order?.status;
  if (finalStatus === "DELIVERED") {
    ok(`Final order status: DELIVERED ✓`);
  } else {
    fail(`Order status is '${finalStatus}', expected DELIVERED`);
  }

  // ── 9. OTP reuse test ─────────────────────────────────────
  sep();
  info("Step 9: Attempt OTP reuse (should fail)");

  const reuseRes = await partnerSession.fetch(`${BASE}/api/delivery/${orderId}/verify-otp`, {
    method: "PATCH", body: JSON.stringify({ otp: plainOtp }),
  });
  const reuseData = await json(reuseRes);
  if ([404, 409, 400].includes(reuseRes.status)) {
    ok(`OTP reuse blocked (${reuseRes.status}: ${reuseData.code}) ✓`);
  } else {
    fail(`OTP reuse should be blocked, got ${reuseRes.status}`);
  }

  // ── Summary ───────────────────────────────────────────────
  console.log(`\n${"═".repeat(55)}`);
  console.log("  🎉 ALL TESTS PASSED");
  console.log(`  Order #${orderId.slice(-8).toUpperCase()} → DELIVERED`);
  console.log(`  OTP generated, verified, delivery completed ✓`);
  console.log(`${"═".repeat(55)}\n`);
}

run().catch(e => { console.error("\n❌ TEST ERROR:", e.message); process.exit(1); });
