import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";

import { runtime } from "./config/runtime";
import { requestLogger } from "../../../packages/logger/src/index";
import { requestIdMiddleware } from "./middleware/request-id.middleware";
import { csrfOriginCheck } from "./middleware/csrf.middleware";
import { limiters } from "./middleware/rate-limit.middleware";
import { errorHandler, notFoundHandler, sanitizeErrorResponses } from "./middleware/error.middleware";
import healthRoutes from "./health/health.routes";

import authRoutes from "./modules/auth/auth.routes";
import cartsRoutes from "./modules/carts/carts.routes";
import productsRoutes from "./modules/products/products.routes";
import ordersRoutes from "./modules/orders/orders.routes";
import paymentsRoutes from "./modules/payments/payments.routes";
import { webhookEndpoint } from "./modules/payments/payments.controller";
import deliveryRoutes from "./modules/delivery/delivery.routes";
import adminOrderRoutes from "./modules/admin-order/admin-order.routes";
import categoryRoutes from "./modules/categories/categories.routes";
import inventoryRoutes from "./modules/inventory/inventory.routes";
import userAdminRouter from "./modules/users/users.routes";
import adminKitRouter from "./modules/admin/admin.routes";
import customKitRouter from "./modules/customKit/cust.routes";
import wishlistRouter from "./modules/wishlist/wishlist.routes";
import couponsRouter from "./modules/coupons/coupons.routes";
import adminStatsRouter from "./modules/admin-stats/admin-stats.routes";
import notificationsRouter from "./modules/notifications/notifications.routes";
import adminProductsRouter from "./modules/products/products.admin";

export function createApp() {
  const app = express();

  // Must be set before anything reads req.ip. A hop count (not `true`) prevents clients from
  // spoofing their IP through X-Forwarded-For and dodging rate limits.
  app.set("trust proxy", runtime.trustProxyHops);
  app.disable("x-powered-by");

  app.use(requestIdMiddleware);
  app.use(requestLogger);
  app.use(sanitizeErrorResponses);

  app.use(
    helmet({
      // JSON API: nothing should ever be rendered or framed from it.
      contentSecurityPolicy: {
        useDefaults: false,
        directives: { "default-src": ["'none'"], "frame-ancestors": ["'none'"], "base-uri": ["'none'"] },
      },
      frameguard: { action: "deny" },
      crossOriginResourcePolicy: { policy: "same-site" },
      crossOriginOpenerPolicy: { policy: "same-origin" },
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
      strictTransportSecurity: runtime.isProd ? { maxAge: 63072000, includeSubDomains: true, preload: false } : false,
    }),
  );
  app.use((_req, res, next) => {
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
    next();
  });

  app.use(
    cors({
      origin(origin, cb) {
        // Non-browser clients (no Origin header) are allowed through CORS; auth still applies.
        if (!origin || runtime.corsOrigins.includes(origin)) return cb(null, true);
        return cb(null, false);
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      // Headers browsers may send on credentialed requests. Cache-Control/Pragma are sent by some HTTP
      // client libraries (e.g. axios-cache-interceptor); they are harmless request hints.
      allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key", "X-Request-Id", "Cache-Control", "Pragma", "Expires"],
      exposedHeaders: ["X-Request-Id", "RateLimit-Remaining", "Retry-After"],
      maxAge: 600,
    }),
  );

  app.use(healthRoutes);

  // Payment provider webhook: needs the raw body for HMAC verification, has no cookies,
  // and is authenticated by its signature, so it sits before the JSON parser and CSRF check.
  app.post("/api/payments/webhook", express.raw({ type: "*/*", limit: "1mb" }), webhookEndpoint);

  app.use(cookieParser());
  app.use(express.json({ limit: runtime.jsonBodyLimit }));
  app.use(express.urlencoded({ extended: false, limit: runtime.jsonBodyLimit }));

  app.use("/api", limiters.general);
  app.use("/api", csrfOriginCheck);

  // Category-specific limits (body is parsed above so login can key on email too).
  app.use("/api/auth/login", limiters.loginIp, limiters.login);
  app.use("/api/auth/register", limiters.register);
  app.use(["/api/auth/forgot-pass", "/api/auth/reset-pass"], limiters.passwordReset);
  app.use(["/api/auth/verify-email", "/api/auth/resend-verification"], limiters.verification);
  app.use("/api/auth/rt-token", limiters.refresh);
  app.use("/api/products", limiters.search);

  app.use("/api/auth", authRoutes);
  app.use("/api", cartsRoutes);
  app.use("/api", adminProductsRouter); // before productsRoutes: owns PUT /products/:id
  app.use("/api", productsRoutes);
  app.use("/api", ordersRoutes);
  app.use("/api", paymentsRoutes);
  app.use("/api", deliveryRoutes);
  app.use("/api", adminOrderRoutes);
  app.use("/api", categoryRoutes);
  app.use("/api", inventoryRoutes);
  app.use("/api", userAdminRouter);
  app.use("/api", adminKitRouter);
  app.use("/api", customKitRouter);
  app.use("/api", wishlistRouter);
  app.use("/api", couponsRouter);
  app.use("/api", adminStatsRouter);
  app.use("/api", notificationsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
