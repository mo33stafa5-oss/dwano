-- Site traffic counter (anonymous, cookie-less). ADDITIVE: one new table, nothing existing is touched.
-- The app also creates this table on first use (CREATE TABLE IF NOT EXISTS), so running this file is optional but safe.
CREATE TABLE IF NOT EXISTS site_visits (
  id          bigserial PRIMARY KEY,
  visitor_id  text NOT NULL,
  path        text NOT NULL,
  new_session boolean NOT NULL DEFAULT false,
  device      text,
  referrer    text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS site_visits_created_idx ON site_visits (created_at DESC);
CREATE INDEX IF NOT EXISTS site_visits_visitor_idx ON site_visits (visitor_id, created_at DESC);
