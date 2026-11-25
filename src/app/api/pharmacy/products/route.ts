import { z } from "zod";
import { normalizeAr } from "@/lib/search";
import { requirePharmacy } from "@/lib/server/auth";
import { q, q1 } from "@/lib/server/db";
import { blobConfigured, productImageUrl, readImageFile, storeProductImage } from "@/lib/server/files";
import { dbMissing, fail, handle, ok } from "@/lib/server/http";
import { isBlockedDrug } from "@/lib/server/souqak";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const productSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(1000).default(""),
    kind: z.enum(["cosmetic", "medicine"]).default("cosmetic"),
    /** cosmetics: skincare, haircare... · medicines are stored with category "medicine" */
    category: z.enum(["cosmetics", "skincare", "haircare", "personal_care", "medicine"]).default("cosmetics"),
    /** "public": shown to customers and pharmacies (medicines must have an offer price) · "pharmacies": pharmacy-to-pharmacy only */
    audience: z.enum(["public", "pharmacies"]).default("public"),
    price: z.number().positive().max(1_000_000),
    offerPrice: z.number().positive().max(1_000_000).nullable().default(null),
    quantity: z.number().int().min(0).max(100000),
    expiryDate: isoDate.nullable().default(null),
    bulkMinQty: z.number().int().min(2).max(100000).nullable().default(null),
    bulkPrice: z.number().positive().max(1_000_000).nullable().default(null),
    isActive: z.boolean().default(true),
  })
  .superRefine((d, ctx) => {
    if (d.kind === "cosmetic" && d.category === "medicine") ctx.addIssue({ code: "custom", path: ["category"], message: "category" });
    if (d.kind === "cosmetic" && d.audience !== "public") ctx.addIssue({ code: "custom", path: ["audience"], message: "audience" });
    if (d.offerPrice != null && d.offerPrice >= d.price) ctx.addIssue({ code: "custom", path: ["offerPrice"], message: "offer-must-be-lower" });
    if ((d.bulkMinQty == null) !== (d.bulkPrice == null)) ctx.addIssue({ code: "custom", path: ["bulkPrice"], message: "bulk-incomplete" });
    if (d.bulkPrice != null && (d.kind !== "medicine" || d.audience !== "pharmacies" || d.bulkPrice >= d.price)) ctx.addIssue({ code: "custom", path: ["bulkPrice"], message: "bulk-invalid" });
    if (d.kind === "medicine" && d.audience === "public" && d.offerPrice == null) ctx.addIssue({ code: "custom", path: ["offerPrice"], message: "medicine-needs-offer" });
  });

export async function GET(req: Request) {
  const missing = dbMissing();
  if (missing) return missing;
  const g = await requirePharmacy(req);
  if (!g.ok) return g.res;
  try {
    const rows = await q("SELECT id, name, description, category, kind, audience, price, offer_price, bulk_min_qty, bulk_price, quantity, expiry_date, is_active, image_url, updated_at FROM products WHERE pharmacy_id = $1 ORDER BY created_at DESC", [g.pharmacy.id]);
    return ok({ products: rows.map((r) => ({ id: r.id, name: r.name, description: r.description, category: r.category, kind: r.kind, audience: r.audience, price: r.price, offerPrice: r.offer_price, bulkMinQty: r.bulk_min_qty, bulkPrice: r.bulk_price, quantity: r.quantity, expiryDate: r.expiry_date, isActive: r.is_active, imageUrl: productImageUrl(r.id, Boolean(r.image_url), r.updated_at), updatedAt: r.updated_at })) });
  } catch (e) {
    return handle(e);
  }
}

/** multipart: `data` (JSON) + optional `image`. Needs approved pharmacy + active subscription. */
export async function POST(req: Request) {
  const missing = dbMissing();
  if (missing) return missing;
  const g = await requirePharmacy(req);
  if (!g.ok) return g.res;
  try {
    const form = await req.formData();
    let raw: unknown;
    try { raw = JSON.parse(String(form.get("data") ?? "")); } catch { return fail("invalid", 400); }
    const parsed = productSchema.safeParse(raw);
    if (!parsed.success) return fail("invalid", 400);
    const d = parsed.data;
    if (d.kind === "medicine" && (await isBlockedDrug(d.name))) return fail("blocked-drug", 403);
    let imageUrl: string | null = null;
    const file = form.get("image");
    if (file && typeof file !== "string" && (file as File).size > 0) {
      if (!blobConfigured()) return fail("storage-not-configured", 503);
      const img = await readImageFile(file, 3 * 1024 * 1024);
      if ("error" in img) return fail(img.error, 400);
      imageUrl = await storeProductImage(g.pharmacy.id, img.buf, img.type);
    }
    const r = await q1(
      "INSERT INTO products (pharmacy_id, name, name_norm, description, category, kind, audience, price, offer_price, quantity, expiry_date, is_active, image_url, bulk_min_qty, bulk_price) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id",
      [g.pharmacy.id, d.name, normalizeAr(d.name), d.description, d.category, d.kind, d.audience, d.price, d.offerPrice, d.quantity, d.expiryDate, d.isActive, imageUrl, d.bulkMinQty, d.bulkPrice]
    );
    return ok({ id: r!.id }, 201);
  } catch (e) {
    return handle(e);
  }
}
