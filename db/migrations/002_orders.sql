-- db/migrations/002_orders.sql
-- Order lifecycle: create, list, status transitions, M-Pesa callback matching.
CREATE TABLE IF NOT EXISTS orders (
id SERIAL PRIMARY KEY,
buyer_id TEXT NOT NULL,
customer_name TEXT NOT NULL,
customer_email TEXT NOT NULL,
customer_phone TEXT NOT NULL DEFAULT '',
items JSONB NOT NULL,
total_kes INTEGER NOT NULL CHECK (total_kes > 0),
status TEXT NOT NULL DEFAULT 'pending'
CHECK (status IN ('pending','paid','shipped','delivered','cancelled')),
payment_method TEXT NOT NULL DEFAULT 'mpesa'
CHECK (payment_method IN ('mpesa','cod')),
payment_status TEXT NOT NULL DEFAULT 'unpaid'
CHECK (payment_status IN ('unpaid','pending','paid','failed','refunded')),
mpesa_checkout_request_id TEXT,
mpesa_receipt TEXT,
mpesa_phone TEXT,
created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
paid_at TIMESTAMPTZ,
shipped_at TIMESTAMPTZ,
delivered_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_orders_buyer_created ON orders (buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status) WHERE status <> 'delivered';
CREATE INDEX IF NOT EXISTS idx_orders_mpesa_checkout ON orders (mpesa_checkout_request_id)
WHERE mpesa_checkout_request_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders (created_at DESC);