import { CANCEL_WINDOW_HOURS } from "@/lib/server/souqak";
import { requirePharmacy } from "@/lib/server/auth";
import { q } from "@/lib/server/db";
import { dbMissing, handle, ok } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The signed-in pharmacy's own purchases from other pharmacies, grouped by cart. */
export async function GET(req: Request) {
  const missing = dbMissing();
  if (missing) return missing;
  const g = await requirePharmacy(req, false);
  if (!g.ok) return g.res;
  try {
    const rows = await q(
      `SELECT o.group_id, o.product_name, o.quantity, o.unit_price, o.status, o.created_at, ph.name AS seller, ph.phone AS seller_phone,
              (now() < o.created_at + ($2 || ' hours')::interval) AS in_window
         FROM product_orders o JOIN pharmacies ph ON ph.id = o.pharmacy_id
        WHERE o.buyer_pharmacy_id = $1 ORDER BY o.created_at DESC, o.id LIMIT 300`,
      [g.pharmacy.id, String(CANCEL_WINDOW_HOURS)]
    );
    type Group = { id: string; createdAt: string; total: number; inWindow: boolean; lines: { name: string; quantity: number; unitPrice: number; status: string; seller: string; sellerPhone: string }[] };
    const by = new Map<string, Group>();
    for (const r of rows) {
      const o: Group = by.get(r.group_id) ?? { id: r.group_id, createdAt: r.created_at, total: 0, inWindow: r.in_window, lines: [] };
      o.lines.push({ name: r.product_name, quantity: r.quantity, unitPrice: Number(r.unit_price), status: r.status, seller: r.seller, sellerPhone: r.seller_phone });
      if (r.status !== "cancelled") o.total += r.quantity * r.unit_price;
      by.set(r.group_id, o);
    }
    const orders = [...by.values()].map((o) => {
      const st = o.lines.map((l) => l.status);
      const status = st.every((s) => s === "cancelled") ? "cancelled" : st.some((s) => s === "delivered") ? "delivered" : st.some((s) => s === "confirmed") ? "confirmed" : "new";
      return { id: o.id, createdAt: o.createdAt, total: Math.round(o.total * 100) / 100, status, lines: o.lines, canCancel: o.inWindow && (status === "new" || status === "confirmed") };
    });
    return ok({ orders });
  } catch (e) {
    return handle(e);
  }
}
