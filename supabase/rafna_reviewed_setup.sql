-- RAFNA INVESTMENTS — PROPOSED, ONE-TIME, FAIL-CLOSED SETUP
-- NOT VERIFIED AGAINST THE LIVE PROJECT. DO NOT RUN IN PRODUCTION YET.
-- Read RAFNA_DATABASE_SCHEMA.md first. This script is for the legacy TEXT-id
-- RAFNA schema, not the UUID/3-category-check RAFNAINVESTMENT schema.
-- It refuses to run if existing policies need review. It never removes them.
-- Run the whole script as one transaction, only AFTER backup, staging tests,
-- policy review, and approval of the described access-control changes.
-- A confirmed Supabase Auth account for the existing admin email must exist.

begin;

-- Refuse to guess at old RLS policies: permissive policies combine with OR.
-- Storage is shared by all buckets, so even policies not naming our bucket
-- could grant broad access. This intentionally blocks if ANY exist there.
do $$
declare p record; admin_count integer;
begin
  for p in select schemaname, tablename, policyname from pg_policies
    where (schemaname = 'public' and tablename in ('products','categories','site_content','security_events'))
       or (schemaname = 'storage' and tablename = 'objects')
  loop
    raise exception 'STOP: existing policy %.% / % must be reviewed; no policy was removed', p.schemaname, p.tablename, p.policyname;
  end loop;
  select count(*) into admin_count from auth.users
   where lower(email) = 'rafnainvestment@gmail.com' and email_confirmed_at is not null;
  if admin_count <> 1 then
    raise exception 'STOP: exactly one confirmed RAFNA admin Auth user is required; found %', admin_count;
  end if;
  if exists (select 1 from storage.buckets where id = 'product-images' and (name <> 'product-images' or public is not true)) then
    raise exception 'STOP: existing product-images bucket is not public or has a different name; review it before proceeding';
  end if;
  -- Avoid silently assuming any existing admin allowlist, homepage or audit
  -- table has a compatible definition. Ask an operator to inspect it instead.
  if to_regclass('private.rafna_admins') is not null
     or to_regclass('public.site_content') is not null
     or to_regclass('public.security_events') is not null then
    raise exception 'STOP: existing RAFNA admin/content/event table requires a live-schema-specific migration';
  end if;
end $$;

-- The public RAFNA repository uses text IDs (including legacy seed IDs).
-- CREATE IF NOT EXISTS does not transform existing tables.
create table if not exists public.categories (
  id text primary key default gen_random_uuid()::text,
  name text not null unique,
  created_at timestamptz not null default now()
);
create table if not exists public.products (
  id text primary key default gen_random_uuid()::text,
  title text not null,
  category text not null,
  price numeric not null check (price > 0),
  description text not null default '',
  image_url text not null,
  created_at timestamptz not null default now()
);

-- Fail rather than transforming an incompatible or ambiguous legacy schema.
do $$
declare missing text;
begin
  select string_agg(x.table_name || '.' || x.column_name || ' (' || x.data_type || ')', ', ')
    into missing
  from (values
    ('products','id','text'), ('products','title','text'), ('products','category','text'),
    ('products','price','numeric'), ('products','description','text'), ('products','image_url','text'),
    ('products','created_at','timestamp with time zone'),
    ('categories','id','text'), ('categories','name','text'), ('categories','created_at','timestamp with time zone')
  ) as x(table_name,column_name,data_type)
  where not exists (select 1 from information_schema.columns c where c.table_schema='public'
    and c.table_name=x.table_name and c.column_name=x.column_name and c.data_type=x.data_type);
  if missing is not null then raise exception 'STOP: incompatible legacy columns: %', missing; end if;
  if not exists (select 1 from pg_constraint where conrelid='public.products'::regclass and contype='p'
    and conkey = array[(select attnum from pg_attribute where attrelid='public.products'::regclass and attname='id')]::smallint[])
     or not exists (select 1 from pg_constraint where conrelid='public.categories'::regclass and contype='p'
    and conkey = array[(select attnum from pg_attribute where attrelid='public.categories'::regclass and attname='id')]::smallint[]) then
    raise exception 'STOP: expected single-column product and category primary keys';
  end if;
  if exists (select 1 from pg_constraint where conrelid='public.products'::regclass and contype='c'
             and pg_get_constraintdef(oid) ilike '%category%') then
    raise exception 'STOP: products has a category check constraint; the seven requested categories may not be accepted';
  end if;
  if exists (select 1 from public.categories group by lower(trim(name)) having count(*) > 1) then
    raise exception 'STOP: category names contain case-insensitive duplicates; review data first';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public'
      and ((table_name='products' and column_name in ('slug','short_description','original_price','images','variants','status','stock_status','updated_at'))
        or (table_name='categories' and column_name in ('slug','description','image_url','visible','sort_order','updated_at')))) then
    raise exception 'STOP: admin extension columns already exist; inspect their types and data before migrating';
  end if;
end $$;

-- Existing products remain published. New products default to draft. Existing
-- availability is unknown; the UI requires a value so 'in_stock' is a
-- migration assumption to verify with the owner before running.
alter table public.products
  add column slug text,
  add column short_description text,
  add column original_price numeric,
  add column images jsonb not null default '[]'::jsonb,
  add column variants jsonb not null default '[]'::jsonb,
  add column status text not null default 'published' check (status in ('draft','published')),
  add column stock_status text not null default 'in_stock' check (stock_status in ('in_stock','out_of_stock','available_on_request')),
  add column updated_at timestamptz not null default now();
alter table public.products alter column status set default 'draft';
-- Gallery starts with the existing storefront image; no image files are moved.
update public.products set images = jsonb_build_array(image_url)
 where image_url is not null and image_url <> '';
alter table public.categories
  add column slug text,
  add column description text,
  add column image_url text,
  add column visible boolean not null default true,
  add column sort_order integer not null default 0,
  add column updated_at timestamptz not null default now();

create unique index rafna_products_slug_unique on public.products(slug) where slug is not null;
create unique index rafna_categories_slug_unique on public.categories(slug) where slug is not null;
create unique index rafna_categories_name_ci_unique on public.categories(lower(trim(name)));
create index rafna_products_created_idx on public.products(created_at desc);
create index rafna_products_updated_idx on public.products(updated_at desc);
create index rafna_products_status_idx on public.products(status);
create index rafna_products_stock_idx on public.products(stock_status);
create index rafna_products_category_idx on public.products(category);
create index rafna_categories_visible_idx on public.categories(visible);

-- The app stores these homepage values as jsonb per key; JSON null is not SQL NULL.
create table public.site_content (key text primary key, value jsonb not null default 'null'::jsonb, updated_at timestamptz not null default now());
insert into public.site_content(key,value) values
 ('hero_image','null'::jsonb), ('hero_headline','null'::jsonb), ('hero_description','null'::jsonb),
 ('promo_banner','null'::jsonb), ('featured_products','[]'::jsonb), ('featured_categories','[]'::jsonb);
create table public.security_events (id uuid primary key default gen_random_uuid(), actor text, action text not null, detail jsonb, created_at timestamptz not null default now());
create index rafna_security_events_created_idx on public.security_events(created_at desc);

-- A private, owner-maintained allowlist binds authorization to an immutable
-- Auth user ID, not self-editable metadata or an email claim alone.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table private.rafna_admins (user_id uuid primary key references auth.users(id) on delete cascade);
revoke all on private.rafna_admins from public, anon, authenticated;
insert into private.rafna_admins(user_id)
 select id from auth.users where lower(email)='rafnainvestment@gmail.com' and email_confirmed_at is not null;
create function private.rafna_is_admin() returns boolean
  language sql stable security definer set search_path = ''
  as $$ select exists (select 1 from private.rafna_admins where user_id = (select auth.uid())) $$;
revoke all on function private.rafna_is_admin() from public;
grant usage on schema private to authenticated;
grant execute on function private.rafna_is_admin() to authenticated;

create function private.rafna_set_updated_at() returns trigger
  language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
create trigger rafna_products_updated_at before update on public.products for each row execute function private.rafna_set_updated_at();
create trigger rafna_categories_updated_at before update on public.categories for each row execute function private.rafna_set_updated_at();
create trigger rafna_site_content_updated_at before update on public.site_content for each row execute function private.rafna_set_updated_at();

alter table public.products enable row level security;
alter table public.categories enable row level security;
alter table public.site_content enable row level security;
alter table public.security_events enable row level security;
-- SQL privileges are necessary in addition to RLS. Service-role clients bypass RLS.
revoke all on public.products, public.categories, public.site_content, public.security_events from anon, authenticated;
grant select on public.products, public.categories, public.site_content to anon, authenticated;
grant insert, update, delete on public.products, public.categories to authenticated;
grant insert, update on public.site_content to authenticated;
grant select, insert on public.security_events to authenticated;

create policy rafna_products_public_select on public.products for select to anon, authenticated using (status='published');
create policy rafna_products_admin_select on public.products for select to authenticated using ((select private.rafna_is_admin()));
create policy rafna_products_admin_insert on public.products for insert to authenticated with check ((select private.rafna_is_admin()));
create policy rafna_products_admin_update on public.products for update to authenticated using ((select private.rafna_is_admin())) with check ((select private.rafna_is_admin()));
create policy rafna_products_admin_delete on public.products for delete to authenticated using ((select private.rafna_is_admin()));
create policy rafna_categories_public_select on public.categories for select to anon, authenticated using (visible);
create policy rafna_categories_admin_select on public.categories for select to authenticated using ((select private.rafna_is_admin()));
create policy rafna_categories_admin_insert on public.categories for insert to authenticated with check ((select private.rafna_is_admin()));
create policy rafna_categories_admin_update on public.categories for update to authenticated using ((select private.rafna_is_admin())) with check ((select private.rafna_is_admin()));
create policy rafna_categories_admin_delete on public.categories for delete to authenticated using ((select private.rafna_is_admin()));
create policy rafna_content_public_select on public.site_content for select to anon, authenticated using (true);
create policy rafna_content_admin_insert on public.site_content for insert to authenticated with check ((select private.rafna_is_admin()));
create policy rafna_content_admin_update on public.site_content for update to authenticated using ((select private.rafna_is_admin())) with check ((select private.rafna_is_admin()));
create policy rafna_events_admin_select on public.security_events for select to authenticated using ((select private.rafna_is_admin()));
create policy rafna_events_admin_insert on public.security_events for insert to authenticated with check ((select private.rafna_is_admin()));

-- Create only when absent; never rename or modify an existing bucket. A public
-- bucket allows anyone with a URL to read its files even if a product is draft.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('product-images','product-images',true,8388608,array['image/jpeg','image/png','image/webp','image/avif','image/gif'])
on conflict (id) do nothing;
create policy rafna_images_public_select on storage.objects for select to anon, authenticated using (bucket_id='product-images');
create policy rafna_images_admin_insert on storage.objects for insert to authenticated with check (bucket_id='product-images' and (select private.rafna_is_admin()));
create policy rafna_images_admin_update on storage.objects for update to authenticated using (bucket_id='product-images' and (select private.rafna_is_admin())) with check (bucket_id='product-images' and (select private.rafna_is_admin()));
create policy rafna_images_admin_delete on storage.objects for delete to authenticated using (bucket_id='product-images' and (select private.rafna_is_admin()));

-- Create missing initial categories without modifying or deleting existing rows.
insert into public.categories(name,slug,sort_order)
select v.name,v.slug,v.sort_order from (values
 ('Mattresses','mattresses',10), ('Duvets & Bedding','duvets-bedding',20),
 ('Pillows & Cushions','pillows-cushions',30), ('Bedsheets','bedsheets',40),
 ('Blankets','blankets',50), ('Mattress Protectors','mattress-protectors',60),
 ('Other Household Products','other-household-products',70)
) as v(name,slug,sort_order)
where not exists (select 1 from public.categories c where lower(trim(c.name))=lower(v.name));
commit;
