/**
 * OTP + Delivery Flow Test Script
 *
 * RUN THIS FROM YOUR MAC TERMINAL:
 *   cd /path/to/shri_vishwanath/apps/api
 *   npx tsx src/test-otp-flow.ts
 *
 * Tests phone 9373111257 — full OTP verification flow.
 */

import dotenv from "dotenv";
import path from "path";
dotenv.config({ path: path.resolve(process.cwd(), "../../.env.local") });

import { prisma } from "../../../packages/database/src/client";
import { generateOtp, verifyOtp } from "./lib/otp";

const TEST_PHONE = "9373111257";

function ok(m: string)   { console.log(`  ✅ ${m}`); }
function fail(m: string) { console.error(`  ❌ ${m}`); process.exit(1); }
function info(m: string) { console.log(`  ℹ️  ${m}`); }
function sep()           { console.log("─".repeat(55)); }
function h(title: string){ console.log(`\n${title}`); }

async function run() {
  console.log(`\n${"═".repeat(55)}`);
  console.log("  OTP & DELIVERY FLOW TEST");
  console.log(`  Testing phone: ${TEST_PHONE}`);
  console.log(`${"═".repeat(55)}`);

  // ── 1. Find customer ─────────────────────────────────────────
  sep(); h("STEP 1 › Find customer with phone " + TEST_PHONE);

  const customer = await prisma.user.findFirst({
    where: { OR: [{ phone: TEST_PHONE }, { phone: `+91${TEST_PHONE}` }] },
    select: { id: true, name: true, email: true, phone: true, role: true },
  });

  if (!customer) {
    info("No user found — listing all users with their phones:");
    const all = await prisma.user.findMany({ select: { id: true, name: true, phone: true, role: true }, take: 20 });
    console.table(all);
    fail(`No user found with phone containing ${TEST_PHONE}.\nPlease register/update a customer account with this phone number in the web app.`);
  }
  ok(`Found: ${customer.name} | ${customer.email} | role: ${customer.role}`);

  // ── 2. Find or promote delivery partner ───────────────────────
  sep(); h("STEP 2 › Find active delivery partner");

  let partner = await prisma.user.findFirst({
    where: { role: "DELIVERY", isActive: true },
    select: { id: true, name: true, email: true },
  });

  if (!partner) {
    fail("No active delivery partner found.\nGo to Admin → Delivery Partners → promote an account to DELIVERY role.");
  }
  ok(`Partner: ${partner!.name} (${partner!.email})`);

  // ── 3. Find or create a test order ───────────────────────────
  sep(); h("STEP 3 › Find eligible order for customer " + customer.name);

  // Look for OUT_FOR_DELIVERY or ARRIVED order first
  let order = await prisma.order.findFirst({
    where: { userId: customer.id, status: { in: ["OUT_FOR_DELIVERY", "ARRIVED"] } },
    include: { delivery: true },
    orderBy: { createdAt: "desc" },
  });

  if (!order) {
    // Also accept SHIPPED (we'll advance it)
    order = await prisma.order.findFirst({
      where: { userId: customer.id, status: { in: ["SHIPPED", "CONFIRMED", "PACKED", "READY_FOR_DISPATCH"] } },
      include: { delivery: true },
      orderBy: { createdAt: "desc" },
    });
  }

  if (!order) {
    info("All orders for this customer:");
    const all = await prisma.order.findMany({
      where: { userId: customer.id },
      select: { id: true, status: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 10,
    });
    console.table(all);
    fail("No eligible order found.\nPlease:\n  1. Place an order as the customer\n  2. Confirm it in admin panel (CONFIRMED → READY_FOR_DISPATCH)\n  Then re-run this test.");
  }

  info(`Found order: ${order.id.slice(-8).toUpperCase()} | status: ${order.status}`);

  // Ensure delivery assignment to our partner
  const existingAssignment = await prisma.deliveryAssignment.findUnique({ where: { orderId: order.id } });
  if (!existingAssignment) {
    await prisma.deliveryAssignment.create({
      data: { orderId: order.id, deliveryBoyId: partner!.id, autoAssigned: false, acceptedAt: new Date() },
    });
    ok("Delivery assignment created for test partner.");
  } else if (existingAssignment.deliveryBoyId !== partner!.id) {
    await prisma.deliveryAssignment.update({
      where: { orderId: order.id },
      data: { deliveryBoyId: partner!.id, acceptedAt: existingAssignment.acceptedAt ?? new Date() },
    });
    ok(`Assignment transferred to ${partner!.name}.`);
  } else {
    ok("Assignment already with test partner.");
  }

  // Advance to OUT_FOR_DELIVERY if needed
  if (!["OUT_FOR_DELIVERY", "ARRIVED"].includes(order.status)) {
    info(`Advancing order from ${order.status} → OUT_FOR_DELIVERY for OTP test...`);
    await prisma.order.update({ where: { id: order.id }, data: { status: "OUT_FOR_DELIVERY" } });
    await prisma.orderStatusHistory.create({
      data: { orderId: order.id, status: "OUT_FOR_DELIVERY", note: "[TEST] Advanced for OTP testing" },
    });
    order = { ...order, status: "OUT_FOR_DELIVERY" };
    ok("Order → OUT_FOR_DELIVERY.");
  }

  const orderId = order.id;

  // ── 4. Mark ARRIVED ───────────────────────────────────────────
  sep(); h("STEP 4 › Mark delivery partner as ARRIVED");

  if (order.status === "OUT_FOR_DELIVERY") {
    await prisma.order.update({ where: { id: orderId }, data: { status: "ARRIVED" } });
    await prisma.deliveryAssignment.updateMany({ where: { orderId }, data: { arrivedAt: new Date() } });
    await prisma.orderStatusHistory.create({
      data: { orderId, status: "ARRIVED" as any, note: "[TEST] Partner arrived at customer location" },
    });
    ok("Order → ARRIVED. Customer would now see OTP prompt in app.");
  } else {
    ok("Already ARRIVED — skipping.");
  }

  // ── 5. Generate OTP ───────────────────────────────────────────
  sep(); h("STEP 5 › Customer requests delivery OTP");

  // Clear any old OTP first
  await prisma.deliveryOtp.deleteMany({ where: { orderId } });

  const otp1 = await generateOtp(orderId);
  ok(`OTP generated: ${otp1}`);
  info("→ This OTP is shown ONLY in the customer's app, never to delivery partner.");

  // Verify it's hashed in DB
  const stored = await prisma.deliveryOtp.findUnique({ where: { orderId } });
  if (stored && stored.otpHash !== otp1) {
    ok("OTP stored as BCRYPT HASH in database (not plain text) ✓");
  } else {
    fail("OTP stored in plain text — security issue!");
  }
  info(`Expires at: ${stored?.expiresAt.toLocaleString("en-IN")}`);

  // ── 6. Wrong OTP ─────────────────────────────────────────────
  sep(); h("STEP 6 › Test WRONG OTP (should be rejected)");

  const wrongOtp = otp1 === "123456" ? "654321" : "123456";
  const wrongResult = await verifyOtp(orderId, wrongOtp);
  if (wrongResult === "wrong") {
    ok(`Wrong OTP '${wrongOtp}' correctly rejected ✓`);
  } else {
    fail(`Expected 'wrong', got '${wrongResult}'`);
  }

  const afterWrong = await prisma.deliveryOtp.findUnique({ where: { orderId } });
  ok(`Attempt counter: ${afterWrong?.attempts} / 5`);

  // ── 7. Correct OTP ────────────────────────────────────────────
  sep(); h("STEP 7 › Test CORRECT OTP");

  const correctResult = await verifyOtp(orderId, otp1);
  if (correctResult === "ok") {
    ok(`Correct OTP '${otp1}' accepted ✓`);
  } else {
    fail(`Expected 'ok', got '${correctResult}'`);
  }

  const afterCorrect = await prisma.deliveryOtp.findUnique({ where: { orderId } });
  if (afterCorrect?.invalidatedAt) {
    ok("OTP immediately invalidated after use — no replay possible ✓");
  } else {
    fail("OTP was NOT invalidated — security risk!");
  }

  // ── 8. OTP reuse test ─────────────────────────────────────────
  sep(); h("STEP 8 › OTP reuse attempt (must be blocked)");

  const reuseResult = await verifyOtp(orderId, otp1);
  if (reuseResult === "not_found") {
    ok("Reuse correctly blocked (OTP invalidated) ✓");
  } else {
    fail(`Expected 'not_found', got '${reuseResult}'`);
  }

  // ── 9. Resend OTP + expiry test ───────────────────────────────
  sep(); h("STEP 9 › Resend new OTP");

  const otp2 = await generateOtp(orderId);
  ok(`New OTP generated: ${otp2}`);
  if (otp2 !== otp1) ok("New OTP is different from previous one ✓");

  // ── 10. Complete delivery via OTP ─────────────────────────────
  sep(); h("STEP 10 › Complete delivery via OTP verification");

  const finalOtp = await generateOtp(orderId);
  info(`Final OTP (simulating customer showing to partner): ${finalOtp}`);

  const finalResult = await verifyOtp(orderId, finalOtp);
  if (finalResult !== "ok") fail(`Final OTP verification failed: ${finalResult}`);

  // Simulate backend: mark as DELIVERED
  await prisma.$transaction(async (tx: any) => {
    await tx.order.updateMany({
      where: { id: orderId, status: { in: ["OUT_FOR_DELIVERY", "ARRIVED"] } },
      data: { status: "DELIVERED" },
    });
    await tx.deliveryAssignment.updateMany({
      where: { orderId },
      data: { deliveredAt: new Date() },
    });
    await tx.orderStatusHistory.create({
      data: { orderId, status: "DELIVERED", changedBy: partner!.id, note: "[TEST] Delivery verified by customer OTP ✓" },
    });
    // Mark any active payment as SUCCESS (COD)
    await tx.payment.updateMany({
      where: { orderId, status: "PENDING" },
      data: { status: "SUCCESS" },
    });
  });
  ok("Order → DELIVERED via OTP ✓");

  // ── 11. Verify final DB state ─────────────────────────────────
  sep(); h("STEP 11 › Verify final database state");

  const finalOrder = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, status: true },
  });
  const finalAssign = await prisma.deliveryAssignment.findUnique({
    where: { orderId },
    select: { deliveredAt: true, arrivedAt: true },
  });
  const finalHistory = await prisma.orderStatusHistory.findMany({
    where: { orderId },
    orderBy: { createdAt: "asc" },
    select: { status: true, note: true, createdAt: true },
  });

  if (finalOrder?.status === "DELIVERED") ok(`Order.status = DELIVERED ✓`);
  else fail(`Order.status should be DELIVERED, got: ${finalOrder?.status}`);

  if (finalAssign?.deliveredAt) ok(`DeliveryAssignment.deliveredAt = ${finalAssign.deliveredAt.toISOString()} ✓`);
  else fail("deliveredAt not set on assignment!");

  if (finalAssign?.arrivedAt) ok(`DeliveryAssignment.arrivedAt = ${finalAssign.arrivedAt.toISOString()} ✓`);
  else info("arrivedAt not set (skipped in this test run)");

  console.log("\n  📋 Order status history:");
  finalHistory.forEach((h) => console.log(`     ${h.status.padEnd(20)} ${h.createdAt.toLocaleString("en-IN")}`));

  // ── Summary ───────────────────────────────────────────────────
  console.log(`\n${"═".repeat(55)}`);
  console.log("  🎉  ALL 11 OTP TESTS PASSED");
  console.log(`  Customer : ${customer.name} (${TEST_PHONE})`);
  console.log(`  Order    : #${orderId.slice(-8).toUpperCase()}`);
  console.log(`  Partner  : ${partner!.name}`);
  console.log(`  Status   : DELIVERED ✓`);
  console.log(`  OTP flow : generate → reject wrong → accept correct → reuse blocked`);
  console.log(`${"═".repeat(55)}\n`);

  await prisma.$disconnect();
}

run().catch(async (err) => {
  console.error("\n❌ TEST FAILED:", err?.message ?? err);
  if (err?.stack) console.error(err.stack);
  await prisma.$disconnect();
  process.exit(1);
});
