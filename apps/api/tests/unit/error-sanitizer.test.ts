import assert from "node:assert/strict";
import test from "node:test";
import { sanitizeErrorResponses } from "../../src/middleware/error.middleware";

function fakeRes() {
  const res: any = { statusCode: 200, body: undefined };
  res.status = (c: number) => ((res.statusCode = c), res);
  res.json = (b: any) => ((res.body = b), res);
  return res;
}

test("internal ORM errors are never sent to clients", () => {
  const res = fakeRes();
  const origError = console.error;
  console.error = () => undefined;
  sanitizeErrorResponses({ headers: {}, path: "/x" } as any, res, () => undefined);
  res.status(400).json({ message: "Failed", error: "\nInvalid `prisma.product.findMany()` invocation: connect ENOENT /tmp/.s.PGSQL" });
  console.error = origError;
  assert.equal(res.statusCode, 500);
  assert.equal(res.body.code, "INTERNAL_ERROR");
  assert.ok(!JSON.stringify(res.body).includes("prisma"));
});

test("normal validation messages pass through unchanged", () => {
  const res = fakeRes();
  sanitizeErrorResponses({ headers: {}, path: "/x" } as any, res, () => undefined);
  res.status(400).json({ message: "Insufficient stock" });
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.message, "Insufficient stock");
});
