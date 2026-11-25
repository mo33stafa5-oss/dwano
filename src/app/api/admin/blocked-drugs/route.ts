import { z } from "zod";
import { normalizeAr } from "@/lib/search";
import { requireRole } from "@/lib/server/auth";
import { q, q1 } from "@/lib/server/db";
import { dbMissing, handle, ok, parseJson } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const missing = dbMissing();
  if (missing) return missing;
  const g = await requireRole(req, ["admin"]);
  if (!g.ok) return g.res;
  try {
    const rows = await q("SELECT id, name, note, created_at FROM blocked_drugs ORDER BY name_norm");
    return ok({ drugs: rows.map((r) => ({ id: r.id, name: r.name, note: r.note, createdAt: r.created_at })) });
  } catch (e) {
    return handle(e);
  }
}

const schema = z.object({ name: z.string().trim().min(2).max(80), note: z.string().trim().max(200).optional().or(z.literal("")) });

/** Add a scheduled drug. Any request or listing whose name contains it is blocked and never stored or shown. */
export async function POST(req: Request) {
  const missing = dbMissing();
  if (missing) return missing;
  const g = await requireRole(req, ["admin"]);
  if (!g.ok) return g.res;
  const p = await parseJson(req, schema);
  if ("res" in p) return p.res;
  try {
    const r = await q1("INSERT INTO blocked_drugs (name, name_norm, note) VALUES ($1,$2,$3) RETURNING id", [p.data.name, normalizeAr(p.data.name), p.data.note || null]);
    return ok({ id: r!.id }, 201);
  } catch (e) {
    return handle(e);
  }
}
