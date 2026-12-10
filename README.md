# Wholesale Real Estate — Vercel foundation
Private, single-owner deal workspace. Nationwide US, $100/month operating target, maximum permitted automation, manual and provider-assisted property sourcing.

## Deploy
1. Import this private repository in Vercel (Other framework, repository root, build command `npm run build`, output `dist`; settings are in vercel.json). Verify hosting plan permits business use.
2. Create a dedicated Supabase project. Run `supabase/001_foundation.sql` once in SQL Editor. Do not run on an unrelated database.
3. In Supabase Auth, disable public signups, add the owner as a confirmed email/password user, copy their UUID.
4. Add these Vercel server environment variables for production: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY (or SUPABASE_ANON_KEY), OWNER_USER_ID. See .env.example. Never commit secrets or use a service-role key here. Configure preview environments separately before allowing access.
5. Redeploy. Open /api/session and sign in with the owner account; the application validates Supabase identity and the configured UUID on every API call. Sessions expire after at most one hour; sign in again when prompted. Database RLS isolates rows by user. No data requests work until setup is complete.
6. Optional: add RENTCAST_API_KEY and RENTCAST_MONTHLY_REQUEST_LIMIT after verifying plan and spend limits. The default request ceiling is 50/month (not a dollar cap).
7. Smoke test with a non-sensitive sample address: add, reload, update, duplicate, sign out, verify unauthenticated API access fails. Validate actual data coverage before using live offers.

## Local checks
Node 22, no third-party npm dependencies. Run `npm test` and `npm run build`. Tests use simulated backend responses; they do not prove live Supabase or Vercel operation. Generated static HTML is in dist/index.html.

## Scope
Includes deal intake, comps, ARV and repair worksheet, offer calculator, buyer/seller records, pipeline, review-only offer worksheet, optional RentCast lookup and listing search. AI agents, automated seller/buyer discovery, outreach, legally reviewed state-specific contracts and scheduled workflows are future milestones. See docs/PRODUCT-SPECIFICATION.md. The original ChatGPT-hosted version's data is not automatically migrated.

## Credential-free preview on `overnight-work`

Run `npm run build`, then `node scripts/demo.mjs`. Open `http://127.0.0.1:4173` on the same computer as the hosted checkout. The demo binds to loopback, uses fictional data, and resets when the process stops. Use Ohio → Toledo or ZIP `43604` in Discover to see the sample fixer. You can also add a second fictional address and try saving a note, logging a contact, or editing the workspace. The demo uses no provider keys and makes no provider requests. It checks the workflow with simulated routes; it does not test production sign-in or provider connectivity.
