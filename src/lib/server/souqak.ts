import type { PoolClient } from "pg";
import { q } from "./db";
import { normalizeAr } from "@/lib/search";

/** Dwano's cut of every Souqak product sold. Deducted from the pharmacy at settlement time. */
export const COMMISSION_PCT = 20;
export const CANCEL_WINDOW_HOURS = 24;

export const round2 = (n: number) => Math.round(n * 100) / 100;
/** The price the customer pays: the offer price when it is lower than the normal price. */
export const effPrice = (price: number, offer: number | null | undefined) => (offer != null && offer < price ? offer : price);

export class OrderError extends Error {
  constructor(public code: string, public status = 409) {
    super(code);
  }
}

export interface CartItem {
  productId: string;
  quantity: number;
}
export interface Customer {
  name: string;
  phone: string;
  address: string;
  notes?: string | null;
}

/**
 * Atomically reserves stock and writes one order row per product. Must run inside tx().
 * Throws OrderError (the caller's tx rolls everything back) if any line can't be served.
 * audience "public": consumer orders (cosmetics, or medicines that are on offer).
 * audience "pharmacies": pharmacy-to-pharmacy medicine orders (buyerPharmacyId required; own products excluded).
 */
export async function placeOrder(
  c: PoolClient,
  o: { group: string; items: CartItem[]; customer: Customer; today: string; ip: string | null; audience: "public" | "pharmacies"; buyerPharmacyId?: string | null }
) {
  const merged = new Map<string, number>();
  for (const it of o.items) merged.set(it.productId, (merged.get(it.productId) ?? 0) + it.quantity);
  let n = 0;
  let total = 0;
  const lines: { id: string; name: string; quantity: number; unitPrice: number }[] = [];
  for (const [productId, qty] of merged) {
    if (qty > 200) throw new OrderError("insufficient-stock");
    const r = await c.query(
      `UPDATE products p SET quantity = p.quantity - $2, updated_at = now()
         FROM pharmacies ph, pharmacy_subscriptions s
        WHERE p.id = $1 AND ph.id = p.pharmacy_id AND s.pharmacy_id = ph.id
          AND p.is_active AND p.quantity >= $2 AND p.audience = $3
          AND (p.expiry_date IS NULL OR p.expiry_date >= $4)
          AND (p.kind = 'cosmetic' OR p.offer_price IS NOT NULL OR p.audience = 'pharmacies')
          AND ph.status = 'active' AND s.status = 'active' AND s.end_date >= $4 AND (s.start_date IS NULL OR s.start_date <= $4)
          AND ($5::uuid IS NULL OR p.pharmacy_id <> $5::uuid)
        RETURNING p.id, p.name, p.price, p.offer_price, p.bulk_min_qty, p.bulk_price, p.pharmacy_id`,
      [productId, qty, o.audience, o.today, o.buyerPharmacyId ?? null]
    );
    const p = r.rows[0];
    if (!p) throw new OrderError("unavailable");
    let unit = effPrice(Number(p.price), p.offer_price == null ? null : Number(p.offer_price));
    // quantity-tier offer (pharmacy-to-pharmacy): bulk price applies from bulk_min_qty units
    if (o.audience === "pharmacies" && p.bulk_min_qty != null && p.bulk_price != null && qty >= p.bulk_min_qty && Number(p.bulk_price) < unit) unit = Number(p.bulk_price);
    const commission = round2(qty * unit * (COMMISSION_PCT / 100));
    n += 1;
    const id = `${o.group}-${n}`;
    await c.query(
      `INSERT INTO product_orders (id, group_id, product_id, pharmacy_id, buyer_pharmacy_id, product_name, quantity, unit_price, customer_name, phone, address, notes, ip_hash, stock_reserved, commission_rate, commission_amount)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,true,$14,$15)`,
      [id, o.group, p.id, p.pharmacy_id, o.buyerPharmacyId ?? null, p.name, qty, unit, o.customer.name, o.customer.phone, o.customer.address, o.customer.notes || null, o.ip, COMMISSION_PCT, commission]
    );
    total += qty * unit;
    lines.push({ id, name: p.name, quantity: qty, unitPrice: unit });
  }
  return { lines, total: round2(total) };
}

/**
 * Cancels a whole cart order within CANCEL_WINDOW_HOURS of placing it, and returns the reserved stock.
 * `who` proves ownership: the customer's phone, or the buying pharmacy's id.
 */
export async function cancelGroup(c: PoolClient, group: string, who: { phone?: string; buyerPharmacyId?: string }) {
  const r = await c.query(
    `SELECT id, product_id, quantity, status, stock_reserved, (created_at < now() - ($3 || ' hours')::interval) AS late
       FROM product_orders WHERE group_id = $1 AND ${who.buyerPharmacyId ? "buyer_pharmacy_id = $2::uuid" : "phone = $2"} FOR UPDATE`,
    [group, who.buyerPharmacyId ?? who.phone, String(CANCEL_WINDOW_HOURS)]
  );
  if (r.rows.length === 0) throw new OrderError("not-found", 404);
  if (r.rows.every((l) => l.status === "cancelled")) throw new OrderError("already-cancelled");
  if (r.rows.some((l) => l.status === "delivered")) throw new OrderError("already-delivered");
  if (r.rows.some((l) => l.late)) throw new OrderError("cancel-window-closed");
  for (const l of r.rows) {
    if (l.status === "cancelled") continue;
    if (l.stock_reserved) await c.query("UPDATE products SET quantity = quantity + $2, updated_at = now() WHERE id = $1", [l.product_id, l.quantity]);
    await c.query("UPDATE product_orders SET status = 'cancelled', stock_reserved = false, updated_at = now() WHERE id = $1", [l.id]);
  }
}

/** Scheduled / controlled drugs the admin has blocked. Matches when a blocked name appears inside the typed name. */
export async function isBlockedDrug(name: string): Promise<boolean> {
  const norm = normalizeAr(name);
  if (norm.length < 2) return false;
  const rows = await q("SELECT 1 FROM blocked_drugs WHERE position(name_norm in $1) > 0 LIMIT 1", [norm]);
  return rows.length > 0;
}
