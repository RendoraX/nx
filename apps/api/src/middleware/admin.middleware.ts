// Kept for existing imports. Admin access is now decided from the database role of the
// authenticated session (see requireRole in auth.middleware.ts), never from a refresh token
// or an unverified token claim.
export { requireAdmin as adminMiddleware } from "./auth.middleware";
