-- ============================================================
-- NEXPEER — Fix RLS + Storage Policies
-- Run this ENTIRE file in:
-- Supabase Dashboard → SQL Editor → New Query → Paste → Run
-- ============================================================

-- ── 1. PRODUCT_IMAGES table policies ────────────────────────
-- Drop existing (in case they already exist and conflict)
DROP POLICY IF EXISTS "images_read_all"    ON public.product_images;
DROP POLICY IF EXISTS "images_insert_auth" ON public.product_images;
DROP POLICY IF EXISTS "images_delete_own"  ON public.product_images;

-- Enable RLS (safe to run even if already enabled)
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;

-- Anyone can view product images
CREATE POLICY "images_read_all"
ON public.product_images FOR SELECT
USING (true);

-- Authenticated users can insert images for their own products.
-- Uses auth.jwt() to avoid a JOIN on public.users that can fail.
CREATE POLICY "images_insert_auth"
ON public.product_images FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.products
    WHERE id = product_id
      AND seller_id = auth.uid()
  )
);

-- Owner can delete their product's images
CREATE POLICY "images_delete_own"
ON public.product_images FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM public.products
    WHERE id = product_id
      AND seller_id = auth.uid()
  )
);

-- ── 2. PRODUCTS policies — fix admin check that breaks on missing users row ──
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS quantity integer NOT NULL DEFAULT 1;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS quantity integer NOT NULL DEFAULT 1;

DROP POLICY IF EXISTS "products_update_own"     ON public.products;
DROP POLICY IF EXISTS "products_delete_own"     ON public.products;
DROP POLICY IF EXISTS "products_read_approved"  ON public.products;

-- Read: approved listings visible to all; pending visible to owner or admin
CREATE POLICY "products_read_approved"
ON public.products FOR SELECT
USING (
  status = 'approved'
  OR auth.uid() = seller_id
  OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'admin'
);

-- Update: own products or admin (via JWT — no public.users join)
CREATE POLICY "products_update_own"
ON public.products FOR UPDATE
USING (
  auth.uid() = seller_id
  OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'admin'
);

-- Delete: own products or admin
CREATE POLICY "products_delete_own"
ON public.products FOR DELETE
USING (
  auth.uid() = seller_id
  OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'admin'
);

-- ── 3. STORAGE bucket + policies ────────────────────────────
-- Create the bucket if it doesn't exist (public = true so URLs work)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'product-images',
  'product-images',
  true,
  10485760,   -- 10 MB per file
  ARRAY['image/jpeg','image/png','image/webp','image/gif']
)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Drop old storage policies (safe)
DROP POLICY IF EXISTS "product_images_read_public"  ON storage.objects;
DROP POLICY IF EXISTS "product_images_upload_auth"  ON storage.objects;
DROP POLICY IF EXISTS "product_images_delete_own"   ON storage.objects;

-- Public read (needed for <img src="..."> to work)
CREATE POLICY "product_images_read_public"
ON storage.objects FOR SELECT
USING (bucket_id = 'product-images');

-- Authenticated users can upload
CREATE POLICY "product_images_upload_auth"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'product-images');

-- Owner can delete their own files
CREATE POLICY "product_images_delete_own"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'product-images'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- ── 4. USERS table — allow insert so FK never blocks product submit ──
DROP POLICY IF EXISTS "users_insert_own" ON public.users;

CREATE POLICY "users_insert_own"
ON public.users FOR INSERT
WITH CHECK (auth.uid() = id);

-- ── 5. Backfill any missing public.users rows ────────────────
-- This ensures the FK from products.seller_id → users.id never fails
INSERT INTO public.users (id, name, email, role)
SELECT
  id,
  COALESCE(raw_user_meta_data->>'name', email, 'User'),
  COALESCE(email, ''),
  COALESCE(raw_user_meta_data->>'role', 'user')
FROM auth.users
ON CONFLICT (id) DO NOTHING;

-- 6. ORDERS lifecycle policies
DROP POLICY IF EXISTS "orders_buyer_read" ON public.orders;
DROP POLICY IF EXISTS "orders_buyer_update" ON public.orders;
DROP POLICY IF EXISTS "orders_seller_read" ON public.orders;
DROP POLICY IF EXISTS "orders_seller_update" ON public.orders;
DROP POLICY IF EXISTS "order_items_parties_read" ON public.order_items;

CREATE POLICY "orders_buyer_read"
ON public.orders FOR SELECT
USING (auth.uid() = buyer_id);

CREATE POLICY "orders_buyer_update"
ON public.orders FOR UPDATE
USING (auth.uid() = buyer_id);

CREATE POLICY "orders_seller_read"
ON public.orders FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.order_items
    WHERE order_id = id AND seller_id = auth.uid()
  )
);

CREATE POLICY "orders_seller_update"
ON public.orders FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.order_items
    WHERE order_id = id AND seller_id = auth.uid()
  )
);

CREATE POLICY "order_items_parties_read"
ON public.order_items FOR SELECT
USING (
  auth.uid() = seller_id
  OR EXISTS (
    SELECT 1 FROM public.orders
    WHERE id = order_id AND buyer_id = auth.uid()
  )
);
