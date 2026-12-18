# Administrator access troubleshooting

The app uses `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (or the legacy `VITE_SUPABASE_ANON_KEY`) at **build time**. Check the Vercel environment scope for the actual deployment (Production or Preview), confirm the URL's project reference matches the Supabase Dashboard project, and redeploy after any change. Never publish a service-role/secret key, access token, or password. A successful login alone does not prove that the deployment uses the intended project.

After password sign-in, the protected route verifies the current user with `auth.getUser()`, checks MFA assurance, and selects `user_id, role` from `public.admin_users` where `user_id` is the verified user's ID. It allows `admin` and `super_admin`. It does not use an email allowlist. A missing row and an RLS-hidden row are indistinguishable to the client: both are denied. Query failures have a different, retryable message. Access is denied while verification is pending or when the session token changes.

## Read-only checks for the existing project

A database owner can inspect the schema, RLS and grants without changing them:

```sql
select column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public' and table_name = 'admin_users'
order by ordinal_position;

select c.relname, c.relrowsecurity, c.relforcerowsecurity
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname = 'admin_users';

select policyname, roles, cmd, qual, with_check
from pg_policies where schemaname = 'public' and tablename = 'admin_users';

select grantee, privilege_type from information_schema.role_table_grants
where table_schema = 'public' and table_name = 'admin_users';
```

Check membership via the Supabase Dashboard's Table Editor, comparing `auth.users.id` with `admin_users.user_id` in the **same project**, without posting user details here. To test the actual effective access, sign in as that user with the publishable client in a safe test environment and query their own `admin_users` row; compare the verified user ID and returned `user_id`. `auth.uid()` in the SQL Editor ordinarily reflects the SQL Editor context, not a browser user's session, and owner queries may bypass RLS; those checks do not prove user-level visibility. If a row is missing from an authenticated query, investigate table permissions and policies with the project owner. Do not disable RLS or add a broad policy just to make login work.

This repository's historical SQL drafts describe different administrator models and have not been verified against the live `admin_users` schema. Do not run them to fix this issue. Ensure the existing product and storage policies separately authorize the roles you intend; a frontend route check does not grant backend permissions. No database settings were changed during this fix.
