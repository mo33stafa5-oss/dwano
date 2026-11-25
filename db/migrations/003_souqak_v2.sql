-- Souqak v2: offers, medicines for pharmacies, expiry, cart orders, 20% commission, blocked drugs.
-- ADDITIVE: only IF NOT EXISTS columns/tables and one widened CHECK. Nothing is dropped or deleted.
-- The old warehouse tables are left untouched (the feature is removed from the app); drop them manually later if you want.

BEGIN;

-- products ---------------------------------------------------------------
ALTER TABLE products ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'cosmetic';
ALTER TABLE products ADD COLUMN IF NOT EXISTS audience text NOT NULL DEFAULT 'public';
ALTER TABLE products ADD COLUMN IF NOT EXISTS offer_price numeric(10,2);
ALTER TABLE products ADD COLUMN IF NOT EXISTS expiry_date date;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_kind_check') THEN
    ALTER TABLE products ADD CONSTRAINT products_kind_check CHECK (kind IN ('cosmetic','medicine'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_audience_check') THEN
    ALTER TABLE products ADD CONSTRAINT products_audience_check CHECK (audience IN ('public','pharmacies'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_offer_price_check') THEN
    ALTER TABLE products ADD CONSTRAINT products_offer_price_check CHECK (offer_price IS NULL OR offer_price >= 0);
  END IF;
END $$;

-- medicines need their own category value
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_category_check;
ALTER TABLE products ADD CONSTRAINT products_category_check CHECK (category IN ('cosmetics','skincare','haircare','personal_care','medicine'));

CREATE INDEX IF NOT EXISTS products_kind_idx ON products (kind, audience) WHERE is_active;

-- product_orders (one row per cart line; lines of one cart share group_id) -------------
ALTER TABLE product_orders ADD COLUMN IF NOT EXISTS group_id text;
ALTER TABLE product_orders ADD COLUMN IF NOT EXISTS buyer_pharmacy_id uuid REFERENCES pharmacies(id) ON DELETE RESTRICT;
ALTER TABLE product_orders ADD COLUMN IF NOT EXISTS stock_reserved boolean NOT NULL DEFAULT false;
ALTER TABLE product_orders ADD COLUMN IF NOT EXISTS commission_rate numeric(5,2) NOT NULL DEFAULT 20;
ALTER TABLE product_orders ADD COLUMN IF NOT EXISTS commission_amount numeric(10,2) NOT NULL DEFAULT 0;
ALTER TABLE product_orders ADD COLUMN IF NOT EXISTS commission_settled boolean NOT NULL DEFAULT false;
ALTER TABLE product_orders ADD COLUMN IF NOT EXISTS commission_settled_at timestamptz;

CREATE INDEX IF NOT EXISTS product_orders_group_idx ON product_orders (group_id);
CREATE INDEX IF NOT EXISTS product_orders_buyer_idx ON product_orders (buyer_pharmacy_id, created_at DESC);

-- blocked (scheduled / controlled) drugs ------------------------------------
CREATE TABLE IF NOT EXISTS blocked_drugs (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL,
  name_norm  text NOT NULL,
  note       text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS blocked_drugs_norm_uq ON blocked_drugs (name_norm);

COMMIT;
