-- Additive, idempotent migration for LocalFix Feature Update 3:
-- Adds 4-digit job start OTP/PIN, optional problem photo, urgent flag,
-- and ensures Cash / bKash / Nagad payment support on public.payments.

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS start_otp VARCHAR(6) NULL,
  ADD COLUMN IF NOT EXISTS otp_verified_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS problem_photo_url TEXT NULL,
  ADD COLUMN IF NOT EXISTS is_urgent BOOLEAN NOT NULL DEFAULT FALSE;

-- Backfill any existing confirmed bookings without a start PIN so home-safety verification works immediately.
UPDATE public.bookings
   SET start_otp = LPAD((FLOOR(1000 + RANDOM() * 9000))::INT::TEXT, 4, '0')
 WHERE status = 'confirmed'
   AND (start_otp IS NULL OR start_otp = '');

-- Ensure public.payments supports invoice_no, method ('cash','bkash','nagad', etc.), transaction_ref, and status.
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS invoice_no VARCHAR(30) NULL,
  ADD COLUMN IF NOT EXISTS method VARCHAR(50) NULL,
  ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'paid',
  ADD COLUMN IF NOT EXISTS transaction_ref VARCHAR(100) NULL,
  ADD COLUMN IF NOT EXISTS refund_ref VARCHAR(100) NULL;

DO $$
DECLARE
  c_name text;
BEGIN
  FOR c_name IN
    SELECT con.conname
      FROM pg_constraint con
      JOIN pg_class rel ON rel.oid = con.conrelid
      JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
     WHERE nsp.nspname = 'public'
       AND rel.relname = 'payments'
       AND con.contype = 'c'
       AND pg_get_constraintdef(con.oid) ILIKE '%method%'
  LOOP
    EXECUTE format('ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS %I', c_name);
  END LOOP;
END $$;

ALTER TABLE public.payments
  ADD CONSTRAINT chk_payments_method
  CHECK (method IS NULL OR LOWER(method) IN ('cash', 'bkash', 'nagad', 'bank', 'card'));
