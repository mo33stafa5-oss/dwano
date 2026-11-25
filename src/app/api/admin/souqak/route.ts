import { z } from "zod";
import { requireRole } from "@/lib/server/auth";
import { q, q1 } from "@/lib/server/db";
import { COMMISSION_PCT } from "@/lib/server/souqak";
import { dbMissing, handle, ok, parseJson } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Admin: Souqak commission per pharmacy. due = delivered and not yet settled; pending = orders still open. */
export async function GET(req: Request) {
  const missing = dbMissing();
  if (missing) return missing;
  const g = await requireRole(req, ["admin"]);
  if (!g.ok) return g.res;
  try {
    const rows = await q(
      `SELECT ph.id, ph.name,
              COALESCE(sum(o.quantity * o.unit_price) FILTER (WHERE o.status = 'delivered'), 0) AS delivered_sales,
              COALESCE(sum(o.commission_amount) FILTER (WHERE o.status = 'delivered' AND NOT o.commission_settled), 0) AS due,
              COALESCE(sum(o.commission_amount) FILTER (WHERE o.status IN ('new','confirmed')), 0) AS pending,
              COALESCE(sum(o.commission_amount) FILTER (WHERE o.status = 'delivered' AND o.commission_settled), 0) AS settled,
              count(*) FILTER (WHERE o.status = 'delivered')::int AS delivered_orders
         FROM product_orders o JOIN pharmacies ph ON ph.id = o.pharmacy_id
        GROUP BY ph.id, ph.name ORDER BY due DESC, ph.name`
    );
    const num = (n: unknown) => Math.round(Number(n) * 100) / 100;
    const pharmacies = rows.map((r) => ({ id: r.id, name: r.name, deliveredSales: num(r.delivered_sales), due: num(r.due), pending: num(r.pending), settled: num(r.settled), deliveredOrders: r.delivered_orders }));
    const sum = (k: "due" | "pending" | "settled" | "deliveredSales") => num(pharmacies.reduce((s, p) => s + p[k], 0));
    return ok({ ratePct: COMMISSION_PCT, totals: { due: sum("due"), pending: sum("pending"), settled: sum("settled"), deliveredSales: sum("deliveredSales") }, pharmacies });
  } catch (e) {
    return handle(e);
  }
}

const settle = z.object({ pharmacyId: z.string().uuid() });

/** Admin: mark every delivered, unsettled order of a pharmacy as settled (its commission was collected at payment). */
export async function POST(req: Request) {
  const missing = dbMissing();
  if (missing) return missing;
  const g = await requireRole(req, ["admin"]);
  if (!g.ok) return g.res;
  const p = await parseJson(req, settle);
  if ("res" in p) return p.res;
  try {
    const r = await q1(
      `WITH u AS (UPDATE product_orders SET commission_settled = true, commission_settled_at = now()
                   WHERE pharmacy_id = $1 AND status = 'delivered' AND NOT commission_settled RETURNING commission_amount)
       SELECT COALESCE(sum(commission_amount), 0) AS amount, count(*)::int AS n FROM u`,
      [p.data.pharmacyId]
    );
    return ok({ amount: Math.round(Number(r?.amount ?? 0) * 100) / 100, orders: r?.n ?? 0 });
  } catch (e) {
    return handle(e);
  }
}
