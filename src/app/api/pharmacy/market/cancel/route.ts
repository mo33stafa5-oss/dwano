import { z } from "zod";
import { requirePharmacy } from "@/lib/server/auth";
import { tx } from "@/lib/server/db";
import { dbMissing, fail, handle, ok, parseJson } from "@/lib/server/http";
import { OrderError, cancelGroup } from "@/lib/server/souqak";

export const runtime = "nodejs";

const schema = z.object({ group: z.string().regex(/^SQ-[0-9A-F]{8}$/) });

/** A pharmacy cancels its own purchase within 24 hours. */
export async function POST(req: Request) {
  const missing = dbMissing();
  if (missing) return missing;
  const g = await requirePharmacy(req, false);
  if (!g.ok) return g.res;
  const p = await parseJson(req, schema);
  if ("res" in p) return p.res;
  try {
    await tx((c) => cancelGroup(c, p.data.group, { buyerPharmacyId: g.pharmacy.id }));
    return ok();
  } catch (e) {
    if (e instanceof OrderError) return fail(e.code, e.status);
    return handle(e);
  }
}
