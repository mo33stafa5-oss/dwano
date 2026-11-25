import { requireRole } from "@/lib/server/auth";
import { q1 } from "@/lib/server/db";
import { dbMissing, fail, handle, ok } from "@/lib/server/http";

export const runtime = "nodejs";

/** Remove a drug from the blocklist (the list itself keeps no other history). */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const missing = dbMissing();
  if (missing) return missing;
  const g = await requireRole(req, ["admin"]);
  if (!g.ok) return g.res;
  const { id } = await ctx.params;
  try {
    const r = await q1("DELETE FROM blocked_drugs WHERE id = $1 RETURNING id", [id]);
    return r ? ok() : fail("not-found", 404);
  } catch (e) {
    return handle(e);
  }
}
