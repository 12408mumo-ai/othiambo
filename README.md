# RAFNA INVESTMENTS — Admin

Independent React, Vite and TypeScript administration application. The public storefront is a separate application and is not modified here.

## Design preview

By default the application displays an isolated design-only preview, with no database connection. Preview categories and uploaded category images are saved only in the current browser; other form controls do not save. Navigation and sample form controls are for visual review. To enable the real authenticated application, set `VITE_ENABLE_ADMIN=true` at build time and complete the setup below; never treat the design preview as an administration interface.

## Setup

1. Install dependencies with `npm ci`. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the existing project's URL and **publishable/anon** key. Never use a secret/service-role key in the browser. Run `npm run dev`.
2. Back up the existing Supabase database, inspect its actual schema and policies, and test `supabase/migration.sql` on a staging copy before applying it with an appropriately privileged database operator. The migration extends the schema found in the RAFNA repository; it has not been applied or verified against the live project. Other pre-existing permissive policies can override the intended restrictions, so review all policies and grants, including storage, before production.
3. Provision the authorised administrator in Supabase Auth; disable public signup. Policies currently allow only `rafnainvestment@gmail.com`. Configure Auth redirect URLs for the admin domain, including `/login`. Set the same two environment variables on the separate Vercel project and configure its admin domain.
4. Test sign-in, recovery, image uploads, CRUD, and anonymous/authenticated RLS (especially drafts and hidden categories) in staging before release. MFA enrollment is available, but **the database policies do not enforce MFA assurance**. Add and test server-side MFA enforcement appropriate to the project's accounts before relying on MFA to protect direct API access. Client-side route checks are not a substitute for RLS.

## Storefront compatibility

The migration adds status, stock, gallery and homepage fields while retaining legacy product columns. Anonymous RLS can hide drafts only if the storefront accesses Supabase using an anon/publishable key and no other permissive policies or privileged backend bypass it. The current storefront has not been changed or verified against this application. Stock labels, variants, category visibility and homepage settings will not necessarily appear there: the storefront must explicitly read and render them. Integrating those features requires a separately authorised change to the public application. Test the deployed storefront before claiming changes are live.

Security activity is a best-effort application log, not an authoritative audit trail. Uploaded images are public by design. Image upload progress is an estimate because the Supabase upload API does not report byte-level progress.

## Commands

- `npm run dev` — development server
- `npm run build` — TypeScript check and production build
- `npm run preview` — serve the production build

Sample category imagery is sourced from Pexels and is for design illustration, not actual product photography. Replace with approved business photos before launch.
