import { z } from "zod";
import { egPhone } from "@/lib/requests";
import { tx } from "@/lib/server/db";
import { dbMissing, fail, handle, ok, parseJson } from "@/lib/server/http";
import { OrderError, cancelGroup } from "@/lib/server/souqak";

export const runtime = "nodejs";

const schema = z.object({ group: z.string().regex(/^SQ-[0-9A-F]{8}$/), phone: egPhone("الهاتف") });

/** Public: the customer cancels their whole order, only within 24 hours of placing it. Stock goes back to the shelf. */
export async function POST(req: Request) {
  const missing = dbMissing();
  if (missing) return missing;
  const p = await parseJson(req, schema);
  if ("res" in p) return p.res;
  try {
    await tx((c) => cancelGroup(c, p.data.group, { phone: p.data.phone }));
    return ok();
  } catch (e) {
    if (e instanceof OrderError) return fail(e.code, e.status);
    return handle(e);
  }
}
