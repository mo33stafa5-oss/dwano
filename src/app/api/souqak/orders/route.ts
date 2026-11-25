import { randomBytes } from "node:crypto";
import { z } from "zod";
import { egPhone } from "@/lib/requests";
import { cairoToday, q1, tx } from "@/lib/server/db";
import { clientIpHash, dbMissing, fail, handle, ok, parseJson } from "@/lib/server/http";
import { OrderError, placeOrder } from "@/lib/server/souqak";

export const runtime = "nodejs";

const schema = z.object({
  items: z.array(z.object({ productId: z.string().uuid(), quantity: z.number().int().min(1).max(20) })).min(1).max(30),
  customerName: z.string().trim().min(2).max(100),
  phone: egPhone("الهاتف"),
  address: z.string().trim().min(3).max(250),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});

/** Public: a customer sends a cart (no account, no online payment). Prices come from the DB. Stock is reserved immediately. */
export async function POST(req: Request) {
  const missing = dbMissing();
  if (missing) return missing;
  const p = await parseJson(req, schema);
  if ("res" in p) return p.res;
  const d = p.data;
  const ip = clientIpHash(req);
  try {
    const recent = await q1("SELECT count(*)::int AS n FROM product_orders WHERE ip_hash = $1 AND created_at > now() - interval '10 minutes'", [ip]);
    if ((recent?.n ?? 0) >= 20) return fail("rate-limited", 429);
    const group = `SQ-${randomBytes(4).toString("hex").toUpperCase()}`;
    const res = await tx((c) =>
      placeOrder(c, { group, items: d.items, customer: { name: d.customerName, phone: d.phone, address: d.address, notes: d.notes }, today: cairoToday(), ip, audience: "public" })
    );
    return ok({ id: group, total: res.total, lines: res.lines }, 201);
  } catch (e) {
    if (e instanceof OrderError) return fail(e.code, e.status);
    return handle(e);
  }
}
