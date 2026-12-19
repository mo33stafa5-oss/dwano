import { z } from "zod";
import { q1 } from "@/lib/server/db";
import { dbMissing, handle, ok, parseJson } from "@/lib/server/http";
import { ensureVisitsTable } from "@/lib/server/traffic";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  vid: z.string().regex(/^[a-z0-9-]{8,64}$/i),
  path: z.string().trim().min(1).max(200),
  newSession: z.boolean().default(false),
  referrer: z.string().max(200).optional(),
});

const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|whatsapp|curl|wget/i;

/** Public, anonymous: records one page view (random browser id, no cookie, no IP stored). Never fails the page. */
export async function POST(req: Request) {
  const missing = dbMissing();
  if (missing) return missing;
  const p = await parseJson(req, schema);
  if ("res" in p) return p.res;
  const ua = req.headers.get("user-agent") ?? "";
  if (BOT.test(ua)) return ok({ skipped: true });
  const d = p.data;
  if (/^\/(admin|pharmacy|login|register|api)/.test(d.path)) return ok({ skipped: true });
  const device = /ipad|tablet/i.test(ua) ? "tablet" : /mobi|android|iphone/i.test(ua) ? "mobile" : "desktop";
  try {
    await ensureVisitsTable();
    // flood guard (max 60 events per visitor per hour) and insert in ONE statement
    await q1(
      `INSERT INTO site_visits (visitor_id, path, new_session, device, referrer)
       SELECT $1,$2,$3,$4,$5 WHERE (SELECT count(*) FROM site_visits WHERE visitor_id = $1 AND created_at > now() - interval '1 hour') < 60`,
      [d.vid, d.path, d.newSession, device, d.referrer || null]
    );
    return ok();
  } catch (e) {
    return handle(e);
  }
}
