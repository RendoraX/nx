import { toPaise, type Paise } from "../../lib/money";

/**
 * Central pricing engine. The backend is the only authority on prices: the checkout always
 * recomputes from database prices and never reads prices or totals from the client.
 *
 * Current business rules (edit here, they apply everywhere):
 *  - Catalogue prices are GST-inclusive, so tax is reported as 0 on top of the price.
 *  - Shipping: free at or above FREE_SHIPPING_THRESHOLD, otherwise STANDARD_SHIPPING_FEE.
 *  - Discounts: a validated coupon discount (computed by the coupon engine from these same
 *    database prices) is subtracted before shipping is decided.
 */
export const FREE_SHIPPING_THRESHOLD: Paise = 500_00;
export const STANDARD_SHIPPING_FEE: Paise = 40_00;

export interface PricingLine {
  variantId: string;
  productId: string;
  categoryId?: string;
  quantity: number;
  unitPrice: unknown; // Decimal from the database
}

export interface PricingResult {
  lines: Array<PricingLine & { unitPricePaise: Paise; lineTotalPaise: Paise }>;
  subtotal: Paise;
  discount: Paise;
  tax: Paise;
  shipping: Paise;
  total: Paise;
}

export function priceOrder(lines: PricingLine[], discountPaise: Paise = 0): PricingResult {
  if (!lines.length) throw new Error("Cannot price an empty order");
  const priced = lines.map((line) => {
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 100) {
      throw new Error("Invalid quantity");
    }
    const unitPricePaise = toPaise(line.unitPrice);
    if (unitPricePaise <= 0) throw new Error("Item has no valid price");
    return { ...line, unitPricePaise, lineTotalPaise: unitPricePaise * line.quantity };
  });

  const subtotal = priced.reduce((sum, l) => sum + l.lineTotalPaise, 0);
  if (!Number.isInteger(discountPaise) || discountPaise < 0) throw new Error("Invalid discount");
  const discount = Math.min(discountPaise, subtotal);
  const tax = 0;
  const afterDiscount = subtotal - discount;
  const shipping = afterDiscount >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
  return { lines: priced, subtotal, discount, tax, shipping, total: afterDiscount + tax + shipping };
}
