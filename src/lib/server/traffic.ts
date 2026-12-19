import { q } from "./db";

const g = globalThis as unknown as { __dwanoVisitsReady?: Promise<void> };

/** Creates the site_visits table on first use (idempotent), so the counter works even if migration 006 was not run by hand. */
export function ensureVisitsTable(): Promise<void> {
  if (!g.__dwanoVisitsReady) {
    g.__dwanoVisitsReady = (async () => {
      await q(`CREATE TABLE IF NOT EXISTS site_visits (
        id bigserial PRIMARY KEY, visitor_id text NOT NULL, path text NOT NULL, new_session boolean NOT NULL DEFAULT false,
        device text, referrer text, created_at timestamptz NOT NULL DEFAULT now())`);
      await q("CREATE INDEX IF NOT EXISTS site_visits_created_idx ON site_visits (created_at DESC)");
      await q("CREATE INDEX IF NOT EXISTS site_visits_visitor_idx ON site_visits (visitor_id, created_at DESC)");
    })().catch((e) => {
      g.__dwanoVisitsReady = undefined;
      throw e;
    });
  }
  return g.__dwanoVisitsReady;
}
