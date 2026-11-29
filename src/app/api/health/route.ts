import { dbConfigured, q } from "@/lib/server/db";
import { ok } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public diagnostics: booleans only, never values. Open /api/health to see why requests or logins fail. */
export async function GET() {
  const out: Record<string, unknown> = {
    dbConfigured,
    sessionSecretSet: Boolean(process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD),
    adminPasswordSet: Boolean(process.env.ADMIN_PASSWORD),
  };
  if (dbConfigured) {
    try {
      await q("SELECT 1");
      out.dbReachable = true;
      const t = await q("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ANY($1::text[])", [["users", "medicine_requests", "prescriptions", "pharmacies", "product_orders"]]);
      const have = new Set(t.map((r) => r.table_name));
      out.tables = Object.fromEntries(["users", "medicine_requests", "prescriptions", "pharmacies", "product_orders"].map((n) => [n, have.has(n)]));
    } catch (e) {
      out.dbReachable = false;
      out.dbErrorCode = (e as { code?: string })?.code ?? "unknown";
    }
  }
  return ok(out);
}
