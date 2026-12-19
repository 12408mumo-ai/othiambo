# MFA security review — not production-ready

No database, RLS, storage, Auth configuration, or public storefront change has been applied. The Supabase connection could not refresh its access token, so the deployed schema, policies, existing functions, Storage buckets, trusted server APIs, enrollment settings, and recovery mechanisms have not been inspected. The browser gate is not a security boundary; a direct API client may still be able to perform admin operations at AAL1. Do not deploy this as complete enforcement.

## Server-side proposal (requires inspection and approval)

First inventory policies and privileges on every admin-writable table and Storage object, existing function definitions and execution rights, and any privileged storefront/API paths which bypass RLS. Confirm which reads must remain public and which operations are administrative, and identify bootstrap access to an admin's own `admin_users` row before MFA enrollment. Examine permissive and restrictive policy interactions, `FOR ALL`, `WITH CHECK`, `USING`, UPDATE and DELETE behavior, Storage object names and bucket scoping. Never infer a role from the AAL claim alone.

For each verified administrative write path, propose a targeted policy that combines the existing admin or super-admin predicate with `(auth.jwt() ->> 'aal') = 'aal2'` in the relevant `USING` and/or `WITH CHECK` expression, preserving distinctions between roles. Existing permissive policies combine with OR, so merely adding another permissive policy does not enforce MFA. A restrictive policy can impose an additional AND but must be carefully scoped: an unconditional restrictive policy on a shared products table can block customer writes or public access. Storage requires independent scoped enforcement; service-role and security-definer paths require separate checks and may bypass RLS. Review actual policies first, then prepare exact SQL and rollback for approval and test with AAL1 admin, AAL2 admin, AAL2 customer and super-admin identities.

## Enrollment and recovery caveats

The client requires a readable own `admin_users` membership before MFA setup. If live RLS requires AAL2 to read that row, onboarding fails closed and needs a carefully scoped bootstrap policy reviewed separately. The browser requests a new TOTP enrollment on demand; abandoned, unverified factors may require an authorized cleanup process if provider limits are reached. Do not remove verified factors automatically.

For a lost authenticator, use a separately controlled, pre-established recovery procedure with identity verification and an independent privileged operator, and Supabase's documented administrative MFA recovery capabilities after reviewing their current behavior. No self-service recovery or privileged credentials are implemented here. Ensure multiple independently controlled super-admin recovery operators, protect audit records, and test lockout and recovery before enforcing policies. The 15-minute AAL1 setting is not a replacement for RLS enforcement.

## Required live testing

With an approved test account and safe test data: enrollment QR and manual key, valid and invalid codes, expired challenges, reload/abandoned enrollment, token refresh and expiry, role checks, logout, direct AAL1 and non-admin AAL2 requests, Storage uploads and deletion, and independent lost-device recovery. Validate browser history, logs and telemetry do not retain enrollment secrets. Test all applicable policies and privileged backends without modifying production records.
