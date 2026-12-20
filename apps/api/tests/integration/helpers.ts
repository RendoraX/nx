/**
 * Integration-test harness: boots the real Express app against a real PostgreSQL + Redis
 * (configured in the repo-root .env.local / environment) and talks to it over HTTP.
 *
 * Requirements: DATABASE_URL pointing at a THROWAWAY database (tables are truncated),
 * REDIS_URL, JWT secrets, RAZORPAY_KEY_SECRET / RAZORPAY_WEBHOOK_SECRET (any test values),
 * EMAIL_TRANSPORT=log, CORS_ORIGINS including http://localhost:3000.
 */
import dotenv from "dotenv";
import path from "path";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";

dotenv.config({ path: path.resolve(process.cwd(), "../../.env.local") });
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = process.env.LOG_LEVEL ?? "error";
process.env.EMAIL_TRANSPORT = "log";
process.env.RATE_LIMIT_DISABLED = "true";
process.env.SHUTDOWN_DRAIN_MS = "0";

if (!/test/i.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("Refusing to run integration tests: DATABASE_URL must point at a *test* database.");
}

const { createApp } = await import("../../src/app");
const { prisma } = await import("../../../../packages/database/src/client");
const { hashPassword } = await import("../../../../packages/auth/src/password");
const { getRedis, closeRedis, warmUpRedis } = await import("../../src/lib/redis");
await warmUpRedis();
const { setPaymentGatewayForTests } = await import("../../src/utils/payment/rzr");

export { prisma };
export const ORIGIN = "http://localhost:3000";

export async function startServer() {
  const app = createApp();
  const server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    base,
    async close() {
      await new Promise((r) => server.close(r));
    },
  };
}

export async function resetDatabase() {
  const tables = [
    "CouponRedemption", "CouponProduct", "CouponCategory", "Coupon",
    "OrderStatusHistory", "DeliveryAssignment", "Payment", "OrderItem", "Order", "CartItem", "Cart",
    "WishlistItem", "Wishlist", "TemplateItem", "RitualTemplate", "Review", "Inventory", "ProductImage",
    "ProductVariant", "Product", "Category", "Address", "Notification", "AuditLog", "Session",
    "verificationToken", "User",
  ];
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t}"`).join(", ")} CASCADE`);
  const redis = await getRedis(2000);
  if (!redis) throw new Error("Redis is required for integration tests");
  await redis.flushDb();
}

export async function shutdown() {
  setPaymentGatewayForTests(null);
  await prisma.$disconnect();
  await closeRedis();
}

let seq = 0;
const PASSWORD = "Correct-Horse-9";

export async function createUser(role: "USER" | "ADMIN" | "DELIVERY" | "SUPER_ADMIN" = "USER", overrides: Record<string, unknown> = {}) {
  seq += 1;
  const email = `${role.toLowerCase()}${seq}-${crypto.randomBytes(3).toString("hex")}@example.test`;
  const user = await prisma.user.create({
    data: {
      name: `${role} ${seq}`,
      email,
      password: await hashPassword(PASSWORD),
      role,
      isVerified: true,
      ...overrides,
    } as any,
  });
  return { ...user, plainPassword: PASSWORD };
}

export async function createAddress(userId: string) {
  return prisma.address.create({
    data: { userId, fullName: "Test Customer", phone: "9999999999", line1: "1 Test Street", postalCode: "411001", isDefault: true },
  });
}

export async function createProduct(opts: { price?: string; stock?: number; isActive?: boolean } = {}) {
  seq += 1;
  const category = await prisma.category.create({ data: { name: `Cat ${seq}`, slug: `cat-${seq}-${crypto.randomUUID()}` } });
  const product = await prisma.product.create({
    data: {
      name: `Product ${seq}`,
      slug: `product-${seq}-${crypto.randomUUID()}`,
      description: "Test product",
      price: opts.price ?? "199.99",
      sku: `SKU-${seq}-${crypto.randomUUID()}`,
      isActive: opts.isActive ?? true,
      categoryId: category.id,
    },
  });
  const variant = await prisma.productVariant.create({
    data: { productId: product.id, size: "100g", sku: `VSKU-${seq}-${crypto.randomUUID()}`, price: opts.price ?? "199.99" },
  });
  const inventory = await prisma.inventory.create({ data: { variantId: variant.id, stock: opts.stock ?? 10 } });
  await prisma.product.update({ where: { id: product.id }, data: { inventoryId: inventory.id } });
  return { product, variant, inventory };
}

/** Minimal cookie-aware HTTP client that behaves like a browser on the allowed origin. */
export class Client {
  cookies = new Map<string, string>();
  constructor(
    private base: string,
    public origin: string | null = ORIGIN,
  ) {}

  async request(method: string, url: string, body?: unknown, headers: Record<string, string> = {}) {
    const h: Record<string, string> = { ...headers };
    if (body !== undefined) h["content-type"] = "application/json";
    if (this.origin) h["origin"] = this.origin;
    if (this.cookies.size) h["cookie"] = [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
    const res = await fetch(this.base + url, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const sc of res.headers.getSetCookie()) {
      const [pair] = sc.split(";");
      const idx = pair.indexOf("=");
      const name = pair.slice(0, idx);
      const value = pair.slice(idx + 1);
      if (!value || /expires=Thu, 01 Jan 1970/i.test(sc)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = text;
    }
    return { status: res.status, body: json, headers: res.headers };
  }
  get = (url: string, headers?: Record<string, string>) => this.request("GET", url, undefined, headers);
  post = (url: string, body?: unknown, headers?: Record<string, string>) => this.request("POST", url, body ?? {}, headers);
  patch = (url: string, body?: unknown) => this.request("PATCH", url, body ?? {});
  put = (url: string, body?: unknown) => this.request("PUT", url, body ?? {});
  delete = (url: string) => this.request("DELETE", url);

  async login(email: string, password = PASSWORD) {
    const res = await this.post("/api/auth/login", { email, password });
    if (res.status !== 200) throw new Error(`login failed: ${res.status} ${JSON.stringify(res.body)}`);
    return res;
  }
}

export function razorpaySignature(orderId: string, paymentId: string) {
  return crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!).update(`${orderId}|${paymentId}`).digest("hex");
}

export function webhookSignature(raw: string) {
  return crypto.createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET!).update(raw).digest("hex");
}

/** In-memory stand-in for Razorpay so tests never hit the network. */
export function installFakeGateway() {
  const orders = new Map<string, { amount: number; receipt: string }>();
  const refunds: Array<{ paymentId: string; amount?: number }> = [];
  let n = 0;
  setPaymentGatewayForTests({
    orders: {
      async create(p) {
        n += 1;
        const id = `order_test_${n}_${crypto.randomBytes(4).toString("hex")}`;
        orders.set(id, { amount: p.amount, receipt: p.receipt });
        return { id, amount: p.amount };
      },
      async fetchPayments(orderId) {
        const o = orders.get(orderId);
        return { items: o ? [{ id: `pay_for_${orderId}`, status: "captured", amount: o.amount }] : [] };
      },
    },
    payments: {
      async refund(paymentId, params) {
        refunds.push({ paymentId, amount: params.amount });
        return { id: `rfnd_${refunds.length}` };
      },
    },
  });
  return { orders, refunds };
}
