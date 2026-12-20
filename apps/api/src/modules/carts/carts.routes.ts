import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { limiters } from "../../middleware/rate-limit.middleware";
import {
  addToCartEndpoint,
  clearCartEndpoint,
  getCartEndpoint,
  removeCartItemEndpoint,
  updateCartItemEndpoint,
} from "./carts.controller";

const router = Router();

//get all cart items
router.get("/cart", authMiddleware, getCartEndpoint);
//create cart if not present and add items in it
router.post("/cart/items", authMiddleware, limiters.cart, addToCartEndpoint);
// update the quantity 
router.patch("/cart/items/:id", authMiddleware, limiters.cart, updateCartItemEndpoint);
//delete the cart items
router.delete("/cart/items/:id", authMiddleware, limiters.cart, removeCartItemEndpoint);
//clear the cart and delete the item from cart
router.delete("/cart", authMiddleware, limiters.cart, clearCartEndpoint);

export default router;
