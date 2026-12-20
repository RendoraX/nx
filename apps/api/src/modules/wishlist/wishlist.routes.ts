import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { addToWishListController, deleteItemFromWishlistController, getWishlistController } from "./wishlist.controller";

const router = Router();


router.post(
    '/wishlist/ad',
    authMiddleware,
    addToWishListController
);

router.get(
    '/wishlist/',
    authMiddleware,
    getWishlistController
);


router.delete(
    '/wishlist/:id',
    authMiddleware,
    deleteItemFromWishlistController
)

// Same, without the wishlist id in the URL (the user's own wishlist is used).
router.delete(
    '/wishlist',
    authMiddleware,
    async (req : any, res, next) => {
        try {
            const { getWishlist } = await import('./wishlist.repository');
            const list = await getWishlist({ userId: req.user.id } as any);
            if (!list) return res.status(404).json({ success: false, message: "Wishlist not found." });
            req.params.id = list.id;
            return deleteItemFromWishlistController(req, res);
        } catch (e) { next(e); }
    }
)


export default router;