-- READ-ONLY INVENTORY. Run in the Supabase SQL Editor for the intended project.
-- Results can contain sensitive account metadata: review before sharing.
-- 1. Columns, defaults and types; compare with RAFNA_DATABASE_SCHEMA.md.
select table_schema, table_name, ordinal_position, column_name, data_type, udt_name,
       is_nullable, column_default
from information_schema.columns
where (table_schema = 'public' and table_name in ('products','categories','site_content','security_events'))
   or (table_schema = 'private' and table_name = 'rafna_admins')
order by table_schema, table_name, ordinal_position;

-- 2. Keys, checks and foreign keys, including any legacy category constraints.
select n.nspname as schema_name, c.relname as table_name, con.conname,
       con.contype, pg_get_constraintdef(con.oid) as definition
from pg_constraint con join pg_class c on c.oid=con.conrelid
join pg_namespace n on n.oid=c.relnamespace
where (n.nspname='public' and c.relname in ('products','categories','site_content','security_events'))
   or (n.nspname='private' and c.relname='rafna_admins')
order by 1,2,3;

-- 3. RLS enabled/forced, and table owner (owners can bypass RLS unless forced).
select n.nspname as schema_name,c.relname as table_name,c.relrowsecurity as rls_enabled,
       c.relforcerowsecurity as rls_forced,pg_get_userbyid(c.relowner) as owner
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where (n.nspname='public' and c.relname in ('products','categories','site_content','security_events'))
   or (n.nspname='storage' and c.relname='objects') order by 1,2;

-- 4. ALL relevant policies, including any policies that may grant more access.
select schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
from pg_policies where (schemaname='public' and tablename in ('products','categories','site_content','security_events'))
   or (schemaname='storage' and tablename='objects') order by 1,2,3;

-- 5. Bucket properties. Public buckets serve files by URL independently of SELECT policies.
select id,name,public,file_size_limit,allowed_mime_types from storage.buckets where id='product-images' or name='product-images';

-- 6. Indexes and triggers.
select schemaname,tablename,indexname,indexdef from pg_indexes where schemaname in ('public','private')
  and tablename in ('products','categories','site_content','security_events','rafna_admins') order by 1,2,3;
select event_object_schema,event_object_table,trigger_name,action_timing,event_manipulation,action_statement
from information_schema.triggers where event_object_schema='public'
  and event_object_table in ('products','categories','site_content','security_events') order by 1,2,3;

-- 7. Product/category mismatches prevent adding a foreign key without cleanup.
select p.category, count(*) as product_count from public.products p
left join public.categories c on c.name=p.category where c.name is null
group by p.category order by product_count desc;

-- 8. Confirm the allowlist exists and how many users it contains (after setup).
-- The last query requires private.rafna_admins to exist; omit if it does not.
-- select count(*) as authorized_admin_count from private.rafna_admins;
