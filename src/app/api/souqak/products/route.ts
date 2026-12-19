import { normalizeAr } from "@/lib/search";
import { cairoToday, q } from "@/lib/server/db";
import { dbMissing, handle, okCached } from "@/lib/server/http";
import { productImageUrl } from "@/lib/server/files";
import { getArea, getDistrict } from "@/data/locations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Public catalogue (consumers and pharmacies see the same). section=offers|cosmetics.
 *  - offers: any public product with an offer price (cosmetics and medicines on offer)
 *  - cosmetics: every public cosmetic product
 * Hidden automatically when out of stock, expired, inactive, or the pharmacy isn't approved / subscribed.
 */
export async function GET(req: Request) {
  const missing = dbMissing();
  if (missing) return missing;
  const sp = new URL(req.url).searchParams;
  const term = normalizeAr(sp.get("q") ?? "").slice(0, 80);
  const section = sp.get("section") === "offers" ? "offers" : "cosmetics";
  try {
    const params: unknown[] = [cairoToday()];
    let where = `p.is_active AND p.quantity > 0 AND p.audience = 'public' AND (p.expiry_date IS NULL OR p.expiry_date >= $1)
      AND ph.status = 'active' AND s.status = 'active' AND s.end_date IS NOT NULL AND s.end_date >= $1 AND (s.start_date IS NULL OR s.start_date <= $1)`;
    where += section === "offers" ? ` AND p.offer_price IS NOT NULL AND p.offer_price < p.price` : ` AND p.kind = 'cosmetic'`;
    if (term) { params.push(`%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`); where += ` AND p.name_norm ILIKE $${params.length}`; }
    const rows = await q(
      `SELECT p.id, p.name, p.description, p.category, p.kind, p.price, p.offer_price, p.quantity, p.expiry_date, p.image_url, p.updated_at,
              ph.id AS pharmacy_id, ph.name AS pharmacy_name, ph.district_id, ph.area_id
         FROM products p JOIN pharmacies ph ON ph.id = p.pharmacy_id JOIN pharmacy_subscriptions s ON s.pharmacy_id = ph.id
        WHERE ${where} ORDER BY p.created_at DESC LIMIT 120`,
      params
    );
    return okCached({
      products: rows.map((r) => ({
        id: r.id, name: r.name, description: r.description, category: r.category, kind: r.kind,
        price: r.price, offerPrice: r.offer_price, quantity: r.quantity, expiryDate: r.expiry_date,
        imageUrl: productImageUrl(r.id, Boolean(r.image_url), r.updated_at),
        pharmacy: { id: r.pharmacy_id, name: r.pharmacy_name, district: getDistrict(r.district_id ?? "")?.nameAr ?? "", area: getArea(r.area_id ?? "")?.nameAr ?? "" },
      })),
    });
  } catch (e) {
    return handle(e);
  }
}
