/* ============================================================
   NEXPEER — Marketplace Extension Schema
   Run this in Supabase SQL Editor after fix_rls.sql
   Implements: Offers · Cart · Orders · Escrow
   ============================================================ */

-- ────────────────────────────────────────────────────────────
-- 1. OFFERS  (price negotiation between buyer and seller)
-- ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.offers (
  id         uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid          NOT NULL REFERENCES public.products(id)  ON DELETE CASCADE,
  buyer_id   uuid          NOT NULL REFERENCES public.users(id)     ON DELETE CASCADE,
  seller_id  uuid          NOT NULL REFERENCES public.users(id)     ON DELETE CASCADE,
  amount     numeric(12,2) NOT NULL CHECK (amount > 0),
  status     text          NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending','accepted','rejected','withdrawn')),
  note       text,
  created_at timestamptz   NOT NULL DEFAULT now()
);

ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "offers_buyer_insert"
  ON public.offers FOR INSERT
  WITH CHECK (auth.uid() = buyer_id);

CREATE POLICY "offers_read_parties"
  ON public.offers FOR SELECT
  USING (auth.uid() = buyer_id OR auth.uid() = seller_id);

CREATE POLICY "offers_update_parties"
  ON public.offers FOR UPDATE
  USING (auth.uid() = seller_id OR auth.uid() = buyer_id);


-- ────────────────────────────────────────────────────────────
-- 2. CART ITEMS  (saved items before checkout)
-- ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.cart_items (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid        NOT NULL REFERENCES public.users(id)    ON DELETE CASCADE,
  product_id uuid        NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  added_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);

ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "cart_own"
  ON public.cart_items FOR ALL
  USING  (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);


-- ────────────────────────────────────────────────────────────
-- 3. ORDERS  (placed checkout transactions)
-- ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.orders (
  id           uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id     uuid          NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  total_amount numeric(12,2) NOT NULL CHECK (total_amount >= 0),
  status       text          NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending','confirmed','shipped','completed','cancelled')),
  created_at   timestamptz   NOT NULL DEFAULT now()
);

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "orders_buyer_insert"
  ON public.orders FOR INSERT
  WITH CHECK (auth.uid() = buyer_id);

CREATE POLICY "orders_buyer_read"
  ON public.orders FOR SELECT
  USING (auth.uid() = buyer_id);

CREATE POLICY "orders_buyer_update"
  ON public.orders FOR UPDATE
  USING (auth.uid() = buyer_id);


-- ────────────────────────────────────────────────────────────
-- 4. ORDER ITEMS  (line items per order)
-- ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.order_items (
  id         uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id   uuid          NOT NULL REFERENCES public.orders(id)   ON DELETE CASCADE,
  product_id uuid          NOT NULL REFERENCES public.products(id),
  seller_id  uuid          NOT NULL REFERENCES public.users(id),
  price      numeric(12,2) NOT NULL CHECK (price >= 0),
  quantity   int           NOT NULL DEFAULT 1 CHECK (quantity >= 1)
);

ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "order_items_buyer_insert"
  ON public.order_items FOR INSERT
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.orders WHERE id = order_id AND buyer_id = auth.uid())
  );

CREATE POLICY "order_items_buyer_read"
  ON public.order_items FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.orders WHERE id = order_id AND buyer_id = auth.uid())
    OR auth.uid() = seller_id
  );

CREATE POLICY "orders_seller_update"
  ON public.orders FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.order_items
      WHERE order_id = id AND seller_id = auth.uid()
    )
  );

CREATE POLICY "orders_seller_read"
  ON public.orders FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.order_items
      WHERE order_id = id AND seller_id = auth.uid()
    )
  );


-- ────────────────────────────────────────────────────────────
-- 5. ESCROW  (simulated payment hold)
-- ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.escrow (
  id         uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id   uuid          NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  amount     numeric(12,2) NOT NULL CHECK (amount >= 0),
  status     text          NOT NULL DEFAULT 'held'
               CHECK (status IN ('held','released','refunded')),
  created_at timestamptz   NOT NULL DEFAULT now()
);

ALTER TABLE public.escrow ENABLE ROW LEVEL SECURITY;

CREATE POLICY "escrow_buyer_insert"
  ON public.escrow FOR INSERT
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.orders WHERE id = order_id AND buyer_id = auth.uid())
  );

CREATE POLICY "escrow_read_parties"
  ON public.escrow FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      LEFT JOIN public.order_items oi ON oi.order_id = o.id
      WHERE o.id = order_id
        AND (o.buyer_id = auth.uid() OR oi.seller_id = auth.uid())
    )
  );

CREATE POLICY "escrow_update_parties"
  ON public.escrow FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      LEFT JOIN public.order_items oi ON oi.order_id = o.id
      WHERE o.id = order_id
        AND (o.buyer_id = auth.uid() OR oi.seller_id = auth.uid())
    )
  );
