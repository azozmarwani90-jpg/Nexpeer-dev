-- ============================================================
-- NEXPEER — Supabase PostgreSQL Schema
-- Run this in the Supabase SQL Editor
-- ============================================================

-- 1. USERS (extends auth.users)
create table if not exists public.users (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text not null,
  name        text not null,
  avatar_url  text default '',
  location    text default '',
  role        text not null default 'user' check (role in ('user','admin')),
  rating      numeric(3,1) default 0,
  sales_count int default 0,
  about       text default '',
  response_time text default '< 1 hour',
  created_at  timestamptz default now()
);

-- 2. CATEGORIES
create table if not exists public.categories (
  id         serial primary key,
  name       text not null unique,
  icon       text default '📦',
  created_at timestamptz default now()
);

insert into public.categories (name, icon) values
  ('Mobiles',      '📱'),
  ('Electronics',  '💻'),
  ('Gaming',       '🎮'),
  ('Cars',         '🚗'),
  ('Home & Living','🛋'),
  ('Fashion',      '👗'),
  ('Books',        '📚'),
  ('Sports',       '⚽'),
  ('Other',        '📦')
on conflict (name) do nothing;

-- 3. PRODUCTS
create table if not exists public.products (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  description text default '',
  price       numeric(12,2) not null check (price >= 0),
  quantity    integer not null default 1,
  condition   text not null default 'Good' check (condition in ('New','Like New','Excellent','Good','Fair')),
  category_id int references public.categories(id),
  location    text not null default '',
  seller_id   uuid references public.users(id) on delete cascade not null,
  status      text not null default 'pending' check (status in ('pending','approved','rejected')),
  badge       text default '' check (badge in ('','verified','featured')),
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

-- 4. PRODUCT IMAGES
create table if not exists public.product_images (
  id         serial primary key,
  product_id uuid references public.products(id) on delete cascade not null,
  url        text not null,
  is_primary boolean default false,
  created_at timestamptz default now()
);

-- 5. MESSAGES
create table if not exists public.messages (
  id          uuid primary key default gen_random_uuid(),
  sender_id   uuid references public.users(id) on delete cascade not null,
  receiver_id uuid references public.users(id) on delete cascade not null,
  product_id  uuid references public.products(id) on delete set null,
  content     text not null,
  read        boolean default false,
  created_at  timestamptz default now()
);

-- 6. REVIEWS
create table if not exists public.reviews (
  id          uuid primary key default gen_random_uuid(),
  reviewer_id uuid references public.users(id) on delete cascade not null,
  seller_id   uuid references public.users(id) on delete cascade not null,
  product_id  uuid references public.products(id) on delete set null,
  rating      int not null check (rating >= 1 and rating <= 5),
  comment     text default '',
  created_at  timestamptz default now(),
  unique (reviewer_id, product_id)
);

-- 7. FAVORITES
create table if not exists public.favorites (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references public.users(id) on delete cascade not null,
  product_id uuid references public.products(id) on delete cascade not null,
  created_at timestamptz default now(),
  unique (user_id, product_id)
);

-- 8. REPORTS
create table if not exists public.reports (
  id               uuid primary key default gen_random_uuid(),
  reporter_id      uuid references public.users(id) on delete cascade not null,
  product_id       uuid references public.products(id) on delete set null,
  reported_user_id uuid references public.users(id) on delete set null,
  reason           text not null,
  description      text default '',
  status           text default 'pending' check (status in ('pending','resolved','dismissed')),
  created_at       timestamptz default now()
);

-- ── UPDATED_AT trigger ──────────────────────────────────────
create or replace function update_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;
create trigger products_updated_at before update on public.products
  for each row execute procedure update_updated_at();

-- ── Auto-create profile on signup ──────────────────────────
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.users (id, email, name, avatar_url, location, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email,'@',1)),
    coalesce(new.raw_user_meta_data->>'avatar_url', ''),
    coalesce(new.raw_user_meta_data->>'location', ''),
    'user'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ── Backfill: create public.users rows for accounts created before the trigger ──
-- Run this once if you get "violates foreign key constraint fk_product_seller".
-- It is safe to run multiple times (ON CONFLICT DO NOTHING).
insert into public.users (id, email, name, avatar_url, location, role)
select
  id,
  email,
  coalesce(raw_user_meta_data->>'name', split_part(email,'@',1)),
  coalesce(raw_user_meta_data->>'avatar_url', ''),
  coalesce(raw_user_meta_data->>'location', ''),
  'user'
from auth.users
on conflict (id) do nothing;

-- ── RLS POLICIES ────────────────────────────────────────────
alter table public.users          enable row level security;
alter table public.categories     enable row level security;
alter table public.products       enable row level security;
alter table public.product_images enable row level security;
alter table public.messages       enable row level security;
alter table public.reviews        enable row level security;
alter table public.favorites      enable row level security;
alter table public.reports        enable row level security;

-- Categories: read = anyone
create policy "categories_read_all" on public.categories for select using (true);

-- Users: read = anyone; update = own
create policy "users_read_all"  on public.users for select using (true);
create policy "users_update_own" on public.users for update using (auth.uid() = id);

-- Products: approved = anyone; own pending = owner; all = admin
create policy "products_read_approved" on public.products for select
  using (status = 'approved' or auth.uid() = seller_id
    or exists(select 1 from public.users where id=auth.uid() and role='admin'));
create policy "products_insert_auth"  on public.products for insert with check (auth.uid() = seller_id);
create policy "products_update_own"   on public.products for update
  using (auth.uid() = seller_id or exists(select 1 from public.users where id=auth.uid() and role='admin'));
create policy "products_delete_own"   on public.products for delete
  using (auth.uid() = seller_id or exists(select 1 from public.users where id=auth.uid() and role='admin'));

-- Product images: read = anyone; write = owner of product
create policy "images_read_all"    on public.product_images for select using (true);
create policy "images_insert_auth" on public.product_images for insert
  with check (exists(select 1 from public.products where id=product_id and seller_id=auth.uid()));
create policy "images_delete_own"  on public.product_images for delete
  using (exists(select 1 from public.products where id=product_id and seller_id=auth.uid()));

-- Messages: sender or receiver
create policy "messages_read_own"   on public.messages for select
  using (auth.uid() = sender_id or auth.uid() = receiver_id);
create policy "messages_insert_auth" on public.messages for insert with check (auth.uid() = sender_id);
create policy "messages_update_own" on public.messages for update using (auth.uid() = receiver_id);

-- Reviews: read = anyone; insert = auth
create policy "reviews_read_all"    on public.reviews for select using (true);
create policy "reviews_insert_auth" on public.reviews for insert with check (auth.uid() = reviewer_id);

-- Favorites: own only
create policy "favorites_read_own"   on public.favorites for select using (auth.uid() = user_id);
create policy "favorites_insert_own" on public.favorites for insert with check (auth.uid() = user_id);
create policy "favorites_delete_own" on public.favorites for delete using (auth.uid() = user_id);

-- Reports: insert = auth; read = reporter or admin
create policy "reports_insert_auth" on public.reports for insert with check (auth.uid() = reporter_id);
create policy "reports_read_own"    on public.reports for select
  using (auth.uid() = reporter_id or exists(select 1 from public.users where id=auth.uid() and role='admin'));
create policy "reports_update_admin" on public.reports for update
  using (exists(select 1 from public.users where id=auth.uid() and role='admin'));

-- ── STORAGE BUCKET ──────────────────────────────────────────
-- Run this in Supabase Dashboard > Storage > New Bucket
-- Name: product-images, Public: true
-- Or run:
insert into storage.buckets (id, name, public)
  values ('product-images', 'product-images', true)
  on conflict (id) do nothing;

create policy "product_images_read_public" on storage.objects for select
  using (bucket_id = 'product-images');
create policy "product_images_upload_auth" on storage.objects for insert
  with check (bucket_id = 'product-images' and auth.role() = 'authenticated');
create policy "product_images_delete_own" on storage.objects for delete
  using (bucket_id = 'product-images' and auth.uid()::text = (storage.foldername(name))[1]);
