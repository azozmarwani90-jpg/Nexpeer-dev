-- ============================================================
-- NEXPEER — Marketplace Extension Schema
-- Run in: Supabase Dashboard → SQL Editor → New Query → Run
-- ============================================================

-- ── 1. OFFERS ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.offers (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid REFERENCES public.products(id) ON DELETE CASCADE NOT NULL,
  buyer_id   uuid REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  seller_id  uuid REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  amount     numeric(12,2) NOT NULL CHECK (amount > 0),
  status     text NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending','accepted','rejected','cancelled')),
  note       text DEFAULT '',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;

-- Buyer can create offers (seller_id is always set server-side via trigger, never trusted from frontend)
CREATE POLICY "offers_insert_buyer" ON public.offers FOR INSERT
  WITH CHECK (auth.uid() = buyer_id);

-- Buyer or seller can read their own offers
CREATE POLICY "offers_read_own" ON public.offers FOR SELECT
  USING (auth.uid() = buyer_id OR auth.uid() = seller_id);

-- Only the seller can accept/reject
CREATE POLICY "offers_update_seller" ON public.offers FOR UPDATE
  USING (auth.uid() = seller_id);

-- Buyer can cancel their own pending offer
CREATE POLICY "offers_delete_buyer" ON public.offers FOR DELETE
  USING (auth.uid() = buyer_id AND status = 'pending');

-- ── 2. CART ITEMS ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.cart_items (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  product_id uuid REFERENCES public.products(id) ON DELETE CASCADE NOT NULL,
  quantity   int NOT NULL DEFAULT 1 CHECK (quantity > 0),
  created_at timestamptz DEFAULT now(),
  UNIQUE (user_id, product_id)
);

ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "cart_own" ON public.cart_items FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ── 3. ORDERS ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.orders (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id     uuid REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  total_amount numeric(12,2) NOT NULL CHECK (total_amount >= 0),
  status       text NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending','confirmed','shipped','delivered','cancelled')),
  created_at   timestamptz DEFAULT now(),
  updated_at   timestamptz DEFAULT now()
);

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "orders_insert_buyer" ON public.orders FOR INSERT
  WITH CHECK (auth.uid() = buyer_id);

CREATE POLICY "orders_read_own" ON public.orders FOR SELECT
  USING (auth.uid() = buyer_id);

CREATE POLICY "orders_update_own" ON public.orders FOR UPDATE
  USING (auth.uid() = buyer_id);

-- ── 4. ORDER ITEMS ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.order_items (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id   uuid REFERENCES public.orders(id) ON DELETE CASCADE NOT NULL,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  seller_id  uuid REFERENCES public.users(id) ON DELETE SET NULL,
  quantity   int NOT NULL DEFAULT 1,
  unit_price numeric(12,2) NOT NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "order_items_insert_buyer" ON public.order_items FOR INSERT
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.orders WHERE id = order_id AND buyer_id = auth.uid())
  );

CREATE POLICY "order_items_read_own" ON public.order_items FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.orders WHERE id = order_id AND buyer_id = auth.uid())
    OR seller_id = auth.uid()
  );

-- ── 5. ESCROW ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.escrow (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id   uuid REFERENCES public.orders(id) ON DELETE CASCADE NOT NULL UNIQUE,
  amount     numeric(12,2) NOT NULL CHECK (amount >= 0),
  status     text NOT NULL DEFAULT 'held'
               CHECK (status IN ('held','released','refunded')),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.escrow ENABLE ROW LEVEL SECURITY;

CREATE POLICY "escrow_insert_buyer" ON public.escrow FOR INSERT
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.orders WHERE id = order_id AND buyer_id = auth.uid())
  );

CREATE POLICY "escrow_read_own" ON public.escrow FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.orders WHERE id = order_id AND buyer_id = auth.uid())
  );

-- Seller can release (ship), buyer can trigger refund via order cancellation
CREATE POLICY "escrow_update_seller" ON public.escrow FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.order_items oi
      JOIN public.orders o ON o.id = oi.order_id
      WHERE oi.order_id = escrow.order_id AND oi.seller_id = auth.uid()
    )
    OR EXISTS (SELECT 1 FROM public.orders WHERE id = order_id AND buyer_id = auth.uid())
  );
