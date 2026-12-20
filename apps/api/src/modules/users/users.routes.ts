import { Router } from "express";
import { createAddressEndpoint, deleteAddressEndpoint, getAddressesEndpoint, getAllUsersEndpoint, getAllUsersSummaryEndpoint } from "./users.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { requireAdmin } from "../../middleware/auth.middleware";
import { limiters } from "../../middleware/rate-limit.middleware";

const router = Router();

//admin only router
router.get(
    '/admin/users',
    requireAdmin,
    limiters.admin,
    getAllUsersEndpoint
)

//admin only router
router.get(
    '/admin/users/summary',
    requireAdmin,
    limiters.admin,
    getAllUsersSummaryEndpoint
)



//user only route
router.post(
    '/account/address',
    authMiddleware,
    createAddressEndpoint
);

//user use
router.get(
    '/account/addresses',
    authMiddleware,
    getAddressesEndpoint
);

//user use 
router.delete(
    '/account/address/:id/d',
    authMiddleware,
    deleteAddressEndpoint
)

export default router