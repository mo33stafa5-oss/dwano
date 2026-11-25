import { egPhone } from "@/lib/requests";
import { q } from "@/lib/server/db";
import { dbMissing, fail, handle, ok } from "@/lib/server/http";
import { CANCEL_WINDOW_HOURS } from "@/lib/server/souqak";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public: a customer re-opens their own orders. Needs the order codes (kept in their browser) AND the phone used. */
export async function GET(req: Request) {
  const missing = dbMissing();
  if (missing) return missing;
  const sp = new URL(req.url).searchParams;
  const codes = (sp.get("codes") ?? "").split(",").map((s) => s.trim()).filter((s) => /^SQ-[0-9A-F]{8}$/.test(s)).slice(0, 20);
  const phone = egPhone("الهاتف").safeParse(sp.get("phone") ?? "");
  if (!codes.length || !phone.success) return ok({ orders: [] });
  try {
    const rows = await q(
      `SELECT id, group_id, product_name, quantity, unit_price, status, created_at,
              (now() < created_at + ($3 || ' hours')::interval) AS in_window
         FROM product_orders WHERE group_id = ANY($1::text[]) AND phone = $2 ORDER BY created_at DESC, id`,
      [codes, phone.data, String(CANCEL_WINDOW_HOURS)]
    );
    type Group = { id: string; createdAt: string; status: string; total: number; canCancel: boolean; cancelUntil: string; lines: { name: string; quantity: number; unitPrice: number; status: string }[] };
    const by = new Map<string, Group>();
    for (const r of rows) {
      const g: Group = by.get(r.group_id) ?? { id: r.group_id, createdAt: r.created_at, status: "", total: 0, canCancel: false, cancelUntil: new Date(new Date(r.created_at).getTime() + CANCEL_WINDOW_HOURS * 3600_000).toISOString(), lines: [] };
      g.lines.push({ name: r.product_name, quantity: r.quantity, unitPrice: r.unit_price, status: r.status });
      if (r.status !== "cancelled") g.total += r.quantity * r.unit_price;
      by.set(r.group_id, g);
    }
    const orders = [...by.values()].map((g) => {
      const st = g.lines.map((l) => l.status);
      const status = st.every((s) => s === "cancelled") ? "cancelled" : st.some((s) => s === "delivered") ? "delivered" : st.some((s) => s === "confirmed") ? "confirmed" : "new";
      const inWindow = rows.find((r) => r.group_id === g.id)?.in_window as boolean;
      return { ...g, status, total: Math.round(g.total * 100) / 100, canCancel: inWindow && (status === "new" || status === "confirmed") };
    });
    return ok({ orders });
  } catch (e) {
    return handle(e);
  }
}
