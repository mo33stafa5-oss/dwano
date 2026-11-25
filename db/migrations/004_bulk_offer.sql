-- Quantity-tier offer for pharmacy-to-pharmacy medicines: "buy bulk_min_qty or more at bulk_price each". ADDITIVE.
BEGIN;
ALTER TABLE products ADD COLUMN IF NOT EXISTS bulk_min_qty integer;
ALTER TABLE products ADD COLUMN IF NOT EXISTS bulk_price numeric(10,2);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_bulk_check') THEN
    ALTER TABLE products ADD CONSTRAINT products_bulk_check CHECK ((bulk_min_qty IS NULL AND bulk_price IS NULL) OR (bulk_min_qty >= 2 AND bulk_price >= 0));
  END IF;
END $$;
COMMIT;
