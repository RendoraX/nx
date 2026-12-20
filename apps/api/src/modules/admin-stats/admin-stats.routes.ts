import { Router, type NextFunction, type Request, type Response } from "express";
import { requireAdmin } from "../../middleware/auth.middleware";
import { limiters } from "../../middleware/rate-limit.middleware";
import { getOrderSummary, getOverview } from "./admin-stats.service";
import { getCustomer, listCustomers, setCustomerActive } from "./customers.service";

type Handler = (req: Request & { user?: any }, res: Response) => Promise<unknown>;
const handle = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req as any, res).catch(next);

const router = Router();

router.use(["/admin/stats", "/admin/customers"], requireAdmin, limiters.admin);

router.get("/admin/stats/overview", handle(async (req, res) => res.json({ success: true, ...(await getOverview(Number(req.query.days ?? 30))) })));

router.get(
  "/admin/customers",
  handle(async (req, res) =>
    res.json({
      success: true,
      ...(await listCustomers({
        q: req.query.q as string,
        status: req.query.status as string,
        page: Number(req.query.page),
        limit: Number(req.query.limit),
        sort: req.query.sort as string,
      })),
    }),
  ),
);
router.get("/admin/customers/:id", handle(async (req, res) => res.json({ success: true, customer: await getCustomer(String(req.params.id)) })));
router.patch(
  "/admin/customers/:id/status",
  handle(async (req, res) =>
    res.json({ success: true, customer: await setCustomerActive(req.user.id, String(req.params.id), req.body?.isActive === true) }),
  ),
);

export { getOrderSummary };
export default router;
