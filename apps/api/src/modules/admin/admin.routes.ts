import { Router } from "express";
import { adminMiddleware } from "../../middleware/admin.middleware";
import { securityHeadersMiddleware } from "../../middleware/security.middleware";
import { authMiddleware } from "../../middleware/auth.middleware";
import upload from '../../utils/multer'
import { createCustomPoojaKitEndpoint, deletePoojaKitEndpoint, getAllCustomkitEndpoint, updatePoojaKitEndpoint } from "./admin.controller";

const router = Router();

router.post(
    '/admin/custkits/',
    securityHeadersMiddleware,
    authMiddleware,
    adminMiddleware,
    upload.array('images', 10),
    createCustomPoojaKitEndpoint
);

router.get(
    '/custkits',
    securityHeadersMiddleware,
    authMiddleware,
    upload.array('images', 10),
    getAllCustomkitEndpoint
);

router.patch(
    '/admin/custkits/:id',
    securityHeadersMiddleware,
    authMiddleware,
    adminMiddleware,
    upload.array('images', 10),
    updatePoojaKitEndpoint
);

router.delete(
    '/admin/custkits/:id',
    securityHeadersMiddleware,
    authMiddleware,
    adminMiddleware,
    upload.array('images', 10),
    deletePoojaKitEndpoint
);
// Public kit page: only active kits are visible.
router.get('/custkits/slug/:slug', async (req, res, next) => {
    try {
        const { getKitBySlug } = await import('./admin.repository');
        const kit = await getKitBySlug(String(req.params.slug));
        if (!kit || !kit.isActive) return res.status(404).json({ success: false, message: "Kit not found." });
        return res.status(200).json({ success: true, kit });
    } catch (e) { next(e); }
});

export default router