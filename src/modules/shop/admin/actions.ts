"use server";

import { put, del } from "@vercel/blob";
import { and, asc, eq, lte, max, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { orderItems, orders, productCategories, productImages, products } from "@/lib/db/schema";
import { releaseOrderStock, restockOrder } from "../stock";

export type FormState = { ok?: boolean; message?: string; errors?: Record<string, string> } | undefined;

function revalidateShop() {
  revalidatePath("/tienda", "layout");
  revalidatePath("/admin/tienda", "layout");
}

/** "Cera Mate 100g" → "cera-mate-100g" */
function slugify(text: string) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

async function uniqueSlug(table: typeof products | typeof productCategories, base: string, exceptId?: string) {
  const root = base || "item";
  for (let i = 0; i < 50; i++) {
    const candidate = i === 0 ? root : `${root}-${i + 1}`;
    const [hit] = await db
      .select({ id: table.id })
      .from(table)
      .where(exceptId ? and(eq(table.slug, candidate), ne(table.id, exceptId)) : eq(table.slug, candidate));
    if (!hit) return candidate;
  }
  return `${root}-${crypto.randomUUID().slice(0, 6)}`;
}

function fieldErrors(error: z.ZodError) {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

const idSchema = z.uuid();

// ─── Categorías ───────────────────────────────────────────────────────────

const categorySchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(2, "Poné un nombre de al menos 2 letras").max(40, "Máximo 40 caracteres"),
});

export async function saveCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = categorySchema.safeParse({
    id: formData.get("id") || undefined,
    name: formData.get("name"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { id, name } = parsed.data;

  if (id) {
    await db
      .update(productCategories)
      .set({ name, slug: await uniqueSlug(productCategories, slugify(name), id) })
      .where(eq(productCategories.id, id));
  } else {
    const [last] = await db.select({ n: max(productCategories.sortOrder) }).from(productCategories);
    await db.insert(productCategories).values({
      name,
      slug: await uniqueSlug(productCategories, slugify(name)),
      sortOrder: (last?.n ?? -1) + 1,
    });
  }
  revalidateShop();
  return { ok: true, message: id ? "Categoría actualizada" : "Categoría creada" };
}

export async function setCategoryActive(id: string, active: boolean) {
  await requireAdmin();
  await db
    .update(productCategories)
    .set({ active: z.boolean().parse(active) })
    .where(eq(productCategories.id, idSchema.parse(id)));
  revalidateShop();
}

export async function moveCategory(id: string, direction: "up" | "down") {
  await requireAdmin();
  const dir = z.enum(["up", "down"]).parse(direction);
  const all = await db
    .select({ id: productCategories.id })
    .from(productCategories)
    .orderBy(asc(productCategories.sortOrder), asc(productCategories.name));
  const from = all.findIndex((c) => c.id === idSchema.parse(id));
  const to = dir === "up" ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= all.length) return;
  [all[from], all[to]] = [all[to], all[from]];
  await db.transaction(async (tx) => {
    for (const [i, c] of all.entries()) {
      await tx.update(productCategories).set({ sortOrder: i }).where(eq(productCategories.id, c.id));
    }
  });
  revalidateShop();
}

/** Borra la categoría. Sus productos quedan "sin categoría" (siguen a la venta). */
export async function deleteCategory(id: string) {
  await requireAdmin();
  await db.delete(productCategories).where(eq(productCategories.id, idSchema.parse(id)));
  revalidateShop();
}

// ─── Productos ────────────────────────────────────────────────────────────

const money = z.coerce
  .number({ error: "Poné un número" })
  .int("Sin centavos")
  .min(0, "No puede ser negativo")
  .max(10_000_000, "Revisá el monto");

const productSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(2, "Poné un nombre").max(80, "Máximo 80 caracteres"),
  categoryId: z.uuid().nullable(),
  description: z.string().trim().max(600, "Máximo 600 caracteres").transform((v) => v || null),
  priceArs: money,
  stock: z.coerce.number({ error: "Poné un número" }).int("Tiene que ser entero").min(0, "No puede ser negativo").max(9999),
  active: z.boolean(),
});

export async function saveProduct(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = productSchema.safeParse({
    id: formData.get("id") || undefined,
    name: formData.get("name"),
    categoryId: formData.get("categoryId") || null,
    description: formData.get("description") ?? "",
    priceArs: String(formData.get("priceArs") ?? "").replace(/\D/g, "") || undefined,
    stock: formData.get("stock"),
    active: formData.get("active") === "on",
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { id, ...data } = parsed.data;

  if (id) {
    // El stock físico no puede bajar de lo que está apartado en checkouts abiertos.
    const [row] = await db
      .update(products)
      .set({ ...data, slug: await uniqueSlug(products, slugify(data.name), id) })
      .where(and(eq(products.id, id), lte(products.stockReserved, data.stock)))
      .returning({ id: products.id });
    if (!row) {
      const [p] = await db.select({ reserved: products.stockReserved }).from(products).where(eq(products.id, id));
      if (!p) return { message: "El producto ya no existe" };
      return { errors: { stock: `Hay ${p.reserved} apartado en compras sin terminar: el stock no puede ser menor.` } };
    }
    revalidateShop();
    return { ok: true, message: "Cambios guardados" };
  }

  const [last] = await db.select({ n: max(products.sortOrder) }).from(products);
  const [created] = await db
    .insert(products)
    .values({ ...data, slug: await uniqueSlug(products, slugify(data.name)), sortOrder: (last?.n ?? -1) + 1 })
    .returning({ id: products.id });
  revalidateShop();
  redirect(`/admin/tienda/productos/${created.id}`);
}

export async function setProductActive(id: string, active: boolean) {
  await requireAdmin();
  await db
    .update(products)
    .set({ active: z.boolean().parse(active) })
    .where(eq(products.id, idSchema.parse(id)));
  revalidateShop();
}

/** Ajuste rápido de stock desde la lista (+1 / −1 o un valor). */
export async function setProductStock(id: string, stock: number): Promise<{ ok: boolean; message?: string }> {
  await requireAdmin();
  const value = z.number().int().min(0).max(9999).safeParse(stock);
  if (!value.success) return { ok: false, message: "Stock inválido" };
  const [row] = await db
    .update(products)
    .set({ stock: value.data })
    .where(and(eq(products.id, idSchema.parse(id)), lte(products.stockReserved, value.data)))
    .returning({ id: products.id });
  revalidateShop();
  return row ? { ok: true } : { ok: false, message: "Hay unidades apartadas en compras sin terminar" };
}

/**
 * Borra el producto. Si ya se vendió alguna vez, no se puede borrar (el pedido lo
 * referencia): se pausa y se avisa.
 */
export async function deleteProduct(id: string): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  const productId = idSchema.parse(id);
  const [sold] = await db
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(orderItems)
    .where(eq(orderItems.productId, productId));
  if (sold && sold.n > 0) {
    await db.update(products).set({ active: false }).where(eq(products.id, productId));
    revalidateShop();
    return { ok: false, message: "Tiene ventas registradas, así que lo pausamos en vez de borrarlo." };
  }
  const images = await db.select({ url: productImages.url }).from(productImages).where(eq(productImages.productId, productId));
  await db.delete(products).where(eq(products.id, productId));
  await deleteBlobs(images.map((i) => i.url));
  revalidateShop();
  redirect("/admin/tienda/productos");
}

// ─── Fotos ────────────────────────────────────────────────────────────────

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_IMAGES = 6;

async function deleteBlobs(urls: string[]) {
  if (!env.BLOB_READ_WRITE_TOKEN) return;
  const ours = urls.filter((u) => u.includes(".blob.vercel-storage.com"));
  if (ours.length) await del(ours).catch((e) => console.error("[shop] No se pudo borrar la foto", e));
}

/** Recibe la foto ya achicada en el navegador (JPEG/WebP, ~1600 px) y la sube a Vercel Blob. */
export async function uploadProductImage(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const productId = idSchema.safeParse(formData.get("productId"));
  const file = formData.get("file");
  if (!productId.success) return { message: "Producto inválido" };
  if (!(file instanceof File) || file.size === 0) return { message: "Elegí una foto" };
  if (!file.type.startsWith("image/")) return { message: "El archivo no es una imagen" };
  if (file.size > MAX_IMAGE_BYTES) return { message: "La foto pesa demasiado (máximo 4 MB)" };
  if (!env.BLOB_READ_WRITE_TOKEN) {
    return { message: "Falta configurar el almacenamiento de fotos (BLOB_READ_WRITE_TOKEN)." };
  }

  const [count] = await db
    .select({ n: sql<number>`count(*)`.mapWith(Number), last: max(productImages.sortOrder) })
    .from(productImages)
    .where(eq(productImages.productId, productId.data));
  if ((count?.n ?? 0) >= MAX_IMAGES) return { message: `Hasta ${MAX_IMAGES} fotos por producto` };

  const [product] = await db.select({ name: products.name, slug: products.slug }).from(products).where(eq(products.id, productId.data));
  if (!product) return { message: "El producto ya no existe" };

  const ext = file.type === "image/webp" ? "webp" : file.type === "image/png" ? "png" : "jpg";
  const blob = await put(`productos/${product.slug}.${ext}`, file, {
    access: "public",
    addRandomSuffix: true,
    contentType: file.type,
  });
  await db.insert(productImages).values({
    productId: productId.data,
    url: blob.url,
    alt: product.name,
    sortOrder: (count?.last ?? -1) + 1,
  });
  revalidateShop();
  return { ok: true, message: "Foto agregada" };
}

export async function deleteProductImage(imageId: string) {
  await requireAdmin();
  const [row] = await db
    .delete(productImages)
    .where(eq(productImages.id, idSchema.parse(imageId)))
    .returning({ url: productImages.url });
  if (row) await deleteBlobs([row.url]);
  revalidateShop();
}

/** La foto elegida pasa a ser la principal (la que se ve en el catálogo). */
export async function makeImageCover(imageId: string) {
  await requireAdmin();
  const [img] = await db
    .select({ productId: productImages.productId })
    .from(productImages)
    .where(eq(productImages.id, idSchema.parse(imageId)));
  if (!img) return;
  const all = await db
    .select({ id: productImages.id })
    .from(productImages)
    .where(eq(productImages.productId, img.productId))
    .orderBy(asc(productImages.sortOrder));
  const ordered = [imageId, ...all.map((a) => a.id).filter((i) => i !== imageId)];
  await db.transaction(async (tx) => {
    for (const [i, id] of ordered.entries()) {
      await tx.update(productImages).set({ sortOrder: i }).where(eq(productImages.id, id));
    }
  });
  revalidateShop();
}

// ─── Pedidos ──────────────────────────────────────────────────────────────

export async function markOrderDelivered(orderId: string): Promise<{ ok: boolean }> {
  await requireAdmin();
  const [row] = await db
    .update(orders)
    .set({ status: "entregado", deliveredAt: new Date() })
    .where(and(eq(orders.id, idSchema.parse(orderId)), eq(orders.status, "pagado")))
    .returning({ id: orders.id });
  revalidateShop();
  return { ok: Boolean(row) };
}

/**
 * Cancela un pedido desde el panel.
 * - Sin pagar: libera lo apartado.
 * - Pagado y sin entregar: repone el stock. La devolución del dinero se hace a mano en Mercado Pago.
 */
export async function cancelOrder(orderId: string): Promise<{ ok: boolean }> {
  await requireAdmin();
  const id = idSchema.parse(orderId);
  const ok = await db.transaction(async (tx) => {
    const [order] = await tx.select({ status: orders.status }).from(orders).where(eq(orders.id, id)).for("update");
    if (!order) return false;
    if (order.status === "pendiente_pago") await releaseOrderStock(tx, id);
    else if (order.status === "pagado") await restockOrder(tx, id);
    else return false;
    await tx.update(orders).set({ status: "cancelado", holdExpiresAt: null }).where(eq(orders.id, id));
    return true;
  });
  revalidateShop();
  return { ok };
}
