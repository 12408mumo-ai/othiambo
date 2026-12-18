# RAFNA INVESTMENTS — database analysis and proposed setup

**Status: proposal, not an agreed or live-verified schema. Do not run the setup in production.** Supabase is currently turned off for this conversation. Turn it on if you want a live inspection. No SQL has been executed and no public repository has been modified. A local schema file is evidence of intended structure, not evidence of the actual database, policies, bucket, deployment or contents.

## What was inspected

- This admin repository: `src/lib/{types,products,categories,siteContent,security,upload,supabase}.ts`, `src/context/AuthContext.tsx`, product, category, stock, homepage and security pages, and `supabase/migration.sql`. All real admin reads and writes use the central Supabase client. The app now opens the authenticated admin site by default; the separate design-only components remain as development reference and their categories use browser storage.
- Public repository `12408mumo-ai/RAFNA`, commit `dbef1c0a5107440cb1b909ea9a3db21981e5c857`: `supabase/schema.sql`, `src/lib/storefront-api.ts`, and `api/{db-client,products,categories,upload,store-config}.js`. It expects text product/category IDs, legacy product columns and `product-images`.
- A second possible storefront repository, `12408mumo-ai/RAFNAINVESTMENT`, commit `d0c88f4382cc6f31c5e98f7e26ab15ea67c31c32`: `supabase/setup.sql`, `server.js`, client and tests. It instead defines UUID product IDs and a three-value category check. **We cannot establish which repository is actually deployed or which schema exists in the shared project from source alone.**

### Critical compatibility and security findings

1. Both inspected public APIs use a server-side privileged/service-role Supabase client. Their product GET handlers do **not** filter `status`; the RAFNA categories GET does not filter `visible`. A service-role client bypasses RLS, so SQL policies alone cannot prevent those APIs returning drafts or hidden categories. The RAFNA API also selects only legacy product fields, so stock, galleries, variants and homepage content will not appear without public application changes. Do not assume public unpublishing works. The other public server selects `*`, also without filtering. Confirm the actual deployed routes and authorize a separate public-repository change before launch.
2. The existing `supabase/migration.sql` is an earlier unverified draft. Its statements replace some named policies and assume legacy schema; unknown policies can remain permissive, and it does not make a privileged API obey RLS. **Do not run it as a production-ready setup.** The new proposal is `supabase/rafna_reviewed_setup.sql`.
3. A service-role credential was found committed in the RAFNA public repository's deployment configuration. Treat it as compromised: rotate/revoke it immediately and remove it from source, Git history as appropriate, deployment configuration and any other exposures. Rotation must be coordinated with the business's deployed services. It is not reproduced here.
4. The proposed setup refuses to run when *any* policy exists on `storage.objects`, or on the four app tables, rather than removing/overwriting potentially important access rules. The inspected RAFNA schema defines existing policies, so this stop is expected if they are live. Review the full policy inventory and obtain approval for each access change before preparing a live-specific follow-up. Other storage buckets may depend on those policies; do not remove them blindly. Policies are permissive by default and are combined with OR. Existing unreviewed policies can defeat a restrictive new policy.
5. Existing product rows are treated as published, categories as visible, and stock as in stock during migration. These are **assumptions requiring owner approval**, not facts verified from inventory. Changes to policies, privileges, defaults, data backfill and category seed affect a live service even though no rows are deleted. Legacy public API writes also omit `status`; the proposed default makes their new products drafts. The separate admin supplies status explicitly.

## Required data model (proposed for the inspected RAFNA text-ID schema)

### `public.products`

| Column | Type | Meaning |
|---|---|---|
| `id` | text, primary key | Legacy identifier, default UUID cast to text in the source schema. |
| `title`, `category` | text, not null | Name; category **name** rather than an ID. |
| `price` | numeric, not null | KSh selling price; legacy schema checks price > 0. |
| `description` | text, not null | Full description, default empty string in RAFNA schema. |
| `image_url` | text, not null | Primary image used by legacy storefront. |
| `created_at` | timestamptz, not null | Creation time. |
| `slug` | text, nullable, unique when set | Admin-generated product URL value. |
| `short_description` | text, nullable | Short copy. |
| `original_price` | numeric, nullable | Before-discount price. |
| `images` | jsonb, not null, default `[]` | Array of image URLs; first is primary. |
| `variants` | jsonb, not null, default `[]` | Array of `{ "name": "Size", "options": ["4x6", "5x6"] }`. |
| `status` | text, not null | `draft` or `published`; new default `draft`. |
| `stock_status` | text, not null | `in_stock`, `out_of_stock`, or `available_on_request`; default `in_stock`. |
| `updated_at` | timestamptz, not null | Updated by trigger. |

No separate images, variants, sizes, orders or WhatsApp tables are used by the inspected admin. The array representation matches the application, not a generic relational redesign. Public legacy code consumes `image_url`; it will not automatically use the arrays.

### `public.categories`

`id` text primary key, `name` text, `created_at` timestamptz; admin adds nullable `slug` text, `description` text and `image_url` text; `visible` boolean (default true), `sort_order` integer (default 0), `updated_at` timestamptz. Names are made unique case-insensitively by the proposal after checking existing rows; slugs are unique when present. The seven requested starter names are inserted only if absent.

`products.category` is currently a **logical name reference**, not an enforced foreign key. Existing product categories may not have matching rows, and the inspected public API renames/reassigns product categories before changing categories. Adding an FK now could fail on existing rows or break those endpoints. Run the orphan query in `supabase/rafna_verify.sql` and agree a coordinated transition before enforcing a FK or safe database-level category deletion. The admin UI checks for products before deletion, but that check is not atomic or a database security boundary.

### Other objects actually used by the admin

- `public.site_content`: `key text PRIMARY KEY`, `value jsonb NOT NULL`, `updated_at timestamptz`. Keys are `hero_image`, `hero_headline`, `hero_description`, `promo_banner` (optional `image_url`, `title`, `subtitle`, `link`), `featured_products`, `featured_categories` (arrays of IDs). The inspected public code does not read them.
- `public.security_events`: `id uuid PRIMARY KEY`, `actor text`, `action text NOT NULL`, `detail jsonb`, `created_at timestamptz`. This is a best-effort application-written activity list, not a tamper-proof audit log. `clearSecurityEvents` exists in the library but the UI does not call it; the proposal deliberately grants no delete permission.
- `private.rafna_admins`: owner-managed `user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`. Proposed as a necessary authorization object, not business data. The setup looks up the existing confirmed admin account (`rafnainvestment@gmail.com`) by email and binds its actual Auth ID; it does not create a login or password. A security-definer function checks `auth.uid()` against this table. Ordinary users cannot grant themselves access. This is an older unverified proposal, not the current frontend authorization model: the frontend now checks the existing `public.admin_users` membership. Do not apply this proposal to replace the existing live authorization model without a separate review. Disable public signups in Supabase Auth and configure password-reset redirect URLs separately. MFA enrollment exists, but the proposal does **not** enforce `aal2`; enable and test server-side MFA restrictions before claiming MFA enforcement.

## Proposed policies and storage

The proposed setup grants public (`anon` and signed-in non-admin) SELECT only for products where `status='published'`, categories where `visible=true`, and site content. Authenticated IDs on the owner-maintained admin allowlist may read all products/categories and insert/update/delete products and categories; may insert/update content; and may read/insert application events. No other authenticated user receives management access through these policies. SQL grants and RLS both matter. Privileged keys, table owners, bypass-RLS roles, existing public APIs and other permissive policies are separate paths and must be audited.

Bucket name in both inspected repositories and the admin code: `product-images`; **its live existence and configuration have not been checked**. The proposal creates a public bucket only if absent and stops if an existing same-ID bucket is private or named differently. It never renames or changes a pre-existing bucket's settings. The legacy RAFNA source creates an 8 MB bucket allowing JPEG, PNG, WebP and GIF, while admin code additionally accepts AVIF. An existing bucket may reject AVIF or have a different limit; check `supabase/rafna_verify.sql` and reconcile in Storage settings with approval. Public bucket URLs are public even for draft product images. Storage policy proposal allows public reads and authorized-admin insert/update/delete. Inspect **all** `storage.objects` policies and grants, including policies serving other buckets, before changing anything.

## Execution instructions — after blockers are resolved

1. Identify the actual public deployment, its Supabase project and database. Turn on the Supabase connection if live inspection is desired. Back up the database and relevant Storage configuration; use a staging copy first. Rotate the exposed service-role credential and audit deployed privileged endpoints.
2. In Supabase Dashboard → the **existing shared project** → SQL Editor → New query, paste the read-only contents of `supabase/rafna_verify.sql` and Run. Inspect all result sets. The private allowlist count query is commented until the table exists. Record bucket settings and review every existing policy, grant, FK, trigger, extension column and category check. Do not share credentials or private rows.
3. The proposal in `supabase/rafna_reviewed_setup.sql` is a single organized transaction with preflight stops. It is specifically for a fresh or unextended RAFNA text-ID schema with no existing policies on the relevant app tables or `storage.objects`; that is a strict prerequisite, not a claim about live. It stops on UUID IDs, the old category check, existing extension columns, existing content/events/allowlist tables, unexpected policies and unconfirmed admin identity. It does not remove policies or delete data. Existing defaults, grants, triggers, other objects and policy dependencies still need review; `IF NOT EXISTS` alone is not a compatibility check. If a stop occurs, **do not remove anything simply to force it through**. Get approval for a tailored migration and test it in staging. The script is one-time and intentionally stops on a second run.
4. After a live-specific script is reviewed and approved, paste its entire transaction into SQL Editor and Run. Errors roll back the transaction; inspect all results. The proposal can create the bucket in SQL when missing if the SQL Editor role has permission; if permissions or your preferred workflow require the dashboard instead, create `product-images` as a public bucket in Storage with approved restrictions, then rerun the reviewed script. Do not assume an existing bucket was changed.
5. Re-run the verification file. In a staging project test actual anonymous, ordinary signed-in and authorized-admin sessions through the Data API and Storage: published vs draft reads, visible vs hidden categories, CRUD denial/allowance, upload/replace/delete, MFA behavior, duplicate submissions, and the full UI workflow. Listing policies alone does **not** prove effective access. Test both public routes using the actual deployed role; a service-role endpoint can expose drafts despite correct RLS. Never put a service credential into frontend code.

## Example queries (apply RLS for the actual caller)

```sql
-- Public catalogue (the public API must also use a non-bypass role):
select id, title, category, price, description, image_url, stock_status
from public.products where status = 'published' order by created_at desc;

-- Public categories:
select id, name, description, image_url from public.categories
where visible order by sort_order, name;

-- Authorized admin: recent items and the content keys used by this app:
select id, title, category, price, status, stock_status, updated_at
from public.products order by updated_at desc limit 5;
select key, value from public.site_content order by key;
```

The verification queries in `supabase/rafna_verify.sql` cover columns, foreign keys and constraints, RLS, every relevant policy, bucket configuration, indexes and triggers. They are inventory only, not authorization tests.
