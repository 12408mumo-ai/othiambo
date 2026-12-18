# RAFNA INVESTMENTS — Admin

Independent React, Vite and TypeScript administration application. The public storefront is a separate application and is not modified here.

## Authentication

The application opens the authenticated admin site by default. It verifies the Supabase Auth session and requires a visible `public.admin_users` row for the signed-in user with role `admin` or `super_admin` before rendering protected routes. There is no public registration screen. The previous design-only components are retained as development reference but are not exposed by the app entry point. Client-side checks are not a security boundary: configure and independently verify database and Storage RLS.

## Setup

1. Install dependencies with `npm ci`. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (or the legacy `VITE_SUPABASE_ANON_KEY`) to the existing project's URL and **publishable/anon** key. Never use a secret/service-role key in the browser. Run `npm run dev`.
2. Back up the existing Supabase database, inspect its actual schema and policies, and review `RAFNA_DATABASE_SCHEMA.md` and test a live-specific migration on a staging copy before applying it with an appropriately privileged database operator. The SQL files in this repo are unverified proposals, not production-ready migrations. The migration extends the schema found in the RAFNA repository; it has not been applied or verified against the live project. Other pre-existing permissive policies can override the intended restrictions, so review all policies and grants, including storage, before production.
3. Provision the authorised administrator in Supabase Auth; disable public signup. The user must have an existing `public.admin_users` membership, and RLS must allow the user to read their own row. Verify all database authorization separately. Configure Auth redirect URLs for the admin domain, including `/login`. Set the same two environment variables on the separate Vercel project and configure its admin domain.
4. Test sign-in, recovery, image uploads, CRUD, and anonymous/authenticated RLS (especially drafts and hidden categories) in staging before release. MFA enrollment is available, but **the database policies do not enforce MFA assurance**. Add and test server-side MFA enforcement appropriate to the project's accounts before relying on MFA to protect direct API access. Client-side route checks are not a substitute for RLS.

## Storefront compatibility

The migration adds status, stock, gallery and homepage fields while retaining legacy product columns. Anonymous RLS can hide drafts only if the storefront accesses Supabase using an anon/publishable key and no other permissive policies or privileged backend bypass it. The current storefront has not been changed or verified against this application. Stock labels, variants, category visibility and homepage settings will not necessarily appear there: the storefront must explicitly read and render them. Integrating those features requires a separately authorised change to the public application. Test the deployed storefront before claiming changes are live.

Security activity is a best-effort application log, not an authoritative audit trail. Uploaded images are public by design. Image upload progress is an estimate because the Supabase upload API does not report byte-level progress.

## Commands

- `npm run dev` — development server
- `npm run build` — TypeScript check and production build
- `npm test` — authorization tests (Node 22.6+ supports TypeScript stripping)
- `npm run preview` — serve the production build

Sample category imagery is sourced from Pexels and is for design illustration, not actual product photography. Replace with approved business photos before launch.
