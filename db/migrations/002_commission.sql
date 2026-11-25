-- Dwano 002: commission tracking (additive only; safe to run more than once).
-- Business model: medicine requests = commission only (no subscription). Subscription applies to Souqak (cosmetics) only.
BEGIN;
ALTER TABLE ops_transactions
  ADD COLUMN IF NOT EXISTS commission_rate numeric(5,2) NOT NULL DEFAULT 5
  CHECK (commission_rate >= 0 AND commission_rate <= 100);
COMMIT;
