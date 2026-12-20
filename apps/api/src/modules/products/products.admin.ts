import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { prisma } from "../../../../../packages/database/src/client";
import { requireAdmin } from "../../middleware/auth.middleware";
import { limiters } from "../../middleware/rate-limit.middleware";
import { HttpError } from "../../middleware/error.middleware";
import { createAuditLog } from "../../lib/audit";
import { toPaise, toRupeeString } from "../../lib/money";
import upload from "../../utils/multer";

/**
 * Admin product management. Public catalogue endpoints only ever return active products; these
 * endpoints see everything, including drafts and archived products.
 */

type Handler = (req: Request & { user?: any }, res: Response) => Promise<unknown>;
const handle = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req as any, res).catch(next);

const fullInclude = {
  category: true,
  images: { orderBy: { position: "asc" as const } },
  variants: { include: { inventory: true }, orderBy: { createdAt: "asc" as const } },
};

function shape(p: any) {
  const variants = (p.variants ?? []).map((v: any) => {
    const [sizeValue, ...unit] = String(v.size ?? "").split(" ");
    return {
      id: v.id,
      sku: v.sku,
      size: v.size,
      sizeValue: sizeValue ?? "",
      sizeUnit: unit.join(" ") || "",
      price: Number(v.price),
      stock: v.inventory?.stock ?? 0,
      reserved: v.inventory?.reserved ?? 0,
    };
  });
  const totalStock = variants.reduce((n: number, v: any) => n + v.stock, 0);
  return {
    ...p,
    price: Number(p.price),
    comparePrice: p.comparePrice != null ? Number(p.comparePrice) : null,
    variants,
    hasVariants: variants.length > 1 || (variants[0] && variants[0].size !== "default"),
    totalStock,
    stockStatus: totalStock === 0 ? "OUT_OF_STOCK" : totalStock <= 10 ? "LOW_STOCK" : "IN_STOCK",
    status: p.isActive ? "published" : "draft",
  };
}

const variantSchema = z.object({
  id: z.string().optional(),
  sku: z.string().trim().min(1).max(64),
  sizeValue: z.union([z.string(), z.number()]).transform(String).optional(),
  sizeUnit: z.string().optional(),
  size: z.string().optional(),
  price: z.coerce.number().min(0),
  stock: z.coerce.number().int().min(0).optional(),
});

const updateSchema = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(20_000),
  price: z.coerce.number().min(0),
  comparePrice: z.union([z.coerce.number().min(0), z.null()]).optional(),
  sku: z.string().trim().min(1).max(64),
  categoryId: z.string().min(1),
  isActive: z.boolean(),
  variants: z.array(variantSchema).max(50).optional(),
  deletedVariantIds: z.array(z.string()).max(50).optional(),
});

async function list(req: Request) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
  const q = String(req.query.search ?? req.query.q ?? "").trim().slice(0, 100);
  const where: any = {};
  if (req.query.status === "active") where.isActive = true;
  if (req.query.status === "inactive") where.isActive = false;
  if (typeof req.query.categoryId === "string" && req.query.categoryId) where.categoryId = req.query.categoryId;
  if (q) where.OR = [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }, { variants: { some: { sku: { contains: q, mode: "insensitive" } } } }];
  const [rows, total] = await Promise.all([
    prisma.product.findMany({ where, include: fullInclude, orderBy: { createdAt: "desc" }, skip: (page - 1) * limit, take: limit }),
    prisma.product.count({ where }),
  ]);
  let products = rows.map(shape);
  if (req.query.stock === "out") products = products.filter((p) => p.stockStatus === "OUT_OF_STOCK");
  if (req.query.stock === "low") products = products.filter((p) => p.stockStatus === "LOW_STOCK");
  return { products, total, page, limit };
}

async function update(adminId: string, id: string, body: unknown) {
  const d = updateSchema.parse(body);
  const existing = await prisma.product.findUnique({ where: { id }, include: { variants: true } });
  if (!existing) throw new HttpError(404, "Product not found.", "NOT_FOUND");
  if (!(await prisma.category.findUnique({ where: { id: d.categoryId } }))) throw new HttpError(400, "Category not found.", "VALIDATION_ERROR");
  const clash = await prisma.product.findFirst({ where: { sku: d.sku, id: { not: id } } });
  if (clash) throw new HttpError(409, "Another product already uses this SKU.", "SKU_TAKEN");

  await prisma.$transaction(async (tx: any) => {
    await tx.product.update({
      where: { id },
      data: {
        name: d.name,
        description: d.description,
        price: toRupeeString(toPaise(d.price)),
        comparePrice: d.comparePrice != null ? toRupeeString(toPaise(d.comparePrice)) : null,
        sku: d.sku,
        categoryId: d.categoryId,
        isActive: d.isActive,
      },
    });

    // Variants removed in the form: delete if never ordered, otherwise keep (order history).
    for (const vid of d.deletedVariantIds ?? []) {
      const v = existing.variants.find((x: any) => x.id === vid);
      if (!v) continue;
      const ordered = await tx.orderItem.count({ where: { variantId: vid } });
      if (ordered) throw new HttpError(409, `Variant ${v.sku} has orders and cannot be removed. Set its stock to 0 instead.`, "VARIANT_IN_USE");
      await tx.cartItem.deleteMany({ where: { variantId: vid } });
      await tx.wishlistItem.deleteMany({ where: { variantId: vid } });
      await tx.productVariant.delete({ where: { id: vid } });
    }

    for (const v of d.variants ?? []) {
      const size = (v.size || `${v.sizeValue ?? ""} ${v.sizeUnit ?? ""}`).trim() || "default";
      const price = toRupeeString(toPaise(v.price));
      const skuClash = await tx.productVariant.findFirst({ where: { sku: v.sku, ...(v.id ? { id: { not: v.id } } : {}) } });
      if (skuClash) throw new HttpError(409, `Variant SKU ${v.sku} is already used.`, "SKU_TAKEN");
      if (v.id && existing.variants.some((x: any) => x.id === v.id)) {
        await tx.productVariant.update({ where: { id: v.id }, data: { sku: v.sku, size, price } });
        if (typeof v.stock === "number") {
          const inv = await tx.inventory.findUnique({ where: { variantId: v.id } });
          if (inv && inv.stock !== v.stock) {
            await tx.inventory.update({ where: { variantId: v.id }, data: { stock: v.stock } });
            await tx.auditLog.create({
              data: { userId: adminId, action: "stock_set", entity: "inventory", entityId: inv.id, metadata: { from: inv.stock, to: v.stock, variantId: v.id, via: "product_edit" } },
            });
          } else if (!inv) {
            await tx.inventory.create({ data: { variantId: v.id, stock: v.stock } });
          }
        }
      } else {
        const created = await tx.productVariant.create({ data: { productId: id, sku: v.sku, size, price } });
        await tx.inventory.create({ data: { variantId: created.id, stock: v.stock ?? 0 } });
      }
    }
    // Keep Product.inventoryId pointing at a live variant inventory.
    const first = await tx.productVariant.findFirst({ where: { productId: id }, include: { inventory: true }, orderBy: { createdAt: "asc" } });
    await tx.product.update({ where: { id }, data: { inventoryId: first?.inventory?.id ?? null } });
  });

  await createAuditLog(adminId, "product_updated", "Product", id);
  return shape(await prisma.product.findUnique({ where: { id }, include: fullInclude }));
}

/** Delete when the product was never ordered; otherwise archive (hide) to preserve order history. */
async function remove(adminId: string, id: string) {
  const product = await prisma.product.findUnique({ where: { id }, include: { variants: true } });
  if (!product) throw new HttpError(404, "Product not found.", "NOT_FOUND");
  const ordered = await prisma.orderItem.count({ where: { productId: id } });
  if (ordered) {
    await prisma.product.update({ where: { id }, data: { isActive: false } });
    await createAuditLog(adminId, "product_archived", "Product", id);
    return { id, archived: true, message: "This product has orders, so it was archived (hidden from the store) instead of deleted." };
  }
  const variantIds = product.variants.map((v) => v.id);
  await prisma.$transaction(async (tx: any) => {
    await tx.cartItem.deleteMany({ where: { variantId: { in: variantIds } } });
    await tx.templateItem.deleteMany({ where: { productId: id } });
    await tx.product.update({ where: { id }, data: { inventoryId: null } });
    await tx.productVariant.deleteMany({ where: { productId: id } }); // inventory cascades
    await tx.productImage.deleteMany({ where: { productId: id } });
    await tx.review.deleteMany({ where: { productId: id } });
    await tx.product.delete({ where: { id } });
  });
  await createAuditLog(adminId, "product_deleted", "Product", id, { name: product.name });
  return { id, archived: false, message: "Product deleted." };
}

async function addImages(adminId: string, id: string, files: any[]) {
  const product = await prisma.product.findUnique({ where: { id }, include: { images: true } });
  if (!product) throw new HttpError(404, "Product not found.", "NOT_FOUND");
  if (!files?.length) throw new HttpError(400, "Choose at least one image.", "VALIDATION_ERROR");
  const { uploadBufferToCloudinary } = await import("../../../../../packages/storage/src/image.service");
  let position = product.images.reduce((m, i) => Math.max(m, i.position), -1) + 1;
  for (const file of files) {
    const result: any = await uploadBufferToCloudinary(file.buffer);
    await prisma.productImage.create({ data: { productId: id, url: result.secure_url, alt: product.name, position: position++ } });
  }
  await createAuditLog(adminId, "product_images_added", "Product", id, { count: files.length });
  return shape(await prisma.product.findUnique({ where: { id }, include: fullInclude }));
}

async function removeImage(adminId: string, id: string, imageId: string) {
  const res = await prisma.productImage.deleteMany({ where: { id: imageId, productId: id } });
  if (!res.count) throw new HttpError(404, "Image not found.", "NOT_FOUND");
  await createAuditLog(adminId, "product_image_removed", "Product", id, { imageId });
  return shape(await prisma.product.findUnique({ where: { id }, include: fullInclude }));
}

// Only accept real image types for uploads.
const imageOnly = (req: Request, _res: Response, next: NextFunction) => {
  const files = ((req as any).files ?? []) as any[];
  const bad = files.find((f) => !/^image\/(jpeg|png|webp|avif|gif)$/.test(f.mimetype));
  if (bad) return next(new HttpError(400, "Only JPEG, PNG, WebP, AVIF or GIF images are allowed.", "INVALID_FILE"));
  next();
};

const router = Router();
router.use("/admin/products", requireAdmin, limiters.admin);
router.get("/admin/products", handle(async (req, res) => res.json({ success: true, ...(await list(req)) })));
router.get(
  "/admin/products/:id",
  handle(async (req, res) => {
    const p = await prisma.product.findUnique({ where: { id: String(req.params.id) }, include: fullInclude });
    if (!p) throw new HttpError(404, "Product not found.", "NOT_FOUND");
    res.json({ success: true, product: shape(p) });
  }),
);
router.put("/admin/products/:id", handle(async (req, res) => res.json({ success: true, product: await update(req.user.id, String(req.params.id), req.body) })));
router.delete("/admin/products/:id", handle(async (req, res) => res.json({ success: true, ...(await remove(req.user.id, String(req.params.id))) })));
router.post(
  "/admin/products/:id/images",
  upload.array("images", 10),
  imageOnly,
  handle(async (req, res) => res.json({ success: true, product: await addImages(req.user.id, String(req.params.id), (req as any).files) })),
);
router.delete(
  "/admin/products/:id/images/:imageId",
  handle(async (req, res) => res.json({ success: true, product: await removeImage(req.user.id, String(req.params.id), String(req.params.imageId)) })),
);

// Legacy paths used by the admin app.
router.put("/products/:id", requireAdmin, limiters.admin, handle(async (req, res) => res.json({ success: true, product: await update(req.user.id, String(req.params.id), req.body?.data ?? req.body) })));

export const adminDeleteProduct = (adminId: string, id: string) => remove(adminId, id);
export default router;
