import assert from "node:assert/strict";
import test from "node:test";
import { percentOf, toPaise, toRupeeString } from "../../src/lib/money";
import { priceOrder } from "../../src/modules/pricing/pricing";
import { canTransition } from "../../src/modules/orders/order-lifecycle";

test("toPaise converts decimals exactly", () => {
  assert.equal(toPaise("0.1"), 10);
  assert.equal(toPaise("199.99"), 19999);
  assert.equal(toPaise("166.67"), 16667);
  assert.equal(toPaise("10"), 1000);
  assert.equal(toPaise("1.005"), 101);
  assert.equal(toPaise(0.3), 30);
});

test("toRupeeString formats paise for Decimal columns", () => {
  assert.equal(toRupeeString(43998), "439.98");
  assert.equal(toRupeeString(5), "0.05");
  assert.equal(toRupeeString(100000), "1000.00");
});

test("percentOf rounds to the paisa", () => {
  assert.equal(percentOf(9999, 10), 1000);
});

test("pricing adds shipping below the threshold and none at/above it", () => {
  const small = priceOrder([{ variantId: "v", productId: "p", quantity: 3, unitPrice: "0.10" }]);
  assert.equal(small.subtotal, 30); // no 0.30000000000000004
  assert.equal(small.shipping, 4000);
  const big = priceOrder([{ variantId: "v", productId: "p", quantity: 2, unitPrice: "250.00" }]);
  assert.equal(big.shipping, 0);
  assert.equal(big.total, 50000);
});

test("pricing rejects invalid quantities and prices", () => {
  assert.throws(() => priceOrder([]));
  assert.throws(() => priceOrder([{ variantId: "v", productId: "p", quantity: 0, unitPrice: "1" }]));
  assert.throws(() => priceOrder([{ variantId: "v", productId: "p", quantity: 1.5, unitPrice: "1" }]));
  assert.throws(() => priceOrder([{ variantId: "v", productId: "p", quantity: 1, unitPrice: "0" }]));
});

test("order lifecycle only allows forward / defined transitions", () => {
  assert.equal(canTransition("PENDING", "CONFIRMED"), true);
  assert.equal(canTransition("PENDING", "DELIVERED"), false);
  assert.equal(canTransition("SHIPPED", "CANCELLED"), false);
  assert.equal(canTransition("DELIVERED", "PENDING"), false);
  assert.equal(canTransition("CANCELLED", "CONFIRMED"), false);
  assert.equal(canTransition("OUT_FOR_DELIVERY", "SHIPPED"), true);
});
