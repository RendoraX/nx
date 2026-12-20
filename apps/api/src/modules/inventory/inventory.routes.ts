import Router from 'express'
import { requireAdmin } from '../../middleware/auth.middleware';
import { limiters } from '../../middleware/rate-limit.middleware';
import { bulkUpdateInventoryEndpoint, getAllInventoryEndpoint, getInventoryHistoryEndpoint, getInventorySummaryEndpoint, updateInventoryEndpoint } from './inventory.controller';

const router = Router();

// Every inventory endpoint is admin-only.
router.use('/admin/inventory', requireAdmin, limiters.admin);

router.get(
    '/admin/inventory',
    getAllInventoryEndpoint
)

router.get(
    '/admin/inventory/summary',
    getInventorySummaryEndpoint
)

router.get(
    '/admin/inventory/history',
    getInventoryHistoryEndpoint
)

router.patch(
    '/admin/inventory/adjust',
    updateInventoryEndpoint
)

router.post(
    '/admin/inventory/bulk-adjust',
    bulkUpdateInventoryEndpoint
)

export default router