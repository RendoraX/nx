import { z } from "zod";

const money = z.coerce.number().min(0).max(10_000_000);
const optionalMoney = z.union([money, z.null()]).optional();
const optionalLimit = z.union([z.coerce.number().int().min(1).max(10_000_000), z.null()]).optional();

const base = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{3,32}$/, "Code must be 3–32 letters, digits, - or _"),
  name: z.string().trim().min(1, "Name is required").max(120),
  description: z.union([z.string().trim().max(1000), z.null()]).optional(),
  discountType: z.enum(["PERCENTAGE", "FIXED"]),
  value: z.coerce.number().positive("Discount value must be greater than 0"),
  minOrderAmount: optionalMoney,
  maxDiscountAmount: optionalMoney,
  startsAt: z.coerce.date(),
  expiresAt: z.coerce.date(),
  usageLimit: optionalLimit,
  perCustomerLimit: optionalLimit,
  isActive: z.boolean().optional(),
  scope: z.enum(["ALL", "PRODUCTS", "CATEGORIES"]).default("ALL"),
  productIds: z.array(z.string().min(1)).max(500).optional(),
  categoryIds: z.array(z.string().min(1)).max(200).optional(),
});

function refine<T extends z.ZodTypeAny>(schema: T) {
  return schema.superRefine((d: any, ctx) => {
    if (d.discountType === "PERCENTAGE" && d.value != null && (d.value > 100 || !Number.isInteger(d.value))) {
      ctx.addIssue({ code: "custom", path: ["value"], message: "Percentage must be a whole number between 1 and 100" });
    }
    if (d.startsAt && d.expiresAt && d.expiresAt <= d.startsAt) {
      ctx.addIssue({ code: "custom", path: ["expiresAt"], message: "Expiry must be after the start date" });
    }
    if (d.scope === "PRODUCTS" && !(d.productIds?.length)) {
      ctx.addIssue({ code: "custom", path: ["productIds"], message: "Choose at least one product" });
    }
    if (d.scope === "CATEGORIES" && !(d.categoryIds?.length)) {
      ctx.addIssue({ code: "custom", path: ["categoryIds"], message: "Choose at least one category" });
    }
  });
}

export const createCouponSchema = refine(base);
export const updateCouponSchema = refine(base);
export type CouponInput = z.infer<typeof base>;
