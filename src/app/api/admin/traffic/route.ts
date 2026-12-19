import { requireRole } from "@/lib/server/auth";
import { q, type Row } from "@/lib/server/db";
import { dbMissing, handle, ok } from "@/lib/server/http";
import { ensureVisitsTable } from "@/lib/server/traffic";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TZ = "Africa/Cairo";

/** Admin only: visit counters + automatic averages by hour / weekday for visits and orders (Cairo time). */
export async function GET(req: Request) {
  const missing = dbMissing();
  if (missing) return missing;
  const g = await requireRole(req, ["admin"]);
  if (!g.ok) return g.res;
  const days = Math.min(90, Math.max(7, Number(new URL(req.url).searchParams.get("days")) || 30));
  try {
    await ensureVisitsTable();
    // Every query is independent: one failing query no longer takes the whole dashboard down. Failures are reported in `warnings`.
    const warnings: string[] = [];
    const safe = async (name: string, p: Promise<Row[]>): Promise<Row[]> => {
      try { return await p; } catch { warnings.push(name); return []; }
    };
    const D = String(days);
    const SINCE = "created_at > now() - ($1 || ' days')::interval";
    // orders = medicine requests + Souqak customer orders (one per cart) + pharmacy-to-pharmacy orders (one per cart)
    const ORDERS = `
      SELECT created_at, 'request' AS kind FROM medicine_requests WHERE ${SINCE}
      UNION ALL SELECT min(created_at), 'souqak' FROM product_orders WHERE buyer_pharmacy_id IS NULL AND ${SINCE} GROUP BY coalesce(group_id, id)
      UNION ALL SELECT min(created_at), 'b2b' FROM product_orders WHERE buyer_pharmacy_id IS NOT NULL AND ${SINCE} GROUP BY coalesce(group_id, id)`;
    const [todayR, totalsR, daily, byHourVisits, byDowVisits, byHourOrders, byDowOrders, ordersR, kindR, topPages, devices, returningR] = await Promise.all([
      safe("today", q(`SELECT count(*) FILTER (WHERE new_session)::int AS visits, count(DISTINCT visitor_id)::int AS visitors, count(*)::int AS pageviews
         FROM site_visits WHERE created_at > now() - interval '2 days' AND (created_at AT TIME ZONE '${TZ}')::date = (now() AT TIME ZONE '${TZ}')::date`)),
      safe("totals", q(`SELECT count(*) FILTER (WHERE new_session)::int AS visits, count(DISTINCT visitor_id)::int AS visitors, count(*)::int AS pageviews, min(created_at) AS since
         FROM site_visits WHERE ${SINCE}`, [D])),
      safe("daily", q(`SELECT to_char(d::date,'YYYY-MM-DD') AS day, coalesce(v.visits,0)::int AS visits, coalesce(v.visitors,0)::int AS visitors, coalesce(v.pageviews,0)::int AS pageviews
         FROM generate_series(((now() AT TIME ZONE '${TZ}')::date - ($1::int - 1)), (now() AT TIME ZONE '${TZ}')::date, interval '1 day') d
         LEFT JOIN (SELECT (created_at AT TIME ZONE '${TZ}')::date AS day, count(*) FILTER (WHERE new_session) AS visits, count(DISTINCT visitor_id) AS visitors, count(*) AS pageviews
                      FROM site_visits WHERE ${SINCE.replace("$1 ||", "$1::text ||")} GROUP BY 1) v ON v.day = d::date
        ORDER BY d`, [days])),
      safe("hours-visits", q(`SELECT extract(hour FROM created_at AT TIME ZONE '${TZ}')::int AS k, count(*) FILTER (WHERE new_session)::int AS n FROM site_visits WHERE ${SINCE} GROUP BY 1`, [D])),
      safe("weekdays-visits", q(`SELECT extract(dow FROM created_at AT TIME ZONE '${TZ}')::int AS k, count(*) FILTER (WHERE new_session)::int AS n FROM site_visits WHERE ${SINCE} GROUP BY 1`, [D])),
      safe("hours-orders", q(`SELECT extract(hour FROM created_at AT TIME ZONE '${TZ}')::int AS k, count(*)::int AS n FROM (${ORDERS}) o GROUP BY 1`, [D])),
      safe("weekdays-orders", q(`SELECT extract(dow FROM created_at AT TIME ZONE '${TZ}')::int AS k, count(*)::int AS n FROM (${ORDERS}) o GROUP BY 1`, [D])),
      safe("orders", q(`SELECT count(*)::int AS n, count(*) FILTER (WHERE (created_at AT TIME ZONE '${TZ}')::date = (now() AT TIME ZONE '${TZ}')::date)::int AS today FROM (${ORDERS}) o`, [D])),
      safe("orders-kind", q(`SELECT count(*) FILTER (WHERE kind='request')::int AS requests, count(*) FILTER (WHERE kind='souqak')::int AS souqak, count(*) FILTER (WHERE kind='b2b')::int AS b2b FROM (${ORDERS}) o`, [D])),
      safe("top-pages", q(`SELECT path, count(*)::int AS n FROM site_visits WHERE ${SINCE} GROUP BY 1 ORDER BY n DESC LIMIT 8`, [D])),
      safe("devices", q(`SELECT coalesce(device,'desktop') AS device, count(*) FILTER (WHERE new_session)::int AS n FROM site_visits WHERE ${SINCE} GROUP BY 1`, [D])),
      safe("returning", q(`SELECT count(*)::int AS visitors, count(*) FILTER (WHERE first_seen < (now() AT TIME ZONE '${TZ}')::date)::int AS returning
         FROM (SELECT visitor_id, min(created_at AT TIME ZONE '${TZ}') AS first_seen FROM site_visits WHERE visitor_id IN (SELECT DISTINCT visitor_id FROM site_visits WHERE ${SINCE}) GROUP BY 1) a`, [D])),
    ]);
    const today = todayR[0] ?? { visits: 0, visitors: 0, pageviews: 0 };
    const totals = totalsR[0] ?? { visits: 0, visitors: 0, pageviews: 0, since: null };
    const ordersTotal = ordersR[0], ordersByKind = kindR[0] ?? { requests: 0, souqak: 0, b2b: 0 }, returning = returningR[0];
    const fill = (rows: Row[], size: number) => Array.from({ length: size }, (_, i) => rows.find((r) => r.k === i)?.n ?? 0);
    const sumVisits = daily.reduce((s, d) => s + d.visits, 0);
    return ok({
      days,
      today: { ...today, orders: ordersTotal?.today ?? 0 },
      totals: { ...totals, orders: ordersTotal?.n ?? 0, avgVisitsPerDay: Math.round((sumVisits / days) * 10) / 10, avgOrdersPerDay: Math.round(((ordersTotal?.n ?? 0) / days) * 10) / 10, returningVisitors: returning?.returning ?? 0, allVisitors: returning?.visitors ?? 0 },
      ordersByKind,
      daily,
      hours: { visits: fill(byHourVisits, 24), orders: fill(byHourOrders, 24) },
      weekdays: { visits: fill(byDowVisits, 7), orders: fill(byDowOrders, 7) },
      topPages,
      devices,
      warnings,
    });
  } catch (e) {
    return handle(e);
  }
}
