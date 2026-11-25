import { randomBytes } from "node:crypto";
import { z } from "zod";
import { normalizeAr } from "@/lib/search";
import { requirePharmacy } from "@/lib/server/auth";
import { cairoToday, q, tx } from "@/lib/server/db";
import { productImageUrl } from "@/lib/server/files";
import { dbMissing, fail, handle, ok, parseJson } from "@/lib/server/http";
import { OrderError, placeOrder } from "@/lib/server/souqak";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Medicines other pharmacies list for pharmacies only. Approved pharmacy accounts only; never shown to customers. */
export async function GET(req: Request) {
  const missing = dbMissing();
  if (missing) return missing;
  const g = await requirePharmacy(req, false);
  if (!g.ok) return g.res;
  if (g.pharmacy.status !== "active") return fail("pharmacy-not-approved", 403);
  const term = normalizeAr(new URL(req.url).searchParams.get("q") ?? "").slice(0, 80);
  try {
    const params: unknown[] = [cairoToday(), g.pharmacy.id];
    let where = `p.is_active AND p.quantity > 0 AND p.kind = 'medicine' AND p.audience = 'pharmacies' AND p.pharmacy_id <> $2 AND (p.expiry_date IS NULL OR p.expiry_date >= $1)
      AND ph.status = 'active' AND s.status = 'active' AND s.end_date IS NOT NULL AND s.end_date >= $1 AND (s.start_date IS NULL OR s.start_date <= $1)`;
    if (term) { params.push(`%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`); where += ` AND p.name_norm ILIKE $${params.length}`; }
    const rows = await q(
      `SELECT p.id, p.name, p.description, p.price, p.offer_price, p.bulk_min_qty, p.bulk_price, p.quantity, p.expiry_date, p.image_url, p.updated_at, ph.name AS pharmacy_name, ph.phone AS pharmacy_phone
         FROM products p JOIN pharmacies ph ON ph.id = p.pharmacy_id JOIN pharmacy_subscriptions s ON s.pharmacy_id = ph.id
        WHERE ${where} ORDER BY p.name_norm LIMIT 200`,
      params
    );
    return ok({
      products: rows.map((r) => ({
        id: r.id, name: r.name, description: r.description, price: Number(r.price), offerPrice: r.offer_price == null ? null : Number(r.offer_price), bulkMinQty: r.bulk_min_qty, bulkPrice: r.bulk_price == null ? null : Number(r.bulk_price), quantity: r.quantity, expiryDate: r.expiry_date,
        imageUrl: productImageUrl(r.id, Boolean(r.image_url), r.updated_at), pharmacy: { name: r.pharmacy_name, phone: r.pharmacy_phone },
      })),
    });
  } catch (e) {
    return handle(e);
  }
}

const schema = z.object({
  items: z.array(z.object({ productId: z.string().uuid(), quantity: z.number().int().min(1).max(200) })).min(1).max(30),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});

/** A pharmacy orders a quantity of medicine from another pharmacy (e.g. 20 boxes of Congestal). Same 20% commission and 24h cancel rules. */
export async function POST(req: Request) {
  const missing = dbMissing();
  if (missing) return missing;
  const g = await requirePharmacy(req, false);
  if (!g.ok) return g.res;
  if (g.pharmacy.status !== "active") return fail("pharmacy-not-approved", 403);
  const p = await parseJson(req, schema);
  if ("res" in p) return p.res;
  try {
    const group = `SQ-${randomBytes(4).toString("hex").toUpperCase()}`;
    const me = g.pharmacy;
    const res = await tx((c) =>
      placeOrder(c, {
        group, items: p.data.items, today: cairoToday(), ip: null, audience: "pharmacies", buyerPharmacyId: me.id,
        customer: { name: me.name, phone: me.phone, address: me.address || "عنوان الصيدلية المسجّل", notes: p.data.notes },
      })
    );
    return ok({ id: group, total: res.total, lines: res.lines }, 201);
  } catch (e) {
    if (e instanceof OrderError) return fail(e.code, e.status);
    return handle(e);
  }
}
