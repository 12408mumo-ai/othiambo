-- HISTORICAL DRAFT: not live-verified or safe to run without review.
-- See RAFNA_DATABASE_SCHEMA.md and supabase/rafna_reviewed_setup.sql.
-- ============================================================================
-- RAFNA INVESTMENTS — Admin application migration
-- Run in the Supabase SQL Editor of the SHARED RAFNA project.
--
-- Safe to re-run: every statement is idempotent and works with the existing
-- schema created by the public website (public.products, public.categories,
-- the product-images bucket and the existing admin RLS policies). Nothing is
-- dropped or duplicated.
--
-- What this adds for the admin app:
--   * product columns: slug, short/long description split, original price,
--     publication status, stock status, image gallery, variants, updated_at
--   * category columns: slug, description, image, visibility, sort order
--   * site_content  — homepage content (hero, promo, featured items)
--   * security_events — security activity log
--   * RLS: anonymous visitors only ever read PUBLISHED products and VISIBLE
--     categories, so "unpublish" on the public catalogue works without any
--     change to the public website code (it reads with the anon key).
--   * the seven initial RAFNA categories (no duplicates)
--
-- ADMIN IDENTITY: all write policies check
--   (auth.jwt()->>'email') = 'rafnainvestment@gmail.com'
-- exactly like the policies the public website already created.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Products: extend the existing table (do not recreate it)
-- ---------------------------------------------------------------------------
alter table public.products
  add column if not exists slug text,
  add column if not exists short_description text,
  add column if not exists original_price numeric(12,2),
  add column if not exists images jsonb not null default '[]'::jsonb,
  add column if not exists variants jsonb not null default '[]'::jsonb,
  add column if not exists updated_at timestamptz;

-- Publication status. Existing rows are already live on the public website,
-- so they are published; new rows default to draft until the admin publishes.
alter table public.products add column if not exists status text not null default 'published';
alter table public.products alter column status set default 'draft';

-- Stock status.
alter table public.products add column if not exists stock_status text not null default 'in_stock';
alter table public.products alter column stock_status set default 'in_stock';

-- Constraints (DO blocks keep the script re-runnable).
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'products_status_check') then
    alter table public.products
      add constraint products_status_check check (status in ('draft', 'published'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_stock_status_check') then
    alter table public.products
      add constraint products_stock_status_check check (stock_status in ('in_stock', 'out_of_stock', 'available_on_request'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_original_price_check') then
    alter table public.products
      add constraint products_original_price_check check (original_price is null or original_price > 0);
  end if;
end $$;

-- updated_at: backfill from created_at, then make it non-null with a default.
update public.products set updated_at = created_at where updated_at is null;
alter table public.products alter column updated_at set default now();
alter table public.products alter column updated_at set not null;

-- Backfill the image gallery from the legacy single image_url.
update public.products
   set images = jsonb_build_array(image_url)
 where image_url is not null and image_url <> '' and images = '[]'::jsonb;

-- Leave existing slugs unset: legacy titles may collide after normalisation.
-- Editors can assign unique slugs as products are updated.
create unique index if not exists products_slug_key on public.products (slug) where slug is not null;
create index if not exists products_status_idx on public.products (status);
create index if not exists products_stock_status_idx on public.products (stock_status);
create index if not exists products_category_idx on public.products (category);
create index if not exists products_updated_at_idx on public.products (updated_at desc);

-- ---------------------------------------------------------------------------
-- 2. Categories: create only if missing, then extend
-- ---------------------------------------------------------------------------
create table if not exists public.categories (
  id text primary key default gen_random_uuid()::text,
  name text not null unique,
  created_at timestamptz not null default now()
);

alter table public.categories
  add column if not exists slug text,
  add column if not exists description text,
  add column if not exists image_url text,
  add column if not exists visible boolean not null default true,
  add column if not exists sort_order integer not null default 0,
  add column if not exists updated_at timestamptz;

update public.categories set updated_at = created_at where updated_at is null;
alter table public.categories alter column updated_at set default now();
alter table public.categories alter column updated_at set not null;

create unique index if not exists categories_slug_key on public.categories (slug) where slug is not null;
create index if not exists categories_visible_idx on public.categories (visible);

-- ---------------------------------------------------------------------------
-- 3. Site (homepage) content — key/value rows shared with the public website
-- ---------------------------------------------------------------------------
create table if not exists public.site_content (
  key text primary key,
  value jsonb not null default 'null'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.site_content enable row level security;

insert into public.site_content (key, value) values
  ('hero_image', 'null'::jsonb),
  ('hero_headline', 'null'::jsonb),
  ('hero_description', 'null'::jsonb),
  ('promo_banner', 'null'::jsonb),
  ('featured_products', '[]'::jsonb),
  ('featured_categories', '[]'::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 4. Security activity log
-- ---------------------------------------------------------------------------
create table if not exists public.security_events (
  id uuid primary key default gen_random_uuid(),
  actor text,
  action text not null,
  detail jsonb,
  created_at timestamptz not null default now()
);
alter table public.security_events enable row level security;
create index if not exists security_events_created_at_idx on public.security_events (created_at desc);

-- ---------------------------------------------------------------------------
-- 5. updated_at triggers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists set_products_updated_at on public.products;
create trigger set_products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

drop trigger if exists set_categories_updated_at on public.categories;
create trigger set_categories_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

drop trigger if exists set_site_content_updated_at on public.site_content;
create trigger set_site_content_updated_at
  before update on public.site_content
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 6. Row Level Security policies
-- ---------------------------------------------------------------------------
alter table public.products enable row level security;
alter table public.categories enable row level security;

-- --- products: public reads only PUBLISHED rows; the admin reads everything.
drop policy if exists "Public can read products" on public.products;
drop policy if exists "Public reads published products" on public.products;
drop policy if exists "Admin reads all products" on public.products;
create policy "Public reads published products"
  on public.products for select
  to anon, authenticated
  using (status = 'published');
create policy "Admin reads all products"
  on public.products for select
  to authenticated
  using ((auth.jwt()->>'email') = 'rafnainvestment@gmail.com');

-- The write policies already exist from the public website's schema; recreate
-- them idempotently so a fresh project behaves the same way.
drop policy if exists "Admin can add products" on public.products;
drop policy if exists "Admin can edit products" on public.products;
drop policy if exists "Admin can remove products" on public.products;
create policy "Admin can add products"
  on public.products for insert
  to authenticated
  with check ((auth.jwt()->>'email') = 'rafnainvestment@gmail.com');
create policy "Admin can edit products"
  on public.products for update
  to authenticated
  using ((auth.jwt()->>'email') = 'rafnainvestment@gmail.com')
  with check ((auth.jwt()->>'email') = 'rafnainvestment@gmail.com');
create policy "Admin can remove products"
  on public.products for delete
  to authenticated
  using ((auth.jwt()->>'email') = 'rafnainvestment@gmail.com');

-- --- categories: public reads only VISIBLE rows.
drop policy if exists "Public can read categories" on public.categories;
drop policy if exists "Public reads visible categories" on public.categories;
drop policy if exists "Admin reads all categories" on public.categories;
create policy "Public reads visible categories"
  on public.categories for select
  to anon, authenticated
  using (visible = true);
create policy "Admin reads all categories"
  on public.categories for select
  to authenticated
  using ((auth.jwt()->>'email') = 'rafnainvestment@gmail.com');

drop policy if exists "Admin can add categories" on public.categories;
drop policy if exists "Admin can edit categories" on public.categories;
drop policy if exists "Admin can remove categories" on public.categories;
create policy "Admin can add categories"
  on public.categories for insert
  to authenticated
  with check ((auth.jwt()->>'email') = 'rafnainvestment@gmail.com');
create policy "Admin can edit categories"
  on public.categories for update
  to authenticated
  using ((auth.jwt()->>'email') = 'rafnainvestment@gmail.com')
  with check ((auth.jwt()->>'email') = 'rafnainvestment@gmail.com');
create policy "Admin can remove categories"
  on public.categories for delete
  to authenticated
  using ((auth.jwt()->>'email') = 'rafnainvestment@gmail.com');

-- --- site_content: the storefront may read it; only the admin may change it.
drop policy if exists "Public reads site content" on public.site_content;
drop policy if exists "Admin reads site content" on public.site_content;
drop policy if exists "Admin writes site content" on public.site_content;
drop policy if exists "Admin updates site content" on public.site_content;
create policy "Public reads site content"
  on public.site_content for select
  to anon, authenticated
  using (true);
create policy "Admin writes site content"
  on public.site_content for insert
  to authenticated
  with check ((auth.jwt()->>'email') = 'rafnainvestment@gmail.com');
create policy "Admin updates site content"
  on public.site_content for update
  to authenticated
  using ((auth.jwt()->>'email') = 'rafnainvestment@gmail.com')
  with check ((auth.jwt()->>'email') = 'rafnainvestment@gmail.com');

-- --- security_events: admin only.
drop policy if exists "Admin reads security events" on public.security_events;
drop policy if exists "Admin writes security events" on public.security_events;
create policy "Admin reads security events"
  on public.security_events for select
  to authenticated
  using ((auth.jwt()->>'email') = 'rafnainvestment@gmail.com');
create policy "Admin writes security events"
  on public.security_events for insert
  to authenticated
  with check ((auth.jwt()->>'email') = 'rafnainvestment@gmail.com');

-- ---------------------------------------------------------------------------
-- 7. Storage: public bucket for product images (already exists in most
--    projects — the insert is a no-op on conflict). Admin-only writes.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 8388608,
        array['image/jpeg','image/png','image/webp','image/avif','image/gif'])
on conflict (id) do nothing;

drop policy if exists "Admin uploads product images" on storage.objects;
drop policy if exists "Admin removes product images" on storage.objects;
drop policy if exists "Admin replaces product images" on storage.objects;
drop policy if exists "Public reads product images" on storage.objects;
create policy "Public reads product images"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'product-images');
create policy "Admin uploads product images"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'product-images' and (auth.jwt()->>'email') = 'rafnainvestment@gmail.com');
create policy "Admin replaces product images"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'product-images' and (auth.jwt()->>'email') = 'rafnainvestment@gmail.com')
  with check (bucket_id = 'product-images' and (auth.jwt()->>'email') = 'rafnainvestment@gmail.com');
create policy "Admin removes product images"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'product-images' and (auth.jwt()->>'email') = 'rafnainvestment@gmail.com');

-- ---------------------------------------------------------------------------
-- 8. The seven initial RAFNA categories (never duplicated)
-- ---------------------------------------------------------------------------
insert into public.categories (name, slug, description, sort_order) values
  ('Mattresses',             'mattresses',             'Orthopaedic foam, fibre and spring mattresses.', 10),
  ('Duvets & Bedding',       'duvets-bedding',         'Duvets, comforters and premium bedding sets.', 20),
  ('Pillows & Cushions',     'pillows-cushions',       'Supportive pillows and decorative cushions.', 30),
  ('Bedsheets',              'bedsheets',              'Fitted, flat and satin bedsheet sets.', 40),
  ('Blankets',               'blankets',               'Warm blankets for every season.', 50),
  ('Mattress Protectors',    'mattress-protectors',    'Protect and extend the life of every mattress.', 60),
  ('Other Household Products','other-household-products','Everyday household essentials.', 70)
on conflict (name) do nothing;

-- ---------------------------------------------------------------------------
-- Done. After running this, set VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY on
-- the admin deployment and make sure sign-ups are disabled in
-- Authentication > Providers > Email so only invited administrators exist.
-- ---------------------------------------------------------------------------
