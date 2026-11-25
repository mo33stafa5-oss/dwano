import { z } from "zod";
import { normalizeAr } from "@/lib/search";
import { requirePharmacy } from "@/lib/server/auth";
import { q1 } from "@/lib/server/db";
import { blobConfigured, productImageUrl, readImageFile, storeProductImage } from "@/lib/server/files";
import { dbMissing, fail, handle, ok } from "@/lib/server/http";
import { isBlockedDrug } from "@/lib/server/souqak";

export const runtime = "nodejs";

const schema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(1000).optional(),
  category: z.enum(["cosmetics", "skincare", "haircare", "personal_care", "medicine"]).optional(),
  audience: z.enum(["public", "pharmacies"]).optional(),
  price: z.number().positive().max(1_000_000).optional(),
  /** null clears the offer */
  offerPrice: z.number().positive().max(1_000_000).nullable().optional(),
  bulkMinQty: z.number().int().min(2).max(100000).nullable().optional(),
  bulkPrice: z.number().positive().max(1_000_000).nullable().optional(),
  quantity: z.number().int().min(0).max(100000).optional(),
  /** null clears the expiry date */
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  isActive: z.boolean().optional(),
});

/** Edit / (de)activate own product. multipart (`data` + optional `image`) or JSON. Ownership enforced in WHERE. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const missing = dbMissing();
  if (missing) return missing;
  const g = await requirePharmacy(req);
  if (!g.ok) return g.res;
  const { id } = await ctx.params;
  try {
    let raw: unknown;
    let file: unknown = null;
    if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
      const form = await req.formData();
      try { raw = JSON.parse(String(form.get("data") ?? "{}")); } catch { return fail("invalid", 400); }
      file = form.get("image");
    } else {
      raw = await req.json().catch(() => null);
    }
    const parsed = schema.safeParse(raw);
    if (!parsed.success) return fail("invalid", 400);
    const d = parsed.data;
    const cur = await q1("SELECT kind, audience, price, offer_price, bulk_min_qty, bulk_price FROM products WHERE id = $1 AND pharmacy_id = $2", [id, g.pharmacy.id]);
    if (!cur) return fail("not-found", 404);
    const price = d.price ?? Number(cur.price);
    const offer = d.offerPrice !== undefined ? d.offerPrice : cur.offer_price == null ? null : Number(cur.offer_price);
    const audience = d.audience ?? cur.audience;
    if (offer != null && offer >= price) return fail("invalid", 400);
    const bq = d.bulkMinQty !== undefined ? d.bulkMinQty : cur.bulk_min_qty;
    const bp = d.bulkPrice !== undefined ? d.bulkPrice : cur.bulk_price == null ? null : Number(cur.bulk_price);
    if ((bq == null) !== (bp == null)) return fail("invalid", 400);
    if (bp != null && (cur.kind !== "medicine" || audience !== "pharmacies" || bp >= price)) return fail("invalid", 400);
    if (cur.kind === "medicine" && audience === "public" && offer == null) return fail("invalid", 400);
    if (cur.kind === "cosmetic" && (audience !== "public" || d.category === "medicine")) return fail("invalid", 400);
    if (cur.kind === "medicine" && d.name && (await isBlockedDrug(d.name))) return fail("blocked-drug", 403);
    let imageUrl: string | null = null;
    if (file && typeof file !== "string" && (file as File).size > 0) {
      if (!blobConfigured()) return fail("storage-not-configured", 503);
      const img = await readImageFile(file, 3 * 1024 * 1024);
      if ("error" in img) return fail(img.error, 400);
      imageUrl = await storeProductImage(g.pharmacy.id, img.buf, img.type);
    }
    const r = await q1(
      `UPDATE products SET name = COALESCE($3,name), name_norm = COALESCE($4,name_norm), description = COALESCE($5,description), category = COALESCE($6,category),
              price = COALESCE($7,price), quantity = COALESCE($8,quantity), is_active = COALESCE($9,is_active), image_url = COALESCE($10,image_url),
              audience = COALESCE($11,audience), offer_price = CASE WHEN $12 THEN $13::numeric ELSE offer_price END, expiry_date = CASE WHEN $14 THEN $15::date ELSE expiry_date END, bulk_min_qty = CASE WHEN $16 THEN $17::int ELSE bulk_min_qty END, bulk_price = CASE WHEN $16 THEN $18::numeric ELSE bulk_price END, updated_at = now()
        WHERE id = $1 AND pharmacy_id = $2 RETURNING id`,
      [id, g.pharmacy.id, d.name ?? null, d.name ? normalizeAr(d.name) : null, d.description ?? null, d.category ?? null, d.price ?? null, d.quantity ?? null, d.isActive ?? null, imageUrl,
       d.audience ?? null, d.offerPrice !== undefined, d.offerPrice ?? null, d.expiryDate !== undefined, d.expiryDate ?? null, d.bulkMinQty !== undefined || d.bulkPrice !== undefined, bq, bp]
    );
    return r ? ok() : fail("not-found", 404);
  } catch (e) {
    return handle(e);
  }
}
